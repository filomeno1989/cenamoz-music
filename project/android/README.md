# CenaMoz Music, aplicativo Android (TWA)

O aplicativo Android é uma Trusted Web Activity: abre o site
https://cenamoz-music.vercel.app em ecrã cheio, sem barra de endereço,
com o ícone e o nome do CenaMoz na tela inicial do telefone.

- Pacote: com.cenamoz.music
- Versão: definida em app/build.gradle (versionName + versionCode)

## Como publicar uma atualização

1. Faça as alterações no site ou no projeto android.
2. Atualize `project/public/updates/versions.json` com a nova versão e as notas
   (novidades, melhorias, segurança, correções). O popup de atualização dentro
   do aplicativo mostra estas notas aos ouvintes.
3. Atualize `versionName` e `versionCode` em `project/android/app/build.gradle`.
4. Faça commit no main e crie uma tag: `git tag v1.1.0 && git push origin main --tags`.
5. O GitHub Actions compila o APK assinado e publica na aba Releases.
   O ficheiro fica sempre acessível em:
   https://github.com/filomeno1989/cenamoz-music/releases/latest/download/CenaMoz-Music.apk

## Assinatura

A keystore de assinatura vive nos segredos do GitHub (CM_KEYSTORE, 
CM_KEYSTORE_PASSWORD, CM_KEY_ALIAS, CM_KEY_PASSWORD) e nunca é commitada.
Guarde uma cópia local da keystore: sem ela, não é possível publicar
atualizações sobre a versão já instalada.
