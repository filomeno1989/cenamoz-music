package com.cenamoz.music;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recebe os toques nos botões da notificação de mídia e encaminha ao
 * MediaPlaybackService, que entrega o comando ao player no WebView
 * (a Activity continua viva enquanto o serviço em primeiro plano existir).
 */
public class MediaActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        if (action.endsWith("PREV")) MediaPlaybackService.sendCommand(context, "prev");
        else if (action.endsWith("PAUSE")) MediaPlaybackService.sendCommand(context, "pause");
        else if (action.endsWith("PLAY")) MediaPlaybackService.sendCommand(context, "play");
        else if (action.endsWith("TOGGLE")) MediaPlaybackService.sendCommand(context, "toggle");
        else if (action.endsWith("NEXT")) MediaPlaybackService.sendCommand(context, "next");
    }
}
