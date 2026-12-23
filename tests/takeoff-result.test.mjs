import test from "node:test";
import assert from "node:assert/strict";
import { takeoffSummary } from "../src/ui/result.js";
import { takeoffParts } from "../src/rules/takeoff-judge.js";
import { ACTIONS } from "../src/ui/strings.js";
import { KT } from "../src/sim/units.js";

const flown = { rejected: false, deviation: 1, rotateError: 0, rotateRate: 3, climb: 1, steps: 3, decision: true };
const stopped = { rejected: true, deviation: 1, reaction: 1, margin: 900, steps: 3, decision: true };
const r = (m, failed = false) => ({ ok: true, takeoff: true, score: 900, raw: 900, stars: 3, reason: null, failed, measured: m, parts: takeoffParts(m) });

test("a takeoff result has five bars and a tip on the weakest part", () => {
  assert.equal(takeoffSummary(r(flown)).bars.length, 5);
  assert.match(takeoffSummary(r({ ...flown, deviation: 11 })).tip, /11 m/);
  assert.match(takeoffSummary(r({ ...flown, rotateError: 20 * KT })).tip, /muộn/);
  assert.match(takeoffSummary(r({ ...flown, rotateError: -16 * KT })).tip, /sớm/);
});
test("a rejected takeoff explains right and wrong decisions", () => {
  assert.match(takeoffSummary(r(stopped, true)).title, /dừng/);
  assert.match(takeoffSummary(r({ ...stopped, decision: false, reaction: 99 })).tip, /không hỏng/);
  assert.match(takeoffSummary(r({ ...stopped, decision: false }, true)).tip, /sau V1/);
  assert.match(takeoffSummary(r({ ...flown, decision: false }, true)).tip, /trước V1/);
});
test("every takeoff failure has a text and every new prompt exists", () => {
  for (const reason of ["off-runway", "overrun", "tail", "impact", "wing-strike", "gear-up", "lost", "short"]) assert.ok(takeoffSummary({ ok: false, reason }).title);
  for (const a of ["reject", "climbThrust", "windshear", "escape", "engineOutGround"]) assert.ok(ACTIONS[a], a);
});
test("reaction time counts from the failure, not from an earlier touch of the lever", async () => {
  const { createTakeoffJudge } = await import("../src/rules/takeoff-judge.js"); const { createTakeoff } = await import("../src/sim/state.js");
  const s = createTakeoff(), j = createTakeoffJudge({ assistLevel: "captain" }); s.gs = 50;
  s.lever = 0; s.t = 10; j.observe(s, []); s.lever = 1; s.t = 12; j.observe(s, []);
  s.engines[0].failed = true; s.failedBeforeV1 = true; s.t = 20; j.observe(s, [{ type: "engine-failure", engine: 0 }]);
  s.lever = 0; s.t = 21.2; j.observe(s, []); s.finished = true; j.observe(s, [{ type: "stopped" }]);
  assert.ok(Math.abs(j.result(s).measured.reaction - 1.2) < 1e-6, `${j.result(s).measured.reaction}`);
});
