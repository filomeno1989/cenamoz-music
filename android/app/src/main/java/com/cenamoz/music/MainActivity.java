package com.cenamoz.music;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import org.json.JSONObject;

import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;

/**
 * CenaMoz Music: aplicativo Android nativo.
 *
 * WebView em ecrã cheio carregando o site oficial, com:
 *  - botão voltar que navega dentro do app e pede confirmação dupla para sair;
 *  - MediaSession e notificação de mídia (mini-player no ecrã bloqueado);
 *  - verificação periódica de música nova (NewMusicWorker, notificação local);
 *  - retomada de sessão: reabrir o ícone continua de onde parou (singleTask).
 */
public class MainActivity extends AppCompatActivity {

    public static final String CHANNEL_PLAYBACK = "playback";
    public static final String CHANNEL_UPDATES = "novidades";

    private static final String LAUNCH_HOST = "cenamoz-music.vercel.app";
    private static final int PLAYBACK_NOTIFICATION_ID = 1;
    private static final long BACK_PRESS_WINDOW_MS = 2200;

    private static WeakReference<MainActivity> instanceRef = null;

    private WebView webView;
    private WebView popupWebView;
    private MediaSessionCompat mediaSession;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private long lastBackPress = 0;

    private String trackTitle = "";
    private String trackArtist = "";
    private String trackCover = "";
    private boolean trackPlaying = false;
    private long trackDurationMs = 0;
    private long trackPositionMs = 0;
    private Bitmap coverBitmap = null;
    private String coverBitmapUrl = null;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instanceRef = new WeakReference<>(this);
        createNotificationChannels();
        requestNotificationPermission();
        setupWebView();
        setupMediaSession();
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

    private void setupMediaSession() {
        mediaSession = new MediaSessionCompat(this, "CenaMozMusic");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() { sendCommandToWeb("play"); }

            @Override
            public void onPause() { sendCommandToWeb("pause"); }

            @Override
            public void onSkipToNext() { sendCommandToWeb("next"); }

            @Override
            public void onSkipToPrevious() { sendCommandToWeb("prev"); }

            @Override
            public void onSeekTo(long positionMs) { sendCommandToWeb("seek:" + positionMs); }
        });
        mediaSession.setActive(true);
    }

    /** Comando do sistema (notificação, teclas de media) para o player no site. */
    private void sendCommandToWeb(final String cmd) {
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

    /** Usado pelo MediaActionReceiver (botões da notificação), mesmo com o app em fundo. */
    public static void mediaCommand(String cmd) {
        MainActivity activity = instanceRef == null ? null : instanceRef.get();
        if (activity != null) activity.sendCommandToWeb(cmd);
    }

    /** Ponte JavaScript: o player envia o estado atual sempre que muda. */
    public class MediaBridge {
        @JavascriptInterface
        public void onPlayback(String payload) {
            handlePlaybackPayload(payload);
        }
    }

    private void handlePlaybackPayload(String payload) {
        try {
            JSONObject json = new JSONObject(payload);
            trackTitle = json.optString("title", "");
            trackArtist = json.optString("artist", "");
            trackCover = json.optString("cover", "");
            trackPlaying = json.optBoolean("playing", false);
            trackDurationMs = json.optLong("duration", 0);
            trackPositionMs = json.optLong("position", 0);
            ensureCoverBitmap();
            mainHandler.post(new Runnable() {
                @Override
                public void run() { refreshPlaybackNotification(); }
            });
        } catch (Exception ignored) { }
    }

    /** Descarrega a capa (uma vez por faixa) para a notificação e o ecrã bloqueado. */
    private void ensureCoverBitmap() {
        if (trackCover == null || trackCover.isEmpty()) return;
        if (trackCover.equals(coverBitmapUrl) && coverBitmap != null) return;
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(trackCover).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            InputStream in = conn.getInputStream();
            Bitmap bitmap = BitmapFactory.decodeStream(in);
            in.close();
            if (bitmap != null) {
                coverBitmap = bitmap;
                coverBitmapUrl = trackCover;
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void refreshPlaybackNotification() {
        if (mediaSession != null) {
            MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, trackTitle.isEmpty() ? "CenaMoz Music" : trackTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, trackArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "CenaMoz Music")
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, trackDurationMs);
            Bitmap art = coverBitmap != null ? coverBitmap
                : BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
            if (art != null) meta.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art);
            mediaSession.setMetadata(meta.build());
            mediaSession.setPlaybackState(new PlaybackStateCompat.Builder()
                .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
                    | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                    | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS | PlaybackStateCompat.ACTION_SEEK_TO)
                .setState(trackPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                    trackPositionMs, trackPlaying ? 1f : 0f)
                .build());
        }
        notifyPlayback();
    }

    private void notifyPlayback() {
        if (!canPostNotifications()) return;
        Intent contentIntent = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPI = PendingIntent.getActivity(this, 0, contentIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_PLAYBACK)
            .setSmallIcon(R.drawable.ic_stat_cm)
            .setContentTitle(trackTitle.isEmpty() ? "CenaMoz Music" : trackTitle)
            .setContentText(trackArtist.isEmpty() ? "A tocar agora" : trackArtist)
            .setLargeIcon(coverBitmap)
            .setContentIntent(contentPI)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(R.drawable.ic_action_prev, "Anterior", actionPendingIntent("prev"))
            .addAction(trackPlaying ? R.drawable.ic_action_pause : R.drawable.ic_action_play,
                trackPlaying ? "Pausar" : "Reproduzir", actionPendingIntent("toggle"))
            .addAction(R.drawable.ic_action_next, "Próxima", actionPendingIntent("next"))
            .setStyle(new MediaStyle()
                .setMediaSession(mediaSession != null ? mediaSession.getSessionToken() : null)
                .setShowActionsInCompactView(0, 1, 2));
        NotificationManagerCompat.from(this).notify(PLAYBACK_NOTIFICATION_ID, builder.build());
    }

    private PendingIntent actionPendingIntent(String cmd) {
        Intent intent = new Intent(this, MediaActionReceiver.class)
            .setAction("com.cenamoz.music.MEDIA_" + cmd.toUpperCase())
            .setPackage(getPackageName());
        return PendingIntent.getBroadcast(this, cmd.hashCode(), intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private boolean canPostNotifications() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this,
                new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel playback = new NotificationChannel(CHANNEL_PLAYBACK,
            "Reprodutor de música", NotificationManager.IMPORTANCE_LOW);
        playback.setDescription("Controlos do player no ecrã bloqueado");
        playback.setShowBadge(false);
        NotificationChannel updates = new NotificationChannel(CHANNEL_UPDATES,
            "Novidades musicais", NotificationManager.IMPORTANCE_DEFAULT);
        updates.setDescription("Avisa quando entra música nova no CenaMoz Music");
        manager.createNotificationChannel(playback);
        manager.createNotificationChannel(updates);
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
    public void onTaskRemoved(Intent rootIntent) {
        // App fechado pelos recentes: limpa a notificação do player para não ficar
        // "fantasma" com botões mortos e desativa a sessão de mídia.
        if (mediaSession != null) mediaSession.setActive(false);
        NotificationManagerCompat.from(this).cancel(PLAYBACK_NOTIFICATION_ID);
        super.onTaskRemoved(rootIntent);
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
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        NotificationManagerCompat.from(this).cancel(PLAYBACK_NOTIFICATION_ID);
        if (instanceRef != null && instanceRef.get() == this) instanceRef = null;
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
}
