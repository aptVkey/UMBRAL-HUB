-- Reservas → Comunicação: polos, equipas e vários números e caixas de email.
-- Só acrescenta tabelas e colunas. Pode ser corrido mais do que uma vez.

-- Polos do grupo. Cada alojamento entra no seu polo pela região da ficha.
create table if not exists public.poles (
  id text primary key,
  name text not null check (char_length(name) between 1 and 60),
  position integer not null default 0,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.poles (id,name,position)
select v.id,v.name,v.position from (values ('algarve','Algarve',1),('fatima','Fátima',2),('alentejo','Alentejo',3)) as v(id,name,position)
where not exists (select 1 from public.poles);

-- Só os alojamentos mudados à mão para um polo diferente do da região.
create table if not exists public.pole_properties (
  property_id text primary key references public.properties(id) on delete cascade,
  pole_id text not null references public.poles(id) on delete cascade
);

-- Equipas de atendimento. Sem polo: atende todo o grupo.
create table if not exists public.desk_teams (
  id text primary key,
  pole_id text references public.poles(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  -- Todos os alojamentos do polo, incluindo os que vierem a ser criados; se não, os escolhidos.
  all_properties boolean not null default true,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
create table if not exists public.desk_team_properties (
  team_id text not null references public.desk_teams(id) on delete cascade,
  property_id text not null references public.properties(id) on delete cascade,
  primary key (team_id,property_id)
);
create table if not exists public.desk_team_members (
  team_id text not null references public.desk_teams(id) on delete cascade,
  member_id text not null references public.team_members(id) on delete cascade,
  primary key (team_id,member_id)
);

-- Cada linha passa a ser um número, uma caixa de email ou uma página, com nome próprio.
alter table public.inbox_channels drop constraint if exists inbox_channels_id_check;
alter table public.inbox_channels add column if not exists kind text not null default '';
alter table public.inbox_channels add column if not exists name text not null default '';
alter table public.inbox_channels add column if not exists property_id text references public.properties(id) on delete set null;
alter table public.inbox_channels add column if not exists created_at timestamptz not null default now();
update public.inbox_channels set kind=id where kind='' and id in ('email','whatsapp','meta','chat');
create table if not exists public.inbox_channel_teams (
  channel_id text not null references public.inbox_channels(id) on delete cascade,
  team_id text not null references public.desk_teams(id) on delete cascade,
  primary key (channel_id,team_id)
);

-- Por que número ou caixa entrou a conversa, o polo pedido no site e a equipa para onde foi passada à mão.
alter table public.inbox_threads add column if not exists channel_id text references public.inbox_channels(id) on delete set null;
alter table public.inbox_threads add column if not exists pole_id text references public.poles(id) on delete set null;
alter table public.inbox_threads add column if not exists team_id text references public.desk_teams(id) on delete set null;
update public.inbox_threads t set channel_id=c.id from public.inbox_channels c
where t.channel_id is null and c.id=case when t.channel in ('instagram','facebook') then 'meta' else t.channel end;
create index if not exists inbox_threads_channel on public.inbox_threads (channel_id);
create index if not exists inbox_threads_property on public.inbox_threads (property_id);

-- Só o servidor do Hub lê e escreve nestas tabelas.
alter table public.poles enable row level security;
alter table public.pole_properties enable row level security;
alter table public.desk_teams enable row level security;
alter table public.desk_team_properties enable row level security;
alter table public.desk_team_members enable row level security;
alter table public.inbox_channel_teams enable row level security;
revoke all on table public.poles, public.pole_properties, public.desk_teams, public.desk_team_properties, public.desk_team_members, public.inbox_channel_teams from anon, authenticated;
