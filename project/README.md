# CenaMoz Music — O som é nosso

Plataforma de streaming para descobrir e ouvir música original da cena moçambicana: catálogo público, reprodutor com fila, favoritos, e uma área administrativa para publicar faixas e capas.

## Stack

- **Next.js 16** (App Router) + React 19 + TypeScript
- **Tailwind CSS 4** com tema próprio (dark/light)
- **Supabase** — autenticação (e-mail/senha) e catálogo (tabela `tracks` com RLS)
- **Cloudflare R2** — armazenamento de áudios (até 80 MB) e capas (até 10 MB)
- **pnpm** como gestor de pacotes

## Estrutura

```
app/
  layout.tsx         # Shell raiz, metadados e fonte
  page.tsx           # Página inicial (descoberta)
  globals.css        # Tema completo da aplicação
  admin/page.tsx     # Área administrativa (login + publicar + catálogo)
  api/upload/route.ts # POST/DELETE — envia/remove ficheiros no R2
components/
  app-shell.tsx      # Sidebar, topbar, navegação móvel e player fixo
  discovery.tsx      # Catálogo, filtros, busca, favoritos
  player-provider.tsx # Estado global do player (fila, shuffle, repeat, favoritos)
  ui/button.tsx      # Botão base (shadcn/Base UI)
lib/
  supabase.ts        # Clientes Supabase (browser + verificação de JWT)
  r2.ts              # Cliente S3/R2, validação e URLs públicas
  tracks.ts          # Tipos e formatadores do catálogo
supabase-schema.sql  # RLS + função increment_plays (correr no SQL Editor)
```

## Como correr localmente

1. Instalar dependências:

   ```bash
   pnpm install
   ```

2. Criar `.env.local` na raiz (copiar de `.env.example` e preencher):

   ```bash
   cp .env.example .env.local
   ```

   | Variável | Onde obter |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Cloudflare → R2 → Manage API Tokens |
   | `NEXT_PUBLIC_R2_PUBLIC_URL` | Cloudflare → R2 → bucket → Public access (URL r2.dev) |

3. Aplicar o esquema no Supabase: Dashboard → SQL Editor → colar o conteúdo de `supabase-schema.sql` → Run.

4. Iniciar:

   ```bash
   pnpm dev
   ```

   Abra `http://localhost:3000` (biblioteca) e `/admin` (gestão).

## Segurança

- `.env.local` nunca é commitado (`.gitignore` exclui `.env*`, com exceção de `.env.example`).
- As chaves `R2_*` são usadas apenas no servidor (`lib/r2.ts`); só `NEXT_PUBLIC_*` chegam ao browser.
- A rota `/api/upload` exige um JWT válido do Supabase antes de tocar no R2.
- Leitura do catálogo é pública; escrita exige sessão autenticada (RLS no Supabase).

## Notas

- A imagem do banner (`cenamoz-hero.png`) é servida a partir do R2 (`brand/cenamoz-hero.png`) para manter o repositório leve e o carregamento via CDN.
- O contador de reproduções usa a RPC `increment_plays` (segura para visitantes anônimos).
- Favoritos e volume ficam no `localStorage` do navegador.
