drop index if exists public.bookings_payment_link_unique;
create index if not exists bookings_payment_link_lookup_idx
  on public.bookings (payment_link_id)
  where payment_link_id is not null;
