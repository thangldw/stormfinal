import test from "node:test";
import assert from "node:assert/strict";
import { stallSpeed, vls, vapp, takeoffSpeeds } from "../src/sim/performance.js";
import { KT } from "../src/sim/units.js";

test("approach speed at maximum landing weight is in the target band", () => {
  const kt = vapp(236000) / KT;
  assert.ok(kt >= 145 && kt <= 150, `${kt}`);
});
test("Vapp is 1.23 stall speed plus 5 kt, plus a third of the headwind capped at 15 kt", () => {
  assert.ok(Math.abs(vapp(220000) - (1.23 * stallSpeed(220000, 4) + 5 * KT)) < 1e-9);
  assert.ok(Math.abs(vapp(220000, 30 * KT) - vls(220000, 4) - 10 * KT) < 1e-9);
  assert.ok(Math.abs(vapp(220000, 90 * KT) - vls(220000, 4) - 15 * KT) < 1e-9);
  assert.equal(vapp(220000, -10 * KT), vapp(220000), "tailwind adds nothing");
});
test("stall speed follows the square root of mass", () => {
  assert.ok(Math.abs(stallSpeed(230000, 4) / stallSpeed(210000, 4) - Math.sqrt(23 / 21)) < 1e-9);
});
test("takeoff speeds are ordered", () => {
  const s = takeoffSpeeds(270000, 2);
  assert.ok(s.v1 <= s.vr && s.vr < s.v2 && s.v1 > 110 * KT && s.v2 < 180 * KT, JSON.stringify(s));
});
