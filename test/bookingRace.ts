import assert from "node:assert/strict";
import { MemoryStore } from "../src/db/memory.js";
import { MemoryBackend } from "../src/booking/memory.js";
import { loadConfig } from "../src/config/load.js";
import { loadPack } from "../src/brain/pack.js";
import { executeTool, type ToolCtx } from "../src/brain/tools.js";

// Two patients, one slot. Both ask for the same time at the same moment, both see it open,
// and only one may get it. The calendar is slowed so both requests pass the availability
// check before either one writes, which is exactly the window the booking hold closes.
//   npm run test:booking-race

const config = loadConfig("meridian");
const pack = loadPack(config.vertical);

class SlowBackend extends MemoryBackend {
  async createEvent(input: Parameters<MemoryBackend["createEvent"]>[0]) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return super.createEvent(input);
  }
}

async function setup() {
  const store = new MemoryStore();
  const backend = new SlowBackend();
  const ctxFor = async (phone: string): Promise<ToolCtx> => {
    const customer = await store.getOrCreateCustomer("meridian", phone);
    return { config, pack, backend, store, businessId: "meridian", customerId: customer.id };
  };
  const a = await ctxFor("+27820000001");
  const b = await ctxFor("+27820000002");
  const call = async (name: string, input: Record<string, unknown>, ctx: ToolCtx) =>
    JSON.parse(await executeTool(name, input, ctx));
  let slot: { date: string; time: string } | undefined;
  for (let i = 2; i <= 25 && !slot; i++) {
    const date = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
    const res = await call("check_availability", { date, service: "Initial consultation" }, a);
    if (res.open?.length >= 3) slot = { date, time: res.open[0] };
  }
  assert.ok(slot, "found a day with open slots");
  return { store, call, a, b, slot };
}

async function main() {
  // 1. Same slot, same instant: exactly one wins.
  {
    const { store, call, a, b, slot } = await setup();
    const book = (ctx: ToolCtx, name: string) =>
      call("book_appointment", { name, service: "Initial consultation", ...slot }, ctx);
    const [r1, r2] = await Promise.all([book(a, "Thandi Dlamini"), book(b, "Sipho Nkosi")]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, ["confirmed", "unavailable"], `one winner, one refusal, got ${statuses}`);
    const loser = r1.status === "unavailable" ? r1 : r2;
    assert.match(loser.message, /just taken/i);
    const booked = ((store as unknown as { engagements: { status: string }[] }).engagements).filter((e) => e.status === "confirmed");
    assert.equal(booked.length, 1, "exactly one booking written");
  }

  // 2. A partly overlapping request is refused too: the consultation runs 45 minutes.
  {
    const { call, a, b, slot } = await setup();
    const first = await call("book_appointment", { name: "Thandi Dlamini", service: "Initial consultation", ...slot }, a);
    assert.equal(first.status, "confirmed");
    const [h, m] = slot.time.split(":").map(Number);
    const overlap = `${String(h).padStart(2, "0")}:${String(m + 30 >= 60 ? (m + 30) % 60 : m + 30).padStart(2, "0")}`;
    const second = await call("book_appointment", { name: "Sipho Nkosi", service: "Follow-up session", date: slot.date, time: overlap }, b);
    assert.notEqual(second.status, "confirmed", "an overlapping start must not confirm");
  }

  // 3. Cancelling frees the slot for the next patient.
  {
    const { call, a, b, slot } = await setup();
    const first = await call("book_appointment", { name: "Thandi Dlamini", service: "Initial consultation", ...slot }, a);
    assert.equal(first.status, "confirmed");
    const cancelled = await call("cancel_appointment", { reference: first.reference }, a);
    assert.equal(cancelled.status, "cancelled");
    const again = await call("book_appointment", { name: "Sipho Nkosi", service: "Initial consultation", ...slot }, b);
    assert.equal(again.status, "confirmed", "a cancelled slot can be booked again");
  }

  // 4. Moving onto another patient's slot is refused; moving onto your own old window is fine.
  {
    const { call, a, b, slot } = await setup();
    const first = await call("book_appointment", { name: "Thandi Dlamini", service: "Follow-up session", ...slot }, a);
    assert.equal(first.status, "confirmed");
    const res = await call("check_availability", { date: slot.date, service: "Follow-up session" }, b);
    const other = res.open.find((t: string) => t !== slot.time && Math.abs(Number(t.slice(0, 2)) - Number(slot.time.slice(0, 2))) >= 2);
    assert.ok(other, "a second slot on the same day");
    const second = await call("book_appointment", { name: "Sipho Nkosi", service: "Follow-up session", date: slot.date, time: other }, b);
    assert.equal(second.status, "confirmed");
    const clash = await call("reschedule_appointment", { reference: second.reference, date: slot.date, time: slot.time }, b);
    assert.equal(clash.status, "unavailable", "cannot move onto Thandi's slot");
    const free = await call("cancel_appointment", { reference: first.reference }, a);
    assert.equal(free.status, "cancelled");
    const ok = await call("reschedule_appointment", { reference: second.reference, date: slot.date, time: slot.time }, b);
    assert.equal(ok.status, "confirmed", "the freed slot can be moved into");
  }

  console.log("booking race: all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
