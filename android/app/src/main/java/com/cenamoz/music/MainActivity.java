package com.cenamoz.music;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import java.io.File;
import java.util.concurrent.TimeUnit;

/**
 * CenaMoz Music: aplicativo Android nativo.
 *
 * WebView em ecrã cheio carregando o site oficial, com:
 *  - botão voltar que navega dentro do app e pede confirmação dupla para sair;
 *  - MediaSession e mini-player do ecrã bloqueado vivem no MediaPlaybackService
 *    (serviço em primeiro plano): a música já não para nem o processo é morto
 *    em segundo plano;
 *  - verificação periódica de música nova (NewMusicWorker, notificação local);
 *  - retomada de sessão: reabrir o ícone continua de onde parou (singleTask).
 */
public class MainActivity extends AppCompatActivity implements MediaPlaybackService.CommandSink {

    public static final String CHANNEL_UPDATES = "novidades";

    private static final String LAUNCH_HOST = "cenamoz-music.vercel.app";
    private static final long BACK_PRESS_WINDOW_MS = 2200;

    private WebView webView;
    private WebView popupWebView;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private long lastBackPress = 0;

    // Atualização dentro do app: URL pendente enquanto o utilizador concede a
    // permissão de instalação (Android 8+, só uma vez) e id do download ativo.
    private String pendingUpdateUrl = null;
    private long downloadId = -1;
    private BroadcastReceiver downloadReceiver = null;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createNotificationChannels();
        requestNotificationPermission();
        setupWebView();
        registerDownloadReceiver();
        MediaPlaybackService.setCommandSink(this);
        scheduleNewMusicCheck();
        webView.loadUrl(getString(R.string.launch_url) + "?apk=" + BuildConfig.VERSION_NAME);
    }

    private void setupWebView() {
        webView = new WebView(this);
        setContentView(webView);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = Uri.parse(url);
                String host = uri.getHost() == null ? "" : uri.getHost();
                if (host.equals(LAUNCH_HOST)) return false;
                // Links externos (ex.: download do APK) abrem no navegador.
                openExternal(url);
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                // window.open (ex.: botão "Atualizar agora") vai para o navegador externo.
                popupWebView = new WebView(MainActivity.this);
                popupWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, String url) {
                        openExternal(url);
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupWebView);
                resultMsg.sendToTarget();
                return true;
            }
        });
        webView.addJavascriptInterface(new MediaBridge(), "CenaMozNative");
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) { }
    }

    /** Comando do sistema (notificação, ecrã bloqueado, teclas de media) para o player no site. */
    @Override
    public void onMediaCommand(String cmd) {
        evalJs("window.__cmNativeCommand && window.__cmNativeCommand('" + cmd + "')");
    }

    /** Executa JavaScript no WebView, sempre na thread principal. */
    private void evalJs(final String js) {
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                if (webView != null) webView.evaluateJavascript(js, null);
            }
        });
    }

    /** Ponte JavaScript: o player envia o estado atual sempre que muda. */
    public class MediaBridge {
        @JavascriptInterface
        public void onPlayback(String payload) {
            // Encaminha ao serviço em primeiro plano: é ele que mantém a
            // MediaSession, a notificação e os WakeLocks enquanto toca.
            MediaPlaybackService.pushState(MainActivity.this, payload);
        }

        @JavascriptInterface
        public void startAppUpdate(String url) {
            // Métodos da ponte correm em thread própria: startActivity precisa
            // da thread principal.
            mainHandler.post(() -> beginAppUpdate(url));
        }
    }

    // ------------------------------------------------------------------
    // Atualização dentro do aplicativo: deteta, descarrega e instala sem
    // sair para o navegador.
    // ------------------------------------------------------------------

    /** Inicia o fluxo de atualização: permissão de instalação (uma vez), depois o download. */
    private void beginAppUpdate(String url) {
        if (url == null || url.isEmpty()) return;
        // Android 8+: instalar APK de fora da loja exige o aval "instalar apps
        // desconhecidos" deste app. O sistema abre o ecrã de permissão; ao
        // voltar, onResume retoma o download automaticamente.
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            pendingUpdateUrl = url;
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) { }
            return;
        }
        enqueueApkDownload(url);
    }

    /** Descarrega o novo APK com o DownloadManager do sistema (progresso nas notificações). */
    private void enqueueApkDownload(String url) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
                .setTitle("CenaMoz Music " + BuildConfig.VERSION_NAME)
                .setDescription("Descarregando a nova versão do aplicativo")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "CenaMoz-Music.apk");
            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            downloadId = manager.enqueue(request);
            Toast.makeText(this, "Descarregando a nova versão…", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
            // DownloadManager indisponível (raro): cai para o navegador, como antes.
            openExternal(url);
        }
    }

    /** Download concluído: abre o instalador do sistema com o APK descarregado. */
    private void openDownloadedApk(long id) {
        DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id))) {
            if (cursor == null || !cursor.moveToFirst()) return;
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                Toast.makeText(this, "O download falhou. Verifique a ligação e tente de novo.", Toast.LENGTH_LONG).show();
                return;
            }
            File apk = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "CenaMoz-Music.apk");
            if (!apk.exists() || apk.length() == 0) return;
            Uri apkUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apk);
            Intent install = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(apkUri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(install);
        } catch (Exception ignored) {
            Toast.makeText(this, "Abra a notificação de download concluído para instalar.", Toast.LENGTH_LONG).show();
        }
    }

    /** Recebe a conclusão do DownloadManager e abre o instalador automaticamente. */
    private void registerDownloadReceiver() {
        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent != null ? intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) : -1;
                if (id != -1 && id == downloadId) openDownloadedApk(id);
            }
        };
        ContextCompat.registerReceiver(this, downloadReceiver,
            new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void scheduleNewMusicCheck() {
        try {
            WorkManager.getInstance(this).enqueueUniquePeriodicWork("cm_new_music_check",
                // UPDATE: aplica o novo período (60 min) também a quem já tem o agendamento antigo.
                ExistingPeriodicWorkPolicy.UPDATE,
                new PeriodicWorkRequest.Builder(NewMusicWorker.class, 60, TimeUnit.MINUTES)
                    .setConstraints(new Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED).build())
                    .build());
        } catch (Exception ignored) { }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Reabriu o app (ex.: tocou na notificação de música nova): pede ao site
        // para refrescar o catálogo em segundo plano.
        evalJs("window.dispatchEvent(new Event('cm-catalog-refresh'))");
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Volta do ecrã de permissão de instalação com o aval concedido:
        // retoma o download que ficou pendente.
        if (pendingUpdateUrl != null
            && (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls())) {
            String url = pendingUpdateUrl;
            pendingUpdateUrl = null;
            enqueueApkDownload(url);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPress < BACK_PRESS_WINDOW_MS) {
            super.onBackPressed();
            finish();
            return;
        }
        lastBackPress = now;
        Toast.makeText(this, "Pressione voltar novamente para sair", Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onDestroy() {
        MediaPlaybackService.setCommandSink(null);
        if (downloadReceiver != null) {
            try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) { }
            downloadReceiver = null;
        }
        if (isFinishing()) {
            // Saída real do app (voltar duas vezes, remover da tela de recentes):
            // limpa serviço e notificação. Mortes temporárias do sistema (rotação,
            // memória) mantêm o serviço e a música vivos.
            MediaPlaybackService.shutdown(this);
        }
        if (popupWebView != null) {
            popupWebView.destroy();
            popupWebView = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel playback = new NotificationChannel(MediaPlaybackService.CHANNEL_PLAYBACK,
            "Reprodutor de música", NotificationManager.IMPORTANCE_LOW);
        playback.setDescription("Controlos do player no ecrã bloqueado");
        playback.setShowBadge(false);
        NotificationChannel updates = new NotificationChannel(CHANNEL_UPDATES,
            "Novidades musicais", NotificationManager.IMPORTANCE_DEFAULT);
        updates.setDescription("Avisa quando entra música nova no CenaMoz Music");
        manager.createNotificationChannel(playback);
        manager.createNotificationChannel(updates);
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this,
                new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }
}
