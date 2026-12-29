-- Voucher (número da reserva no canal, ex.: Booking) e fatura passam a ter campo próprio, em vez de irem nas notas.
alter table public.reservations
  add column if not exists voucher text not null default '',
  add column if not exists invoice text not null default '';
