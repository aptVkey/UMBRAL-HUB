-- Reservas do Hub: clientes, reservas e os quartos de cada reserva.
-- Os quartos continuam a vir da ficha do alojamento (properties.payload → units); aqui fica o id e o número.
-- O acesso é só pelo servidor da app (RLS ativo, sem políticas), porque há dados pessoais dos clientes.
create extension if not exists btree_gist with schema extensions;

create table public.guests (
  id text primary key,
  first_name text not null,
  last_name text not null default '',
  email text not null default '',
  phone text not null default '',
  country text not null default '',
  created_by text not null default '',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index guests_name_idx on public.guests (lower(first_name || ' ' || last_name));
create index guests_email_idx on public.guests (lower(email)) where email <> '';

create table public.reservations (
  id text primary key,
  number bigint generated always as identity (start with 1001) unique,
  property_id text not null references public.properties(id) on delete restrict,
  guest_id text not null references public.guests(id) on delete restrict,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  arrival date not null,
  departure date not null,
  adults integer not null default 1 check (adults between 1 and 50),
  children integer not null default 0 check (children between 0 and 50),
  channel text not null default '',
  total_cents bigint check (total_cents >= 0),
  notes text not null default '',
  created_by text not null default '',
  updated_by text not null default '',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservations_dates check (departure > arrival)
);
create index reservations_property_dates_idx on public.reservations (property_id, arrival, departure);
create index reservations_guest_idx on public.reservations (guest_id);

-- Tabela à parte para uma reserva poder vir a ter vários quartos (ex.: grupos).
-- `active` passa a false quando a reserva é cancelada, e o quarto fica livre.
create table public.reservation_rooms (
  id text primary key,
  reservation_id text not null references public.reservations(id) on delete cascade,
  property_id text not null references public.properties(id) on delete restrict,
  unit_id text not null,
  unit_number text not null default '',
  arrival date not null,
  departure date not null,
  active boolean not null default true,
  constraint reservation_rooms_dates check (departure > arrival),
  -- O mesmo quarto nunca tem duas reservas na mesma noite. O dia de saída fica livre para uma nova entrada.
  constraint reservation_rooms_no_overlap exclude using gist (unit_id with =, daterange(arrival, departure) with &&) where (active)
);
create index reservation_rooms_reservation_idx on public.reservation_rooms (reservation_id);
create index reservation_rooms_property_dates_idx on public.reservation_rooms (property_id, arrival, departure) where (active);

alter table public.guests enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_rooms enable row level security;
revoke all on table public.guests, public.reservations, public.reservation_rooms from anon, authenticated;
