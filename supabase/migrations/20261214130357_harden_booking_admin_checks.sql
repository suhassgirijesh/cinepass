-- The admin helper only reads the request JWT and does not need elevated rights.
create or replace function public.is_cinepass_admin()
returns boolean language sql stable set search_path = '' as $$
  select (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin';
$$;
revoke all on function public.is_cinepass_admin() from public, anon;
grant execute on function public.is_cinepass_admin() to authenticated;

drop policy if exists "Users can read own bookings" on public.bookings;
create policy "Users can read own bookings"
  on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));
