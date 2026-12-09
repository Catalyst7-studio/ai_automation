-- Atomic booking holds for appointment-style resources.
-- Apply to Supabase before wiring application code to it.

BEGIN;

-- Enables equality checks for text values inside a GiST exclusion constraint.
create extension if not exists btree_gist;

create table if not exists booking_holds (
  id uuid primary key default gen_random_uuid(),

  business_id text not null,
  resource text not null,

  starts_at timestamptz not null,
  ends_at timestamptz not null,

  -- held: temporary reservation while Calendar/database work completes
  -- confirmed: permanent reservation protecting the booking
  -- released / expired: no longer blocks the slot
  status text not null check (status in ('held', 'confirmed', 'released', 'expired')),

  lease_token uuid not null default gen_random_uuid(),
  expires_at timestamptz,

  engagement_id uuid references engagements(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  released_at timestamptz,

  constraint booking_holds_valid_range check (ends_at > starts_at),

  -- Two active holds/confirmed bookings for the same business and resource
  -- may never overlap. [) means the end is exclusive:
  -- 09:00–09:30 and 09:30–10:00 are allowed together.
  exclude using gist (
    business_id with =,
    resource with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status in ('held', 'confirmed'))
);

create index if not exists idx_booking_holds_expiry
  on booking_holds (expires_at)
  where status = 'held';

create index if not exists idx_booking_holds_engagement
  on booking_holds (engagement_id)
  where engagement_id is not null;

-- Attempts to claim a time range for 90 seconds.
-- Returns no rows when another active hold/booking overlaps it.
create or replace function public.claim_booking_hold(
  business_slug text,
  booking_resource text,
  booking_starts_at timestamptz,
  booking_ends_at timestamptz,
  hold_seconds integer default 90
)
returns table (
  hold_id uuid,
  claim_token uuid,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  created_id uuid;
  created_token uuid;
  created_expiry timestamptz;
begin
  if business_slug is null or length(trim(business_slug)) = 0 then
    raise exception 'business_slug is required';
  end if;

  if booking_resource is null or length(trim(booking_resource)) = 0 then
    raise exception 'booking_resource is required';
  end if;

  if booking_ends_at <= booking_starts_at then
    raise exception 'booking_ends_at must be after booking_starts_at';
  end if;

  if hold_seconds < 15 or hold_seconds > 300 then
    raise exception 'hold_seconds must be between 15 and 300';
  end if;

  -- Expired holds must stop blocking new booking requests.
  update booking_holds
  set status = 'expired',
      released_at = now()
  where status = 'held'
    and booking_holds.expires_at <= now();

  begin
    insert into booking_holds (
      business_id,
      resource,
      starts_at,
      ends_at,
      status,
      expires_at
    )
    values (
      business_slug,
      booking_resource,
      booking_starts_at,
      booking_ends_at,
      'held',
      now() + make_interval(secs => hold_seconds)
    )
    returning id, lease_token, booking_holds.expires_at
      into created_id, created_token, created_expiry;

  exception
    when exclusion_violation then
      -- Another request already owns an overlapping active slot.
      return;
  end;

  return query
  select created_id, created_token, created_expiry;
end;
$$;

alter table booking_holds enable row level security;

revoke all on table booking_holds from public, anon, authenticated;
grant select, insert, update on table booking_holds to service_role;

revoke all on function public.claim_booking_hold(text, text, timestamptz, timestamptz, integer)
  from public, anon, authenticated;

grant execute on function public.claim_booking_hold(text, text, timestamptz, timestamptz, integer)
  to service_role;

commit;