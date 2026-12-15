-- Coordenadas obtidas por geocodificação (OpenStreetMap/Nominatim) para mostrar a distância
-- entre o alojamento e as recomendações no livro de informações. Uma linha por pesquisa;
-- lat/lng a null = pesquisa sem resultado (volta a tentar passado algum tempo).
create table if not exists public.geo_cache (
  query text primary key,
  lat double precision,
  lng double precision,
  updated_at text not null
);
alter table public.geo_cache enable row level security;
revoke all on table public.geo_cache from anon, authenticated;
