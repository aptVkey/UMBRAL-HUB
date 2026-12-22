-- CRM: etiquetas, interações, tarefas, leads, segmentos e regras.
-- Os clientes continuam na tabela `guests`: o CRM só acrescenta informação à volta deles.
-- Pode ser corrido mais do que uma vez.

create table if not exists public.crm_guest_tags (
  guest_id text not null references public.guests(id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 40),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  primary key (guest_id, tag)
);
create index if not exists crm_guest_tags_tag on public.crm_guest_tags (tag);

create table if not exists public.crm_leads (
  id text primary key,
  name text not null check (char_length(name) between 1 and 160),
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  stage text not null default 'new' check (stage in ('new','contacted','proposal','won','lost')),
  source text not null default '',
  property_id text references public.properties(id) on delete set null,
  arrival date,
  departure date,
  people integer check (people between 1 and 5000),
  value_cents bigint check (value_cents >= 0),
  notes text not null default '',
  owner text not null default '',
  -- Cliente a que o pedido deu origem.
  guest_id text references public.guests(id) on delete set null,
  -- Mensagem do formulário de contactos do site de onde veio. Cada mensagem só dá um lead.
  site_message_id text unique,
  created_by text not null default '',
  updated_by text not null default '',
  version integer not null default 1,
  stage_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_leads_dates check (arrival is null or departure is null or departure > arrival)
);
create index if not exists crm_leads_stage on public.crm_leads (stage, updated_at desc);
create index if not exists crm_leads_guest on public.crm_leads (guest_id);

create table if not exists public.crm_notes (
  id text primary key,
  guest_id text references public.guests(id) on delete cascade,
  lead_id text references public.crm_leads(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note','preference','call','email','whatsapp','meeting','complaint')),
  body text not null check (char_length(body) between 1 and 5000),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  constraint crm_notes_owner check (num_nonnulls(guest_id, lead_id) = 1)
);
create index if not exists crm_notes_guest on public.crm_notes (guest_id, created_at desc);
create index if not exists crm_notes_lead on public.crm_notes (lead_id, created_at desc);

create table if not exists public.crm_tasks (
  id text primary key,
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '',
  due date,
  assignee text not null default '',
  guest_id text references public.guests(id) on delete cascade,
  lead_id text references public.crm_leads(id) on delete cascade,
  done_at timestamptz,
  done_by text not null default '',
  created_by text not null default '',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_tasks_open on public.crm_tasks (due) where done_at is null;
create index if not exists crm_tasks_guest on public.crm_tasks (guest_id);
create index if not exists crm_tasks_lead on public.crm_tasks (lead_id);

create table if not exists public.crm_segments (
  id text primary key,
  name text not null check (char_length(name) between 1 and 80),
  filter jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Mensagens do site que não são pedidos de reserva: deixam de ser sugeridas como lead.
create table if not exists public.crm_site_ignored (
  message_id text primary key,
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_settings (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Só o servidor do Hub lê e escreve nestas tabelas.
alter table public.crm_guest_tags enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_notes enable row level security;
alter table public.crm_tasks enable row level security;
alter table public.crm_segments enable row level security;
alter table public.crm_site_ignored enable row level security;
alter table public.crm_settings enable row level security;
revoke all on table public.crm_guest_tags, public.crm_leads, public.crm_notes, public.crm_tasks,
  public.crm_segments, public.crm_site_ignored, public.crm_settings from anon, authenticated;
