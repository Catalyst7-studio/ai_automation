-- Move a confirmed booking's hold to a new time in one step, so a booking can slide into
-- a window that overlaps its own old slot (for example 10:00 to 09:30). The exclusion
-- constraint still refuses any overlap with another booking.
-- Returns 'moved', 'conflict' (another booking overlaps) or 'none' (no confirmed hold on file).
create or replace function public.move_booking_hold(
  linked_engagement_id uuid,
  new_starts_at timestamptz,
  new_ends_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if new_ends_at <= new_starts_at then
    raise exception 'new_ends_at must be after new_starts_at';
  end if;

  update booking_holds
  set starts_at = new_starts_at,
      ends_at = new_ends_at
  where engagement_id = linked_engagement_id
    and status = 'confirmed';

  if not found then
    return 'none';
  end if;
  return 'moved';
exception
  when exclusion_violation then
    return 'conflict';
end;
$$;

revoke all on function public.move_booking_hold(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.move_booking_hold(uuid, timestamptz, timestamptz) to service_role;
