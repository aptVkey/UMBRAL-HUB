-- RH: vagas publicadas no website (Carreiras), candidaturas e processo de recrutamento.
-- Só acrescenta tabelas novas: nada do que existe é alterado ou apagado.

-- Vagas. Os textos estão nas 4 línguas do site: {"pt":"…","en":"…","es":"…","fr":"…"}.
create table if not exists public.job_openings (
  id text primary key,
  slug text not null unique,
  -- draft: só no hub. published: no site, recebe candidaturas. closed: sai da lista e deixa de receber.
  status text not null default 'draft' check (status in ('draft','published','closed')),
  title jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  description jsonb not null default '{}'::jsonb,
  department text not null default '',
  employment text not null default '',
  region text not null default '',
  city text not null default '',
  property_id text references public.properties(id) on delete set null,
  position integer not null default 0,
  version integer not null default 1,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
create index if not exists job_openings_status_idx on public.job_openings (status, position);

-- Candidaturas. opening_id vazio: candidatura espontânea.
create table if not exists public.job_applications (
  id text primary key,
  opening_id text references public.job_openings(id) on delete restrict,
  stage text not null default 'new' check (stage in ('new','screening','interview1','interview2','offer','hired','declined','rejected')),
  name text not null,
  email text not null default '',
  phone text not null default '',
  message text not null default '',
  lang text not null default 'pt',
  source text not null default 'site',
  rating integer not null default 0 check (rating between 0 and 5),
  cv_key text not null default '',
  cv_name text not null default '',
  cv_size integer not null default 0,
  cv_type text not null default '',
  ip_hash text not null default '',
  email_status text not null default '',
  consent_at timestamptz,
  seen_at timestamptz,
  stage_at timestamptz not null default now(),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists job_applications_opening_idx on public.job_applications (opening_id, stage);
create index if not exists job_applications_created_idx on public.job_applications (created_at);
create index if not exists job_applications_ip_idx on public.job_applications (ip_hash, created_at);

-- Ficha do candidato: notas da equipa e mudanças de etapa.
create table if not exists public.job_application_log (
  id text primary key,
  application_id text not null references public.job_applications(id) on delete cascade,
  kind text not null check (kind in ('note','created','stage','rating','opening')),
  body text not null default '',
  by_email text not null default '',
  by_name text not null default '',
  at timestamptz not null default now()
);
create index if not exists job_application_log_app_idx on public.job_application_log (application_id, at);

alter table public.job_openings enable row level security;
alter table public.job_applications enable row level security;
alter table public.job_application_log enable row level security;
revoke all on table public.job_openings from anon, authenticated;
revoke all on table public.job_applications from anon, authenticated;
revoke all on table public.job_application_log from anon, authenticated;
