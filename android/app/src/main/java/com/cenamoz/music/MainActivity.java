package com.cenamoz.music;

import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Abre o site do CenaMoz Music em ecrã cheio (Trusted Web Activity).
 * Envia a versão do APK como parâmetro ?apk= para o popup de atualização in-app.
 */
public class MainActivity extends LauncherActivity {

    @Override
    public Uri getLaunchingUrl() {
        return super.getLaunchingUrl()
                .buildUpon()
                .appendQueryParameter("apk", BuildConfig.VERSION_NAME)
                .build();
    }
}
