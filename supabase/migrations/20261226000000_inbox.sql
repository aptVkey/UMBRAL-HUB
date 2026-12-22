-- Reservas → Comunicação: uma só caixa de entrada para email, WhatsApp, Instagram, Facebook e site.
-- Só acrescenta tabelas. Pode ser corrido mais do que uma vez.

-- Ligação de cada canal. Os segredos (palavras-passe e tokens) ficam cifrados pelo servidor do Hub.
create table if not exists public.inbox_channels (
  id text primary key check (id in ('email','whatsapp','meta','chat')),
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  secret_enc text not null default '',
  -- Até onde a caixa de email já foi lida.
  cursor jsonb not null default '{}'::jsonb,
  sync_at timestamptz,
  ok_at timestamptz,
  last_error text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.inbox_threads (
  id text primary key,
  channel text not null check (channel in ('email','whatsapp','instagram','facebook','form','chat')),
  -- Quem é a pessoa no canal (telefone, id do Instagram…). No email e no formulário, cada conversa tem o seu.
  external_id text not null,
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  handle text not null default '',
  subject text not null default '',
  status text not null default 'open' check (status in ('open','waiting','done')),
  -- Emails automáticos (newsletters, avisos): ficam numa pasta à parte.
  auto boolean not null default false,
  unread integer not null default 0,
  assignee text not null default '',
  property_id text references public.properties(id) on delete set null,
  guest_id text references public.guests(id) on delete set null,
  lead_id text references public.crm_leads(id) on delete set null,
  preview text not null default '',
  last_dir text not null default 'in',
  last_at timestamptz not null default now(),
  last_in_at timestamptz,
  -- Chat do site: última vez que o visitante teve a janela aberta, e a origem do pedido (só o resumo cifrado).
  seen_at timestamptz,
  ip_hash text not null default '',
  lang text not null default '',
  created_at timestamptz not null default now(),
  unique (channel, external_id)
);
create index if not exists inbox_threads_list on public.inbox_threads (auto, status, last_at desc);
create index if not exists inbox_threads_guest on public.inbox_threads (guest_id);
create index if not exists inbox_threads_ip on public.inbox_threads (ip_hash, created_at) where ip_hash <> '';

create table if not exists public.inbox_messages (
  id text primary key,
  thread_id text not null references public.inbox_threads(id) on delete cascade,
  -- Identificador da mensagem no canal: impede que a mesma mensagem entre duas vezes.
  external_id text unique,
  dir text not null check (dir in ('in','out','note')),
  body text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  author text not null default '',
  status text not null default '' check (status in ('','sending','sent','delivered','read','failed')),
  error text not null default '',
  -- Onde está o email original (pasta e número), para descarregar anexos a pedido.
  source jsonb,
  at timestamptz not null default now()
);
create index if not exists inbox_messages_thread on public.inbox_messages (thread_id, at);

create table if not exists public.inbox_replies (
  id text primary key,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 4000),
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Só o servidor do Hub lê e escreve nestas tabelas.
alter table public.inbox_channels enable row level security;
alter table public.inbox_threads enable row level security;
alter table public.inbox_messages enable row level security;
alter table public.inbox_replies enable row level security;
revoke all on table public.inbox_channels, public.inbox_threads, public.inbox_messages, public.inbox_replies from anon, authenticated;

-- Traz as mensagens que o formulário do site já recebeu. As que já tinham sido lidas entram como resolvidas.
insert into public.inbox_threads (id,channel,external_id,name,email,phone,subject,status,unread,preview,last_at,last_in_at,lang,created_at,guest_id)
select 'form-'||m.id,'form',m.id,m.name,lower(m.email),coalesce(m.phone,''),coalesce(m.subject,''),case when coalesce(m.read_at,'')='' then 'open' else 'done' end,case when coalesce(m.read_at,'')='' then 1 else 0 end,
  left(regexp_replace(m.message,'\s+',' ','g'),160),m.created_at::timestamptz,m.created_at::timestamptz,coalesce(m.lang,''),m.created_at::timestamptz,
  (select g.id from public.guests g where g.email<>'' and lower(g.email)=lower(m.email) order by g.created_at limit 1)
from public.site_messages m
on conflict (channel,external_id) do nothing;
insert into public.inbox_messages (id,thread_id,external_id,dir,body,at)
select 'form-'||m.id,t.id,'form:'||m.id,'in',m.message,m.created_at::timestamptz
from public.site_messages m join public.inbox_threads t on t.channel='form' and t.external_id=m.id
on conflict (external_id) do nothing;
