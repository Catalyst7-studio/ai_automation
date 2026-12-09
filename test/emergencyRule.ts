import assert from "node:assert/strict";
import { loadConfig } from "../src/config/load.js";
import { loadPack } from "../src/brain/pack.js";
import { buildSystemPrompt } from "../src/brain/systemPrompt.js";

// The emergency rule must reach the model for every clinical pack. It was lost once when a
// branch was redeployed over it, so this fails loudly if the wording ever drops out.
//   npm run test:emergency-rule

const config = loadConfig("meridian");
const prompt = buildSystemPrompt(config, loadPack(config.vertical));

assert.match(prompt, /Medical emergencies/);
assert.match(prompt, /10177/, "names the South African ambulance number");
assert.match(prompt, /Do not offer or book a routine slot first/);
assert.match(prompt, /never diagnose/i);
assert.ok(!/[—–]/.test(loadPack(config.vertical).promptFragment), "no em dashes in customer-facing copy");
console.log("emergency rule: present in the Meridian prompt");
