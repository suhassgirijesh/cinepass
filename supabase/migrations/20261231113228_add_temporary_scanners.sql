-- Add temporary ticket-scanner grants so admins can give specific Google
-- accounts time-limited access strictly to scan and validate tickets.
create table if not exists public.temporary_scanners (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  label text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint temporary_scanners_email_key unique (email),
  constraint temporary_scanners_email_check check (
    email = lower(trim(email))
    and length(email) between 3 and 254
    and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint temporary_scanners_label_check check (
    label is null
    or (length(trim(label)) between 1 and 120 and length(label) <= 120)
  )
);

create index if not exists temporary_scanners_granted_by_idx
  on public.temporary_scanners (granted_by);

alter table public.temporary_scanners enable row level security;

revoke all on table public.temporary_scanners from public, anon, authenticated;
grant select, insert, update, delete on table public.temporary_scanners to authenticated;
grant all on table public.temporary_scanners to service_role;

drop policy if exists "Admins select temporary scanners" on public.temporary_scanners;
create policy "Admins select temporary scanners"
  on public.temporary_scanners for select to authenticated
  using ((select public.is_cinepass_admin()));

drop policy if exists "Admins insert temporary scanners" on public.temporary_scanners;
create policy "Admins insert temporary scanners"
  on public.temporary_scanners for insert to authenticated
  with check ((select public.is_cinepass_admin()));

drop policy if exists "Admins update temporary scanners" on public.temporary_scanners;
create policy "Admins update temporary scanners"
  on public.temporary_scanners for update to authenticated
  using ((select public.is_cinepass_admin()))
  with check ((select public.is_cinepass_admin()));

drop policy if exists "Admins delete temporary scanners" on public.temporary_scanners;
create policy "Admins delete temporary scanners"
  on public.temporary_scanners for delete to authenticated
  using ((select public.is_cinepass_admin()));

create or replace function public.can_scan_cinepass_tickets(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from auth.users u
     where u.id = p_user_id
       and u.deleted_at is null
       and (u.banned_until is null or u.banned_until <= now())
       and (
         (u.raw_app_meta_data ->> 'role') = 'admin'
         or (
           u.email_confirmed_at is not null
           and (
             (u.raw_app_meta_data ->> 'provider') = 'google'
             or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
           )
           and exists (
             select 1
               from public.temporary_scanners ts
              where ts.email = lower(trim(u.email))
                and ts.revoked_at is null
                and ts.expires_at > now()
           )
         )
       )
  );
$$;

revoke all on function public.can_scan_cinepass_tickets(uuid) from public, anon, authenticated;
grant execute on function public.can_scan_cinepass_tickets(uuid) to service_role;

create or replace function public.get_my_scanner_access()
returns table(
  is_admin boolean,
  is_scanner boolean,
  expires_at timestamptz,
  label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_is_admin boolean := false;
  v_is_google boolean := false;
  v_expires_at timestamptz;
  v_label text;
begin
  if v_uid is null then
    return query select false, false, null::timestamptz, null::text;
    return;
  end if;

  select
    lower(trim(u.email)),
    coalesce((u.raw_app_meta_data ->> 'role') = 'admin', false),
    coalesce(
      u.email_confirmed_at is not null
      and (
        (u.raw_app_meta_data ->> 'provider') = 'google'
        or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
      ),
      false
    )
    into v_email, v_is_admin, v_is_google
    from auth.users u
   where u.id = v_uid
     and u.deleted_at is null
     and (u.banned_until is null or u.banned_until <= now());

  if not found then
    return query select false, false, null::timestamptz, null::text;
    return;
  end if;

  if v_is_admin then
    return query select true, true, null::timestamptz, null::text;
    return;
  end if;

  if v_is_google and v_email is not null then
    select ts.expires_at, ts.label
      into v_expires_at, v_label
      from public.temporary_scanners ts
     where ts.email = v_email
       and ts.revoked_at is null
       and ts.expires_at > now()
     limit 1;

    if found then
      return query select false, true, v_expires_at, v_label;
      return;
    end if;
  end if;

  return query select false, false, null::timestamptz, null::text;
end;
$$;

revoke all on function public.get_my_scanner_access() from public, anon;
grant execute on function public.get_my_scanner_access() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'temporary_scanners'
  ) then
    alter publication supabase_realtime add table public.temporary_scanners;
  end if;
end;
$$;
