-- Limpezas e manutenções dos quartos.
-- A limpeza de um quarto que tem saída no dia não precisa de linha: a app deduz-a da reserva. Só fica guardada quando alguém lhe muda o estado, a atribui ou lhe junta notas.
create table public.room_tasks (
  id text primary key,
  kind text not null check (kind in ('cleaning','maintenance')),
  property_id text not null references public.properties(id) on delete cascade,
  -- Vazio: zona comum do alojamento.
  unit_id text not null default '',
  unit_number text not null default '',
  title text not null default '',
  notes text not null default '',
  assignee text not null default '',
  day date not null,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  done_at timestamptz,
  created_by text not null default '',
  updated_by text not null default '',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Um quarto só tem uma limpeza por dia.
create unique index room_tasks_one_cleaning on public.room_tasks (unit_id, day) where kind = 'cleaning' and unit_id <> '';
create index room_tasks_day_idx on public.room_tasks (day);
create index room_tasks_open_idx on public.room_tasks (day) where status <> 'done';
alter table public.room_tasks enable row level security;
revoke all on table public.room_tasks from anon, authenticated;
