-- Auditoria: fecho de caixa. Cruza os ficheiros diários do PMS com talões TPA, contagens de dinheiro,
-- transferências confirmadas à mão e o relatório de pagamentos da Booking.
-- Só acrescenta tabelas novas; nada do que existe é alterado. Não há nenhuma tabela para extratos bancários.
-- Todas as tabelas ficam fechadas ao público: só o servidor do Hub as lê, depois de confirmar o acesso à Auditoria.

-- Um dia de caixa. `summary` guarda os números já calculados, para a lista de dias abrir depressa.
create table if not exists public.audit_days (
  day date primary key,
  status text not null default 'open' check (status in ('open','closed')),
  summary jsonb not null default '{}'::jsonb,
  closed_by text not null default '',
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Que ficheiros já foram importados (só o registo: o ficheiro original não é guardado).
create table if not exists public.audit_files (
  kind text not null check (kind in ('diary','invoices','checkouts','checkins','invoices_checkout','invoices_checkin','booking')),
  day date not null,
  name text not null default '',
  rows integer not null default 0,
  cents bigint not null default 0,
  declared jsonb not null default '{}'::jsonb,
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (kind, day)
);

-- Movimentos do diário de caixa. O identificador é calculado a partir da linha, por isso importar outra vez não duplica.
create table if not exists public.audit_moves (
  id text primary key,
  day date not null,
  user_code text not null default '',
  method text not null default '',
  method_name text not null default '',
  time text not null default '',
  doc text not null default '',
  doc_day date,
  room text not null default '',
  guest text not null default '',
  cents bigint not null,
  cashbox text not null default '',
  reason text not null default ''
);
create index if not exists audit_moves_day_idx on public.audit_moves (day);
create index if not exists audit_moves_doc_idx on public.audit_moves (doc);

-- Linhas das faturas (uma por documento, reserva, quarto e meio de pagamento).
create table if not exists public.audit_invoices (
  id text primary key,
  doc text not null,
  doc_day date not null,
  resno text not null,
  house text not null default '',
  room text not null default '',
  guest text not null default '',
  checkin date,
  checkout date,
  cents bigint not null,
  method text not null default ''
);
create index if not exists audit_invoices_day_idx on public.audit_invoices (doc_day);
create index if not exists audit_invoices_res_idx on public.audit_invoices (resno);
create index if not exists audit_invoices_doc_idx on public.audit_invoices (doc);

-- Reservas do PMS (uma linha por quarto). `settled` fica verdadeiro quando o faturado bate com o total.
create table if not exists public.audit_stays (
  id text primary key,
  resno text not null,
  unit text not null default '',
  guest text not null default '',
  agency text not null default '',
  market text not null default '',
  booking_ref text not null default '',
  pax integer not null default 0,
  checkin date,
  checkout date,
  cents bigint not null default 0,
  status text not null default '',
  settled boolean not null default false
);
create index if not exists audit_stays_res_idx on public.audit_stays (resno);
create index if not exists audit_stays_ref_idx on public.audit_stays (booking_ref) where booking_ref <> '';
create index if not exists audit_stays_open_idx on public.audit_stays (checkout) where not settled;

-- Terminais TPA e as caixas do PMS onde os pagamentos deles são lançados.
create table if not exists public.audit_terminals (
  id text primary key,
  name text not null default '',
  cashboxes jsonb not null default '[]'::jsonb
);

-- Fotografias de talões. O ficheiro fica no armazenamento privado; `purged_at` marca quando foi apagado.
create table if not exists public.audit_slip_files (
  id text primary key,
  key text not null,
  type text not null default 'image/jpeg',
  size integer not null default 0,
  read_status text not null default 'reading' check (read_status in ('reading','done','failed')),
  read_error text not null default '',
  sent_email text not null default '',
  sent_name text not null default '',
  sent_at timestamptz not null default now(),
  purged_at timestamptz
);
create index if not exists audit_slip_files_sent_idx on public.audit_slip_files (sent_email, sent_at desc);

-- Talões lidos (uma fotografia pode ter vários). `day` é o dia de caixa a que pertence.
create table if not exists public.audit_slips (
  id text primary key,
  file_id text not null references public.audit_slip_files(id) on delete cascade,
  kind text not null check (kind in ('purchase','closing')),
  day date,
  terminal text not null default '',
  slip_day date,
  time text not null default '',
  cents bigint,
  brand text not null default '',
  last4 text not null default '',
  resno text not null default '',
  purchases integer,
  status text not null default 'review' check (status in ('review','confirmed')),
  dup_of text,
  -- Movimentos escolhidos à mão; vazio quando a ligação é automática.
  moves jsonb,
  confirmed_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_slips_day_idx on public.audit_slips (day);
create index if not exists audit_slips_file_idx on public.audit_slips (file_id);

-- Confirmações à mão de quem viu o dinheiro no banco (transferências, Stripe...).
create table if not exists public.audit_checks (
  move_id text primary key,
  by_email text not null default '',
  by_name text not null default '',
  at timestamptz not null default now()
);

-- Pagamentos da Booking: cada transferência (payout) e as reservas que ela paga.
create table if not exists public.audit_payouts (
  id text primary key,
  paid_on date not null,
  confirmed_by text not null default '',
  confirmed_at timestamptz
);
create table if not exists public.audit_payout_lines (
  id text primary key,
  payout_id text not null references public.audit_payouts(id) on delete cascade,
  ref text not null,
  guest text not null default '',
  checkin date,
  checkout date,
  gross_cents bigint,
  net_cents bigint
);
create index if not exists audit_payout_lines_ref_idx on public.audit_payout_lines (ref);
create index if not exists audit_payout_lines_payout_idx on public.audit_payout_lines (payout_id);

-- Contagem do dinheiro, por caixa e por dia.
create table if not exists public.audit_cash_counts (
  day date not null,
  cashbox text not null,
  cents bigint not null,
  counts jsonb not null default '{}'::jsonb,
  note text not null default '',
  by_email text not null default '',
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (day, cashbox)
);

-- O que está por resolver ou a aguardar. É recalculado sempre que entra informação nova; desaparece quando bate certo.
create table if not exists public.audit_issues (
  key text primary key,
  scope text not null check (scope in ('day','stay')),
  type text not null,
  level text not null check (level in ('error','warn','info')),
  day date not null,
  due date,
  resno text not null default '',
  cashbox text not null default '',
  user_code text not null default '',
  cents bigint not null default 0,
  title text not null,
  detail text not null default ''
);
create index if not exists audit_issues_day_idx on public.audit_issues (day);
create index if not exists audit_issues_scope_idx on public.audit_issues (scope, level);

-- Diferenças justificadas, com nota obrigatória. Ficam à parte para sobreviverem ao recálculo.
create table if not exists public.audit_notes (
  issue_key text primary key,
  note text not null,
  by_name text not null default '',
  at timestamptz not null default now()
);

-- Quem fez o quê: importações, confirmações, correções, fechos e reaberturas.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  day date,
  body text not null,
  by_email text not null default '',
  by_name text not null default '',
  at timestamptz not null default now()
);
create index if not exists audit_log_day_idx on public.audit_log (day, at desc);

-- Regras: meios de pagamento, prazos por agência, taxa turística e tempo de guarda das fotografias.
create table if not exists public.audit_settings (
  id text primary key default 'main' check (id = 'main'),
  payload jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['audit_days','audit_files','audit_moves','audit_invoices','audit_stays','audit_terminals','audit_slip_files','audit_slips','audit_checks','audit_payouts','audit_payout_lines','audit_cash_counts','audit_issues','audit_notes','audit_log','audit_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Terminais identificados nos talões da amostra. Podem ser corrigidos em Auditoria > Configuração.
insert into public.audit_terminals (id, name, cashboxes) values
  ('01401399','Vale de Carros','["VALECARROS"]'),
  ('01401573','ImperHotel','["IMPERHOTEL"]'),
  ('01595874','ImperHotel 2','["IMPERHOTEL"]'),
  ('01621119','ImperHotel (bar)','["IMPERHOTEL"]'),
  ('01401563','Villa Fátima','["VILLAFATIM"]'),
  ('01638425','Portimão Center','["PTCENTER"]'),
  ('01401625','Eira Sol','["EIRASOL"]'),
  ('01401347','Huma / Reservas','["Huma Hotel","RESERVAS"]'),
  ('01401532','Quinta das Varandas','["QTVARANDAS"]')
on conflict (id) do nothing;
