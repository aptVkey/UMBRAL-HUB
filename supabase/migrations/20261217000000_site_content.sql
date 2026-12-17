-- Website público (byumbral.com): conteúdo geral editado no hub (página inicial, sobre nós,
-- contactos, regiões, promoção). Uma só linha (id = 'main'); os alojamentos ficam na ficha de cada um.
create table if not exists public.site_content (
  id text primary key,
  payload text not null,
  version integer not null,
  updated_at text not null,
  updated_by text not null default ''
);
alter table public.site_content enable row level security;
revoke all on table public.site_content from anon, authenticated;
