-- =========================================================
-- Logística Sellers App — Schema completo
-- Ejecutar una sola vez en el SQL Editor de Supabase
-- =========================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------

create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  api_key uuid default gen_random_uuid() unique, -- para futura Edge Function api-orders
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  seller_id uuid references public.sellers(id) on delete set null,
  full_name text,
  email text,
  role text not null default 'seller' check (role in ('admin', 'seller')),
  created_at timestamptz not null default now()
);

-- Si la tabla ya existía de una versión anterior del schema:
alter table public.profiles add column if not exists email text;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  order_number text not null,
  customer_email text,
  customer_name text,
  customer_lastname text,
  dni text,
  address text,
  product text,
  logistic_operator text,
  status text not null default 'pendiente' check (status in ('pendiente', 'en_camino', 'entregada')),
  tracking_token uuid not null default gen_random_uuid() unique,
  email_status text not null default 'not_sent' check (email_status in ('not_sent', 'sent', 'skipped', 'failed')),
  dispatched_at timestamptz,
  delivered_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_id, order_number)
);

create index if not exists orders_seller_status_idx on public.orders (seller_id, status) where deleted_at is null;
create index if not exists orders_tracking_token_idx on public.orders (tracking_token);

-- updated_at automático
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------
-- Helpers de rol (evitan recursión en policies)
-- ---------------------------------------------------------

create or replace function public.current_role_is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_seller_id()
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select seller_id from public.profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------
-- RLS
-- ---------------------------------------------------------

alter table public.sellers enable row level security;
alter table public.profiles enable row level security;
alter table public.orders enable row level security;

-- sellers: admin ve todos, seller ve el suyo
drop policy if exists sellers_select on public.sellers;
create policy sellers_select on public.sellers
  for select using (
    public.current_role_is_admin() or id = public.current_seller_id()
  );

drop policy if exists sellers_admin_write on public.sellers;
create policy sellers_admin_write on public.sellers
  for all using (public.current_role_is_admin())
  with check (public.current_role_is_admin());

-- profiles: cada usuario ve su propio perfil, admin ve todos
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.current_role_is_admin());

drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles
  for all using (public.current_role_is_admin())
  with check (public.current_role_is_admin());

-- orders: seller ve/edita solo las suyas, admin ve/edita todas
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select using (
    public.current_role_is_admin() or seller_id = public.current_seller_id()
  );

drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders
  for insert with check (
    public.current_role_is_admin() or seller_id = public.current_seller_id()
  );

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders
  for update using (
    public.current_role_is_admin() or seller_id = public.current_seller_id()
  ) with check (
    public.current_role_is_admin() or seller_id = public.current_seller_id()
  );

-- No se permite delete físico: se usa deleted_at (baja lógica) vía update.

-- ---------------------------------------------------------
-- RPC: tracking público (sin auth) — expone solo lo necesario
-- ---------------------------------------------------------

create or replace function public.get_order_by_token(p_token uuid)
returns table (
  order_number text,
  customer_name text,
  product text,
  logistic_operator text,
  status text,
  address text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  requires_dni_digits boolean
)
language sql
security definer
set search_path = public
stable
as $$
  select
    o.order_number,
    o.customer_name,
    o.product,
    o.logistic_operator,
    o.status,
    o.address,
    o.dispatched_at,
    o.delivered_at,
    (o.status = 'en_camino') as requires_dni_digits
  from public.orders o
  where o.tracking_token = p_token
    and o.deleted_at is null;
$$;

grant execute on function public.get_order_by_token(uuid) to anon, authenticated;

-- ---------------------------------------------------------
-- RPC: confirmación de entrega por el cliente (sin auth)
-- Verifica los últimos 4 dígitos del DNI cargado por el seller
-- ---------------------------------------------------------

create or replace function public.confirm_delivery(p_token uuid, p_dni_last_digits text)
returns table (success boolean, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders
    where tracking_token = p_token and deleted_at is null;

  if v_order.id is null then
    return query select false, 'No se encontró el pedido.';
    return;
  end if;

  if v_order.status = 'entregada' then
    return query select true, 'El pedido ya estaba confirmado como entregado.';
    return;
  end if;

  if v_order.status <> 'en_camino' then
    return query select false, 'El pedido todavía no salió a entregar.';
    return;
  end if;

  if v_order.dni is null or right(v_order.dni, 4) <> right(trim(p_dni_last_digits), 4) then
    return query select false, 'Los últimos 4 dígitos del DNI no coinciden.';
    return;
  end if;

  update public.orders
    set status = 'entregada', delivered_at = now()
    where id = v_order.id;

  return query select true, 'Entrega confirmada. ¡Gracias!';
end;
$$;

grant execute on function public.confirm_delivery(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------
-- RPC: upsert de órdenes para integración externa (API)
-- Pensada para ser llamada por una Edge Function con service role
-- validando antes una API Key por seller.
-- ---------------------------------------------------------

create or replace function public.api_upsert_order(
  p_seller_id uuid,
  p_order_number text,
  p_customer_email text default null,
  p_customer_name text default null,
  p_customer_lastname text default null,
  p_dni text default null,
  p_address text default null,
  p_product text default null,
  p_logistic_operator text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.orders (
    seller_id, order_number, customer_email, customer_name,
    customer_lastname, dni, address, product, logistic_operator
  ) values (
    p_seller_id, p_order_number, p_customer_email, p_customer_name,
    p_customer_lastname, p_dni, p_address, p_product, p_logistic_operator
  )
  on conflict (seller_id, order_number) do update set
    customer_email = coalesce(excluded.customer_email, public.orders.customer_email),
    customer_name = coalesce(excluded.customer_name, public.orders.customer_name),
    customer_lastname = coalesce(excluded.customer_lastname, public.orders.customer_lastname),
    dni = coalesce(excluded.dni, public.orders.dni),
    address = coalesce(excluded.address, public.orders.address),
    product = coalesce(excluded.product, public.orders.product),
    logistic_operator = coalesce(excluded.logistic_operator, public.orders.logistic_operator),
    deleted_at = null
  returning id into v_id;

  return v_id;
end;
$$;

-- Solo accesible desde contexto con privilegios (service role / RPC autenticada por Edge Function)
revoke all on function public.api_upsert_order(uuid, text, text, text, text, text, text, text, text) from anon, authenticated;

-- ---------------------------------------------------------
-- Datos de ejemplo (opcional, comentado)
-- ---------------------------------------------------------
-- insert into public.sellers(name) values ('Seller Demo');
