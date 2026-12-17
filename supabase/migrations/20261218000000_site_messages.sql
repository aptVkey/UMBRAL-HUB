-- Website público: mensagens do formulário de Contactos. Ficam guardadas aqui (a equipa vê-as no hub, em Website)
-- e, se o envio de emails estiver configurado, seguem também para o email de reservas.
create table if not exists public.site_messages (
  id text primary key,
  created_at text not null,
  lang text not null default 'pt',
  name text not null,
  email text not null,
  phone text not null default '',
  subject text not null default '',
  region text not null default '',
  message text not null,
  ip_hash text not null default '',
  email_status text not null default '',
  read_at text not null default ''
);
create index if not exists site_messages_created_idx on public.site_messages (created_at desc);
create index if not exists site_messages_ip_idx on public.site_messages (ip_hash, created_at);
alter table public.site_messages enable row level security;
revoke all on table public.site_messages from anon, authenticated;
