import test from "node:test";
import assert from "node:assert/strict";
import { createLanding } from "../src/sim/state.js";
import { ilsDeviation, nextAction } from "../src/sim/guidance.js";
import { MISSIONS, missionFlight } from "../src/data/missions.js";
import { beginner } from "./beginner.mjs";
import { FT, KT } from "../src/sim/units.js";

const assist = { autothrust: true, autobrake: true, groundSteer: true };

test("a beginner who follows the bars and prompts lands safely", () => {
  for (const wind of [{}, { cross: 12 * KT, head: 6 * KT }]) {
    const { ev, touchdown } = beginner(createLanding({ mass: 215000, seed: 3, assist, wind }));
    assert.equal(ev.at(-1).type, "stopped", JSON.stringify(ev.slice(-2)));
    assert.ok(touchdown.fpm < 600, `${touchdown.fpm}`);
  }
});
test("ILS needles point toward the beam", () => {
  const s = createLanding(); s.y = 80; s.h -= 60;
  const d = ilsDeviation(s); assert.ok(d.loc < 0 && d.glide > 0);
});
test("prompts walk through the landing checklist in order", () => {
  const s = createLanding(); const seen = [];
  for (const act of [() => (s.gearDown = true), () => (s.flaps = 3), () => (s.flaps = 4), () => (s.spoilerArmed = true)]) { seen.push(nextAction(s)); act(); }
  assert.deepEqual(seen, ["gearDown", "flaps3", "flapsFull", "armSpoiler"]);
  s.h = 30 * FT; s.lever = 0.3; assert.equal(nextAction(s), "flareIdle");
});

test("a beginner who follows the prompts goes around safely when the runway stays hidden", () => {
  const m = MISSIONS.find((q) => q.id === "minimums"); let went = 0;
  for (let seed = 1; seed <= 6; seed++) for (let n = 1; n <= 3; n++) {
    const s = createLanding({ ...missionFlight(m, seed, n), assist }), { ev } = beginner(s), last = ev.at(-1);
    assert.ok(!s.crashed, `seed ${seed} approach ${n}: ${s.crashed}`);
    if (s.goAround) { went++; assert.equal(last.type, "climbed"); assert.ok(!ev.some((e) => e.type === "overspeed"), "no overspeed"); } else { assert.equal(last.type, "stopped"); break; }
  }
  assert.ok(went > 0);
});
