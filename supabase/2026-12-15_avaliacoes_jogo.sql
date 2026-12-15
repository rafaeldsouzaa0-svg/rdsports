-- Avaliação do jogo (pedido 15/12/2026): nota de 1 a 5 por critério, pro
-- time e pra cada atleta. Mesmo esquema de `inventario_itens` /
-- `chamadas_treino` (registro inteiro em `dados`). id = id da partida.
-- Precisa existir ANTES de publicar o app (a sincronização lê a tabela).
create table if not exists public.avaliacoes_jogo (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  dados jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists avaliacoes_jogo_owner_idx on public.avaliacoes_jogo (owner_id);

alter table public.avaliacoes_jogo enable row level security;

drop policy if exists avaliacoes_jogo_owner on public.avaliacoes_jogo;
create policy avaliacoes_jogo_owner on public.avaliacoes_jogo
  for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop trigger if exists trg_marcar_updated_at on public.avaliacoes_jogo;
create trigger trg_marcar_updated_at
  before insert or update on public.avaliacoes_jogo
  for each row execute function marcar_updated_at_se_mudou();
