# Regras R8/ProGuard do CenaMoz Music
# Ponte JavaScript: os métodos @JavascriptInterface são chamados por reflexão a
# partir do JS e não podem ser renomeados nem removidos.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
# Recebedor dos botões da notificação (referenciado pelo manifesto).
-keep class com.cenamoz.music.MediaActionReceiver { *; }
