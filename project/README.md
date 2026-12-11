# CenaMoz Music · O som é nosso

Plataforma de streaming para descobrir e ouvir música original da cena moçambicana: catálogo público, reprodutor com fila, favoritos, playlists locais e letra sincronizada no ecrã "A Tocar Agora".

## Stack

- **Next.js 16** (App Router) + React 19 + TypeScript
- **Tailwind CSS 4** com tema próprio (dark/light)
- **Supabase**: catálogo público (tabela `tracks` com RLS) e RPC `increment_plays`
- **Cloudflare R2**: armazenamento dos áudios e capas (enviados diretamente no painel do R2)
- **pnpm** como gestor de pacotes

## Estrutura

```
app/
  layout.tsx         # Shell raiz, metadados e fonte
  page.tsx           # Página raiz (os ecrãs são renderizados pelo AppShell)
  globals.css        # Tema completo da aplicação
components/
  app-shell.tsx      # Sidebar, topbar, navegação móvel e mini-player fixo
  screens.tsx        # Ecrãs: Início (carrosséis), Buscar, Biblioteca
  now-playing.tsx    # Página "A Tocar Agora": faixa, controlos, letra e fila
  lyrics-view.tsx    # Letra em dois modos: LRC sincronizado e texto simples
  catalog.tsx        # Estado do catálogo partilhado entre ecrãs
  playlists.tsx      # Playlists locais (localStorage)
  player-provider.tsx # Estado global do player (fila, shuffle, repeat, favoritos)
lib/
  supabase.ts        # Cliente Supabase para o navegador
  tracks.ts          # Tipos, formatadores e normalização de géneros
  lrc.ts             # Parser de LRC e etiquetas de secção
supabase-schema.sql  # RLS + função increment_plays (correr no SQL Editor)
```

## Ecrãs do app

- **Início**: destaque da cena, "A dar que falar", "Chegadas novas" e carrosséis por género.
- **Buscar**: pesquisa instantânea por título, criador ou género (ignora acentos e maiúsculas) e mosaicos por género.
- **Biblioteca**: músicas favoritas e playlists guardadas no navegador.
- **A Tocar Agora** (`/now-playing`): faixa em destaque, controlos completos, letra em ecrã grande e fila de reprodução.

## Letra sincronizada (LRC)

A coluna `lyrics` (ou `suno_prompt`) aceita dois formatos, detetados automaticamente:

- **LRC sincronizado** (`[mm:ss]` / `[mm:ss.xx]`): linha ativa destacada, auto-scroll centrado e clique numa linha para saltar para esse segundo.
- **Texto simples**: etiquetas INTRO, VERSO, PRÉ-CORO, CORO, PONTE, OUTRO ficam estilizadas, as quebras são preservadas e a letra rola proporcionalmente ao progresso (toque na letra pausa ou retoma a rolagem).

Pode gerar o LRC num serviço gratuito à sua escolha e colar o resultado na coluna `lyrics` da faixa no Supabase.

## Como correr localmente

1. Instalar dependências:

   ```bash
   pnpm install
   ```

2. Criar `.env.local` na raiz (copiar de `.env.example` e preencher):

   | Variável | Onde obter |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |

3. Aplicar o esquema no Supabase: Dashboard → SQL Editor → colar o conteúdo de `supabase-schema.sql` → Run.

4. Iniciar:

   ```bash
   pnpm dev
   ```

   Abra `http://localhost:3000`.

## Catálogo e armazenamento

- Os áudios e capas vivem no **Cloudflare R2** (bucket `fa-streaming-audio`) e são enviados diretamente no painel do R2 (sem limite de 4,5 MB de uploads serverless).
- Cada faixa é registada manualmente na tabela `tracks` do Supabase com as colunas: `id`, `title`, `artist`, `genre`, `duration`, `audio_url`, `cover_url`, `lyrics`, `suno_prompt`, `plays`, `created_at`.
- As URLs públicas do R2 (`r2.dev`) ficam guardadas em `audio_url` / `cover_url`.

## Deploy na Vercel

O projeto é um app Next.js padrão e sobe na Vercel sem configurações extra:

1. Acesse [vercel.com/new](https://vercel.com/new) e entre com a sua conta GitHub.
2. Importe o repositório `cenamoz-music`.
3. Adicione as variáveis de ambiente na secção *Environment Variables* (ver tabela acima).
4. Clique em **Deploy**. A partir daí, cada push na `main` publica automaticamente (os pushes noutras branches geram previews).

## Segurança

- `.env.local` nunca é commitado (`.gitignore` exclui `.env*`, com exceção de `.env.example`).
- Leitura do catálogo é pública; escrita exige sessão autenticada (RLS no Supabase).
- Favoritos, playlists e volume ficam no `localStorage` do navegador.

## Notas

- O contador de reproduções usa a RPC `increment_plays` (segura para visitantes anônimos).
- A busca ignora acentos e maiúsculas e os **géneros são agrupados de forma canónica**: variações como "rep", "rap", "REP" aparecem como Rap; "hiphop", "Hip Hop", "Hip-Hop" como Hip Hop; "reb", "EeB", "E&B", "enb" como R&B.
