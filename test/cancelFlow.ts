import assert from "node:assert/strict";
import { MemoryStore } from "../src/db/memory.js";
import { MemoryBackend } from "../src/booking/memory.js";
import { MemoryNotifier } from "../src/channel/notifier.js";
import { handleMessage } from "../src/handler.js";
import { loadConfig } from "../src/config/load.js";
import { loadPack } from "../src/brain/pack.js";
import { executeTool, type ToolCtx } from "../src/brain/tools.js";

// Cancel and move flows that must resolve without the model: one booking cancels outright,
// several are listed with numbers, and a bare "2" picks the right one. The model endpoint is
// pointed at a dead port, so any model call fails the test.
//   npm run test:cancel-flow

process.env.ANTHROPIC_API_KEY = "test";
process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:1";

const config = loadConfig("meridian");
const pack = loadPack(config.vertical);
const from = "+27820009999";

async function setup(bookings: number) {
  const store = new MemoryStore();
  const backend = new MemoryBackend();
  const deps = { store, backend, notifier: new MemoryNotifier() };
  const customer = await store.getOrCreateCustomer("meridian", from);
  const ctx: ToolCtx = { config, pack, backend, store, businessId: "meridian", customerId: customer.id };
  const refs: string[] = [];
  const used: string[] = [];
  for (let n = 0; n < bookings; n++) {
    let booked: { date: string; time: string } | undefined;
    for (let i = 2 + n; i <= 25 && !booked; i++) {
      const date = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
      if (used.includes(date)) continue;
      const res = JSON.parse(await executeTool("check_availability", { date }, ctx));
      if (res.open?.length) booked = { date, time: res.open[0] };
    }
    assert.ok(booked, "found an open slot");
    used.push(booked.date);
    const r = JSON.parse(await executeTool("book_appointment", { name: "Thandi Dlamini", service: "Follow-up session", ...booked }, ctx));
    assert.equal(r.status, "confirmed");
    refs.push(r.reference);
  }
  const say = (text: string) => handleMessage(deps, { businessSlug: "meridian", from, text });
  const status = async (ref: string) => (await store.findEngagementByReference("meridian", ref))?.status;
  return { say, status, refs, ctx };
}

async function main() {
  // 1. One booking: a natural cancel message cancels it, no clock time or reference needed.
  const a = await setup(1);
  const r1 = await a.say("Hi, please cancel");
  assert.match(r1, /cancelled/i);
  assert.equal(await a.status(a.refs[0]), "cancelled");

  // 2. Two bookings: "cancel my appointment" lists them; "2" cancels only the second.
  const b = await setup(2);
  const list = await b.say("cancel my appointment");
  assert.match(list, /Reply with the number/);
  assert.match(list, /\n1\. .*\n2\. /s);
  const r2 = await b.say("2");
  assert.match(r2, /cancelled/i);
  assert.equal(await b.status(b.refs[0]), "confirmed", "first booking untouched");
  assert.equal(await b.status(b.refs[1]), "cancelled", "second booking cancelled");

  // 3. Move: the number picks the booking and asks for the new time; nothing is cancelled.
  const c = await setup(2);
  const moveList = await c.say("move my appointment");
  assert.match(moveList, /Which booking would you like to move\? Reply with the number/);
  const r3 = await c.say("1");
  assert.match(r3, /What day and time would you like to move your/);
  assert.ok(r3.includes(c.refs[0]), "names the chosen booking's reference");
  assert.equal(await c.status(c.refs[0]), "confirmed");
  assert.equal(await c.status(c.refs[1]), "confirmed");

  // 4. A list that went stale is not acted on: booking 1 is cancelled elsewhere, then "2" arrives.
  const d = await setup(2);
  await d.say("cancel my appointment");
  await executeTool("cancel_appointment", { reference: d.refs[0] }, d.ctx);
  const r4 = await d.say("2");
  assert.match(r4, /changed since/i);
  assert.equal(await d.status(d.refs[1]), "confirmed", "stale pick cancels nothing");

  // 5. A lone number with no list before it is not treated as a pick.
  const e = await setup(2);
  await assert.rejects(() => e.say("2"), "falls through to the model, which is unreachable here");
  assert.equal(await e.status(e.refs[0]), "confirmed");
  assert.equal(await e.status(e.refs[1]), "confirmed");

  console.log("cancel flow: all checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
