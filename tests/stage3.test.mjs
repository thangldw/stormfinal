import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, missionFlight, createMission } from "../src/data/missions.js";
import { LANGS } from "../src/ui/lang/index.js";
import { createTakeoffJudge, takeoffParts } from "../src/rules/takeoff-judge.js";
import { createJudge } from "../src/rules/judge.js";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { neutralControls, step } from "../src/sim/step.js";
import { flightDirector, nextAction } from "../src/sim/guidance.js";
import { DEG, FT, KT, clamp } from "../src/sim/units.js";
import { flyMission, flyTakeoff, flyLanding } from "./pilot.mjs";
import { beginner } from "./beginner.mjs";

const mission = (id) => MISSIONS.find((m) => m.id === id);
const judged = (s, opts) => { const j = createTakeoffJudge({ assistLevel: "captain" }); const r = flyTakeoff(s, { ...opts, onEvents: j.observe }); return { ...r, result: j.result(s) }; };

test("there are thirty missions, numbered in order with unique ids", () => {
  assert.deepEqual(MISSIONS.map((m) => m.number), Array.from({ length: 30 }, (_, i) => i + 1)); assert.equal(new Set(MISSIONS.map((m) => m.id)).size, 30);
});
test("the test pilot completes every mission, first time and on replays", () => {
  for (const m of MISSIONS) for (const [seed, first] of [[1, true], [2, false], [3, false], [4, false], [5, false]]) {
    const r = flyMission(m, seed, "captain", first); assert.ok(r.result.ok && r.result.stars >= (m.number > 12 ? 1 : 2), `${m.number} ${m.id} seed ${seed}: ${JSON.stringify(r.result)}`);
  }
});
test("missions 9 and 10 hide their failure, script it once, then vary it", () => {
  for (const [id, before] of [["early", true], ["heavy-departure", false]]) {
    const m = mission(id); for (const L of Object.values(LANGS)) assert.doesNotMatch(L.missions[id].join(" "), /hỏng|mất động cơ|fail|故障/i);
    const f = missionFlight(m, 5, 1, true).failure; assert.equal(f.atV1Plus < 0, before);
    const kinds = new Set(); for (let s = 0; s < 40; s++) { const q = missionFlight(m, s, 1, false).failure; kinds.add(!q ? "none" : q.atV1Plus < 0 ? "before" : "after"); } assert.equal(kinds.size, 3);
  }
});
test("takeoff parts add up to 1000 and follow their limits", () => {
  const p = { rejected: false, deviation: 1, rotateError: 0, rotateRate: 3, climb: 1, steps: 3, decision: true }, sum = (q) => Object.values(q).reduce((a, b) => a + b, 0);
  assert.equal(sum(takeoffParts(p)), 1000); assert.equal(takeoffParts({ ...p, deviation: 12 }).centre, 0); assert.equal(takeoffParts({ ...p, decision: false }).decision, 0);
  assert.ok(takeoffParts({ ...p, rotateError: -20 * KT }).rotate <= 125);
  assert.equal(sum(takeoffParts({ rejected: true, deviation: 0, reaction: 1, margin: 800, steps: 3, decision: true })), 1000);
  assert.equal(takeoffParts({ rejected: true, deviation: 0, reaction: 6, margin: 0, steps: 0, decision: true }).reaction, 0);
});
test("a clean takeoff scores well; a needless or missing rejection loses the decision points", () => {
  const clean = judged(createTakeoff({ mass: 290000 })); assert.ok(clean.result.score > 880, JSON.stringify(clean.result));
  const needless = createTakeoff({ mass: 290000 }); const a = judged(needless, { abortAt: needless.speeds.v1 - 20 * KT }); assert.equal(a.result.ok, true); assert.equal(a.result.parts.decision, 0);
  const pressOn = judged(createTakeoff({ mass: 270000, runway: "HAN11R", failure: { engine: 0, atV1Plus: -10 * KT } }), { decide: false }); assert.equal(pressOn.result.parts?.decision ?? 0, 0);
  const good = judged(createTakeoff({ mass: 270000, runway: "HAN11R", failure: { engine: 1, atV1Plus: -12 * KT } })); assert.equal(good.events.at(-1).type, "stopped"); assert.equal(good.result.parts.decision, 150); assert.ok(good.result.score > 700);
});
test("tail strike or leaving the runway fails a takeoff", () => {
  const s = createTakeoff(), j = createTakeoffJudge({ assistLevel: "captain" }); s.tailStrike = true; s.finished = true; j.observe(s, [{ type: "liftoff", ias: 80, theta: 0.1, x: 1500 }, { type: "climbed" }]); assert.deepEqual([j.result(s).ok, j.result(s).reason], [false, "tail"]);
  const q = createTakeoff(); q.crashed = "off-runway"; q.finished = true; assert.equal(createTakeoffJudge({ assistLevel: "captain" }).result(q).ok, false);
});
test("closing the levers on a rejected takeoff brakes automatically", () => {
  const s = createTakeoff({ mass: 270000, assist: { autobrake: true } }); while (s.ias < 120 * KT) step(s, { ...neutralControls(), lever: 1 });
  for (let i = 0; i < 480; i++) step(s, { ...neutralControls(), lever: 0 }); assert.ok(s.decel > 2.5, `${s.decel}`); assert.ok(s.spoiler > 0.9);
});
test("with one engine out on approach the aircraft flies straight hands-off", () => {
  const s = createLanding({ engineOut: 0, seed: 1, assist: { autothrust: true } }); for (let i = 0; i < 20 * 120; i++) step(s, neutralControls());
  assert.ok(Math.abs(s.psi) < 2.5 * DEG, `${s.psi / DEG}`); assert.ok(s.engines[1].n1 > 45 && s.engines[0].n1 < 15);
});
test("a single-engine go-around climbs away", () => {
  const s = createLanding({ engineOut: 0, seed: 1, configured: true }); s.h = 200 * FT; s.x = -870; let max = 0;
  const { events } = flyLanding(s, { onStep: (q, c) => { if (!q.goAround) c.toga = true; max = Math.max(max, Math.abs(q.psi)); } });
  assert.equal(events.at(-1).type, "climbed", JSON.stringify(events.at(-1))); assert.ok(max < 25 * DEG, `${max / DEG}`);
});
test("windshear: a warning is given, escaping works, ignoring it costs the stability points", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = flyMission(mission("windshear"), seed, "captain", true); assert.ok(r.approaches >= 2 && r.result.ok, `${seed} ${JSON.stringify(r.result)}`); assert.equal(r.result.parts.stable, 150);
  }
  const s = createMission(mission("windshear"), 1, 1, true), j = createJudge({ assistLevel: "captain" }); const { events } = flyLanding(s, { onEvents: j.observe });
  assert.ok(events.some((e) => e.type === "windshear")); const r = j.result(s); assert.ok(!r.ok || r.parts.stable === 0, JSON.stringify(r));
});
test("prompts tell the pilot to reject before V1, continue after it, and escape windshear", () => {
  const at = (atV1Plus) => { const s = createTakeoff({ mass: 270000, failure: { engine: 0, atV1Plus } }); while (!s.engines[0].failed) step(s, { ...neutralControls(), lever: 1 }); return nextAction(s); };
  assert.equal(at(-10 * KT), "reject"); assert.equal(at(2 * KT), "engineOutGround");
  const s = createLanding({ configured: true }); s.h = 400 * FT; s.windshear = true; assert.equal(nextAction(s), "windshear"); s.goAround = true; assert.equal(nextAction(s), "escape");
});
test("the flight director guides the climb after takeoff", () => {
  const s = createTakeoff({ mass: 290000 }); Object.assign(s, { onGround: false, h: 60, ias: s.speeds.v2 + 25 * KT, theta: 8 * DEG, vz: 5, gs: 85 }); assert.ok(flightDirector(s).pitch > 0); s.ias = s.speeds.v2 - 8 * KT; s.theta = 14 * DEG; assert.ok(flightDirector(s).pitch < 0);
});
test("a beginner following bars and prompts survives every mission", () => {
  for (const m of MISSIONS) for (let n = 1; n <= 4; n++) {
    const s = createMission(m, 3, n, true, { autothrust: true, autobrake: true, groundSteer: true }); const { ev } = beginner(s);
    assert.ok(!s.crashed && !s.tailStrike, `${m.number} ${m.id} approach ${n}: ${s.crashed ?? "tail"} ${JSON.stringify(ev.slice(-3))}`); if (!s.goAround) break;
  }
});
