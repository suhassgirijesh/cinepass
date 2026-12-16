alter table public.bookings
  add column if not exists payment_method text not null default 'razorpay';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'bookings_payment_method_check'
       and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_payment_method_check
      check (payment_method in ('razorpay', 'cash'));
  end if;
end;
$$;

create index if not exists bookings_confirmed_customer_email_idx
  on public.bookings (lower(customer_email))
  where status = 'confirmed';

drop policy if exists "Users can read own bookings" on public.bookings;
create policy "Users can read own bookings"
  on public.bookings for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      lower(customer_email) = lower((select auth.jwt() ->> 'email'))
      and (
        (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
        or (select auth.jwt() -> 'app_metadata' -> 'providers') ? 'google'
      )
    )
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

create or replace function public.create_admin_cash_booking(
  p_booking_id uuid,
  p_show_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_seats text[]
) returns table(total_amount numeric, linked_user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_show record;
  v_price integer;
  v_user_id uuid;
  v_seat text;
  v_email text;
begin
  if p_booking_id is null or p_show_id is null
    or p_customer_name is null or length(trim(p_customer_name)) not between 1 and 120
    or p_customer_email is null or length(trim(p_customer_email)) not between 3 and 254
    or p_customer_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_seats is null or cardinality(p_seats) < 1 or cardinality(p_seats) > 10
    or cardinality(p_seats) <> (select count(distinct seat) from unnest(p_seats) as seats(seat)) then
    raise exception 'INVALID_CASH_BOOKING';
  end if;

  select s.movie_title, s.theater_name, s.show_date, s.show_time
    into v_show
    from public.shows s
   where s.id = p_show_id and s.is_active = true
   for share;
  if not found then raise exception 'SHOW_UNAVAILABLE'; end if;

  lock table public.bookings in share row exclusive mode;
  delete from public.bookings
   where status = 'pending' and reservation_expires_at <= now();

  select tp.price_paise into v_price
    from public.ticket_pricing tp
   where tp.singleton = true
   for share;
  if v_price is null or v_price < 1 then raise exception 'TICKET_PRICE_NOT_CONFIGURED'; end if;

  foreach v_seat in array p_seats loop
    if v_seat !~ '^[A-H]([1-9]|1[0-2])$' then raise exception 'INVALID_SEAT'; end if;
    if exists (
      select 1 from public.seat_blocks sb
       where sb.movie_title = v_show.movie_title
         and sb.theater_name = v_show.theater_name
         and sb.show_date = v_show.show_date
         and sb.show_time = v_show.show_time
         and sb.seat = v_seat
    ) then raise exception 'SEAT_UNAVAILABLE'; end if;
    if exists (
      select 1 from public.bookings b
       where b.movie_title = v_show.movie_title
         and b.theater_name = v_show.theater_name
         and b.show_date = v_show.show_date
         and b.show_time = v_show.show_time
         and b.seat = v_seat
         and (b.status = 'confirmed' or (b.status = 'pending' and b.reservation_expires_at > now()))
    ) then raise exception 'SEAT_UNAVAILABLE'; end if;
  end loop;

  v_email := lower(trim(p_customer_email));
  select u.id into v_user_id
    from auth.users u
   where lower(u.email) = v_email
     and u.email_confirmed_at is not null
     and (
       u.raw_app_meta_data ->> 'provider' = 'google'
       or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
     )
   order by u.created_at desc
   limit 1;

  insert into public.bookings (
    booking_id, user_id, movie_title, theater_name, show_date, show_time,
    seat, customer_name, customer_email, price, status, payment_method,
    reservation_expires_at, created_at
  )
  select p_booking_id::text, v_user_id, v_show.movie_title, v_show.theater_name,
         v_show.show_date, v_show.show_time, selected.seat, trim(p_customer_name),
         v_email, v_price::numeric / 100, 'confirmed', 'cash', null, now()
    from unnest(p_seats) as selected(seat);

  return query select (v_price::numeric / 100) * cardinality(p_seats), v_user_id;
end;
$$;

revoke all on function public.create_admin_cash_booking(uuid, uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.create_admin_cash_booking(uuid, uuid, text, text, text[]) to service_role;
