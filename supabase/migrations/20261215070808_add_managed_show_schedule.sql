create table public.shows (
  id uuid primary key default gen_random_uuid(),
  movie_title text not null check (length(trim(movie_title)) between 1 and 160),
  theater_name text not null check (length(trim(theater_name)) between 1 and 160),
  show_date text not null check (show_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  show_time text not null check (length(trim(show_time)) between 1 and 40),
  format text not null default '2D • Digital' check (length(trim(format)) between 1 and 80),
  booking_opens_at timestamptz,
  booking_closes_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  constraint show_booking_window_valid check (
    booking_opens_at is null or booking_closes_at is null or booking_opens_at < booking_closes_at
  ),
  constraint shows_unique_slot unique (movie_title, theater_name, show_date, show_time)
);

alter table public.shows enable row level security;
revoke all on public.shows from anon, authenticated;
grant select on public.shows to anon, authenticated;
grant insert, update, delete on public.shows to authenticated;

create policy "Active shows are public"
  on public.shows for select to anon using (is_active);
create policy "Users can read show schedule"
  on public.shows for select to authenticated using (true);
create policy "Admins manage show schedule"
  on public.shows for all to authenticated
  using (public.is_cinepass_admin())
  with check (public.is_cinepass_admin());

create index shows_public_schedule_idx
  on public.shows (movie_title, show_date, theater_name, show_time)
  where is_active;

insert into public.shows (movie_title, theater_name, show_date, show_time, format)
values
  ('C.O.D.E', 'SRV Theatre, Malleshwaram', '2026-12-26', '02:10 PM', '2D • Digital'),
  ('C.O.D.E', 'SRV Theatre, Malleshwaram', '2026-12-26', '03:30 PM', '2D • Digital')
on conflict (movie_title, theater_name, show_date, show_time) do nothing;
