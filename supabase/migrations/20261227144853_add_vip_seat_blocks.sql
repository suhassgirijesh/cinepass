-- Support VIP guest seat blocks (complimentary/unpaid) with guest names,
-- optional notes, check-in tracking, and realtime updates on seat_blocks.
alter table public.seat_blocks
  add column if not exists block_type text not null default 'manual',
  add column if not exists vip_name text,
  add column if not exists vip_notes text,
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_in_by uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'seat_blocks_block_type_check'
       and conrelid = 'public.seat_blocks'::regclass
  ) then
    alter table public.seat_blocks
      add constraint seat_blocks_block_type_check
      check (block_type in ('manual', 'vip'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'seat_blocks_vip_fields_check'
       and conrelid = 'public.seat_blocks'::regclass
  ) then
    alter table public.seat_blocks
      add constraint seat_blocks_vip_fields_check
      check (
        (
          block_type = 'manual'
          and vip_name is null
          and vip_notes is null
          and checked_in_at is null
          and checked_in_by is null
        )
        or (
          block_type = 'vip'
          and vip_name is not null
          and length(trim(vip_name)) between 1 and 120
          and length(vip_name) <= 120
          and (vip_notes is null or (length(trim(vip_notes)) between 1 and 200 and length(vip_notes) <= 200))
        )
      );
  end if;
end;
$$;

drop trigger if exists seat_blocks_validate_availability on public.seat_blocks;
create trigger seat_blocks_validate_availability
before insert or update of movie_title, theater_name, show_date, show_time, seat on public.seat_blocks
for each row execute function public.validate_seat_block();

grant update on public.seat_blocks to authenticated;

create index if not exists seat_blocks_checked_in_by_idx
  on public.seat_blocks (checked_in_by);

create index if not exists seat_blocks_vip_show_idx
  on public.seat_blocks (show_date, show_time, lower(vip_name))
  where block_type = 'vip';

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'seat_blocks'
  ) then
    alter publication supabase_realtime add table public.seat_blocks;
  end if;
end;
$$;
