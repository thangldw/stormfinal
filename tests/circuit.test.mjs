import { test } from "node:test";
import assert from "node:assert/strict";
import { createCircuit } from "../src/sim/state.js";
import { MISSIONS, createMission } from "../src/data/missions.js";
import { createCircuitJudge } from "../src/rules/circuit-judge.js";
import { createRadio } from "../src/radio.js";
import { createRecorder, duration, sample } from "../src/replay.js";
import { encodeChallenge, decodeChallenge } from "../src/data/challenge.js";
import { landingSummary } from "../src/ui/result.js";
import { DEG, FT } from "../src/sim/units.js";
import { flyCircuit, flyLanding } from "./pilot.mjs";

function whole(s) {
  const j = createCircuitJudge({ assistLevel: "captain" }), rec = createRecorder(), radio = createRadio(), said = [];
  const watch = (a, e) => { j.observe(a, e); rec.observe(a, e); said.push(...radio.observe(a, e).map((l) => l.text)); };
  const round = flyCircuit(s, { onEvents: watch }), joined = { x: s.x, y: s.y, h: s.h, psi: s.psi, t: s.t };
  let down = false; const land = flyLanding(s, { onEvents: watch, onStep: (q, c) => { c.gear = c.flapsDown = c.spoiler = false; if (q.flaps < 4 && !down) c.flapsDown = true; down = c.flapsDown; if (!q.spoilerArmed && !q.onGround) c.spoiler = true; } });
  return { s, j, round, joined, land, said, track: rec.finish(s, {}) };
}
for (const m of MISSIONS.filter((q) => q.mode === "circuit")) test(`${m.id}: once around and back on the runway`, () => {
  const { s, j, round, joined, said, track } = whole(createMission(m, 3, 1, true));
  assert.deepEqual(round.legs.map((l) => l.leg), ["crosswind", "downwind", "base", "final"]);
  assert.ok(round.highest < 1750 * FT, `${round.highest / FT}`); assert.ok(Math.abs(joined.y) < 220 && Math.abs(joined.psi) < 20 * DEG, JSON.stringify(joined));
  const r = j.result(s); assert.ok(r.ok, `${r.reason} ${JSON.stringify(joined)}`); assert.ok(r.parts.pattern > 150, JSON.stringify(r.pattern)); assert.ok(r.raw <= 1000 && r.stars >= 2, `${r.raw}`);
  assert.equal(landingSummary(r).bars.length, 7); assert.ok(s.t > 300 && s.t < 540, `${s.t}`);
  for (const line of [/cleared for takeoff/, /traffic runway/, /downwind/, /cleared to land/, /Gear down/]) assert.ok(said.some((l) => line.test(l)), `${line}: ${said}`);
  assert.ok(said.indexOf("Runway in sight") > said.findIndex((l) => /cleared to land/.test(l)), "the runway is reported on final");
  // The replay knows the leg, and turns the short way when the heading passes a full circle
  assert.equal(sample(track, 5).mode, "takeoff"); assert.equal(sample(track, round.legs[1].t + 60).leg, "downwind"); assert.equal(sample(track, duration(track)).mode, "landing");
  for (let t = 0, last = null; t < duration(track); t += 0.01) { const p = sample(track, t).psi; if (last !== null) assert.ok(Math.abs(Math.sin((p - last) / 2)) < 0.02, `${t}`); last = p; }
  const link = encodeChallenge({ mission: m.id, seed: 1, approach: 1, judged: r, track }); assert.ok(link.length < 300); assert.equal(decodeChallenge(link).ghost, null);
});
test("the prompts lead around the circuit", () => {
  const { round } = whole(createCircuit({ assist: { autothrust: true } }));
  for (const p of ["rotate", "gearUp", "legRight", "rollOut", "climbPattern", "holdDownwind", "gearDown"]) assert.ok(round.prompts.has(p), `${p}: ${[...round.prompts]}`);
});
test("flying straight on ends the flight, and a new approach after a go-around starts on final", () => {
  const s = createCircuit({ assist: { autothrust: true } }); flyCircuit(s, { bars: false }); assert.equal(s.crashed !== null || s.finished, true);
  const again = createMission(MISSIONS.find((m) => m.id === "circuit-haneda"), 1, 2, true); assert.equal(again.mode, "landing"); assert.equal(again.leg, undefined);
});
