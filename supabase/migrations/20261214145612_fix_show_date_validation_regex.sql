alter table public.seat_blocks
  drop constraint if exists seat_blocks_show_date_check;
alter table public.seat_blocks
  add constraint seat_blocks_show_date_check
  check (show_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

create or replace function public.reserve_booking_seats_v2(
  p_booking_id uuid,
  p_user_id uuid,
  p_movie_title text,
  p_theater_name text,
  p_show_date text,
  p_show_time text,
  p_seats text[],
  p_customer_name text
) returns table(price_paise integer, total_amount_paise integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_seat text;
  v_status text;
  v_expires timestamptz;
  v_price integer;
begin
  if p_user_id is null or p_movie_title is null or length(p_movie_title) > 160
    or p_theater_name is null or length(p_theater_name) > 160
    or p_customer_name is null or length(trim(p_customer_name)) = 0
    or length(p_customer_name) > 120
    or p_show_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or p_show_time is null or length(p_show_time) > 40
    or cardinality(p_seats) < 1 or cardinality(p_seats) > 10
    or cardinality(p_seats) <> (select count(distinct s) from unnest(p_seats) as seats(s)) then
    raise exception 'INVALID_BOOKING';
  end if;

  lock table public.bookings in share row exclusive mode;
  delete from public.bookings
   where status = 'pending' and reservation_expires_at <= now();

  select tp.price_paise into v_price
    from public.ticket_pricing tp where tp.singleton = true for share;
  if v_price is null then raise exception 'TICKET_PRICE_NOT_CONFIGURED'; end if;

  foreach v_seat in array p_seats loop
    if v_seat !~ '^[A-H]([1-9]|1[0-2])$' then raise exception 'INVALID_SEAT'; end if;
    if exists (
      select 1 from public.seat_blocks sb
       where sb.movie_title = p_movie_title and sb.theater_name = p_theater_name
         and sb.show_date = p_show_date and sb.show_time = p_show_time and sb.seat = v_seat
    ) then raise exception 'SEAT_UNAVAILABLE'; end if;
    select b.status, b.reservation_expires_at into v_status, v_expires
      from public.bookings b
       where b.movie_title = p_movie_title and b.theater_name = p_theater_name
         and b.show_date = p_show_date and b.show_time = p_show_time and b.seat = v_seat
       limit 1;
    if found and (v_status <> 'pending' or v_expires > now()) then
      raise exception 'SEAT_UNAVAILABLE';
    end if;
    if found then
      update public.bookings b set reservation_expires_at = now() + interval '25 minutes'
       where b.movie_title = p_movie_title and b.theater_name = p_theater_name
         and b.show_date = p_show_date and b.show_time = p_show_time and b.seat = v_seat
         and b.status = 'pending' and b.reservation_expires_at <= now();
    end if;
  end loop;

  insert into public.bookings (
    booking_id, user_id, movie_title, theater_name, show_date, show_time, seat,
    customer_name, customer_email, price, status, reservation_expires_at, created_at
  )
  select p_booking_id::text, p_user_id, p_movie_title, p_theater_name,
         p_show_date, p_show_time, selected.seat, trim(p_customer_name),
         (select u.email from auth.users u where u.id = p_user_id),
         v_price::numeric / 100, 'pending', now() + interval '25 minutes', now()
    from unnest(p_seats) as selected(seat);

  return query select v_price, v_price * cardinality(p_seats);
end;
$$;
