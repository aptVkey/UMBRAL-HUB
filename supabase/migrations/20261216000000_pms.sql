-- PMS: reservas, quartos de cada reserva, hóspedes, estado dos quartos e registo de sincronização.
-- Estrutura preparada para a migração do Host por API: cada registo guarda a origem ("host" ou "hub")
-- e o identificador no sistema de origem (external_id), para a sincronização não criar duplicados.
-- Os quartos (unidades) continuam a vir da ficha do alojamento (properties.payload → units).

create table public.pms_guests (
  id text primary key,
  source text not null default 'hub',
  external_id text,
  first_name text not null default '',
  last_name text not null default '',
  email text not null default '',
  phone text not null default '',
  nationality text not null default '',
  country text not null default '',
  birth_date text,
  document_type text not null default '',
  document_number text not null default '',
  document_country text not null default '',
  notes text not null default '',
  version integer not null default 1,
  created_at text not null,
  updated_at text not null
);
create unique index idx_pms_guests_external on public.pms_guests(source, external_id) where external_id is not null;
create index idx_pms_guests_name on public.pms_guests(lower(last_name), lower(first_name));

create table public.pms_reservations (
  id text primary key,
  property_id text not null references public.properties(id) on delete restrict,
  source text not null default 'hub',
  external_id text,
  number text not null default '',
  status text not null default 'confirmed',
  guest_id text references public.pms_guests(id) on delete set null,
  guest_name text not null default '',
  arrival text not null,
  departure text not null,
  adults integer not null default 1,
  children integer not null default 0,
  board text not null default '',
  rate_plan text not null default '',
  rate_code text not null default '',
  total_cents bigint not null default 0,
  currency text not null default 'EUR',
  agency text not null default '',
  company text not null default '',
  channel text not null default '',
  cro text not null default '',
  voucher text not null default '',
  market text not null default '',
  source_code text not null default '',
  group_name text not null default '',
  notes text not null default '',
  created_by text not null default '',
  booked_at text,
  version integer not null default 1,
  created_at text not null,
  updated_at text not null,
  constraint pms_reservations_dates check (departure > arrival),
  constraint pms_reservations_status check (status in ('option','confirmed','checked_in','checked_out','cancelled','no_show'))
);
create unique index idx_pms_reservations_external on public.pms_reservations(source, external_id) where external_id is not null;
create index idx_pms_reservations_property_dates on public.pms_reservations(property_id, arrival, departure);
create index idx_pms_reservations_status on public.pms_reservations(status);
create index idx_pms_reservations_booked on public.pms_reservations(booked_at desc);

-- Uma reserva pode ter vários quartos (ex.: grupos), cada um com as suas datas, tipologia e preço.
create table public.pms_reservation_rooms (
  id text primary key,
  reservation_id text not null references public.pms_reservations(id) on delete cascade,
  property_id text not null references public.properties(id) on delete restrict,
  unit_id text not null default '',
  unit_number text not null default '',
  category_code text not null default '',
  arrival text not null,
  departure text not null,
  adults integer not null default 1,
  children integer not null default 0,
  price_cents bigint not null default 0,
  constraint pms_reservation_rooms_dates check (departure > arrival)
);
create index idx_pms_rooms_reservation on public.pms_reservation_rooms(reservation_id);
create index idx_pms_rooms_property_dates on public.pms_reservation_rooms(property_id, arrival, departure);

-- Estado de limpeza/manutenção de cada quarto (governanta).
create table public.pms_room_status (
  property_id text not null references public.properties(id) on delete cascade,
  unit_id text not null,
  status text not null default 'dirty',
  note text not null default '',
  updated_by text not null default '',
  updated_at text not null,
  primary key (property_id, unit_id),
  constraint pms_room_status_value check (status in ('dirty','clean','inspected','out_of_order'))
);

-- Cada execução da sincronização com o Host (ou outro sistema), com contagens e erro.
create table public.pms_sync_log (
  id text primary key,
  provider text not null,
  kind text not null default '',
  status text not null default 'running',
  counts text not null default '{}',
  error text not null default '',
  started_at text not null,
  finished_at text
);
create index idx_pms_sync_started on public.pms_sync_log(started_at desc);

alter table public.pms_guests enable row level security;
alter table public.pms_reservations enable row level security;
alter table public.pms_reservation_rooms enable row level security;
alter table public.pms_room_status enable row level security;
alter table public.pms_sync_log enable row level security;
revoke all on table public.pms_guests, public.pms_reservations, public.pms_reservation_rooms, public.pms_room_status, public.pms_sync_log from anon, authenticated;
