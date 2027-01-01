-- 1. Store exact Razorpay commission (fee + GST tax) once per payment_id
-- so multi-seat orders never double-count processing deductions.
create table if not exists public.payment_fees (
  payment_id text primary key,
  booking_id text not null,
  amount_paise integer not null check (amount_paise >= 0),
  fee_paise integer not null check (fee_paise >= 0),
  tax_paise integer not null default 0 check (tax_paise >= 0),
  net_paise integer not null,
  method text,
  fetched_at timestamptz not null default now(),
  constraint payment_fees_payment_id_check check (length(trim(payment_id)) between 1 and 100),
  constraint payment_fees_booking_id_check check (length(trim(booking_id)) between 1 and 100)
);

create index if not exists payment_fees_booking_id_idx
  on public.payment_fees (booking_id);

alter table public.payment_fees enable row level security;

revoke all on table public.payment_fees from public, anon, authenticated;
grant select on table public.payment_fees to authenticated;
grant all on table public.payment_fees to service_role;

drop policy if exists "Admins select payment fees" on public.payment_fees;
create policy "Admins select payment fees"
  on public.payment_fees for select to authenticated
  using ((select public.is_cinepass_admin()));

-- 2. Store standalone audience feedback submissions; public insert, admin read/manage.
create table if not exists public.feedbacks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  rating smallint not null,
  show_label text,
  message text not null,
  user_id uuid references auth.users(id) on delete set null,
  is_reviewed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint feedbacks_name_check check (length(trim(name)) between 1 and 120 and length(name) <= 120),
  constraint feedbacks_email_check check (
    email is null
    or (
      length(trim(email)) between 3 and 254
      and length(email) <= 254
      and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
  ),
  constraint feedbacks_rating_check check (rating between 1 and 5),
  constraint feedbacks_show_label_check check (
    show_label is null
    or (length(trim(show_label)) between 1 and 160 and length(show_label) <= 160)
  ),
  constraint feedbacks_message_check check (length(trim(message)) between 1 and 2000 and length(message) <= 2000)
);

create index if not exists feedbacks_user_id_idx
  on public.feedbacks (user_id);

create index if not exists feedbacks_created_at_idx
  on public.feedbacks (created_at desc);

alter table public.feedbacks enable row level security;

revoke all on table public.feedbacks from public, anon, authenticated;
grant insert on table public.feedbacks to anon, authenticated;
grant select, update, delete on table public.feedbacks to authenticated;
grant all on table public.feedbacks to service_role;

drop policy if exists "Anyone can submit feedback" on public.feedbacks;
create policy "Anyone can submit feedback"
  on public.feedbacks for insert to anon, authenticated
  with check (
    (user_id is null or user_id = (select auth.uid()))
    and is_reviewed = false
  );

drop policy if exists "Admins select feedbacks" on public.feedbacks;
create policy "Admins select feedbacks"
  on public.feedbacks for select to authenticated
  using ((select public.is_cinepass_admin()));

drop policy if exists "Admins update feedbacks" on public.feedbacks;
create policy "Admins update feedbacks"
  on public.feedbacks for update to authenticated
  using ((select public.is_cinepass_admin()))
  with check ((select public.is_cinepass_admin()));

drop policy if exists "Admins delete feedbacks" on public.feedbacks;
create policy "Admins delete feedbacks"
  on public.feedbacks for delete to authenticated
  using ((select public.is_cinepass_admin()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'payment_fees'
  ) then
    alter publication supabase_realtime add table public.payment_fees;
  end if;

  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'feedbacks'
  ) then
    alter publication supabase_realtime add table public.feedbacks;
  end if;
end;
$$;
