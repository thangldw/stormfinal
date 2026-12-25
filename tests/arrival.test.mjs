import { test } from "node:test";
import assert from "node:assert/strict";
import { createLanding } from "../src/sim/state.js";
import { MISSIONS, createMission } from "../src/data/missions.js";
import { createDaily } from "../src/data/daily.js";
import { arrivalRoute, inPattern, joining } from "../src/sim/circuit.js";
import { step, neutralControls } from "../src/sim/step.js";
import { createRadio } from "../src/radio.js";
import { ghostOnFinal } from "../src/ghost.js";
import { createRecorder, sample } from "../src/replay.js";
import { decodeChallenge, encodeChallenge } from "../src/data/challenge.js";
import { DEG, FT, KT } from "../src/sim/units.js";
import { flyCircuit, flyLanding } from "./pilot.mjs";
import { beginner } from "./beginner.mjs";

const assist = { autothrust: true };
for (const [name, o] of [["calm", {}], ["wind from the right", { wind: { cross: 24 * KT, head: 12 * KT, gust: 8 * KT } }], ["wind from the left", { wind: { cross: -24 * KT, head: 12 * KT, gust: 8 * KT } }], ["left engine out", { engineOut: 0, wind: { cross: 7 * KT } }], ["right engine out, heavy", { engineOut: 1, mass: 232000, wind: { cross: 16 * KT, gust: 8 * KT } }], ["no ILS", { ilsOut: true }], ["Da Nang", { runway: "DAD35R" }]]) test(`arrival, ${name}: turns onto the runway and lands`, () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = createLanding({ ...o, seed, assist, arrival: true }); if (!s.route) continue; let bank = 0, low = 1e9, wide = 0; const from = Math.sign(s.y), note = `seed ${seed} ${JSON.stringify(s.route)}`;
    flyCircuit(s, { onEvents: (q) => { bank = Math.max(bank, Math.abs(q.phi)); low = Math.min(low, q.h); if (Math.sign(q.y) !== from) wide = Math.max(wide, Math.abs(q.y)); } });
    assert.ok(bank > 10 * DEG && bank < 30 * DEG, `bank ${bank / DEG} ${note}`); assert.ok(low > 1250 * FT, `low ${low / FT} ${note}`); assert.ok(wide < 300, `overshoot ${wide} ${note}`);
    assert.ok(Math.abs(s.y) < 220 && s.x < -6500 && s.t < 130, `${s.x} ${s.y} ${s.t} ${note}`);
    if (seed > 4) continue;
    const { touchdown } = flyLanding(s); assert.ok(touchdown && touchdown.fpm < 600, `${JSON.stringify(touchdown)} ${note}`); assert.equal(s.crashed, null);
  }
});
test("the controller has another plan in every flight, and the same one for the same seed", () => {
  const all = Array.from({ length: 400 }, (_, i) => arrivalRoute({ seed: i * 7919, runway: "HND34L" })), led = all.filter(Boolean), angles = led.map((r) => Math.abs(r.base.course / DEG));
  assert.ok(all.length - led.length > 20 && all.length - led.length < 90); const two = led.filter((r) => r.vector); assert.ok(two.length > 130 && two.length < 260);
  assert.ok(new Set(angles.map(Math.round)).size >= 6); assert.ok(angles.filter((a) => a > 80).length < 60); assert.ok(led.some((r) => r.side > 0) && led.some((r) => r.side < 0));
  for (const r of led) { assert.ok(r.start.x > -16300 && Math.abs(r.start.y) < 8000, JSON.stringify(r)); assert.equal(Math.sign(r.start.y), r.side); for (const l of [r.vector, r.base]) if (l) assert.equal(Math.round(338 + l.course / DEG) % 10, 0); }
  assert.deepEqual(arrivalRoute({ seed: 5, runway: "DAD35R" }), arrivalRoute({ seed: 5, runway: "DAD35R" }));
  for (let seed = 0; seed < 50; seed++) { const r = arrivalRoute({ seed, runway: "HND34L", cross: 10 }); if (r) assert.equal(r.side, -1); }
});
const seedOf = (want) => { for (let seed = 1; ; seed++) { const r = arrivalRoute({ seed, runway: "HND34L" }); if (want(r)) return seed; } };
const TWO = seedOf((r) => r?.vector), ONE = seedOf((r) => r && !r.vector), NONE = seedOf((r) => !r);
test("another way in: the ghost waits on final", () => {
  const fly = (seed) => { const s = createLanding({ seed, assist, arrival: true }), rec = createRecorder(), seen = []; return { s, rec, seen }; }, on = (s) => !inPattern(s) && !joining(s);
  const a = fly(TWO); flyLanding(a.s, { onEvents: a.rec.observe }); const ghost = ghostOnFinal(a.rec.finish(a.s, {}), on), b = fly(ONE);
  flyLanding(b.s, { onEvents: (s) => { const g = ghost.on(s); if (!on(s) && !b.seen.length) assert.equal(g, null); else if (g && !s.onGround) b.seen.push(g.x - s.x); } });
  assert.ok(b.seen.length > 1000 && b.seen[0] > 300 && b.seen[0] < 1000, `${b.seen.length} ${b.seen[0]}`);
});
test("the arrival starts in balance", () => { const s = createLanding({ seed: TWO, assist, arrival: true }); for (let i = 0; i < 1200; i++) step(s, neutralControls()); assert.ok(Math.abs(s.h - 1500 * FT) < 60 * FT, `${s.h / FT}`); });
for (const seed of [ONE, TWO, NONE]) test(`a beginner on the keyboard can fly it in, plan ${seed}`, () => { const s = createLanding({ seed, assist: { autothrust: true, autobrake: true, groundSteer: true }, arrival: true }), { touchdown } = beginner(s); assert.ok(touchdown && !s.crashed, `${s.crashed} ${s.x} ${s.y}`); });
test("missions turn in at first, and start lined up after a go-around or without any guidance", () => {
  const of = (id, n = 1) => createMission(MISSIONS.find((m) => m.id === id), TWO, n, true); assert.ok(of("heavy").arrival); assert.ok(!of("first").arrival); assert.ok(createMission(MISSIONS[0], TWO, 1, true, {}, false).arrival, "a challenge flown before 3.0.2 keeps its turns"); assert.ok(of("visual").arrival); assert.ok(!of("visual", 2).arrival); assert.ok(!of("stormfinal").arrival); assert.ok(!of("departure").arrival); assert.ok(!createDaily("2027-01-01", 2).arrival);
});
test("the tower leads onto final, and the flight fits in a link; old links start lined up", () => {
  const s = createLanding({ seed: TWO, assist, arrival: true }), r = createRadio(), rec = createRecorder(), said = [];
  flyLanding(s, { onEvents: (q, e) => { rec.observe(q, e); said.push(...r.observe(q, e).map((l) => l.text)); } });
  const at = (re) => { const i = said.findIndex((t) => re.test(t)); assert.ok(i >= 0, `${re}: ${said}`); return i; };
  assert.ok(at(/continue heading \d\d0,/) < at(/turn (left|right) heading \d\d0, intercept final/) && at(/intercept final/) < at(/turn (left|right) heading 338, join final/) && at(/join final/) < at(/cleared to land/) && at(/cleared to land/) < at(/Cleared to land/));
  const track = rec.finish(s, {}); assert.deepEqual(sample(track, 5).route, s.route); assert.equal(sample(track, 5).leg, "vector");
  const c = { mission: "first", seed: TWO, approach: 1, judged: { score: 900, stars: 3 }, track }, d = decodeChallenge(encodeChallenge(c)); assert.equal(d.turn, true); assert.ok(Math.abs(d.ghost.at(5).y - sample(track, 5).y) < 6); assert.ok(d.ghost.end > s.t - 3, `${d.ghost.end} ${s.t}`);
  assert.equal(decodeChallenge(btoa(JSON.stringify({ v: 1, m: "first", s: 1, a: 1, p: 900, r: 3 }))).turn, false);
});
