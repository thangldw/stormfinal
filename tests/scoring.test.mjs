import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, missionFlight } from "../src/data/missions.js";
import { createJudge, scoreParts, starsFor } from "../src/rules/judge.js";
import { loadProgress, saveBest } from "../src/storage.js";
import { createLanding } from "../src/sim/state.js";
import { step, neutralControls } from "../src/sim/step.js";
import { stability } from "../src/sim/stability.js";
import { runwayInSight } from "../src/sim/weather.js";
import { nextAction } from "../src/sim/guidance.js";
import { FT, KT } from "../src/sim/units.js";
import { flyLanding, flyMission } from "./pilot.mjs";

const perfect = { fpm: 120, x: 450, y: 0, speedError: 0, stable: 1, procedure: 4 };
const part = (over) => scoreParts({ ...perfect, ...over });

test("a perfect landing is worth 1000", () => {
  assert.deepEqual(part({}), { soft: 300, zone: 200, centre: 150, speed: 150, stable: 150, procedure: 50 });
});
test("score thresholds match the design", () => {
  assert.equal(part({ fpm: 180 }).soft, 300); assert.equal(part({ fpm: 600 }).soft, 0); assert.equal(part({ fpm: 390 }).soft, 150);
  assert.ok(part({ fpm: 10 }).soft < 300 && part({ fpm: 10 }).soft > 240, "too soft costs a little");
  assert.equal(part({ x: 300 }).zone, 200); assert.equal(part({ x: 600 }).zone, 200); assert.equal(part({ x: 900 }).zone, 0); assert.equal(part({ x: 0 }).zone, 0); assert.equal(part({ x: 750 }).zone, 100);
  assert.equal(part({ y: -2 }).centre, 150); assert.equal(part({ y: 12 }).centre, 0); assert.equal(part({ y: 7 }).centre, 75);
  assert.equal(part({ speedError: -5 * KT }).speed, 150); assert.equal(part({ speedError: 20 * KT }).speed, 0);
  assert.equal(part({ stable: 0.5 }).stable, 75); assert.equal(part({ procedure: 2 }).procedure, 25);
});
test("stars: safe is one, 700 two, 880 three, unsafe none", () => {
  assert.deepEqual([[true, 10], [true, 699], [true, 700], [true, 879], [true, 880], [false, 990]].map(([ok, n]) => starsFor(ok, n)), [1, 1, 2, 2, 3, 0]);
});
test("assist level scales the score", () => {
  const total = (assistLevel) => { const s = createLanding({ seed: 1 }), j = createJudge({ assistLevel }); flyLanding(s, { onEvents: j.observe }); return j.result(s).score; };
  const c = total("captain"); assert.ok(c > 750, `${c}`);
  assert.ok(Math.abs(total("student") - c * 0.7) <= 1); assert.ok(Math.abs(total("officer") - c * 0.85) <= 1);
});
test("the test pilot can finish every mission", () => {
  for (const m of MISSIONS) for (const seed of [1, 2, 3, 4]) {
    const r = flyMission(m, seed); assert.ok(r.result.ok, `${m.id} seed ${seed}: ${JSON.stringify(r.result)}`); assert.ok(r.result.stars >= 1 && r.approaches <= 3);
  }
});
test("the low cloud mission sometimes hides the runway, and always shows it by the third approach", () => {
  const m = MISSIONS.find((q) => q.id === "minimums"), seen = new Set();
  for (let seed = 1; seed < 30; seed++) { seen.add(missionFlight(m, seed, 1).weather.cloudBase > 200 * FT); assert.ok(missionFlight(m, seed, 3).weather.cloudBase > 200 * FT); }
  assert.equal(seen.size, 2);
});
test("landing without the runway in sight at minimums fails however soft it is", () => {
  const s = createLanding({ seed: 1, weather: { cloudBase: 60 * FT, visibility: 400 } }), j = createJudge({ assistLevel: "captain" });
  flyLanding(s, { onEvents: j.observe }); const r = j.result(s); assert.equal(r.ok, false); assert.equal(r.reason, "no-sight"); assert.equal(r.stars, 0);
});
test("runway in sight depends on cloud base and visibility", () => {
  const s = createLanding({ weather: { cloudBase: 300 * FT, visibility: 2500 } });
  assert.equal(runwayInSight(s), false); s.h = 200 * FT; s.x = -870; assert.equal(runwayInSight(s), true); s.weather.visibility = 300; assert.equal(runwayInSight(s), false);
  assert.equal(runwayInSight(createLanding()), true);
});
test("MINIMUM is called at 200 ft, and the prompt says go around when nothing is in sight", () => {
  const s = createLanding({ seed: 1, weather: { cloudBase: 60 * FT, visibility: 400 }, configured: true });
  s.h = 190 * FT; s.x = -815; assert.equal(nextAction(s), "goAround");
  const calls = []; flyLanding(createLanding({ seed: 1 }), { onEvents: (_, e) => calls.push(...e.filter((q) => q.type === "callout").map((q) => q.text)) }); assert.ok(calls.includes("MINIMUM"));
});
test("a justified go-around earns the full stability score once; an unneeded one earns nothing extra", () => {
  const go = (setup) => { const s = createLanding({ seed: 1, configured: true }), j = createJudge({ assistLevel: "captain" }); s.h = 400 * FT; s.x = 291 - s.h / 0.0524; setup(s); j.observe(s, []); j.observe(s, step(s, { ...neutralControls(), toga: true })); return j; };
  assert.equal(go((s) => { s.y = 120; }).nextApproach(), true); assert.equal(go(() => {}).nextApproach(), false);
  const j = go((s) => { s.y = 120; }); j.nextApproach(); const s = createLanding({ seed: 1 }); flyLanding(s, { onEvents: j.observe }); const r = j.result(s);
  assert.equal(r.parts.stable, 150); assert.ok(r.score <= 1000);
});
test("stability reports each criterion", () => {
  const s = createLanding({ configured: true }); assert.deepEqual(stability(s), { config: true, speed: true, sink: true, glide: true, loc: true });
  s.gearDown = false; s.gear = 0; s.vz = -7; s.y = 300; const q = stability(s); assert.deepEqual([q.config, q.sink, q.loc], [false, false, false]);
});
test("a crash scores zero", () => {
  const s = createLanding({ seed: 1 }), j = createJudge({ assistLevel: "captain" }); s.crashed = "short"; s.finished = true; const r = j.result(s); assert.deepEqual([r.ok, r.score, r.stars, r.reason], [false, 0, 0, "short"]);
});
test("best results are kept, and broken or blocked storage never stops the game", () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let p = loadProgress(store); p = saveBest(store, p, "first", { score: 700, stars: 2 }); p = saveBest(store, p, "first", { score: 500, stars: 1 });
  assert.deepEqual(loadProgress(store).best.first, { score: 700, stars: 2 });
  mem.set([...mem.keys()][0], "{oops"); assert.deepEqual(loadProgress(store).best, {});
  const blocked = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } };
  const q = saveBest(blocked, loadProgress(blocked), "first", { score: 1, stars: 1 }); assert.equal(q.best.first.score, 1); assert.equal(q.saved, false);
});
