-- Afiliados: data de check-out nos resultados registados. Os resultados antigos ficam sem data.
alter table public.collaborator_results add column if not exists checkout text;
