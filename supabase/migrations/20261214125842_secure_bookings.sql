-- Apply to the Supabase project configured by VITE_SUPABASE_URL.
-- Existing booking rows are retained; RLS prevents direct browser mutations.

alter table public.bookings add column if not exists payment_link_id text;
alter table public.bookings add column if not exists reservation_expires_at timestamptz;
alter table public.bookings add column if not exists status text;
alter table public.bookings add column if not exists customer_email text;

update public.bookings set status = 'confirmed' where status is null;
update public.bookings set customer_email = u.email
  from auth.users u where bookings.user_id = u.id and bookings.customer_email is null;
alter table public.bookings alter column status set default 'pending';
alter table public.bookings alter column status set not null;

create unique index if not exists bookings_show_seat_unique
  on public.bookings (movie_title, theater_name, show_date, show_time, seat)
  where status = 'confirmed';
create unique index if not exists bookings_payment_link_unique
  on public.bookings (payment_link_id) where payment_link_id is not null;
create index if not exists bookings_user_created_idx
  on public.bookings (user_id, created_at desc);

alter table public.bookings enable row level security;
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;

drop policy if exists "Users can read own bookings" on public.bookings;
create policy "Users can read own bookings"
  on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Reserve a set of seats in a single database transaction. Expired holds are
-- removed while holding a table lock, so concurrent checkouts cannot oversell.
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
language plpgsql security definer set search_path = '' as $$
declare
  v_seat text;
  v_status text;
  v_expires timestamptz;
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
    customer_name, customer_email, price, status, reservation_expires_at, created_at
  )
  select p_booking_id::text, p_user_id, p_movie_title, p_theater_name, p_show_date,
         p_show_time, seat, p_customer_name,
         (select u.email from auth.users u where u.id = p_user_id),
         p_price_per_seat::numeric / 100, 'pending', now() + interval '15 minutes', now()
    from unnest(p_seats) as selected(seat);
end;
$$;

create or replace function public.release_booking_reservation(p_booking_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.bookings
   where booking_id = p_booking_id::text and status = 'pending';
$$;

create or replace function public.confirm_booking_payment(
  p_booking_id uuid,
  p_payment_link_id text,
  p_payment_id text,
  p_amount integer
) returns void language plpgsql security definer set search_path = '' as $$
declare
  expected_amount integer;
  booking_link text;
begin
  select round(sum(b.price) * 100)::integer, min(b.payment_link_id)
    into expected_amount, booking_link
    from public.bookings b
   where b.booking_id = p_booking_id::text and b.status = 'pending'
   group by b.booking_id;
  if expected_amount is null then
    -- Razorpay may retry an already processed webhook; accept only an exact replay.
    if exists(select 1 from public.bookings where booking_id = p_booking_id::text and status = 'confirmed' and payment_id = p_payment_id) then return; end if;
    raise exception 'BOOKING_NOT_PENDING';
  end if;
  if booking_link is distinct from p_payment_link_id or expected_amount <> p_amount then
    raise exception 'PAYMENT_MISMATCH';
  end if;
  if exists (
    select 1 from public.bookings pending
    join public.bookings confirmed on confirmed.movie_title = pending.movie_title
      and confirmed.theater_name = pending.theater_name and confirmed.show_date = pending.show_date
      and confirmed.show_time = pending.show_time and confirmed.seat = pending.seat
      and confirmed.status = 'confirmed'
    where pending.booking_id = p_booking_id::text and pending.status = 'pending'
  ) then raise exception 'SEAT_ALREADY_CONFIRMED'; end if;
  perform 1 from public.bookings where booking_id = p_booking_id::text for update;
  update public.bookings
     set status = 'confirmed', payment_id = p_payment_id, reservation_expires_at = null
   where booking_id = p_booking_id::text and status = 'pending';
end;
$$;

create or replace function public.is_cinepass_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin';
$$;

create or replace function public.get_show_booked_seats(
  p_movie_title text,
  p_theater_name text,
  p_show_date text,
  p_show_time text
) returns table(seat text, reservation_expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.seat, b.reservation_expires_at
    from public.bookings b
   where auth.uid() is not null and b.movie_title = p_movie_title
     and b.theater_name = p_theater_name and b.show_date = p_show_date
     and b.show_time = p_show_time
     and (b.status = 'confirmed' or (b.status = 'pending' and b.reservation_expires_at > now()));
$$;
revoke all on function public.get_show_booked_seats(text, text, text, text) from public, anon;
grant execute on function public.get_show_booked_seats(text, text, text, text) to authenticated;

revoke all on function public.reserve_booking_seats(uuid, uuid, text, text, text, text, text[], text, integer, integer) from public, anon, authenticated;
revoke all on function public.release_booking_reservation(uuid) from public, anon, authenticated;
revoke all on function public.confirm_booking_payment(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_booking_seats(uuid, uuid, text, text, text, text, text[], text, integer, integer) to service_role;
grant execute on function public.release_booking_reservation(uuid) to service_role;
grant execute on function public.confirm_booking_payment(uuid, text, text, integer) to service_role;

create or replace function public.set_booking_payment_link(p_booking_id uuid, p_payment_link_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  update public.bookings set payment_link_id = p_payment_link_id
   where booking_id = p_booking_id::text and status = 'pending';
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'BOOKING_NOT_PENDING'; end if;
end;
$$;
revoke all on function public.set_booking_payment_link(uuid, text) from public, anon, authenticated;
grant execute on function public.set_booking_payment_link(uuid, text) to service_role;
revoke all on function public.is_cinepass_admin() from public, anon;
grant execute on function public.is_cinepass_admin() to authenticated;

drop policy if exists "Admins can delete bookings" on public.bookings;
drop policy if exists "Anyone can view booked seats" on public.bookings;
drop policy if exists "Authenticated users can insert bookings" on public.bookings;
create policy "Admins can delete bookings"
  on public.bookings for delete to authenticated using (public.is_cinepass_admin());

-- Use app_metadata for authorization. Set this claim for the intended admin
-- from the Supabase dashboard/server, never from user-editable user_metadata.
