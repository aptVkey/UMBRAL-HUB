-- Email marketing: fluxos automáticos, modelos, listas e histórico de mensagens aos hóspedes, e check-in online.
-- Só cria tabelas novas; não altera nada do que já existe. Os fluxos nascem pausados: nada é enviado até alguém os ativar.

create table if not exists public.msg_templates (
  id text primary key,
  name text not null,
  channel text not null check (channel in ('email','whatsapp')),
  -- {"subject":{pt,en,es,fr},"title":{…},"body":{…},"buttonLabel":{…},"button":"checkin","buttonUrl":"","summary":true,"codes":false}
  content jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.msg_flows (
  id text primary key,
  name text not null,
  description text not null default '',
  active boolean not null default false,
  -- Só conta o que acontecer depois deste momento: ativar um fluxo nunca envia mensagens atrasadas.
  activated_at timestamptz,
  -- Vazio: todos os alojamentos.
  property_ids jsonb not null default '[]'::jsonb,
  -- Gatilhos e mensagens de cada um.
  branches jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.msg_lists (
  id text primary key,
  name text not null,
  filter jsonb not null default '{}'::jsonb,
  contacts jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.msg_sends (
  id text primary key,
  -- Impede que a mesma mensagem siga duas vezes para a mesma reserva.
  dedupe_key text not null unique,
  flow_id text references public.msg_flows(id) on delete set null,
  flow_name text not null default '',
  step_id text not null default '',
  list_id text references public.msg_lists(id) on delete set null,
  template_id text references public.msg_templates(id) on delete set null,
  template_name text not null default '',
  reservation_id text references public.reservations(id) on delete set null,
  property_id text references public.properties(id) on delete set null,
  channel text not null check (channel in ('email','whatsapp')),
  recipient_name text not null default '',
  recipient text not null default '',
  lang text not null default 'pt',
  subject text not null default '',
  -- Texto enviado, com os códigos de acesso ocultos.
  body text not null default '',
  status text not null default 'pending' check (status in ('pending','sending','sent','manual','skipped','error')),
  error text not null default '',
  attempts integer not null default 0,
  provider_id text not null default '',
  due_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists msg_sends_created_idx on public.msg_sends (created_at desc);
create index if not exists msg_sends_open_idx on public.msg_sends (due_at) where status in ('pending','sending');
create index if not exists msg_sends_reservation_idx on public.msg_sends (reservation_id);

-- Quem pediu para não receber mais campanhas. As mensagens da própria reserva continuam a seguir.
create table if not exists public.msg_optouts (
  email text primary key,
  created_at timestamptz not null default now()
);

-- Último estado conhecido de cada reserva, para detetar quando muda.
create table if not exists public.msg_reservation_state (
  reservation_id text primary key references public.reservations(id) on delete cascade,
  status text not null,
  since timestamptz not null,
  confirmed_at timestamptz
);

create table if not exists public.online_checkins (
  reservation_id text primary key references public.reservations(id) on delete cascade,
  token text not null unique,
  completed_at timestamptz,
  arrival_time text not null default '',
  notes text not null default '',
  -- Todas as pessoas da reserva, com os dados pedidos pelo SIBA.
  guests jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.msg_settings (
  id text primary key,
  run_url text not null,
  -- Chave criada aqui e lida só pelo agendamento e pelo Hub.
  runner_key text not null,
  last_run_at timestamptz
);
insert into public.msg_settings (id, run_url, runner_key)
values ('main', 'https://umbral-hub.vercel.app/api/messaging/run', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

alter table public.msg_templates enable row level security;
alter table public.msg_flows enable row level security;
alter table public.msg_lists enable row level security;
alter table public.msg_sends enable row level security;
alter table public.msg_optouts enable row level security;
alter table public.msg_reservation_state enable row level security;
alter table public.online_checkins enable row level security;
alter table public.msg_settings enable row level security;
revoke all on table public.msg_templates, public.msg_flows, public.msg_lists, public.msg_sends, public.msg_optouts,
  public.msg_reservation_state, public.online_checkins, public.msg_settings from anon, authenticated;

-- AGENDAMENTO: de 2 em 2 minutos chama o Hub, mas só se houver fluxos ativos ou mensagens por enviar.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('umbral-mensagens', '*/2 * * * *', $cron$
  select net.http_post(
    url := s.run_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s.runner_key),
    timeout_milliseconds := 60000)
  from public.msg_settings s
  where s.id = 'main'
    and (exists (select 1 from public.msg_flows where active)
      or exists (select 1 from public.msg_sends where status in ('pending','sending')));
$cron$);
