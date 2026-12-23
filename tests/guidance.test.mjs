import test from "node:test";
import assert from "node:assert/strict";
import { createLanding } from "../src/sim/state.js";
import { step, neutralControls } from "../src/sim/step.js";
import { flightDirector, ilsDeviation, nextAction } from "../src/sim/guidance.js";
import { MISSIONS, missionFlight } from "../src/data/missions.js";
import { FT, KT } from "../src/sim/units.js";

// A beginner on the keyboard: full key presses only, follows the bars and the prompts, reacts late.
export function beginner(s, react = 24) {
  let c = neutralControls(), ev = [];
  for (let i = 0; i < 260 * 120 && !s.finished; i++) {
    if (i % react === 0) {
      c = neutralControls();
      const fd = flightDirector(s), a = nextAction(s);
      if (fd) { c.pitch = Math.abs(fd.pitch) > 0.3 ? Math.sign(fd.pitch) : 0; c.roll = Math.abs(fd.roll) > 0.3 ? Math.sign(fd.roll) : 0; }
      if (a === "gearDown") c.gear = true;
      if (a === "flaps3" || a === "flapsFull") c.flapsDown = true;
      if (a === "armSpoiler") c.spoiler = true;
      if (a === "reverse") c.reverse = true;
      if (a === "goAround") c.toga = true;
      if (a === "goAroundPitch") c.pitch = 1;
      if (a === "flapsUp") c.flapsUp = true;
      if (a === "gearUp") c.gear = true;
      if (a === "flareIdle" || a === "idle") c.throttle = -1;
      if (a === "flareIdle" || a === "flareHold") c.pitch = s.vz < -1.4 && s.q < 0.02 ? 1 : 0;
      if (s.onGround) { const ahead = s.y + s.vy * 2.5; c.roll = ahead > 1.5 ? -1 : ahead < -1.5 ? 1 : 0; }
    }
    ev.push(...step(s, c)); for (const k of ["gear", "flapsDown", "flapsUp", "spoiler", "reverse", "toga"]) c[k] = false;
  }
  return { ev, touchdown: ev.find((e) => e.type === "touchdown") };
}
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
