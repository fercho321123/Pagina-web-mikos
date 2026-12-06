-- MIKOS · esquema de base de datos (PostgreSQL / Neon). Es idempotente: se puede ejecutar varias veces.

create sequence if not exists order_seq;

create table if not exists orders (
  id             uuid primary key default gen_random_uuid(),
  seq            bigint not null unique,
  code           text   not null unique,              -- MKS-0001 (el que ve el cliente y la cocina)
  day            date   not null,                     -- día calendario en Bogotá
  daily_no       integer not null,                    -- consecutivo del día: #1, #2, #3...
  client_token   text unique,                         -- idempotencia: el mismo envío nunca crea dos pedidos
  public_token   text not null unique,                -- para el enlace de seguimiento del cliente
  source         text not null default 'web',         -- web | manual
  status         text not null default 'NUEVO',
  customer_name  text not null,
  customer_phone text not null,
  address        text not null default '',
  neighborhood   text not null default '',
  reference      text not null default '',
  payment_method text not null default '',
  pay_with       integer,
  order_note     text not null default '',
  items          jsonb  not null,
  totals         jsonb  not null,
  total          integer not null,
  ip_hash        text,
  created_by     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  confirmed_at   timestamptz,
  ready_at       timestamptz,
  dispatched_at  timestamptz,
  delivered_at   timestamptz,
  cancelled_at   timestamptz,
  cancel_reason  text,
  printed_at     timestamptz,
  print_count    integer not null default 0,
  constraint orders_status_chk check (status in
    ('NUEVO','CONFIRMADO','EN_PREPARACION','LISTO','DESPACHADO','ENTREGADO','CANCELADO'))
);
create index if not exists orders_status_idx   on orders (status, created_at);
create index if not exists orders_created_idx  on orders (created_at desc);
create index if not exists orders_day_idx      on orders (day);
create index if not exists orders_phone_idx    on orders (customer_phone);
create index if not exists orders_ip_idx       on orders (ip_hash, created_at);

-- Bitácora: cada cambio queda registrado (quién, cuándo, de qué estado a cuál). Nada se borra.
create table if not exists order_events (
  id          bigserial primary key,
  order_id    uuid not null references orders(id),
  at          timestamptz not null default now(),
  actor       text not null,
  type        text not null,          -- creado | estado | impreso | nota
  from_status text,
  to_status   text,
  note        text
);
create index if not exists order_events_order_idx on order_events (order_id, at);

create table if not exists daily_counters (
  day date primary key,
  n   integer not null
);

create table if not exists settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Ingredientes / productos agotados (el cliente deja de verlos al instante)
create table if not exists unavailable_items (
  name  text primary key,
  since timestamptz not null default now()
);

create table if not exists login_attempts (
  id      bigserial primary key,
  ip_hash text not null,
  at      timestamptz not null default now()
);
create index if not exists login_attempts_idx on login_attempts (ip_hash, at);


-- Usuarios internos: administrador y empleados. Las contraseñas se guardan con scrypt.
create table if not exists staff_users (
  id bigserial primary key,
  username text not null unique,
  display_name text not null,
  password_hash text not null,
  role text not null default 'employee' check (role in ('admin','employee')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_users_active_idx on staff_users(active, role);

-- =====================================================================================
-- INVENTARIO
-- =====================================================================================
create table if not exists inventory_items (
  id         bigserial primary key,
  name       text not null unique,
  category   text not null default 'Otros',
  unit       text not null default 'und',
  stock      numeric(14,3) not null default 0,
  min_stock  numeric(14,3) not null default 0,        -- por debajo (o igual) → alerta de "queda poco"
  unit_cost  numeric(14,2),                            -- último costo de compra por unidad
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Kardex: cada entrada o salida queda registrada (quién, cuándo, por qué, pedido asociado).
create table if not exists inventory_movements (
  id          bigserial primary key,
  item_id     bigint not null references inventory_items(id),
  at          timestamptz not null default now(),
  actor       text not null,
  type        text not null check (type in ('inicial','entrada','consumo','devolucion','merma','conteo','ajuste')),
  qty         numeric(14,3) not null,                  -- con signo: + suma, − resta
  stock_after numeric(14,3) not null,
  unit_cost   numeric(14,2),
  order_id    uuid references orders(id),
  note        text
);
create index if not exists inv_mov_item_idx  on inventory_movements (item_id, at desc);
create index if not exists inv_mov_order_idx on inventory_movements (order_id);
create index if not exists inv_mov_at_idx    on inventory_movements (at desc);

-- Recetas: qué insumos gasta cada cosa que se vende.
--   trigger: 'burrito' | 'combo' | 'tenders' | 'order' | 'tenders:<paquete>' | 'pick:<ingrediente>' | 'addon:<extra>'
--   size:    opcional ('Mediano' / 'XL'): la regla solo aplica a ese tamaño
create table if not exists recipe_rules (
  id      bigserial primary key,
  trigger text not null,
  size    text,
  item_id bigint not null references inventory_items(id) on delete cascade,
  qty     numeric(14,4) not null check (qty > 0)
);
create unique index if not exists recipe_rules_uq on recipe_rules (trigger, coalesce(size, ''), item_id);

alter table orders            add column if not exists stock_deducted boolean not null default false;
alter table unavailable_items add column if not exists auto boolean not null default false;

-- =====================================================================================
-- NEGOCIO: compras, caja, gastos, domicilios, clientes, personal
-- =====================================================================================
create table if not exists couriers (
  id bigserial primary key, name text not null unique, phone text not null default '',
  pay_per_delivery numeric(12,2) not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists zones (
  id bigserial primary key, name text not null unique, fee integer not null default 0,
  est_minutes integer not null default 30, active boolean not null default true
);
create table if not exists coupons (
  id bigserial primary key, code text not null unique, kind text not null check (kind in ('percent','fixed')),
  value numeric(12,2) not null check (value > 0), min_total integer not null default 0,
  valid_until date, max_uses integer, uses integer not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table orders add column if not exists courier_id     bigint references couriers(id);
alter table orders add column if not exists assigned_at    timestamptz;
alter table orders add column if not exists payment_status text not null default 'PENDIENTE';
alter table orders add column if not exists paid_method    text;
alter table orders add column if not exists paid_amount    integer;
alter table orders add column if not exists paid_at        timestamptz;
alter table orders add column if not exists paid_auto      boolean not null default false;
alter table orders add column if not exists cash_in_at     timestamptz;     -- cuándo entró el efectivo a la caja
alter table orders add column if not exists discount       integer not null default 0;
alter table orders add column if not exists coupon_code    text;
create index if not exists orders_courier_idx on orders (courier_id, status);
create index if not exists orders_paid_idx    on orders (paid_at);

create table if not exists cash_sessions (
  id bigserial primary key, opened_at timestamptz not null default now(), opened_by text not null,
  opening_float numeric(14,2) not null default 0,
  closed_at timestamptz, closed_by text, expected_cash numeric(14,2), counted_cash numeric(14,2), difference numeric(14,2), note text
);
create table if not exists cash_movements (
  id bigserial primary key, session_id bigint references cash_sessions(id), at timestamptz not null default now(),
  type text not null check (type in ('ingreso','egreso')), concept text not null,
  amount numeric(14,2) not null check (amount > 0), created_by text not null, ref text
);
create index if not exists cash_mov_session_idx on cash_movements (session_id);

create table if not exists expenses (
  id bigserial primary key, day date not null, category text not null, description text not null default '',
  amount numeric(14,2) not null check (amount > 0), method text not null default 'Efectivo',
  created_by text not null, created_at timestamptz not null default now()
);
create index if not exists expenses_day_idx on expenses (day);

create table if not exists suppliers (
  id bigserial primary key, name text not null unique, phone text not null default '', notes text not null default '',
  active boolean not null default true
);
create table if not exists purchase_orders (
  id bigserial primary key, supplier_id bigint references suppliers(id), status text not null default 'PEDIDA'
    check (status in ('PEDIDA','RECIBIDA','CANCELADA')),
  note text not null default '', created_by text not null, created_at timestamptz not null default now(),
  received_at timestamptz, received_by text, paid_method text, total numeric(14,2) not null default 0
);
create table if not exists purchase_lines (
  id bigserial primary key, po_id bigint not null references purchase_orders(id) on delete cascade,
  item_id bigint not null references inventory_items(id), qty numeric(14,3) not null check (qty > 0),
  unit_cost numeric(14,2) not null default 0
);
create index if not exists purchase_lines_item_idx on purchase_lines (item_id);

create table if not exists staff_shifts (
  id bigserial primary key, user_name text not null, role text not null default 'employee',
  clock_in timestamptz not null default now(), clock_out timestamptz
);
create index if not exists shifts_idx on staff_shifts (clock_in desc);
