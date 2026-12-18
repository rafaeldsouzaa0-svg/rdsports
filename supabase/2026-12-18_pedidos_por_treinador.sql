-- APLICADO em 18/12/2026 (migração pedidos_estagiario_por_treinador),
-- autorizado pelo Rafael.
-- Vários treinadores usando o mesmo banco. Antes, todo treinador
-- (sou_treinador()) via, aceitava, recusava e apagava os pedidos de
-- estagiário de TODO MUNDO. Agora o estagiário diz o e-mail do treinador
-- dele, e só esse treinador (e-mail confirmado) vê e mexe no pedido.

alter table public.pedidos_estagiario add column if not exists treinador_email text;

drop policy if exists pedido_treinador_le on public.pedidos_estagiario;
drop policy if exists pedido_treinador_altera on public.pedidos_estagiario;
drop policy if exists pedido_treinador_apaga on public.pedidos_estagiario;
drop policy if exists pedido_proprio_cria on public.pedidos_estagiario;

create policy pedido_treinador_le on public.pedidos_estagiario for select
  using (treinador_email = (select public.meu_email_confirmado()));
create policy pedido_treinador_altera on public.pedidos_estagiario for update
  using (treinador_email = (select public.meu_email_confirmado()))
  with check (treinador_email = (select public.meu_email_confirmado()));
create policy pedido_treinador_apaga on public.pedidos_estagiario for delete
  using (treinador_email = (select public.meu_email_confirmado()));

create policy pedido_proprio_cria on public.pedidos_estagiario for insert
  with check (
    user_id = (select auth.uid())
    and email = (select public.meu_email_confirmado())
    and status = 'PENDENTE'
    and treinador_email is not null
    and treinador_email = lower(btrim(treinador_email))
    and treinador_email <> email
  );
create policy pedido_proprio_apaga on public.pedidos_estagiario for delete
  using (user_id = (select auth.uid()));
