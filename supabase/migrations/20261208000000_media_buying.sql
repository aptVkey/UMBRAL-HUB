-- Ecommerce → Media Buying Results: um registo por dia (investimento por canal, tráfego e vendas).
create table if not exists public.media_buying_days (
  day text primary key,
  payload text not null,
  version integer not null,
  updated_at text not null,
  updated_by text not null default ''
);
alter table public.media_buying_days enable row level security;
revoke all on table public.media_buying_days from anon, authenticated;
