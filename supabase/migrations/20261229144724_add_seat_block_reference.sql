alter table public.seat_blocks
  add column if not exists block_reference text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'seat_blocks_reference_check'
       and conrelid = 'public.seat_blocks'::regclass
  ) then
    alter table public.seat_blocks
      add constraint seat_blocks_reference_check
      check (
        block_reference is null
        or (length(trim(block_reference)) between 1 and 160 and length(block_reference) <= 160)
      );
  end if;
end;
$$;
