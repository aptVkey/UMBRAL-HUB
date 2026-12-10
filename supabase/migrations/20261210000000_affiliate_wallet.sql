-- Afiliados → wallet: o afiliado recebe em crédito o mesmo valor de desconto que o cliente recebeu com o seu código.
-- O crédito fica disponível no dia do check-in e pode ser trocado por prémios do catálogo (com aprovação da equipa).

-- Cada resultado guarda a data de check-in (quando o crédito fica disponível) e a % de desconto em vigor nesse momento,
-- para que mudar o desconto do afiliado mais tarde não altere créditos antigos.
alter table public.collaborator_results add column if not exists checkin text;
alter table public.collaborator_results add column if not exists discount_pct numeric(5,2);

-- Resultados já registados: usam o desconto atual do afiliado; sem check-in, o crédito conta a partir da data da reserva.
update public.collaborator_results r
   set discount_pct = (c.payload::jsonb->>'discount')::numeric
  from public.collaborators c
 where c.id = r.owner_id
   and c.kind = 'affiliate'
   and r.discount_pct is null
   and (c.payload::jsonb->>'discount') ~ '^\d{1,3}(\.\d{1,2})?$'
   and (c.payload::jsonb->>'discount')::numeric > 0
   and (c.payload::jsonb->>'discount')::numeric < 100;

-- Catálogo de prémios (gerido pela equipa).
create table if not exists public.wallet_rewards (
  id text primary key,
  name text not null,
  category text not null,
  cost_cents bigint not null,
  description text not null default '',
  active boolean not null default true,
  created_at text not null,
  updated_at text not null
);
alter table public.wallet_rewards enable row level security;
revoke all on table public.wallet_rewards from anon, authenticated;

-- Pedidos de troca. Guardam o nome e o custo do prémio no momento do pedido.
-- Estados: pendente → aprovado → entregue; ou recusado / cancelado (devolvem o saldo).
create table if not exists public.wallet_redemptions (
  id text primary key,
  owner_id text not null references public.collaborators(id) on delete cascade,
  reward_id text,
  reward_name text not null,
  category text not null,
  cost_cents bigint not null,
  status text not null,
  affiliate_note text not null default '',
  team_note text not null default '',
  created_at text not null,
  decided_at text,
  decided_by text
);
create index if not exists idx_wallet_redemptions_owner on public.wallet_redemptions(owner_id, created_at);
create index if not exists idx_wallet_redemptions_status on public.wallet_redemptions(status);
alter table public.wallet_redemptions enable row level security;
revoke all on table public.wallet_redemptions from anon, authenticated;

-- Ajustes manuais da equipa (bónus ou correções, por exemplo uma reserva cancelada).
create table if not exists public.wallet_adjustments (
  id text primary key,
  owner_id text not null references public.collaborators(id) on delete cascade,
  amount_cents bigint not null,
  reason text not null,
  created_at text not null,
  created_by text not null default ''
);
create index if not exists idx_wallet_adjustments_owner on public.wallet_adjustments(owner_id, created_at);
alter table public.wallet_adjustments enable row level security;
revoke all on table public.wallet_adjustments from anon, authenticated;
