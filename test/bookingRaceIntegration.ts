import "dotenv/config";
import assert from "node:assert/strict";
import { SupabaseStore } from "../src/db/supabase.js";

// The race against the real database. Fires N claims for the same slot at the same instant
// through the claim_booking_hold function and checks that exactly one gets it. Uses its own
// business id ("race-test") and a far-future date, and releases everything afterwards, so it
// never touches live Meridian bookings.
//   npm run test:booking-race-integration   (needs SUPABASE_URL and SUPABASE_SERVICE_KEY)

async function main(): Promise<void> {
  assert.ok(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY, "Configure the Supabase test project first.");
  const store = new SupabaseStore();
  const input = {
    businessId: "race-test",
    resource: "practice",
    startsAt: "2031-03-03T07:00:00.000Z",
    endsAt: "2031-03-03T07:45:00.000Z",
  };
  const racers = 10;
  const results = await Promise.all(Array.from({ length: racers }, () => store.claimBookingHold(input)));
  const winners = results.filter((hold) => hold !== null);
  try {
    assert.equal(winners.length, 1, `exactly one of ${racers} simultaneous claims wins, got ${winners.length}`);
    const overlap = await store.claimBookingHold({ ...input, startsAt: "2031-03-03T07:30:00.000Z", endsAt: "2031-03-03T08:00:00.000Z" });
    assert.equal(overlap, null, "an overlapping slot is refused while the hold is live");
    const adjacent = await store.claimBookingHold({ ...input, startsAt: "2031-03-03T07:45:00.000Z", endsAt: "2031-03-03T08:15:00.000Z" });
    assert.ok(adjacent, "back-to-back slots are allowed");
    await store.releaseBookingHold(adjacent.id, adjacent.leaseToken);
    console.log(`booking race (database): 1 of ${racers} claims won; overlap refused; adjacent allowed`);
  } finally {
    for (const hold of winners) if (hold) await store.releaseBookingHold(hold.id, hold.leaseToken);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
