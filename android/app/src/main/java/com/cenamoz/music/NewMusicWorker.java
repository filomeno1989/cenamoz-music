package com.cenamoz.music;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Verifica periodicamente (a cada 15 minutos, com rede) se entraram faixas novas
 * no catálogo do Supabase e publica uma notificação local. Funciona mesmo com
 * o aplicativo fechado: o WorkManager é persistido pelo sistema.
 */
public class NewMusicWorker extends Worker {

    private static final int UPDATE_NOTIFICATION_ID = 11;

    public NewMusicWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @Override
    public Result doWork() {
        try {
            Context context = getApplicationContext();
            SharedPreferences prefs = context.getSharedPreferences("cenamoz", Context.MODE_PRIVATE);
            String lastSeen = prefs.getString("last_track_created_at", "");
            JSONArray tracks = fetchLatestTracks();
            if (tracks == null || tracks.length() == 0) return Result.success();
            String newest = tracks.getJSONObject(0).optString("created_at", "");
            if (newest.isEmpty()) return Result.success();
            if (lastSeen.isEmpty()) {
                // Primeira verificação: apenas memoriza o estado atual, sem notificar.
                prefs.edit().putString("last_track_created_at", newest).apply();
                return Result.success();
            }
            StringBuilder titles = new StringBuilder();
            int novas = 0;
            for (int i = 0; i < tracks.length(); i++) {
                JSONObject track = tracks.getJSONObject(i);
                if (track.optString("created_at", "").compareTo(lastSeen) <= 0) continue;
                novas++;
                if (novas <= 3) {
                    if (novas > 1) titles.append("; ");
                    titles.append(track.optString("title", "Faixa nova")).append(" — ")
                        .append(track.optString("artist", "Artista desconhecido"));
                }
            }
            prefs.edit().putString("last_track_created_at", newest).apply();
            if (novas == 0) return Result.success();
            if (novas > 3) titles.append("; e mais ").append(novas - 3).append(" faixa(s) nova(s)");
            notifyNewMusic(context, novas, titles.toString());
            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        }
    }

    private JSONArray fetchLatestTracks() throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(
            BuildConfig.SUPABASE_URL + "/rest/v1/tracks?select=id,title,artist,created_at&order=created_at.desc&limit=10")
            .openConnection();
        conn.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY);
        conn.setRequestProperty("Authorization", "Bearer " + BuildConfig.SUPABASE_ANON_KEY);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        try {
            int code = conn.getResponseCode();
            if (code != 200) return null;
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder body = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) body.append(line);
            reader.close();
            return new JSONArray(body.toString());
        } finally {
            conn.disconnect();
        }
    }

    private void notifyNewMusic(Context context, int count, String titles) {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManagerCompat.from(context).createNotificationChannel(new NotificationChannel(
                MainActivity.CHANNEL_UPDATES, "Novidades musicais", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent intent = new Intent(context, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPI = PendingIntent.getActivity(context, 10, intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, MainActivity.CHANNEL_UPDATES)
            .setSmallIcon(R.drawable.ic_stat_cm)
            .setContentTitle(count == 1 ? "Nova música no CenaMoz Music" : count + " músicas novas no CenaMoz Music")
            .setContentText(titles)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(titles))
            .setContentIntent(contentPI)
            .setAutoCancel(true);
        NotificationManagerCompat.from(context).notify(UPDATE_NOTIFICATION_ID, builder.build());
    }
}
