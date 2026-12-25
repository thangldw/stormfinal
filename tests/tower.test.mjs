import assert from "node:assert/strict";
import test from "node:test";
import { MISSIONS, createMission } from "../src/data/missions.js";
import { distance } from "../src/data/places.js";
import { debrief } from "../src/rules/debrief.js";
import { createJudge } from "../src/rules/judge.js";
import { createTripJudge } from "../src/rules/trip-judge.js";
import { createRadio } from "../src/radio.js";
import { createRecorder, sample } from "../src/replay.js";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { FOUR_MILES, trafficAt } from "../src/sim/traffic.js";
import { FT, KT } from "../src/sim/units.js";
import { LANGS } from "../src/ui/lang/index.js";
import { flyLanding, flyMission, flyTakeoff } from "./pilot.mjs";

const assist = { autothrust: true }, make = (seed, o = {}) => createLanding({ seed, assist, arrival: true, tower: "busy", ...o });
const seedOf = (type, o) => { for (let seed = 1; ; seed++) if ((make(seed, o).order?.type ?? null) === type) return seed; };
test("the tower has something to say in some flights, never in the hard or the straight ones", () => {
  const n = { around: 0, speed: 0, null: 0 }; for (let seed = 0; seed < 400; seed++) n[make(seed).order?.type ?? null]++;
  assert.ok(n.around > 45 && n.around < 120, JSON.stringify(n)); assert.ok(n.speed > 50 && n.speed < 130, JSON.stringify(n)); assert.deepEqual(make(7).order, make(7).order);
  for (let seed = 0; seed < 60; seed++) { assert.equal(make(seed, { engineOut: 0 }).order, undefined); assert.equal(make(seed, { arrival: false }).order, undefined); assert.equal(createMission(MISSIONS[0], seed, 1, true).order, undefined); }
});
test("sent around: going around earns credit, landing anyway fails", () => {
  const seed = seedOf("around"), j = createJudge({ assistLevel: "captain" }), said = [], radio = createRadio(), s = make(seed);
  const { events } = flyLanding(s, { onEvents: (q, e) => { j.observe(q, e); said.push(...radio.observe(q, e).map((l) => l.text)); } }); assert.equal(events.at(-1).type, "climbed"); assert.equal(j.nextApproach(), true); assert.ok(said.some((t) => /go around/.test(t)));
  const jet = trafficAt(s.traffic, s.runway, events.find((e) => e.type === "order").t).find((q) => q.y === 0); assert.ok(jet.h === 0 && jet.x > 300 && jet.x < 2000, JSON.stringify(jet));
  const deaf = make(seed), k = createJudge({ assistLevel: "captain" }); flyLanding(deaf, { deaf: true, onEvents: k.observe }); assert.equal(deaf.crashed, "occupied"); assert.equal(k.result(deaf).ok, false);
  for (const L of Object.values(LANGS)) assert.ok(L.crash.occupied && L.takeoffCrash.stayed);
});
test("the traffic ahead has left the runway before a normal landing", () => {
  for (let seed = 1; seed <= 40; seed++) { const s = make(seed); if (s.order) continue; let near = 1e9; flyLanding(s, { onEvents: (q) => { if (q.h > 200 * FT || q.touched) return; for (const p of trafficAt(q.traffic, q.runway, q.t)) near = Math.min(near, Math.abs(p.y)); } }); assert.ok(near > 45, `seed ${seed}: ${near}`); }
});
test("keeping the speed costs nothing, slowing early costs a little", () => {
  const seed = seedOf("speed"), run = (fast) => { const s = make(seed), j = createJudge({ assistLevel: "captain" }); flyLanding(s, { onEvents: j.observe, hold: fast }); return { s, r: j.result(s) }; };
  const good = run(true), bad = run(false); assert.ok(good.r.ok && good.r.kept > 0.8 && good.r.fine === 0, JSON.stringify(good.r)); assert.ok(good.s.order.over && good.s.x > FOUR_MILES && good.s.order.speed > 140 * KT);
  if (bad.r.kept < 0.5) assert.ok(bad.r.fine > 10); assert.ok(good.r.raw >= 700, `${good.r.raw}`);
});
test("a replay shows the same traffic", () => { const s = make(3), rec = createRecorder(); flyLanding(s, { onEvents: rec.observe }); const q = sample(rec.finish(s), 20); assert.deepEqual(trafficAt(q.traffic, q.runway, 20), trafficAt(s.traffic, s.runway, 20)); });
test("a departure follows another one", () => { const s = createTakeoff({ tower: "busy" }), a = trafficAt(s.traffic, s.runway, 0).at(-1), b = trafficAt(s.traffic, s.runway, 20).at(-1); assert.ok(a.x > 1500 && b.x > a.x && b.h > a.h, JSON.stringify([a, b])); });
for (const m of MISSIONS.filter((q) => q.mode === "trip")) test(`${m.id}: takeoff, then a landing in the weather of the other airport`, () => {
  for (const seed of [1, 2, 3]) { const { result, s } = flyMission(m, seed); assert.ok(result.ok && result.trip && result.stars >= 2, `${seed} ${JSON.stringify(result)}`); assert.equal(s.runway, m.arrival.runway); assert.equal(s.mode, "landing"); assert.ok(result.raw <= 1000 && result.parts.departure > 150); }
});
test("a trip that never leaves is not finished", () => { const m = MISSIONS.find((q) => q.id === "trip-danang"), s = createMission(m, 1, 1, true), j = createTripJudge({ assistLevel: "captain" }); flyTakeoff(s, { abortAt: 110 * KT, onEvents: j.observe }); assert.equal(j.depart(s), false); assert.equal(j.result(s).reason, "stayed"); assert.ok(Math.abs(distance("HAN", "DAD") - 630) < 60 && distance("HND", "HAN") > 3500); });
test("the look back finds the biggest mistake", () => {
  const fly = (o = {}, bend) => { const s = createLanding({ seed: 1, ...o }), rec = createRecorder(); flyLanding(s, { onStep: bend, onEvents: rec.observe }); return debrief(rec.finish(s)); };
  const clean = fly({}); assert.ok(clean.path.length > 100); assert.ok(clean.issue === null || clean.issue.by < 2.5, JSON.stringify(clean.issue));
  const off = fly({}, (s) => { if (s.h < 700 * FT && s.h > 400 * FT) s.y = 60; }); assert.equal(off.issue.key, "right"); assert.ok(off.issue.size > 40 && off.issue.ft <= 750, JSON.stringify(off.issue));
  for (const L of Object.values(LANGS)) for (const k of ["high", "low", "left", "right", "fast", "slow", "late"]) assert.match(L.debrief[k](30, 500), /500|530/);
  const t = createTakeoff(), rec = createRecorder(); flyTakeoff(t, { onEvents: rec.observe }); assert.equal(debrief(rec.finish(t)), null);
});
