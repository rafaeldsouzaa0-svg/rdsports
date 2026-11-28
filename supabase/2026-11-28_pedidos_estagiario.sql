-- Pedidos de acesso de estagiário (pedido do Rafael, 28/11/2026 14h36):
-- "depois dele confirmar o e-mail esperar para eu poder aceitar ele como
-- estagiário". Conta nova (sem escolas e sem liberação) entra no app, vê
-- "Aguardando" e o app grava um pedido aqui. O treinador vê os pedidos em
-- Configurações → Estagiários e aceita (escolhendo a escola — vira uma linha
-- em `estagiarios`) ou recusa.
create table if not exists public.pedidos_estagiario (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email text not null,
  nome text,
  status text not null default 'PENDENTE' check (status in ('PENDENTE', 'RECUSADO')),
  created_at timestamptz not null default now()
);
alter table public.pedidos_estagiario enable row level security;

-- Treinador = conta com alguma escola própria (no app, só o Rafael).
create or replace function public.sou_treinador()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.escolas e where e.owner_id = auth.uid() and e.deleted_at is null)
$$;
revoke all on function public.sou_treinador() from public, anon;
grant execute on function public.sou_treinador() to authenticated;

-- A própria conta: vê o seu pedido e cria o seu (só com o e-mail confirmado).
drop policy if exists pedido_proprio_le on public.pedidos_estagiario;
create policy pedido_proprio_le on public.pedidos_estagiario for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists pedido_proprio_cria on public.pedidos_estagiario;
create policy pedido_proprio_cria on public.pedidos_estagiario for insert to authenticated
  with check (user_id = (select auth.uid()) and email = (select public.meu_email_confirmado()) and status = 'PENDENTE');

-- O treinador: vê, recusa (muda o status) e apaga (ao aceitar).
drop policy if exists pedido_treinador_le on public.pedidos_estagiario;
create policy pedido_treinador_le on public.pedidos_estagiario for select to authenticated
  using ((select public.sou_treinador()));
drop policy if exists pedido_treinador_altera on public.pedidos_estagiario;
create policy pedido_treinador_altera on public.pedidos_estagiario for update to authenticated
  using ((select public.sou_treinador())) with check ((select public.sou_treinador()));
drop policy if exists pedido_treinador_apaga on public.pedidos_estagiario;
create policy pedido_treinador_apaga on public.pedidos_estagiario for delete to authenticated
  using ((select public.sou_treinador()));
