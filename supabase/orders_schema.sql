-- ============================================================================
-- AST'LABRASA DO GRILL — GESTÃO DE MESAS, PEDIDOS E CHAMADOS EM TEMPO REAL
-- Execute este script no SQL Editor do Supabase (após o supabase/schema.sql).
-- Seguro para reexecutar (idempotente).
-- ============================================================================

-- 1. Tabela de Mesas (vinculadas aos QR Codes individuais)
create table if not exists public.mesas (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  numero integer not null unique check (numero > 0),
  nome text not null,
  capacidade integer not null default 4 check (capacidade > 0),
  ativa boolean not null default true
);

create index if not exists idx_mesas_numero on public.mesas (numero);
create index if not exists idx_mesas_ativa on public.mesas (ativa);

-- 2. Tabela de Pedidos
create table if not exists public.pedidos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  mesa_id bigint references public.mesas (id) on delete set null,
  mesa_numero integer not null check (mesa_numero > 0),
  mesa_nome text not null,
  client_token text not null,
  cliente_nome text,
  observacoes text,
  status text not null default 'pendente'
    check (status in ('pendente', 'confirmado', 'em_preparacao', 'pronto', 'entregue', 'cancelado')),
  cancelado_por text
    check (cancelado_por in ('cliente', 'admin') or cancelado_por is null),
  motivo_cancelamento text,
  conta_fechada boolean not null default false,
  itens jsonb not null default '[]'::jsonb,
  total numeric(12, 2) not null default 0 check (total >= 0)
);

create index if not exists idx_pedidos_status_created on public.pedidos (status, created_at desc);
create index if not exists idx_pedidos_mesa_aberta on public.pedidos (mesa_numero, conta_fechada);
create index if not exists idx_pedidos_client_token on public.pedidos (mesa_numero, client_token, conta_fechada);

-- Trigger para atualizar updated_at automaticamente
create or replace function public.set_pedidos_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_pedidos_updated_at on public.pedidos;
create trigger trg_pedidos_updated_at
  before update on public.pedidos
  for each row
  execute function public.set_pedidos_updated_at();

-- 3. Tabela de Chamados de Mesa (Chamar Empregado / Pedir a Conta)
create table if not exists public.chamados_mesa (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  mesa_id bigint references public.mesas (id) on delete set null,
  mesa_numero integer not null check (mesa_numero > 0),
  mesa_nome text not null,
  client_token text not null,
  tipo text not null check (tipo in ('garcom', 'conta')),
  observacao text,
  status text not null default 'pendente'
    check (status in ('pendente', 'atendido', 'cancelado')),
  atendido_em timestamptz
);

create index if not exists idx_chamados_status_created on public.chamados_mesa (status, created_at desc);
create index if not exists idx_chamados_client on public.chamados_mesa (mesa_numero, client_token, created_at desc);

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) + PERMISSÕES EXPLÍCITAS (GRANT)
-- ============================================================================

grant usage on schema public to anon, authenticated;
grant select on table public.mesas to anon, authenticated;
grant insert, update, delete on table public.mesas to authenticated;
grant select, insert, update, delete on table public.pedidos to authenticated;
grant select, insert, update, delete on table public.chamados_mesa to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4.1 Mesas: leitura pública (para validar QR Code), gestão apenas autenticados
alter table public.mesas enable row level security;

drop policy if exists "Leitura pública das mesas" on public.mesas;
drop policy if exists "Gestão de mesas restrita a autenticados" on public.mesas;
drop policy if exists "Inserção de mesas restrita a autenticados" on public.mesas;
drop policy if exists "Atualização de mesas restrita a autenticados" on public.mesas;
drop policy if exists "Exclusão de mesas restrita a autenticados" on public.mesas;

create policy "Leitura pública das mesas"
  on public.mesas
  for select
  to anon, authenticated
  using (true);

create policy "Inserção de mesas restrita a autenticados"
  on public.mesas
  for insert
  to authenticated
  with check (true);

create policy "Atualização de mesas restrita a autenticados"
  on public.mesas
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Exclusão de mesas restrita a autenticados"
  on public.mesas
  for delete
  to authenticated
  using (true);

-- 4.2 Pedidos: acesso direto exclusivo para administradores autenticados.
-- Clientes anónimos interagem exclusivamente via funções RPC seguras abaixo.
alter table public.pedidos enable row level security;

drop policy if exists "Admin lê todos os pedidos" on public.pedidos;
drop policy if exists "Admin cria pedidos" on public.pedidos;
drop policy if exists "Admin atualiza pedidos" on public.pedidos;
drop policy if exists "Admin exclui pedidos" on public.pedidos;

create policy "Admin lê todos os pedidos"
  on public.pedidos
  for select
  to authenticated
  using (true);

create policy "Admin cria pedidos"
  on public.pedidos
  for insert
  to authenticated
  with check (true);

create policy "Admin atualiza pedidos"
  on public.pedidos
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Admin exclui pedidos"
  on public.pedidos
  for delete
  to authenticated
  using (true);

-- 4.3 Chamados de Mesa: acesso direto exclusivo para administradores autenticados.
alter table public.chamados_mesa enable row level security;

drop policy if exists "Admin lê chamados" on public.chamados_mesa;
drop policy if exists "Admin atualiza chamados" on public.chamados_mesa;
drop policy if exists "Admin exclui chamados" on public.chamados_mesa;

create policy "Admin lê chamados"
  on public.chamados_mesa
  for select
  to authenticated
  using (true);

create policy "Admin atualiza chamados"
  on public.chamados_mesa
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Admin exclui chamados"
  on public.chamados_mesa
  for delete
  to authenticated
  using (true);

-- ============================================================================
-- 5. FUNÇÕES RPC SEGURAS (Validação de preços no servidor + proteção por token)
-- ============================================================================

-- 5.1 Criar pedido a partir de uma mesa (calcula preços direto de menu_items)
create or replace function public.criar_pedido(
  p_mesa_numero integer,
  p_client_token text,
  p_itens jsonb,
  p_cliente_nome text default null,
  p_observacoes text default null
)
returns public.pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mesa public.mesas%rowtype;
  v_entry jsonb;
  v_menu_item_id bigint;
  v_menu_item public.menu_items%rowtype;
  v_qty integer;
  v_obs text;
  v_subtotal numeric(12, 2);
  v_total numeric(12, 2) := 0;
  v_itens_validados jsonb := '[]'::jsonb;
  v_pedido public.pedidos%rowtype;
begin
  if p_client_token is null or length(trim(p_client_token)) < 8 then
    raise exception 'Sessão da mesa inválida. Recarregue a página e tente novamente.';
  end if;

  select * into v_mesa
  from public.mesas
  where numero = p_mesa_numero and ativa = true;

  if not found then
    raise exception 'Mesa % não encontrada ou inativa para pedidos.', p_mesa_numero;
  end if;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Adicione pelo menos um item ao pedido.';
  end if;

  if jsonb_array_length(p_itens) > 50 then
    raise exception 'Limite máximo de 50 itens diferentes por pedido.';
  end if;

  for v_entry in select * from jsonb_array_elements(p_itens)
  loop
    v_qty := coalesce((v_entry ->> 'quantidade')::integer, 0);
    if v_qty < 1 or v_qty > 99 then
      raise exception 'Quantidade inválida para um dos itens do pedido.';
    end if;

    if (v_entry ->> 'menu_item_id') is null or (v_entry ->> 'menu_item_id') !~ '^[0-9]+$' then
      raise exception 'Identificador de item inválido no pedido.';
    end if;
    v_menu_item_id := (v_entry ->> 'menu_item_id')::bigint;

    select * into v_menu_item
    from public.menu_items
    where id = v_menu_item_id;

    if not found then
      raise exception 'Um dos itens selecionados já não existe no cardápio.';
    end if;

    if not v_menu_item.disponivel then
      raise exception 'O item "%" encontra-se esgotado neste momento.', v_menu_item.nome;
    end if;

    if v_menu_item.preco <= 0 then
      raise exception 'O item "%" ainda não possui preço definido.', v_menu_item.nome;
    end if;

    v_obs := nullif(left(trim(coalesce(v_entry ->> 'observacao', '')), 200), '');
    v_subtotal := round(v_menu_item.preco * v_qty, 2);
    v_total := v_total + v_subtotal;

    v_itens_validados := v_itens_validados || jsonb_build_array(
      jsonb_build_object(
        'menu_item_id', v_menu_item.id,
        'nome', v_menu_item.nome,
        'preco_unitario', v_menu_item.preco,
        'quantidade', v_qty,
        'subtotal', v_subtotal,
        'observacao', v_obs
      )
    );
  end loop;

  insert into public.pedidos (
    mesa_id,
    mesa_numero,
    mesa_nome,
    client_token,
    cliente_nome,
    observacoes,
    status,
    itens,
    total
  ) values (
    v_mesa.id,
    v_mesa.numero,
    v_mesa.nome,
    trim(p_client_token),
    nullif(left(trim(coalesce(p_cliente_nome, '')), 80), ''),
    nullif(left(trim(coalesce(p_observacoes, '')), 400), ''),
    'pendente',
    v_itens_validados,
    v_total
  )
  returning * into v_pedido;

  return v_pedido;
end;
$$;

-- 5.2 Listar os pedidos da sessão atual do cliente na mesa (janela de 12h para evitar misturar contas de ontem)
create or replace function public.listar_meus_pedidos(
  p_mesa_numero integer,
  p_client_token text
)
returns setof public.pedidos
language sql
security definer
set search_path = public
as $$
  select *
  from public.pedidos
  where mesa_numero = p_mesa_numero
    and client_token = trim(p_client_token)
    and conta_fechada = false
    and created_at >= now() - interval '12 hours'
  order by created_at desc
  limit 40;
$$;

-- 5.3 Cancelar pedido pelo cliente (apenas enquanto estiver 'pendente')
create or replace function public.cancelar_meu_pedido(
  p_pedido_id bigint,
  p_client_token text,
  p_motivo text default null
)
returns public.pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pedido public.pedidos%rowtype;
begin
  select * into v_pedido
  from public.pedidos
  where id = p_pedido_id
    and client_token = trim(p_client_token)
  for update;

  if not found then
    raise exception 'Pedido não encontrado para esta sessão.';
  end if;

  if v_pedido.status <> 'pendente' then
    raise exception 'Este pedido já foi confirmado pela cozinha e não pode mais ser cancelado automaticamente. Por favor, chame um empregado.';
  end if;

  update public.pedidos
  set status = 'cancelado',
      cancelado_por = 'cliente',
      motivo_cancelamento = coalesce(nullif(left(trim(coalesce(p_motivo, '')), 200), ''), 'Cancelado pelo cliente')
  where id = p_pedido_id
  returning * into v_pedido;

  return v_pedido;
end;
$$;

-- 5.4 Criar chamado de mesa (Chamar Empregado ou Pedir a Conta)
create or replace function public.criar_chamado_mesa(
  p_mesa_numero integer,
  p_client_token text,
  p_tipo text,
  p_observacao text default null
)
returns public.chamados_mesa
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mesa public.mesas%rowtype;
  v_existing public.chamados_mesa%rowtype;
  v_chamado public.chamados_mesa%rowtype;
  v_clean_obs text;
begin
  if p_client_token is null or length(trim(p_client_token)) < 8 then
    raise exception 'Sessão da mesa inválida.';
  end if;

  if p_tipo not in ('garcom', 'conta') then
    raise exception 'Tipo de chamado inválido.';
  end if;

  select * into v_mesa
  from public.mesas
  where numero = p_mesa_numero and ativa = true;

  if not found then
    raise exception 'Mesa % não encontrada ou inativa.', p_mesa_numero;
  end if;

  v_clean_obs := nullif(left(trim(coalesce(p_observacao, '')), 250), '');

  -- Evita duplicação caso já exista chamado pendente do mesmo tipo nesta mesa
  select * into v_existing
  from public.chamados_mesa
  where mesa_numero = p_mesa_numero
    and client_token = trim(p_client_token)
    and tipo = p_tipo
    and status = 'pendente'
  order by created_at desc
  limit 1;

  if found then
    if v_clean_obs is not null and v_clean_obs is distinct from v_existing.observacao then
      update public.chamados_mesa
      set observacao = v_clean_obs
      where id = v_existing.id
      returning * into v_existing;
    end if;
    return v_existing;
  end if;

  insert into public.chamados_mesa (
    mesa_id,
    mesa_numero,
    mesa_nome,
    client_token,
    tipo,
    observacao,
    status
  ) values (
    v_mesa.id,
    v_mesa.numero,
    v_mesa.nome,
    trim(p_client_token),
    p_tipo,
    v_clean_obs,
    'pendente'
  )
  returning * into v_chamado;

  return v_chamado;
end;
$$;

-- 5.5 Listar chamados recentes da sessão atual do cliente
create or replace function public.listar_meus_chamados(
  p_mesa_numero integer,
  p_client_token text
)
returns setof public.chamados_mesa
language sql
security definer
set search_path = public
as $$
  select *
  from public.chamados_mesa
  where mesa_numero = p_mesa_numero
    and client_token = trim(p_client_token)
    and created_at >= now() - interval '12 hours'
  order by created_at desc
  limit 10;
$$;

-- 5.6 Cancelar chamado pendente pelo cliente
create or replace function public.cancelar_meu_chamado(
  p_chamado_id bigint,
  p_client_token text
)
returns public.chamados_mesa
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chamado public.chamados_mesa%rowtype;
begin
  update public.chamados_mesa
  set status = 'cancelado'
  where id = p_chamado_id
    and client_token = trim(p_client_token)
    and status = 'pendente'
  returning * into v_chamado;

  if not found then
    raise exception 'Chamado já foi atendido ou não encontrado.';
  end if;

  return v_chamado;
end;
$$;

-- 5.7 Fechar conta de uma mesa inteira (uso exclusivo de administradores autenticados)
-- p_unserved_action: 'deliver' (consolida todos como entregues) | 'cancel' (cancela os ainda não entregues)
create or replace function public.fechar_conta_mesa(
  p_mesa_numero integer,
  p_unserved_action text default 'deliver'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_extra integer := 0;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Acesso negado.';
  end if;

  if p_unserved_action = 'cancel' then
    -- Cancela pedidos ainda não entregues (pendente, confirmado, em_preparacao)
    update public.pedidos
    set status = 'cancelado',
        cancelado_por = 'admin',
        motivo_cancelamento = 'Cancelado no fecho da conta (não servido)',
        conta_fechada = true
    where mesa_numero = p_mesa_numero
      and conta_fechada = false
      and status in ('pendente', 'confirmado', 'em_preparacao');
    get diagnostics v_extra = row_count;

    -- Fecha os já entregues ou prontos
    update public.pedidos
    set conta_fechada = true,
        status = 'entregue'
    where mesa_numero = p_mesa_numero
      and conta_fechada = false
      and status in ('pronto', 'entregue');
    get diagnostics v_count = row_count;
    v_count := v_count + v_extra;
  else
    -- Consolida TODOS os pedidos ativos da mesa como entregues e fecha a conta (nenhum fica preso na fila)
    update public.pedidos
    set conta_fechada = true,
        status = 'entregue'
    where mesa_numero = p_mesa_numero
      and conta_fechada = false
      and status <> 'cancelado';
    get diagnostics v_count = row_count;
  end if;

  update public.chamados_mesa
  set status = 'atendido',
      atendido_em = now()
  where mesa_numero = p_mesa_numero
    and status = 'pendente';

  return v_count;
end;
$$;

-- 5.8 Fechar conta apenas de uma sessão/cliente específico dentro da mesa (evita cobrar cliente errado)
create or replace function public.fechar_sessao_mesa(
  p_mesa_numero integer,
  p_client_token text,
  p_unserved_action text default 'deliver'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_extra integer := 0;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Acesso negado.';
  end if;

  if p_unserved_action = 'cancel' then
    update public.pedidos
    set status = 'cancelado',
        cancelado_por = 'admin',
        motivo_cancelamento = 'Cancelado no fecho da conta (não servido)',
        conta_fechada = true
    where mesa_numero = p_mesa_numero
      and client_token = trim(p_client_token)
      and conta_fechada = false
      and status in ('pendente', 'confirmado', 'em_preparacao');
    get diagnostics v_extra = row_count;

    update public.pedidos
    set conta_fechada = true,
        status = 'entregue'
    where mesa_numero = p_mesa_numero
      and client_token = trim(p_client_token)
      and conta_fechada = false
      and status in ('pronto', 'entregue');
    get diagnostics v_count = row_count;
    v_count := v_count + v_extra;
  else
    update public.pedidos
    set conta_fechada = true,
        status = 'entregue'
    where mesa_numero = p_mesa_numero
      and client_token = trim(p_client_token)
      and conta_fechada = false
      and status <> 'cancelado';
    get diagnostics v_count = row_count;
  end if;

  update public.chamados_mesa
  set status = 'atendido',
      atendido_em = now()
  where mesa_numero = p_mesa_numero
    and client_token = trim(p_client_token)
    and status = 'pendente';

  return v_count;
end;
$$;

-- 5.9 Marcar um único pedido como pago/fechado (e entregue, caso estivesse pronto)
create or replace function public.marcar_pedido_pago(p_pedido_id bigint)
returns public.pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pedido public.pedidos%rowtype;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Acesso negado.';
  end if;

  update public.pedidos
  set conta_fechada = true,
      status = case when status in ('pronto', 'confirmado', 'em_preparacao') then 'entregue' else status end
  where id = p_pedido_id
    and status <> 'cancelado'
  returning * into v_pedido;

  if not found then
    raise exception 'Pedido não encontrado ou já cancelado.';
  end if;

  return v_pedido;
end;
$$;

-- 5.10 Arquivar/fechar automaticamente contas antigas esquecidas (entregues há mais de p_horas)
create or replace function public.fechar_contas_antigas(p_horas integer default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours integer := greatest(1, coalesce(p_horas, 3));
  v_count integer := 0;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Acesso negado.';
  end if;

  -- Fecha apenas sessões em que TODOS os pedidos já foram entregues e o último é mais antigo que v_hours
  with sessoes_antigas as (
    select mesa_numero, client_token
    from public.pedidos
    where conta_fechada = false
      and status <> 'cancelado'
    group by mesa_numero, client_token
    having bool_and(status = 'entregue')
       and max(updated_at) < now() - make_interval(hours => v_hours)
  )
  update public.pedidos p
  set conta_fechada = true
  from sessoes_antigas s
  where p.mesa_numero = s.mesa_numero
    and p.client_token = s.client_token
    and p.conta_fechada = false
    and p.status <> 'cancelado';

  get diagnostics v_count = row_count;

  -- Resolve também chamados pendentes antigos (> v_hours)
  update public.chamados_mesa
  set status = 'atendido',
      atendido_em = now()
  where status = 'pendente'
    and created_at < now() - make_interval(hours => v_hours);

  return v_count;
end;
$$;

-- Permissões explícitas de execução das funções RPC
revoke all on function public.criar_pedido(integer, text, jsonb, text, text) from public;
grant execute on function public.criar_pedido(integer, text, jsonb, text, text) to anon, authenticated;

revoke all on function public.listar_meus_pedidos(integer, text) from public;
grant execute on function public.listar_meus_pedidos(integer, text) to anon, authenticated;

revoke all on function public.cancelar_meu_pedido(bigint, text, text) from public;
grant execute on function public.cancelar_meu_pedido(bigint, text, text) to anon, authenticated;

revoke all on function public.criar_chamado_mesa(integer, text, text, text) from public;
grant execute on function public.criar_chamado_mesa(integer, text, text, text) to anon, authenticated;

revoke all on function public.listar_meus_chamados(integer, text) from public;
grant execute on function public.listar_meus_chamados(integer, text) to anon, authenticated;

revoke all on function public.cancelar_meu_chamado(bigint, text) from public;
grant execute on function public.cancelar_meu_chamado(bigint, text) to anon, authenticated;

revoke all on function public.fechar_conta_mesa(integer, text) from public;
grant execute on function public.fechar_conta_mesa(integer, text) to authenticated;

revoke all on function public.fechar_sessao_mesa(integer, text, text) from public;
grant execute on function public.fechar_sessao_mesa(integer, text, text) to authenticated;

revoke all on function public.marcar_pedido_pago(bigint) from public;
grant execute on function public.marcar_pedido_pago(bigint) to authenticated;

revoke all on function public.fechar_contas_antigas(integer) from public;
grant execute on function public.fechar_contas_antigas(integer) to authenticated;

-- Remove sobrecargas antigas sem p_unserved_action para evitar ambiguidade no PostgREST
drop function if exists public.fechar_conta_mesa(integer);
drop function if exists public.fechar_sessao_mesa(integer, text);

-- Força atualização imediata do cache de funções/tabelas no PostgREST
notify pgrst, 'reload schema';

-- ============================================================================
-- 6. ATIVAR REALTIME NAS TABELAS DE PEDIDOS E CHAMADOS
-- ============================================================================
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'pedidos'
  ) then
    alter publication supabase_realtime add table public.pedidos;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chamados_mesa'
  ) then
    alter publication supabase_realtime add table public.chamados_mesa;
  end if;
end $$;

-- ============================================================================
-- 7. MESAS INICIAIS (Mesa 01 a Mesa 12)
-- ============================================================================
insert into public.mesas (numero, nome, capacidade, ativa) values
  (1, 'Mesa 01', 4, true),
  (2, 'Mesa 02', 4, true),
  (3, 'Mesa 03', 4, true),
  (4, 'Mesa 04', 4, true),
  (5, 'Mesa 05', 4, true),
  (6, 'Mesa 06', 4, true),
  (7, 'Mesa 07', 6, true),
  (8, 'Mesa 08', 6, true),
  (9, 'Mesa 09', 4, true),
  (10, 'Mesa 10', 4, true),
  (11, 'Mesa 11', 2, true),
  (12, 'Mesa 12', 2, true)
on conflict (numero) do nothing;
