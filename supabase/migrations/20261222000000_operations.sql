-- Operação: Housekeeping e Manutenção sobre as tarefas dos quartos (room_tasks).
-- Só acrescenta: nenhuma coluna ou linha existente é apagada.

-- "À espera" (de peças, de um técnico, do hóspede sair...).
alter table public.room_tasks drop constraint if exists room_tasks_status_check;
alter table public.room_tasks add constraint room_tasks_status_check check (status in ('todo','doing','waiting','done'));

alter table public.room_tasks
  -- Limpeza: checkout, stayover, deep, touchup. Manutenção: plumbing, electrical, hvac, appliances, furniture, locks, painting, other.
  add column if not exists category text not null default '',
  add column if not exists priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  -- Lista de verificação da limpeza: [{"label":"Casa de banho","done":true}].
  add column if not exists checklist jsonb not null default '[]'::jsonb,
  -- O que foi feito para resolver uma manutenção.
  add column if not exists resolution text not null default '',
  add column if not exists started_at timestamptz;

create index if not exists room_tasks_kind_open_idx on public.room_tasks (kind, status) where status <> 'done';
create index if not exists room_tasks_done_idx on public.room_tasks (kind, done_at) where status = 'done';

-- Fotografias de uma tarefa (antes, depois ou outra). O ficheiro fica no Storage; aqui só a referência.
create table if not exists public.room_task_photos (
  id text primary key,
  task_id text not null references public.room_tasks(id) on delete cascade,
  property_id text not null references public.properties(id) on delete cascade,
  key text not null,
  name text not null default '',
  size integer not null default 0,
  type text not null default 'image/jpeg',
  stage text not null default 'other' check (stage in ('before','after','other')),
  uploaded_by text not null default '',
  uploaded_at timestamptz not null default now()
);
create index if not exists room_task_photos_task_idx on public.room_task_photos (task_id, uploaded_at);

-- Histórico de uma tarefa: comentários da equipa e mudanças de estado, responsável ou prioridade.
create table if not exists public.room_task_log (
  id text primary key,
  task_id text not null references public.room_tasks(id) on delete cascade,
  kind text not null check (kind in ('comment','created','status','assignee','priority','photo')),
  body text not null default '',
  by_email text not null default '',
  by_name text not null default '',
  at timestamptz not null default now()
);
create index if not exists room_task_log_task_idx on public.room_task_log (task_id, at);

alter table public.room_task_photos enable row level security;
alter table public.room_task_log enable row level security;
revoke all on table public.room_task_photos from anon, authenticated;
revoke all on table public.room_task_log from anon, authenticated;
