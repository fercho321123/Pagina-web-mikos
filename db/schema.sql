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
