-- Seat availability is non-sensitive and must be visible before sign-in.
-- The function returns only seat labels and hold expiry, never customer/payment data.
create or replace function public.get_show_booked_seats(
  p_movie_title text,
  p_theater_name text,
  p_show_date text,
  p_show_time text
) returns table(seat text, reservation_expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.seat, b.reservation_expires_at
    from public.bookings b
   where b.movie_title = p_movie_title
     and b.theater_name = p_theater_name
     and b.show_date = p_show_date
     and b.show_time = p_show_time
     and (b.status = 'confirmed'
       or (b.status = 'pending' and b.reservation_expires_at > now()))
  union all
  select sb.seat, null::timestamptz
    from public.seat_blocks sb
   where sb.movie_title = p_movie_title
     and sb.theater_name = p_theater_name
     and sb.show_date = p_show_date
     and sb.show_time = p_show_time;
$$;

revoke all on function public.get_show_booked_seats(text, text, text, text) from public;
grant execute on function public.get_show_booked_seats(text, text, text, text) to anon, authenticated;
