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
     and exists (
       select 1 from public.shows s
        where s.movie_title = p_movie_title
          and s.theater_name = p_theater_name
          and s.show_date = p_show_date
          and s.show_time = p_show_time
          and s.is_active = true
     )
  union all
  select sb.seat, null::timestamptz
    from public.seat_blocks sb
   where sb.movie_title = p_movie_title
     and sb.theater_name = p_theater_name
     and sb.show_date = p_show_date
     and sb.show_time = p_show_time
     and exists (
       select 1 from public.shows s
        where s.movie_title = p_movie_title
          and s.theater_name = p_theater_name
          and s.show_date = p_show_date
          and s.show_time = p_show_time
          and s.is_active = true
     );
$$;

revoke all on function public.get_show_booked_seats(text, text, text, text) from public, anon, authenticated;
grant execute on function public.get_show_booked_seats(text, text, text, text) to anon, authenticated;

drop policy if exists "Admins manage show schedule" on public.shows;
create policy "Admins insert show schedule" on public.shows
  for insert to authenticated with check (public.is_cinepass_admin());
create policy "Admins update show schedule" on public.shows
  for update to authenticated using (public.is_cinepass_admin())
  with check (public.is_cinepass_admin());
create policy "Admins delete show schedule" on public.shows
  for delete to authenticated using (public.is_cinepass_admin());

create index if not exists bookings_scanned_by_idx on public.bookings (scanned_by);
create index if not exists seat_blocks_blocked_by_idx on public.seat_blocks (blocked_by);
create index if not exists shows_created_by_idx on public.shows (created_by);
create index if not exists ticket_pricing_updated_by_idx on public.ticket_pricing (updated_by);
