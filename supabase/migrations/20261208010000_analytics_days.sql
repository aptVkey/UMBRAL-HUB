-- Ecommerce → tráfego do website vindo do Google Analytics 4: um registo por dia (sessões, funil, canais).
create table if not exists public.analytics_days (
  day text primary key,
  payload text not null,
  synced_at text not null
);
alter table public.analytics_days enable row level security;
revoke all on table public.analytics_days from anon, authenticated;

-- Estado da última sincronização (para a página mostrar quando correu e se falhou).
create table if not exists public.analytics_sync_state (
  id text primary key,
  last_run_at text,
  last_ok_at text,
  last_error text not null default '',
  last_range text
);
alter table public.analytics_sync_state enable row level security;
revoke all on table public.analytics_sync_state from anon, authenticated;
