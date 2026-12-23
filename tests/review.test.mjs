import test from "node:test";
import assert from "node:assert/strict";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { step, neutralControls } from "../src/sim/step.js";
import { nextAction } from "../src/sim/guidance.js";
import { summarise } from "../src/ui/result.js";
import { ACTIONS, CRASH } from "../src/ui/strings.js";
import { FT, KT } from "../src/sim/units.js";
import { flyLanding } from "./pilot.mjs";

const press = (s, c, n = 1) => { for (let i = 0; i < n; i++) step(s, { ...neutralControls(), ...c }); };

test("brushing the throttle at altitude does not switch off the speed assist; at 50 ft it does", () => {
  const s = createLanding({ assist: { autothrust: true } }); press(s, { throttle: -1 }, 30); assert.equal(s.autothrust, true);
  s.h = 40 * FT; press(s, { throttle: -1 }, 30); assert.equal(s.autothrust, false);
});
test("TOGA always works in the air", () => {
  const s = createLanding({ assist: { autothrust: true } }); press(s, { toga: true }); assert.equal(s.lever, 1); assert.equal(s.goAround, true);
});
test("reverse also raises the spoilers when the pilot forgot to arm them", () => {
  const s = createLanding({ seed: 1 });
  flyLanding(s, { onStep: (q) => { if (!q.onGround) q.spoilerArmed = false; } });
  assert.ok(s.spoiler > 0.9, `${s.spoiler}`);
});
test("takeoff prompts flap retraction before the flap limit speed", () => {
  const s = createTakeoff(); Object.assign(s, { onGround: false, gearDown: false, h: 300, ias: 200 * KT, flaps: 2 });
  assert.equal(nextAction(s), "flapsUp"); s.flaps = 1; assert.equal(nextAction(s), "climb");
});
test("every ending produces a readable result", () => {
  for (const reason of Object.keys(CRASH)) { const r = summarise({ crashed: reason }, []); assert.ok(r.title && r.tip && !r.ok); }
  const s = createLanding({ seed: 1 }); const { events } = flyLanding(s); const r = summarise(s, events);
  assert.equal(r.ok, true); assert.equal(r.rows.length, 4);
  const t = createTakeoff(); assert.ok(summarise(t, [{ type: "stopped" }]).title);
  for (const [, text] of Object.values(ACTIONS)) assert.ok(text);
});
