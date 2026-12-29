# Regras R8/ProGuard do CenaMoz Music
# Ponte JavaScript: os métodos @JavascriptInterface são chamados por reflexão a
# partir do JS e não podem ser renomeados nem removidos.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
# Recebedor dos botões da notificação (referenciado pelo manifesto).
-keep class com.cenamoz.music.MediaActionReceiver { *; }
# Serviço em primeiro plano (referenciado pelo manifesto e via ContextCompat).
-keep class com.cenamoz.music.MediaPlaybackService { *; }
# Worker de música nova: o WorkManager instancia por reflexão com o nome da
# classe; sem esta regra o R8 pode renomear e as notificações param de chegar.
-keep class com.cenamoz.music.NewMusicWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
