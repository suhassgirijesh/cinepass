-- Consolidate ticket QR scanning to one shared ticket_token per booking_id purchase.

drop index if exists public.bookings_ticket_token_unique;

with canonical_tokens as (
  select booking_id, min(ticket_token::text)::uuid as shared_token
    from public.bookings
   group by booking_id
)
update public.bookings b
   set ticket_token = ct.shared_token
  from canonical_tokens ct
 where b.booking_id = ct.booking_id
   and b.ticket_token is distinct from ct.shared_token;

create index if not exists bookings_ticket_token_idx
  on public.bookings (ticket_token);

create index if not exists bookings_booking_id_idx
  on public.bookings (booking_id);

create or replace function public.reserve_booking_seats(
  p_booking_id uuid,
  p_user_id uuid,
  p_movie_title text,
  p_theater_name text,
  p_show_date text,
  p_show_time text,
  p_seats text[],
  p_customer_name text,
  p_amount integer,
  p_price_per_seat integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat text;
  v_status text;
  v_expires timestamptz;
  v_ticket_token uuid := gen_random_uuid();
begin
  if p_user_id is null or p_show_date !~ '^\d{4}-\d{2}-\d{2}$' or cardinality(p_seats) < 1 or cardinality(p_seats) > 10
    or p_amount <> p_price_per_seat * cardinality(p_seats) then
    raise exception 'INVALID_BOOKING';
  end if;
  lock table public.bookings in share row exclusive mode;
  delete from public.bookings
   where status = 'pending' and reservation_expires_at <= now();
  foreach v_seat in array p_seats loop
    if v_seat !~ '^[A-H]([1-9]|1[0-2])$' then raise exception 'INVALID_SEAT'; end if;
    select b.status, b.reservation_expires_at into v_status, v_expires
      from public.bookings b
       where b.movie_title = p_movie_title and b.theater_name = p_theater_name
         and b.show_date = p_show_date and b.show_time = p_show_time
         and b.seat = v_seat
      limit 1;
    if found and (v_status <> 'pending' or v_expires > now()) then raise exception 'SEAT_UNAVAILABLE'; end if;
    if found then
      update public.bookings b set reservation_expires_at = now() + interval '15 minutes'
       where b.movie_title = p_movie_title and b.theater_name = p_theater_name
         and b.show_date = p_show_date and b.show_time = p_show_time and b.seat = v_seat
         and b.status = 'pending' and b.reservation_expires_at <= now();
    end if;
  end loop;
  insert into public.bookings (
    booking_id, user_id, movie_title, theater_name, show_date, show_time, seat,
    customer_name, customer_email, price, status, reservation_expires_at, created_at, ticket_token
  )
  select p_booking_id::text, p_user_id, p_movie_title, p_theater_name, p_show_date,
         p_show_time, selected.seat, p_customer_name,
         (select u.email from auth.users u where u.id = p_user_id),
         p_price_per_seat::numeric / 100, 'pending', now() + interval '15 minutes', now(), v_ticket_token
    from unnest(p_seats) as selected(seat);
end;
$$;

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
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat text;
  v_status text;
  v_expires timestamptz;
  v_price integer;
  v_ticket_token uuid := gen_random_uuid();
begin
  if p_user_id is null or p_movie_title is null or length(p_movie_title) > 160
    or p_theater_name is null or length(p_theater_name) > 160
    or p_customer_name is null or length(trim(p_customer_name)) = 0 or length(p_customer_name) > 120
    or p_show_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or p_show_time is null or length(p_show_time) > 40
    or cardinality(p_seats) < 1 or cardinality(p_seats) > 10
    or cardinality(p_seats) <> (select count(distinct s) from unnest(p_seats) as seats(s)) then
    raise exception 'INVALID_BOOKING';
  end if;

  lock table public.bookings in share row exclusive mode;
  delete from public.bookings where status = 'pending' and reservation_expires_at <= now();

  select tp.price_paise into v_price from public.ticket_pricing tp where tp.singleton = true for share;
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
    customer_name, customer_email, price, status, reservation_expires_at, created_at, ticket_token
  )
  select p_booking_id::text, p_user_id, p_movie_title, p_theater_name, p_show_date,
         p_show_time, selected.seat, trim(p_customer_name),
         (select u.email from auth.users u where u.id = p_user_id),
         v_price::numeric / 100, 'pending', now() + interval '25 minutes', now(), v_ticket_token
    from unnest(p_seats) as selected(seat);

  return query select v_price, v_price * cardinality(p_seats);
end;
$$;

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
  v_ticket_token uuid := gen_random_uuid();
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
    reservation_expires_at, created_at, ticket_token
  )
  select p_booking_id::text, v_user_id, v_show.movie_title, v_show.theater_name,
         v_show.show_date, v_show.show_time, selected.seat, trim(p_customer_name),
         v_email, v_price::numeric / 100, 'confirmed', 'cash', null, now(), v_ticket_token
    from unnest(p_seats) as selected(seat);

  return query select (v_price::numeric / 100) * cardinality(p_seats), v_user_id;
end;
$$;

create or replace function public.scan_cinepass_ticket(
  p_ticket_token uuid,
  p_scanned_by uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id text;
  v_seats text[];
  v_movie_title text;
  v_theater_name text;
  v_show_date text;
  v_show_time text;
  v_customer_name text;
  v_member_count integer;
  v_unscanned_count integer;
  v_last_scanned_at timestamptz;
  v_scanned_now timestamptz;
begin
  select b.booking_id
    into v_booking_id
    from public.bookings b
   where b.ticket_token = p_ticket_token
   limit 1;

  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  perform 1
    from public.bookings b
   where b.booking_id = v_booking_id
     for update;

  select
    array_agg(b.seat order by regexp_replace(b.seat, '[0-9]+$', ''), nullif(substring(b.seat from '[0-9]+$'), '')::integer nulls last, b.seat),
    min(b.movie_title),
    min(b.theater_name),
    min(b.show_date),
    min(b.show_time),
    min(b.customer_name),
    count(*)::integer,
    count(*) filter (where b.scanned_at is null)::integer,
    max(b.scanned_at)
    into
      v_seats,
      v_movie_title,
      v_theater_name,
      v_show_date,
      v_show_time,
      v_customer_name,
      v_member_count,
      v_unscanned_count,
      v_last_scanned_at
    from public.bookings b
   where b.booking_id = v_booking_id
     and b.status = 'confirmed';

  if coalesce(v_member_count, 0) = 0 then
    return jsonb_build_object('status', 'not_confirmed');
  end if;

  if v_unscanned_count = 0 then
    return jsonb_build_object(
      'status', 'already_scanned',
      'scanned_at', v_last_scanned_at,
      'booking_id', v_booking_id,
      'customer_name', v_customer_name,
      'member_count', v_member_count,
      'seats', to_jsonb(v_seats),
      'seat', array_to_string(v_seats, ', '),
      'movie_title', v_movie_title,
      'theater_name', v_theater_name,
      'show_date', v_show_date,
      'show_time', v_show_time
    );
  end if;

  v_scanned_now := now();
  update public.bookings b
     set scanned_at = v_scanned_now,
         scanned_by = p_scanned_by
   where b.booking_id = v_booking_id
     and b.status = 'confirmed'
     and b.scanned_at is null;

  return jsonb_build_object(
    'status', 'valid',
    'movie_title', v_movie_title,
    'theater_name', v_theater_name,
    'show_date', v_show_date,
    'show_time', v_show_time,
    'seat', array_to_string(v_seats, ', '),
    'seats', to_jsonb(v_seats),
    'member_count', v_member_count,
    'customer_name', v_customer_name,
    'booking_id', v_booking_id,
    'scanned_at', v_scanned_now
  );
end;
$$;

revoke all on function public.reserve_booking_seats(uuid, uuid, text, text, text, text, text[], text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_booking_seats(uuid, uuid, text, text, text, text, text[], text, integer, integer) to service_role;

revoke all on function public.reserve_booking_seats_v2(uuid, uuid, text, text, text, text, text[], text) from public, anon, authenticated;
grant execute on function public.reserve_booking_seats_v2(uuid, uuid, text, text, text, text, text[], text) to service_role;

revoke all on function public.create_admin_cash_booking(uuid, uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.create_admin_cash_booking(uuid, uuid, text, text, text[]) to service_role;

revoke all on function public.scan_cinepass_ticket(uuid, uuid) from public, anon, authenticated;
grant execute on function public.scan_cinepass_ticket(uuid, uuid) to service_role;
