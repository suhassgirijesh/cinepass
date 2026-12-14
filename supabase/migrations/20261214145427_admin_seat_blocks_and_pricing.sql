-- Ticket prices are stored in integer paise. The browser may read the current
-- price, but the reservation RPC reads it again and snapshots it on each seat.
create table public.ticket_pricing (
  singleton boolean primary key default true check (singleton),
  price_paise integer not null check (price_paise between 100 and 10000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.ticket_pricing (singleton, price_paise)
values (true, 15000)
on conflict (singleton) do nothing;

alter table public.ticket_pricing enable row level security;
revoke all on public.ticket_pricing from anon, authenticated;
grant select on public.ticket_pricing to anon, authenticated;
grant update on public.ticket_pricing to authenticated;

create policy "Ticket price is public"
  on public.ticket_pricing for select to anon, authenticated using (true);
create policy "Admins manage ticket price"
  on public.ticket_pricing for update to authenticated
  using (public.is_cinepass_admin())
  with check (public.is_cinepass_admin());

create table public.seat_blocks (
  movie_title text not null,
  theater_name text not null,
  show_date text not null check (show_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  show_time text not null,
  seat text not null check (seat ~ '^[A-H]([1-9]|1[0-2])$'),
  blocked_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (movie_title, theater_name, show_date, show_time, seat)
);

alter table public.seat_blocks enable row level security;
revoke all on public.seat_blocks from anon, authenticated;
grant select, insert, delete on public.seat_blocks to authenticated;

create policy "Admins manage seat blocks"
  on public.seat_blocks for all to authenticated
  using (public.is_cinepass_admin())
  with check (public.is_cinepass_admin());

-- Serialize manual blocks with booking reservations and reject attempts to
-- block a seat which is already sold or held by a customer.
create or replace function public.validate_seat_block()
returns trigger language plpgsql set search_path = '' as $$
begin
  lock table public.bookings in share row exclusive mode;
  if exists (
    select 1 from public.bookings b
     where b.movie_title = new.movie_title
       and b.theater_name = new.theater_name
       and b.show_date = new.show_date
       and b.show_time = new.show_time
       and b.seat = new.seat
       and (b.status = 'confirmed'
         or (b.status = 'pending' and b.reservation_expires_at > now()))
  ) then
    raise exception 'SEAT_UNAVAILABLE';
  end if;
  return new;
end;
$$;

create trigger seat_blocks_validate_availability
before insert on public.seat_blocks
for each row execute function public.validate_seat_block();

create index seat_blocks_show_idx
  on public.seat_blocks (movie_title, theater_name, show_date, show_time);

-- The public booking view combines confirmed bookings, live holds, and admin
-- blocks. It reveals only seat labels for the requested show.
create or replace function public.get_show_booked_seats(
  p_movie_title text,
  p_theater_name text,
  p_show_date text,
  p_show_time text
) returns table(seat text, reservation_expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.seat, b.reservation_expires_at
    from public.bookings b
   where auth.uid() is not null
     and b.movie_title = p_movie_title
     and b.theater_name = p_theater_name
     and b.show_date = p_show_date
     and b.show_time = p_show_time
     and (b.status = 'confirmed'
       or (b.status = 'pending' and b.reservation_expires_at > now()))
  union all
  select sb.seat, null::timestamptz
    from public.seat_blocks sb
   where auth.uid() is not null
     and sb.movie_title = p_movie_title
     and sb.theater_name = p_theater_name
     and sb.show_date = p_show_date
     and sb.show_time = p_show_time;
$$;
revoke all on function public.get_show_booked_seats(text, text, text, text) from public, anon;
grant execute on function public.get_show_booked_seats(text, text, text, text) to authenticated;

-- Calculate the price from Supabase inside the same transaction that reserves
-- the seats. The caller cannot submit or alter a ticket amount.
create function public.reserve_booking_seats_v2(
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

revoke all on function public.reserve_booking_seats_v2(uuid, uuid, text, text, text, text, text[], text) from public, anon, authenticated;
grant execute on function public.reserve_booking_seats_v2(uuid, uuid, text, text, text, text, text[], text) to service_role;
