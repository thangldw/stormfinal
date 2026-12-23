import test from "node:test";
import assert from "node:assert/strict";
import { asked, mayAsk, mute } from "../src/support.js";

const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const good = { ok: true, raw: 800, flights: 3 }, day = Date.parse("2026-12-24T12:00:00"), next = day + 86400000;
test("support is mentioned only after a flight to be happy about", () => {
  assert.ok(mayAsk(shelf(), good, day));
  for (const f of [{ ok: false }, { raw: 799 }, { raw: undefined }, { flights: 2 }]) assert.equal(mayAsk(shelf(), { ...good, ...f }, day), false, JSON.stringify(f));
});
test("once a day, shared with the other apps, and never after don't remind me", () => {
  const s = shelf(); asked(s, day); assert.equal(s.m.get("thangldw-support:last-prompt-day"), "2026-12-24"); assert.equal(mayAsk(s, good, day), false); assert.ok(mayAsk(s, good, next)); mute(s); assert.equal(mayAsk(s, good, next), false);
});
test("blocked storage never asks and never throws", () => {
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } }; for (const s of [broken, null]) { assert.equal(mayAsk(s, good, day), false); asked(s, day); mute(s); }
});
