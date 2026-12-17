# CenaMoz Music, aplicativo Android nativo (WebView)

O aplicativo é um APK nativo com WebView em ecrã cheio que carrega o site
https://cenamoz-music.vercel.app, com código Android próprio:

- **Botão voltar**: navega dentro do app; na página inicial, pede confirmação
  (pressione duas vezes para sair).
- **Mini-player no ecrã bloqueado**: MediaSession + notificação de mídia com
  anterior/pausa/próxima e capa da faixa (pontes JS: `CenaMozNative.onPlayback`
  envia o estado do player; `window.__cmNativeCommand` recebe comandos).
- **Notificações de música nova**: `NewMusicWorker` (WorkManager, cada 15 min)
  consulta o Supabase e avisa quando entram faixas, mesmo com o app fechado.
  Requer a permissão de notificações (pedida na primeira abertura no Android 13+).
- **Retomada de sessão**: `launchMode=singleTask` — reabrir o ícone continua de
  onde parou, sem recomeçar a música.
- Pacote: `com.cenamoz.music` · Versão: `android/app/build.gradle`.

## Como publicar uma atualização

1. Faça as alterações no site ou no projeto android.
2. Atualize `public/updates/versions.json` com a nova versão e as notas
   (novidades, melhorias, segurança, correções). O popup de atualização dentro
   do aplicativo mostra estas notas aos ouvintes.
3. Atualize `versionName` e `versionCode` em `android/app/build.gradle`.
4. Faça commit no main e crie uma tag: `git tag v1.2.0 && git push origin main --tags`.
5. O GitHub Actions compila o APK assinado e publica na aba Releases:
   https://github.com/filomeno1989/cenamoz-music/releases/latest/download/CenaMoz-Music.apk

## Assinatura

A keystore de assinatura vive nos segredos do GitHub (CM_KEYSTORE,
CM_KEYSTORE_PASSWORD, CM_KEY_ALIAS, CM_KEY_PASSWORD) e nunca é commitada.
Guarde uma cópia local da keystore: sem ela, não é possível publicar
atualizações sobre a versão já instalada.
