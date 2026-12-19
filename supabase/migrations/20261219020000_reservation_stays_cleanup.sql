-- Passo 2, depois de publicada a nova versão: as datas, o alojamento e o estado vivem só em reservation_rooms.
drop index public.reservation_rooms_property_dates_idx;
alter table public.reservation_rooms drop column active;
create index reservation_rooms_property_dates_idx on public.reservation_rooms (property_id, arrival, departure);
alter table public.reservations drop column property_id, drop column arrival, drop column departure, drop column status;
