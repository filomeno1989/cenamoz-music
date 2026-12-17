package com.cenamoz.music;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Recebe os toques nos botões da notificação de mídia e envia ao player no WebView. */
public class MediaActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        if (action.endsWith("PREV")) MainActivity.mediaCommand("prev");
        else if (action.endsWith("PAUSE")) MainActivity.mediaCommand("pause");
        else if (action.endsWith("PLAY")) MainActivity.mediaCommand("play");
        else if (action.endsWith("TOGGLE")) MainActivity.mediaCommand("toggle");
        else if (action.endsWith("NEXT")) MainActivity.mediaCommand("next");
    }
}
