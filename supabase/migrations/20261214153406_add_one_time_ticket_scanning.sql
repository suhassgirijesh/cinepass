-- Each seat has an independent, unguessable QR token and one-time scan state.
alter table public.bookings
  add column if not exists ticket_token uuid not null default gen_random_uuid(),
  add column if not exists scanned_at timestamptz,
  add column if not exists scanned_by uuid references auth.users(id) on delete set null;

create unique index if not exists bookings_ticket_token_unique
  on public.bookings (ticket_token);

create or replace function public.scan_cinepass_ticket(
  p_ticket_token uuid,
  p_scanned_by uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket record;
begin
  update public.bookings b
     set scanned_at = now(), scanned_by = p_scanned_by
   where b.ticket_token = p_ticket_token
     and b.status = 'confirmed'
     and b.scanned_at is null
  returning b.movie_title, b.theater_name, b.show_date, b.show_time,
            b.seat, b.booking_id, b.scanned_at
       into ticket;

  if found then
    return jsonb_build_object(
      'status', 'valid', 'movie_title', ticket.movie_title,
      'theater_name', ticket.theater_name, 'show_date', ticket.show_date,
      'show_time', ticket.show_time, 'seat', ticket.seat,
      'booking_id', ticket.booking_id, 'scanned_at', ticket.scanned_at
    );
  end if;

  select b.status, b.scanned_at into ticket
    from public.bookings b where b.ticket_token = p_ticket_token;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if ticket.status <> 'confirmed' then return jsonb_build_object('status', 'not_confirmed'); end if;
  return jsonb_build_object('status', 'already_scanned', 'scanned_at', ticket.scanned_at);
end;
$$;

revoke all on function public.scan_cinepass_ticket(uuid, uuid) from public, anon, authenticated;
grant execute on function public.scan_cinepass_ticket(uuid, uuid) to service_role;
