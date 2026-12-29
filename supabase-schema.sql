-- ============================================================================
-- CenaMoz Music · configuração do Supabase
--
-- Como usar: Supabase Dashboard → SQL Editor → New query → colar tudo → Run.
-- O que este script faz:
--   1. Protege a tabela public.tracks com RLS:
--      - leitura pública (catálogo visível para todos);
--      - inserção/edição/exclusão apenas para utilizadores autenticados.
--   2. Cria a função increment_plays(track_id) para contar reproduções de
--      forma segura mesmo para visitantes anônimos.
--   3. (Opcional, comentado) Tabela favorites para sincronizar favoritos
--      por conta. Ative quando quiser favoritos entre dispositivos.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Colunas opcionais de letra (para o ecrã "A Tocar Agora")
--    lyrics: letra da faixa; suno_prompt: letra/prompt gerado no Suno.
--    O ecrã mostra lyrics e, se vazia, suno_prompt. Seguras para rodar
--    várias vezes (IF NOT EXISTS).
-- ----------------------------------------------------------------------------
alter table public.tracks add column if not exists lyrics text;
alter table public.tracks add column if not exists suno_prompt text;

-- ----------------------------------------------------------------------------
-- 1. Segurança da tabela tracks (leitura pública, escrita autenticada)
-- ----------------------------------------------------------------------------
alter table public.tracks enable row level security;

drop policy if exists "catalogo_publico_leitura" on public.tracks;
create policy "catalogo_publico_leitura"
  on public.tracks for select
  to anon, authenticated
  using (true);

drop policy if exists "gestor_insere_faixas" on public.tracks;
create policy "gestor_insere_faixas"
  on public.tracks for insert
  to authenticated
  with check (true);

drop policy if exists "gestor_edita_faixas" on public.tracks;
create policy "gestor_edita_faixas"
  on public.tracks for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "gestor_remove_faixas" on public.tracks;
create policy "gestor_remove_faixas"
  on public.tracks for delete
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- 2. Contador de reproduções (RPC segura para anon e authenticated)
--    O cast para text evita depender do tipo exato da coluna id.
-- ----------------------------------------------------------------------------
create or replace function public.increment_plays(track_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.tracks
  set plays = coalesce(plays, 0) + 1
  where id::text = track_id::text;
end;
$$;

grant execute on function public.increment_plays(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. (OPCIONAL: favoritos sincronizados por conta)
--    Descomente o bloco abaixo quando quiser favoritos entre dispositivos.
-- ----------------------------------------------------------------------------
-- create table if not exists public.favorites (
--   user_id uuid not null references auth.users (id) on delete cascade,
--   track_id uuid not null references public.tracks (id) on delete cascade,
--   created_at timestamptz not null default now(),
--   primary key (user_id, track_id)
-- );
--
-- alter table public.favorites enable row level security;
--
-- drop policy if exists "favoritos_do_proprio_utilizador" on public.favorites;
-- create policy "favoritos_do_proprio_utilizador"
--   on public.favorites for all
--   to authenticated
--   using (auth.uid() = user_id)
--   with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. Pedidos de músicas (a cena pede, o gestor adiciona)
--    - Leitura pública: a lista de pedidos aparece no app (Busca → "Pedir uma música").
--    - Qualquer visitante pode pedir (limites de tamanho validados no INSERT).
--    - Estado: pendente → adicionada | recusada. Gestão apenas autenticada.
-- ----------------------------------------------------------------------------
create table if not exists public.music_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text,
  link text,
  requested_by text,
  status text not null default 'pendente',
  created_at timestamptz not null default now(),
  constraint music_requests_status check (status in ('pendente', 'adicionada', 'recusada'))
);

alter table public.music_requests enable row level security;

drop policy if exists "pedidos_leitura_publica" on public.music_requests;
create policy "pedidos_leitura_publica"
  on public.music_requests for select
  to anon, authenticated
  using (true);

drop policy if exists "pedidos_qualquer_visita" on public.music_requests;
create policy "pedidos_qualquer_visita"
  on public.music_requests for insert
  to anon, authenticated
  with check (
    char_length(title) between 1 and 120
    and coalesce(char_length(artist), 0) <= 120
    and coalesce(char_length(link), 0) <= 300
    and coalesce(char_length(requested_by), 0) <= 60
  );

drop policy if exists "pedidos_gestao_estado" on public.music_requests;
create policy "pedidos_gestao_estado"
  on public.music_requests for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "pedidos_remocao" on public.music_requests;
create policy "pedidos_remocao"
  on public.music_requests for delete
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- Notas finais
-- ----------------------------------------------------------------------------
-- • Utilizadores: criados e geridos diretamente no Supabase (Auth → Users).
-- • Áudios e capas ficam no Cloudflare R2 (bucket fa-streaming-audio) e as
--   URLs públicas são guardadas em tracks.audio_url / tracks.cover_url.
