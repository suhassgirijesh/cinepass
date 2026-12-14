-- DELETE is granted at the table level; RLS limits it to the admin app_metadata claim.
grant delete on public.bookings to authenticated;
