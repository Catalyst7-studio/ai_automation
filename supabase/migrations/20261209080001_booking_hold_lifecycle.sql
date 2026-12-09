begin;

create or replace function public.confirm_booking_hold(
  hold_id uuid,
  claim_token uuid,
  linked_engagement_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update booking_holds
  set status = 'confirmed',
      engagement_id = linked_engagement_id,
      confirmed_at = now(),
      expires_at = null
  where id = hold_id
    and lease_token = claim_token
    and status = 'held'
    and expires_at > now();

  return found;
end;
$$;

create or replace function public.release_booking_hold(
  hold_id uuid,
  claim_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update booking_holds
  set status = 'released',
      released_at = now()
  where id = hold_id
    and lease_token = claim_token
    and status = 'held';

  return found;
end;
$$;

-- Used later when a confirmed appointment is cancelled.
create or replace function public.release_engagement_hold(
  linked_engagement_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update booking_holds
  set status = 'released',
      released_at = now()
  where engagement_id = linked_engagement_id
    and status = 'confirmed';

  return found;
end;
$$;

revoke all on function public.confirm_booking_hold(uuid, uuid, uuid)
  from public, anon, authenticated;

revoke all on function public.release_booking_hold(uuid, uuid)
  from public, anon, authenticated;

revoke all on function public.release_engagement_hold(uuid)
  from public, anon, authenticated;

grant execute on function public.confirm_booking_hold(uuid, uuid, uuid)
  to service_role;

grant execute on function public.release_booking_hold(uuid, uuid)
  to service_role;

grant execute on function public.release_engagement_hold(uuid)
  to service_role;

commit;