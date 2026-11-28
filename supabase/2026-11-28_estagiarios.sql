-- Perfil Estagiário/Auxiliar (pedido do Rafael, 28/11/2026):
-- "Eles vão poder criar uma conta normal e vão poder olhar tudo somente da
-- escola que eu autorizar eles. Então da H10 só pode ver coisas da H10, vão
-- poder ter acesso a scout, estatística, perfil do aluno, aba de escola (só
-- mostrando a escola que ele pertence) e poder ajustar o inventário."
--
-- Como funciona:
-- * O dono (treinador) cadastra o estagiário pelo E-MAIL da conta dele e
--   marca as escolas liberadas (tabela `estagiarios`).
-- * O estagiário só é reconhecido depois de CONFIRMAR o e-mail da conta
--   (senão alguém poderia criar uma conta com o e-mail de outra pessoa).
-- * As regras abaixo SÓ SOMAM leitura (SELECT) das linhas das escolas
--   liberadas; as regras antigas do dono continuam iguais.
-- * Escrita: inventário e scout (partidas/sets/lances) das escolas liberadas
--   (incluir/alterar; apagar
--   no app é marcar `deleted_at`, que é uma alteração).
-- * A escola só conta se for MESMO do dono que liberou (ninguém consegue
--   liberar escola de outra conta).

create table if not exists public.estagiarios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email <> ''),
  nome text,
  escolas uuid[] not null default '{}',
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, email)
);
alter table public.estagiarios enable row level security;

-- E-mail da conta logada, só se já foi confirmado.
create or replace function public.meu_email_confirmado()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

drop policy if exists estagiarios_owner on public.estagiarios;
create policy estagiarios_owner on public.estagiarios for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists estagiarios_self_read on public.estagiarios;
create policy estagiarios_self_read on public.estagiarios for select to authenticated
  using (ativo and email = (select public.meu_email_confirmado()));

-- Escolas liberadas pra conta logada (vazio pra quem não é estagiário).
create or replace function public.escolas_liberadas()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct es.id), '{}'::uuid[])
  from public.estagiarios s
  join public.escolas es on es.id = any (s.escolas) and es.owner_id = s.owner_id
  where s.ativo and s.email = public.meu_email_confirmado()
$$;

create or replace function public.partidas_liberadas()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.partidas p where p.escola_id = any (public.escolas_liberadas())
$$;

create or replace function public.sets_liberados()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select s.id from public.sets_partida s
  join public.partidas p on p.id = s.partida_id
  where p.escola_id = any (public.escolas_liberadas())
$$;

create or replace function public.rallies_liberados()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.id from public.rallies r
  join public.sets_partida s on s.id = r.set_id
  join public.partidas p on p.id = s.partida_id
  where p.escola_id = any (public.escolas_liberadas())
$$;

create or replace function public.atletas_liberadas()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct h.atleta_id from public.atleta_equipe_historico h
  where h.escola_id = any (public.escolas_liberadas())
$$;

create or replace function public.equipes_liberadas()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.equipes e where e.escola_id = any (public.escolas_liberadas())
$$;

-- Funções só pra quem está logado.
revoke all on function public.meu_email_confirmado(), public.escolas_liberadas(), public.partidas_liberadas(),
  public.sets_liberados(), public.rallies_liberados(), public.atletas_liberadas(), public.equipes_liberadas() from public, anon;
grant execute on function public.meu_email_confirmado(), public.escolas_liberadas(), public.partidas_liberadas(),
  public.sets_liberados(), public.rallies_liberados(), public.atletas_liberadas(), public.equipes_liberadas() to authenticated;

-- Leitura do estagiário (soma às regras do dono).
drop policy if exists estagiario_le on public.escolas;
create policy estagiario_le on public.escolas for select to authenticated
  using (id in (select unnest(public.escolas_liberadas())));
drop policy if exists estagiario_le on public.turmas;
create policy estagiario_le on public.turmas for select to authenticated
  using (escola_id in (select unnest(public.escolas_liberadas())));
drop policy if exists estagiario_le on public.equipes;
create policy estagiario_le on public.equipes for select to authenticated
  using (escola_id in (select unnest(public.escolas_liberadas())));
drop policy if exists estagiario_le on public.atleta_equipe_historico;
create policy estagiario_le on public.atleta_equipe_historico for select to authenticated
  using (escola_id in (select unnest(public.escolas_liberadas())));
drop policy if exists estagiario_le on public.atletas;
create policy estagiario_le on public.atletas for select to authenticated
  using (id in (select public.atletas_liberadas()));
drop policy if exists estagiario_le on public.avaliacoes;
create policy estagiario_le on public.avaliacoes for select to authenticated
  using (atleta_id in (select public.atletas_liberadas()));
drop policy if exists estagiario_le on public.partidas;
create policy estagiario_le on public.partidas for select to authenticated
  using (escola_id in (select unnest(public.escolas_liberadas())));
drop policy if exists estagiario_le on public.sets_partida;
create policy estagiario_le on public.sets_partida for select to authenticated
  using (partida_id in (select public.partidas_liberadas()));
drop policy if exists estagiario_le on public.substituicoes;
create policy estagiario_le on public.substituicoes for select to authenticated
  using (partida_id in (select public.partidas_liberadas()));
drop policy if exists estagiario_le on public.rallies;
create policy estagiario_le on public.rallies for select to authenticated
  using (set_id in (select public.sets_liberados()));
drop policy if exists estagiario_le on public.rally_eventos;
create policy estagiario_le on public.rally_eventos for select to authenticated
  using (rally_id in (select public.rallies_liberados()));
drop policy if exists estagiario_le on public.eventos_calendario;
create policy estagiario_le on public.eventos_calendario for select to authenticated
  using (equipe_id in (select public.equipes_liberadas()));
drop policy if exists estagiario_le on public.adversarios;
create policy estagiario_le on public.adversarios for select to authenticated
  using (id in (select p.adversario_id from public.partidas p where p.id in (select public.partidas_liberadas())));
drop policy if exists estagiario_le on public.campeonatos;
create policy estagiario_le on public.campeonatos for select to authenticated
  using (id in (select p.campeonato_id from public.partidas p where p.id in (select public.partidas_liberadas())));

-- Inventário: ler, incluir e alterar itens das escolas liberadas, sempre na
-- conta do dono da escola.
drop policy if exists estagiario_le on public.inventario_itens;
create policy estagiario_le on public.inventario_itens for select to authenticated
  using ((dados->>'escolaId') in (select unnest(public.escolas_liberadas())::text));
drop policy if exists estagiario_inclui on public.inventario_itens;
create policy estagiario_inclui on public.inventario_itens for insert to authenticated
  with check (
    (dados->>'escolaId') in (select unnest(public.escolas_liberadas())::text)
    and owner_id = (select es.owner_id from public.escolas es where es.id::text = dados->>'escolaId')
  );
drop policy if exists estagiario_altera on public.inventario_itens;
create policy estagiario_altera on public.inventario_itens for update to authenticated
  using ((dados->>'escolaId') in (select unnest(public.escolas_liberadas())::text))
  with check (
    (dados->>'escolaId') in (select unnest(public.escolas_liberadas())::text)
    and owner_id = (select es.owner_id from public.escolas es where es.id::text = dados->>'escolaId')
  );

-- ---------------------------------------------------------------------------
-- Scout ao vivo pelo estagiário (Rafael, 28/11/2026 14h25: "Ele pode fazer o
-- scout ao vivo sim"). Ele grava jogos/treinos das turmas das escolas
-- liberadas, sempre na conta do dono da escola.
-- ---------------------------------------------------------------------------

-- Contas de treinador que liberaram alguma escola pra quem está logado.
create or replace function public.donos_do_estagiario()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct s.owner_id from public.estagiarios s
  where s.ativo and s.email = public.meu_email_confirmado() and cardinality(s.escolas) > 0
$$;
create or replace function public.dono_da_escola(p_escola uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select es.owner_id from public.escolas es where es.id = p_escola
$$;
create or replace function public.partida_da_escola_liberada(p_partida uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.partidas p where p.id = p_partida and p.escola_id = any (public.escolas_liberadas()))
$$;
create or replace function public.dono_da_partida(p_partida uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.owner_id from public.partidas p where p.id = p_partida
$$;
create or replace function public.partida_do_set(p_set uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.partida_id from public.sets_partida s where s.id = p_set
$$;
create or replace function public.partida_do_rally(p_rally uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.partida_id from public.rallies r join public.sets_partida s on s.id = r.set_id where r.id = p_rally
$$;
revoke all on function public.donos_do_estagiario(), public.dono_da_escola(uuid), public.partida_da_escola_liberada(uuid),
  public.dono_da_partida(uuid), public.partida_do_set(uuid), public.partida_do_rally(uuid) from public, anon;
grant execute on function public.donos_do_estagiario(), public.dono_da_escola(uuid), public.partida_da_escola_liberada(uuid),
  public.dono_da_partida(uuid), public.partida_do_set(uuid), public.partida_do_rally(uuid) to authenticated;

-- O que o envio da partida precisa achar (ou criar) na conta do dono:
-- temporada do ano, equipe/categoria "espelho" da turma e o adversário
-- "Treino interno".
drop policy if exists estagiario_le on public.temporadas;
create policy estagiario_le on public.temporadas for select to authenticated using (owner_id in (select public.donos_do_estagiario()));
drop policy if exists estagiario_inclui on public.temporadas;
create policy estagiario_inclui on public.temporadas for insert to authenticated with check (owner_id in (select public.donos_do_estagiario()));
drop policy if exists estagiario_le_todos on public.adversarios;
create policy estagiario_le_todos on public.adversarios for select to authenticated using (owner_id in (select public.donos_do_estagiario()));
drop policy if exists estagiario_inclui on public.adversarios;
create policy estagiario_inclui on public.adversarios for insert to authenticated with check (owner_id in (select public.donos_do_estagiario()));
drop policy if exists estagiario_inclui on public.equipes;
create policy estagiario_inclui on public.equipes for insert to authenticated
  with check (escola_id in (select unnest(public.escolas_liberadas())) and owner_id = public.dono_da_escola(escola_id));
drop policy if exists estagiario_le on public.categorias;
create policy estagiario_le on public.categorias for select to authenticated using (equipe_id in (select public.equipes_liberadas()));
drop policy if exists estagiario_inclui on public.categorias;
create policy estagiario_inclui on public.categorias for insert to authenticated
  with check (equipe_id in (select public.equipes_liberadas()) and owner_id in (select public.donos_do_estagiario()));

-- Partida e scout.
drop policy if exists estagiario_inclui on public.partidas;
create policy estagiario_inclui on public.partidas for insert to authenticated
  with check (escola_id in (select unnest(public.escolas_liberadas())) and owner_id = public.dono_da_escola(escola_id));
drop policy if exists estagiario_altera on public.partidas;
create policy estagiario_altera on public.partidas for update to authenticated
  using (escola_id in (select unnest(public.escolas_liberadas())))
  with check (escola_id in (select unnest(public.escolas_liberadas())) and owner_id = public.dono_da_escola(escola_id));

drop policy if exists estagiario_inclui on public.sets_partida;
create policy estagiario_inclui on public.sets_partida for insert to authenticated
  with check (public.partida_da_escola_liberada(partida_id) and owner_id = public.dono_da_partida(partida_id));
drop policy if exists estagiario_altera on public.sets_partida;
create policy estagiario_altera on public.sets_partida for update to authenticated
  using (partida_id in (select public.partidas_liberadas()))
  with check (public.partida_da_escola_liberada(partida_id) and owner_id = public.dono_da_partida(partida_id));

drop policy if exists estagiario_inclui on public.substituicoes;
create policy estagiario_inclui on public.substituicoes for insert to authenticated
  with check (public.partida_da_escola_liberada(partida_id) and owner_id = public.dono_da_partida(partida_id));
drop policy if exists estagiario_altera on public.substituicoes;
create policy estagiario_altera on public.substituicoes for update to authenticated
  using (partida_id in (select public.partidas_liberadas()))
  with check (public.partida_da_escola_liberada(partida_id) and owner_id = public.dono_da_partida(partida_id));

drop policy if exists estagiario_inclui on public.rallies;
create policy estagiario_inclui on public.rallies for insert to authenticated
  with check (public.partida_da_escola_liberada(public.partida_do_set(set_id)) and owner_id = public.dono_da_partida(public.partida_do_set(set_id)));
drop policy if exists estagiario_altera on public.rallies;
create policy estagiario_altera on public.rallies for update to authenticated
  using (set_id in (select public.sets_liberados()))
  with check (public.partida_da_escola_liberada(public.partida_do_set(set_id)) and owner_id = public.dono_da_partida(public.partida_do_set(set_id)));

drop policy if exists estagiario_inclui on public.rally_eventos;
create policy estagiario_inclui on public.rally_eventos for insert to authenticated
  with check (public.partida_da_escola_liberada(public.partida_do_rally(rally_id)) and owner_id = public.dono_da_partida(public.partida_do_rally(rally_id)));
drop policy if exists estagiario_altera on public.rally_eventos;
create policy estagiario_altera on public.rally_eventos for update to authenticated
  using (rally_id in (select public.rallies_liberados()))
  with check (public.partida_da_escola_liberada(public.partida_do_rally(rally_id)) and owner_id = public.dono_da_partida(public.partida_do_rally(rally_id)));

-- Jogo agendado: ao começar o scout, o jogo sai da lista de agendados
-- (marcado como apagado) — o estagiário precisa poder fazer isso.
drop policy if exists estagiario_inclui on public.eventos_calendario;
create policy estagiario_inclui on public.eventos_calendario for insert to authenticated
  with check (equipe_id in (select public.equipes_liberadas()) and owner_id in (select public.donos_do_estagiario()));
drop policy if exists estagiario_altera on public.eventos_calendario;
create policy estagiario_altera on public.eventos_calendario for update to authenticated
  using (equipe_id in (select public.equipes_liberadas()))
  with check (equipe_id in (select public.equipes_liberadas()) and owner_id in (select public.donos_do_estagiario()));
