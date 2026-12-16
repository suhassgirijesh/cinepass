alter table public.bookings
  add column if not exists razorpay_order_id text;

create index if not exists bookings_razorpay_order_id_idx
  on public.bookings (razorpay_order_id)
  where razorpay_order_id is not null;

create or replace function public.set_booking_payment_link_details(
  p_booking_id uuid,
  p_payment_link_id text,
  p_razorpay_order_id text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  if p_booking_id is null
    or p_payment_link_id is null or length(trim(p_payment_link_id)) not between 1 and 80
    or p_razorpay_order_id is null or length(trim(p_razorpay_order_id)) not between 1 and 80 then
    raise exception 'INVALID_PAYMENT_LINK_DETAILS';
  end if;

  update public.bookings
     set payment_link_id = trim(p_payment_link_id),
         razorpay_order_id = trim(p_razorpay_order_id)
   where booking_id = p_booking_id::text
     and status = 'pending';
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'BOOKING_NOT_PENDING'; end if;
end;
$$;

revoke all on function public.set_booking_payment_link_details(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.set_booking_payment_link_details(uuid, text, text)
  to service_role;
