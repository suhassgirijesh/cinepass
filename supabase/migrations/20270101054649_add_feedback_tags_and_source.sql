alter table public.feedbacks
  add column if not exists tags text[] not null default '{}',
  add column if not exists heard_from text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'feedbacks_tags_check'
       and conrelid = 'public.feedbacks'::regclass
  ) then
    alter table public.feedbacks
      add constraint feedbacks_tags_check
      check (coalesce(cardinality(tags), 0) <= 12);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'feedbacks_heard_from_check'
       and conrelid = 'public.feedbacks'::regclass
  ) then
    alter table public.feedbacks
      add constraint feedbacks_heard_from_check
      check (
        heard_from is null
        or (length(trim(heard_from)) between 1 and 60 and length(heard_from) <= 60)
      );
  end if;
end;
$$;
