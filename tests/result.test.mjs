import test from "node:test";
import assert from "node:assert/strict";
import { landingSummary } from "../src/ui/result.js";
import { MAX_POINTS } from "../src/rules/judge.js";
import { overdue } from "../src/sim/guidance.js";
import { createLanding } from "../src/sim/state.js";
import { FT } from "../src/sim/units.js";

const full = { ...MAX_POINTS };
const r = (parts, over = {}) => ({ ok: true, score: 900, raw: 900, stars: 3, reason: null, bounces: 0, credit: false, speedError: 0, touchdown: { fpm: 150, x: 450, y: 0, ias: 70, theta: 0.08, drift: 0 }, parts: { ...full, ...parts }, ...over });

test("the tip addresses the part that lost the most points", () => {
  assert.match(landingSummary(r({ zone: 20 }, { touchdown: { fpm: 90, x: 880, y: 0 } })).tip, /xa/);
  assert.match(landingSummary(r({ soft: 40 }, { touchdown: { fpm: 550, x: 450, y: 0 } })).tip, /mạnh/);
  assert.match(landingSummary(r({ centre: 0 }, { touchdown: { fpm: 150, x: 450, y: -12 } })).tip, /trái/);
  assert.match(landingSummary(r({ speed: 0 }, { speedError: 9 })).tip, /nhanh/);
});
test("each failure has its own explanation", () => {
  const seen = new Set(["short", "off-runway", "overrun", "gear-up", "impact", "wing-strike", "lost", "missed", "tail", "no-sight"].map((reason) => landingSummary({ ok: false, score: 0, stars: 0, reason, parts: null }).title));
  assert.equal(seen.size, 10);
});
test("the first officer level only prompts when something is late", () => {
  const s = createLanding(); assert.equal(overdue(s, "gearDown"), false); s.h = 1000 * FT; assert.equal(overdue(s, "gearDown"), true); assert.equal(overdue(s, "goAround"), true); assert.equal(overdue(s, "followBars"), false);
});
