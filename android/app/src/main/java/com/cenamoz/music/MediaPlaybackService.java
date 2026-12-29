package com.cenamoz.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import org.json.JSONObject;

import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Serviço em primeiro plano de reprodução de mídia.
 *
 * PORQUE EXISTE: antes, a MediaSession e a notificação viviam na Activity.
 * Com o ecrã bloqueado ou o app em segundo plano, o Android (Doze/economia de
 * bateria) suspendia CPU e rede e sob pressão de memória matava o processo
 * inteiro: a música parava e o aplicativo "fechava sozinho". Um serviço em
 * primeiro plano (tipo mediaPlayback) diz ao sistema "há mídia a tocar aqui"
 * e impede a morte do processo enquanto o WebView continua a tocar.
 *
 * Também mantém WakeLock parcial + WifiLock de alto desempenho enquanto toca
 * (CPU e rede não adormecem com o ecrã bloqueado) e gere o foco de áudio
 * (pausa quando uma chamada ou outro aplicativo pede o som).
 */
public class MediaPlaybackService extends Service {

    /** Quem recebe os comandos da notificação/MediaSession (na prática, a Activity com o WebView). */
    public interface CommandSink { void onMediaCommand(String cmd); }

    private static final int NOTIFICATION_ID = 1;
    public static final String CHANNEL_PLAYBACK = "playback";

    private static WeakReference<CommandSink> commandSink = new WeakReference<>(null);

    private MediaSessionCompat mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String trackTitle = "";
    private String trackArtist = "";
    private String trackCover = "";
    private boolean trackPlaying = false;
    private long trackDurationMs = 0;
    private long trackPositionMs = 0;
    private Bitmap coverBitmap = null;
    private String coverBitmapUrl = null;
    private String lastNotifiedSignature = "";
    private boolean foregroundStarted = false;
    private boolean focusHeld = false;

    /** A Activity regista-se ao criar para receber comandos (play/pause/next...) no WebView. */
    public static void setCommandSink(CommandSink sink) {
        commandSink = new WeakReference<>(sink);
    }

    /** Envia um comando ao player no WebView (botões da notificação, ecrã bloqueado, teclas de media). */
    public static void sendCommand(Context context, String cmd) {
        CommandSink sink = commandSink.get();
        if (sink != null) sink.onMediaCommand(cmd);
    }

    /** A Activity (ponte JS) envia o estado atual do player ao serviço. */
    public static void pushState(Context context, String payload) {
        Intent intent = new Intent(context, MediaPlaybackService.class).putExtra("payload", payload);
        ContextCompat.startForegroundService(context, intent);
    }

    /** Fecha o serviço e limpa a notificação (ex.: sair do app ou remover da tela de recentes). */
    public static void shutdown(Context context) {
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
        context.stopService(new Intent(context, MediaPlaybackService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        mediaSession = new MediaSessionCompat(this, "CenaMozMusic");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() { deliver("play"); }

            @Override
            public void onPause() { deliver("pause"); }

            @Override
            public void onSkipToNext() { deliver("next"); }

            @Override
            public void onSkipToPrevious() { deliver("prev"); }

            @Override
            public void onSeekTo(long positionMs) { deliver("seek:" + positionMs); }
        });
        mediaSession.setActive(true);

        PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CenaMoz:playback");
        wakeLock.setReferenceCounted(false);
        WifiManager wifiManager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        wifiLock = wifiManager.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "CenaMoz:playback");
        wifiLock.setReferenceCounted(false);
    }

    private void deliver(final String cmd) {
        CommandSink sink = commandSink.get();
        if (sink != null) {
            try { sink.onMediaCommand(cmd); } catch (Exception ignored) { }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String payload = intent != null ? intent.getStringExtra("payload") : null;
        if (payload != null) applyState(payload);
        // Garante o estado de primeiro plano logo na primeira chamada (Android 12+ exige
        // startForeground() em poucos segundos após startForegroundService()).
        if (!foregroundStarted || signatureChanged()) startForegroundCompat();
        return START_STICKY;
    }

    private void applyState(String payload) {
        try {
            JSONObject json = new JSONObject(payload);
            trackTitle = json.optString("title", "");
            trackArtist = json.optString("artist", "");
            trackCover = json.optString("cover", "");
            trackPlaying = json.optBoolean("playing", false);
            trackDurationMs = json.optLong("duration", 0);
            trackPositionMs = json.optLong("position", 0);
            if (trackCover != null && !trackCover.isEmpty()
                && (coverBitmap == null || !trackCover.equals(coverBitmapUrl))) {
                coverBitmap = downloadBitmap(trackCover);
                coverBitmapUrl = coverBitmap != null ? trackCover : coverBitmapUrl;
            }
            updateSession();
            manageWakeLocks();
            manageAudioFocus();
        } catch (Exception ignored) { }
    }

    /** Metadados e posição: atualizados a cada payload (a barra do MediaStyle anima sozinha). */
    private void updateSession() {
        if (mediaSession == null) return;
        MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE,
                trackTitle.isEmpty() ? "CenaMoz Music" : trackTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, trackArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "CenaMoz Music")
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, trackDurationMs);
        Bitmap art = coverBitmap != null ? coverBitmap
            : BitmapFactory.decodeResource(getResources(), getApplicationInfo().icon);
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

    /** Só re-publica a notificação quando algo visível para o utilizador muda (título, pausa...). */
    private boolean signatureChanged() {
        String signature = trackTitle + "|" + trackArtist + "|" + trackPlaying + "|" + trackCover;
        if (signature.equals(lastNotifiedSignature)) return false;
        lastNotifiedSignature = signature;
        return true;
    }

    private void startForegroundCompat() {
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        foregroundStarted = true;
    }

    private Notification buildNotification() {
        Intent contentIntent = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPI = PendingIntent.getActivity(this, 0, contentIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL_PLAYBACK)
            .setSmallIcon(R.drawable.ic_stat_cm)
            .setContentTitle(trackTitle.isEmpty() ? "CenaMoz Music" : trackTitle)
            .setContentText(trackArtist.isEmpty()
                ? (trackPlaying ? "A tocar agora" : "Em pausa")
                : trackArtist)
            .setLargeIcon(coverBitmap)
            .setContentIntent(contentPI)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setOngoing(trackPlaying)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(R.drawable.ic_action_prev, "Anterior", actionPendingIntent("prev"))
            .addAction(trackPlaying ? R.drawable.ic_action_pause : R.drawable.ic_action_play,
                trackPlaying ? "Pausar" : "Reproduzir", actionPendingIntent("toggle"))
            .addAction(R.drawable.ic_action_next, "Próxima", actionPendingIntent("next"))
            .setStyle(new MediaStyle()
                .setMediaSession(mediaSession != null ? mediaSession.getSessionToken() : null)
                .setShowActionsInCompactView(0, 1, 2))
            .build();
    }

    private PendingIntent actionPendingIntent(String cmd) {
        Intent intent = new Intent(this, MediaActionReceiver.class)
            .setAction("com.cenamoz.music.MEDIA_" + cmd.toUpperCase())
            .setPackage(getPackageName());
        return PendingIntent.getBroadcast(this, cmd.hashCode(), intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** CPU e rede mantidos ativos enquanto toca: é isto que impede a paragem no ecrã bloqueado. */
    private void manageWakeLocks() {
        try {
            if (trackPlaying) {
                if (!wakeLock.isHeld()) wakeLock.acquire();
                if (!wifiLock.isHeld()) wifiLock.acquire();
            } else {
                if (wakeLock.isHeld()) wakeLock.release();
                if (wifiLock.isHeld()) wifiLock.release();
            }
        } catch (Exception ignored) { }
    }

    /** Foco de áudio: pede quando toca, devolve quando pausa; perda permanente pausa o player. */
    private void manageAudioFocus() {
        try {
            if (trackPlaying && !focusHeld) {
                int result = requestFocus();
                focusHeld = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else if (!trackPlaying && focusHeld) {
                abandonFocusInternal();
            }
        } catch (Exception ignored) { }
    }

    @SuppressWarnings("deprecation")
    private int requestFocus() {
        if (Build.VERSION.SDK_INT >= 26) {
            if (focusRequest == null) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build())
                    .setOnAudioFocusChangeListener(focusListener, mainHandler)
                    .build();
            }
            return audioManager.requestAudioFocus(focusRequest);
        }
        return audioManager.requestAudioFocus(focusListener,
            AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
    }

    @SuppressWarnings("deprecation")
    private void abandonFocusInternal() {
        try {
            if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(focusListener);
            }
        } catch (Exception ignored) { }
        focusHeld = false;
    }

    private final AudioManager.OnAudioFocusChangeListener focusListener = change -> {
        // Perda permanente (outro app ficou com o som): pausa o player no WebView.
        if (change == AudioManager.AUDIOFOCUS_LOSS && trackPlaying) {
            deliver("pause");
        }
        // Perdas transitórias (GPS, notificação breve): o WebView continua;
        // não pausamos para não interromper sem necessidade.
    };

    private Bitmap downloadBitmap(String url) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            InputStream in = conn.getInputStream();
            Bitmap bitmap = BitmapFactory.decodeStream(in);
            in.close();
            return bitmap;
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel playback = new NotificationChannel(CHANNEL_PLAYBACK,
            "Reprodutor de música", NotificationManager.IMPORTANCE_LOW);
        playback.setDescription("Controlos do player no ecrã bloqueado");
        playback.setShowBadge(false);
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        manager.createNotificationChannel(playback);
    }

    /** Nada se liga a este serviço por IPC: os comandos chegam via Intent de start. */
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** Utilizador removeu o app da tela de recentes: fecha tudo honestamente (sem notificação pendurada). */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (mediaSession != null) mediaSession.setActive(false);
        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID);
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
            if (focusHeld) abandonFocusInternal();
        } catch (Exception ignored) { }
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        foregroundStarted = false;
        super.onDestroy();
    }
}
