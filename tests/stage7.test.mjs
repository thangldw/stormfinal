import test from "node:test";
import assert from "node:assert/strict";
import { challengeIn, decodeChallenge, encodeChallenge } from "../src/data/challenge.js";
import { createRung, ladderFlight, pointsNeeded, startRung } from "../src/data/ladder.js";
import { MISSIONS, createMission, helpFor } from "../src/data/missions.js";
import { ghostOf, packGhost, unpackGhost } from "../src/ghost.js";
import { createRadio, windReport } from "../src/radio.js";
import { createTouch } from "../src/input/touch.js";
import { createRecorder, duration, sample, touchesOf } from "../src/replay.js";
import { recordFlight, emptyLog } from "../src/rules/career.js";
import { createJudge } from "../src/rules/judge.js";
import { createLanding } from "../src/sim/state.js";
import { neutralControls, step } from "../src/sim/step.js";
import { FT, KT } from "../src/sim/units.js";
import { flyLanding, flyTakeoff } from "./pilot.mjs";

const flown = () => { const s = createLanding({ seed: 4, wind: { cross: 8 * KT, gust: 2 * KT } }), r = createRecorder(), j = createJudge({ assistLevel: "student" }); flyLanding(s, { onEvents: (q, e) => { r.observe(q, e); j.observe(q, e); } }); return { track: r.finish(s), judged: j.result(s) }; };
const done = flown();

test("a ghost packed for a link stays close to the flight", () => {
  const text = packGhost(done.track), g = unpackGhost(text); assert.ok(text.length < 1900, `${text.length}`); assert.match(text, /^[\w-]+$/);
  for (let t = 0; t < g.end; t += 0.7) { const a = sample(done.track, t), b = g.at(t); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 6 && Math.abs(a.h - b.h) < 1.6 && Math.abs(a.psi - b.psi) < 0.09, `${t} ${a.x - b.x} ${a.h - b.h}`); }
  assert.equal(ghostOf(done.track).at(5).h, sample(done.track, 5).h); for (const bad of ["", "abc", "%%%", text.slice(5)]) assert.equal(unpackGhost(bad), null);
});
test("a challenge survives the link and refuses anything damaged", () => {
  const o = { mode: "landing", runway: "HND34L", wind: "gust", sky: "clouds", time: "dusk", fall: "rain", bolts: "none" }, base = { options: o, seed: 77, day: "2026-12-24", first: true, approach: 2, level: 7, ...done };
  const free = challengeIn(`#c=${encodeChallenge({ ...base, mission: null })}`); assert.deepEqual(free.options, o); assert.equal(free.score, done.judged.score); assert.equal(free.seed, 77); assert.equal(free.approach, 2); assert.ok(free.ghost.end > 60);
  assert.equal(decodeChallenge(encodeChallenge({ ...base, mission: "daily" })).day, "2026-12-24"); assert.equal(decodeChallenge(encodeChallenge({ ...base, mission: "ladder" })).level, 7); assert.equal(decodeChallenge(encodeChallenge({ ...base, mission: "storm" })).first, true);
  const link = (c) => `${btoa(JSON.stringify({ v: 1, m: "storm", s: 1, a: 1, p: 900, r: 3, ...c }))}.`; assert.ok(decodeChallenge(link({})));
  for (const c of [{ v: 2 }, { m: "nope" }, { m: "__proto__" }, { s: -1 }, { s: "1" }, { a: 0 }, { p: 1e9 }, { m: 0 }, { m: 0, o: ["x"] }, { m: "daily", d: "soon" }, { m: "ladder", l: 0 }, { t: "<b>" }]) assert.equal(decodeChallenge(link(c)), null, JSON.stringify(c));
  assert.equal(challengeIn("#test"), null); assert.equal(decodeChallenge("x".repeat(5000)), null);
});
test("the ladder gets harder, is the same for everyone, and the test pilot can climb it", () => {
  const hard = (l) => { const f = ladderFlight(l); return Math.abs(f.cross) + f.gust * 2 + f.head - f.weather.visibility / 4000; };
  for (let l = 1; l < 20; l++) assert.ok(hard(l + 1) >= hard(l), `${l}`); assert.deepEqual(ladderFlight(9), ladderFlight(9)); assert.ok(pointsNeeded(20) > pointsNeeded(1)); assert.deepEqual([0, 4, 5, 11].map(startRung), [1, 1, 6, 11]);
  for (const l of [1, 5, 8, 10, 12, 16, 20]) {
    let passed = false;
    for (let a = 1; a <= 4 && !passed; a++) { const s = createRung(l, a), j = createJudge({ assistLevel: "captain" }); flyLanding(s, { decide: true, onStep: (q, c) => { if (!q.goAround) c.gear = c.flapsDown = c.spoiler = false; }, onEvents: (q, e) => j.observe(q, e) }); const r = j.result(s); passed = r.ok && r.score >= pointsNeeded(l); }
    assert.ok(passed, `rung ${l}`);
  }
});
test("the ladder keeps the highest rung", () => {
  const p = { best: {}, daily: null, ladder: 3, log: emptyLog() }, fly = (level, ok) => recordFlight(p, { id: "ladder", level, day: "2026-12-24", at: 1, mode: "landing", runway: "HND34L", seconds: 60 }, { ok, score: 800, stars: 2 });
  assert.equal(fly(4, true).progress.ladder, 4); assert.equal(fly(4, true).record, true); assert.equal(fly(2, true).progress.ladder, 3); assert.equal(fly(2, true).record, false); assert.equal(fly(9, false).progress.ladder, 3); assert.deepEqual(fly(4, true).progress.best, {});
});
test("hard missions limit the help, and one has no ILS", () => {
  assert.equal(helpFor("first", "student"), "student"); assert.equal(helpFor("sunset", "student"), "officer"); assert.equal(helpFor("sunset", "captain"), "captain"); assert.equal(helpFor("typhoon", "student"), "captain"); assert.equal(helpFor(null, "student"), "student");
  assert.equal(createMission(MISSIONS.find((m) => m.id === "visual"), 1, 1, true).ilsOut, true);
});
test("the radio clears, calls and stays in order", () => {
  const s = createLanding({ seed: 2, wind: { cross: 10 * KT, head: 10 * KT, gust: 4 * KT } }), r = createRadio(), said = []; flyLanding(s, { onEvents: (q, e) => said.push(...r.observe(q, e)) });
  const texts = said.map((l) => l.text); assert.match(texts.find((t) => t.includes("cleared")), /Haneda Tower, wind 020° at 14, gusting 18, runway 34L, cleared to land/); for (const t of ["Gear down", "Three greens", "Flaps full", "Landing checklist complete", "Runway in sight", "Stable"]) assert.ok(texts.includes(t), `${t}: ${texts}`); assert.equal(new Set(texts).size, texts.length); assert.match(said.find((l) => l.who === "tower").say, /runway three four left/);
  const t = createMission(MISSIONS[1], 1, 1, true), q = createRadio(), up = []; flyTakeoff(t, { onEvents: (a, e) => up.push(...q.observe(a, e)) }); assert.match(up[0].text, /cleared for takeoff/); assert.ok(up.some((l) => l.text === "Positive climb"));
  assert.equal(windReport(createLanding({})).text, "wind calm");
});
test("the pilot can trim the speed target and switch the speed assist", () => {
  const s = createLanding({ assist: { autothrust: true } }), fly = (n, c = {}) => { for (let i = 0; i < n; i++) step(s, { ...neutralControls(), ...(i ? {} : c) }); };
  fly(120 * 30); const before = s.ias; for (let i = 0; i < 8; i++) fly(1, { speed: 1 }); fly(120 * 25); assert.ok(s.ias - before > 5 * KT, `${(s.ias - before) / KT}`); fly(1, { athr: true }); assert.equal(s.autothrust, false); assert.ok(s.h > 50 * FT);
  for (let i = 0; i < 60; i++) fly(1, { speed: 1 }); assert.ok(s.speedOffset <= 15 * KT + 1e-9);
});

test("a knob turned twice between two steps counts both turns", () => {
  const t = createTouch(); t.press("speed", 1); t.press("speed", 1); t.press("gear"); const c = t.addTo({ pitch: 0, roll: 0, rudder: 0, brake: 0, lever: null, speed: 0 }, false);
  assert.equal(c.speed, 2); assert.equal(c.gear, true); assert.equal(t.addTo({ pitch: 0, roll: 0, rudder: 0, brake: 0, speed: 0 }, false).speed, 0);
});
test("smoke in a replay starts where and when the tyres touched", () => {
  const s = createLanding({ configured: true }), rec = createRecorder(); for (let i = 0; i < 60; i++) { step(s, neutralControls()); rec.observe(s, i === 30 ? [{ type: "touchdown", fpm: 200 }] : []); }
  const [q, ...rest] = touchesOf(rec.finish(s)); assert.equal(rest.length, 0); assert.ok(Math.abs(q.v - s.vx) < 2 && q.k > 0.7 && q.k < 0.8 && q.x < s.x);
});
