-- Uma reserva passa a ter várias paragens (alojamento + datas + quartos), cada uma com o seu estado.
-- Passo 1: só acrescenta, para a versão anterior da app continuar a funcionar até à publicação.
alter table public.reservation_rooms add column status text not null default 'confirmed'
  constraint reservation_rooms_status check (status in ('pending','confirmed','checked_in','checked_out','no_show','cancelled'));
update public.reservation_rooms set status = 'cancelled' where not active;
-- "Não compareceu" e "Cancelada" libertam o quarto; todos os outros estados ocupam-no.
alter table public.reservation_rooms add constraint reservation_rooms_one_per_night
  exclude using gist (unit_id with =, daterange(arrival, departure) with &&) where (status not in ('no_show','cancelled'));
alter table public.reservation_rooms drop constraint reservation_rooms_no_overlap;
alter table public.reservations alter column property_id drop not null, alter column arrival drop not null, alter column departure drop not null;
-- Grupos: o total de pessoas pode passar de 50.
alter table public.reservations drop constraint reservations_adults_check, drop constraint reservations_children_check;
alter table public.reservations add constraint reservations_people check (adults between 1 and 2000 and children between 0 and 2000);

-- Dados do cliente pedidos no Boletim de Alojamento (SIBA). `country` é o país de residência.
alter table public.guests
  add column nationality text not null default '',
  add column birth_date date,
  add column birth_place text not null default '',
  add column document_type text not null default '' constraint guests_document_type check (document_type in ('','id','passport','other')),
  add column document_number text not null default '',
  add column document_country text not null default '',
  add column city text not null default '';
