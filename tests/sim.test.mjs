import test from "node:test";
import assert from "node:assert/strict";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { step, neutralControls } from "../src/sim/step.js";
import { vapp } from "../src/sim/performance.js";
import { FT, KT, FPM, DEG, clamp } from "../src/sim/units.js";
import { RUNWAYS } from "../src/data/runways.js";
import { flyLanding, flyTakeoff } from "./pilot.mjs";

const run = (s, seconds, c = {}) => { const ev = []; for (let i = 0; i < seconds * 120 && !s.finished; i++) ev.push(...step(s, { ...neutralControls(), ...(typeof c === "function" ? c(s) : c) })); return ev; };
const finite = (s) => ["x", "y", "h", "vx", "vy", "vz", "theta", "phi", "psi", "ias"].every((k) => Number.isFinite(s[k]));

test("a stabilised 3 degree approach descends at 740-800 ft/min with steady thrust", () => {
  const s = createLanding({ mass: 236000, seed: 1 });
  const { samples } = flyLanding(s);
  const seg = samples.filter((p) => p.h < 700 * FT && p.h > 250 * FT);
  const fpm = -seg.reduce((a, p) => a + p.vz, 0) / seg.length / FPM;
  assert.ok(fpm > 740 && fpm < 800, `${fpm} fpm`);
  const n1 = seg.map((p) => p.n1);
  assert.ok(Math.max(...n1) - Math.min(...n1) < 6, `N1 range ${Math.min(...n1)}-${Math.max(...n1)}`);
  assert.ok(Math.min(...n1) > 35 && Math.max(...n1) < 70, "thrust well above idle, well below TOGA");
});
test("a normal flare touches down softly in the touchdown zone and stops", () => {
  const { touchdown, events } = flyLanding(createLanding({ mass: 215000, seed: 1 }));
  assert.ok(touchdown, "touched down");
  assert.ok(touchdown.fpm > 60 && touchdown.fpm < 260, `${touchdown.fpm} fpm`);
  assert.ok(touchdown.x > 250 && touchdown.x < 900, `x ${touchdown.x}`);
  assert.ok(Math.abs(touchdown.y) < 4);
  assert.equal(events.at(-1).type, "stopped");
});
test("no flare is a hard landing", () => {
  const { touchdown } = flyLanding(createLanding({ mass: 215000, seed: 1 }), { flare: false });
  assert.ok(touchdown.fpm > 600, `${touchdown.fpm}`);
});
test("idle thrust on the glide path in landing configuration loses speed", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true });
  const v0 = s.ias; run(s, 12, (q) => ({ lever: 0, pitch: clamp((-3 * DEG - Math.atan2(q.vz, q.gs)) * 20, -1, 1) }));
  assert.ok(v0 - s.ias > 5 * KT && v0 - s.ias < 30 * KT, `${(v0 - s.ias) / KT} kt`);
});
test("neutral stick holds the flight path in calm air", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true });
  run(s, 3); const g = Math.atan2(s.vz, s.gs);
  run(s, 8); assert.ok(Math.abs(Math.atan2(s.vz, s.gs) - g) < 0.6 * DEG);
});
test("engines take several seconds from idle to full thrust", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true }); run(s, 12, { lever: 0 });
  const t0 = s.t; let t = null; for (let i = 0; i < 1800 && t === null; i++) { step(s, { ...neutralControls(), lever: 1, pitch: 0.2 }); if (s.engines[0].n1 > 95) t = s.t - t0; }
  assert.ok(t > 5 && t < 10, `${t}`);
});
test("crosswind and gust landings stay on the runway", () => {
  for (const seed of [1, 2, 3]) {
    const { touchdown, events } = flyLanding(createLanding({ mass: 215000, seed, wind: { cross: 15 * KT, head: 8 * KT, gust: 7 * KT } }));
    assert.ok(touchdown && touchdown.fpm < 480, `seed ${seed}: ${touchdown?.fpm}`);
    assert.equal(events.at(-1).type, "stopped", `seed ${seed} ${JSON.stringify(events.at(-1))}`);
  }
});
test("a crosswind pushes the aircraft downwind when the pilot does nothing", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true, wind: { cross: 15 * KT, head: 0, gust: 0 }, crab: false });
  run(s, 8); assert.ok(s.y < -5, `${s.y}`); // positive cross blows from the right
});
test("engine failure after V1: climbs, and needs rudder to hold heading", () => {
  const opts = { mass: 270000, seed: 1, failure: { engine: 0, atV1Plus: 3 * KT } };
  const good = createTakeoff(opts); const { events } = flyTakeoff(good);
  assert.equal(events.at(-1).type, "climbed", JSON.stringify(events.slice(-3)));
  const bad = createTakeoff(opts); flyTakeoff(bad, { rudderHelp: false, maxSeconds: 60 });
  assert.ok(Math.abs(bad.psi) > 5 * DEG || bad.crashed, `psi ${bad.psi / DEG}`);
});
test("rejected takeoff before V1 stops on both runways", () => {
  for (const rw of Object.values(RUNWAYS)) {
    const s = createTakeoff({ mass: 270000, seed: 1, runway: rw.id });
    const { events } = flyTakeoff(s, { abortAt: s.speeds.v1 - 3 * KT });
    assert.equal(events.at(-1).type, "stopped"); assert.ok(s.x < rw.length - 60, `${rw.id} ${s.x}`);
  }
});
test("a wet runway needs more distance", () => {
  const dist = (wet) => { const s = createLanding({ mass: 215000, seed: 1, wet }); const r = flyLanding(s, { brake: 1 }); return s.x - r.touchdown.x; };
  assert.ok(dist(true) > dist(false) * 1.15, `${dist(true)} vs ${dist(false)}`);
});
test("full back stick at idle never exceeds the protected angle of attack", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true });
  let max = 0; for (let i = 0; i < 2400 && !s.finished; i++) { step(s, { ...neutralControls(), lever: 0, pitch: 1 }); if (!s.onGround) max = Math.max(max, s.alpha); }
  assert.ok(finite(s)); assert.ok(max < 16 * DEG, `${max / DEG}`);
});
test("random inputs never produce invalid numbers", () => {
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 12; k++) {
    const s = createLanding({ mass: 200000 + rnd() * 36000, seed: k, wind: { cross: 30 * KT, head: 20 * KT, gust: 15 * KT } });
    let c = {}; for (let i = 0; i < 9000 && !s.finished; i++) { if (i % 40 === 0) c = { pitch: rnd() * 2 - 1, roll: rnd() * 2 - 1, rudder: rnd() * 2 - 1, throttle: Math.round(rnd() * 2 - 1), brake: rnd(), reverse: rnd() < 0.1 }; step(s, { ...neutralControls(), ...c }); }
    assert.ok(finite(s), `case ${k}`);
  }
});
test("touching ground short of the runway, beside it, or gear up is a crash", () => {
  const short = createLanding({ mass: 215000, seed: 1, configured: true }); run(short, 200, { pitch: -0.4 });
  assert.equal(short.crashed, "short");
  const beside = createLanding({ mass: 215000, seed: 1, configured: true }); beside.y = 200; beside.x = 200; beside.h = 10; run(beside, 30);
  assert.equal(beside.crashed, "off-runway");
  const belly = createLanding({ mass: 215000, seed: 1, configured: true }); belly.gearDown = false; belly.gear = 0; belly.x = 100; belly.h = 10; run(belly, 30);
  assert.equal(belly.crashed, "gear-up");
});
test("same seed and inputs give the same flight", () => {
  const w = { cross: 12 * KT, head: 5 * KT, gust: 8 * KT };
  const a = createLanding({ seed: 9, wind: w }), b = createLanding({ seed: 9, wind: w }); flyLanding(a); flyLanding(b);
  assert.deepEqual(a, b);
});
test("autothrust reaches and holds the managed speed", () => {
  const s = createLanding({ mass: 215000, seed: 1, configured: true, assist: { autothrust: true } }); s.vx -= 6;
  run(s, 30, (q) => ({ pitch: clamp((-3 * DEG - Math.atan2(q.vz, q.gs)) * 20, -1, 1) }));
  assert.ok(Math.abs(s.ias - vapp(s.mass)) < 3 * KT, `${s.ias / KT}`);
});
test("altitude callouts are heard in order on the way down", () => {
  const { events } = flyLanding(createLanding({ seed: 1 }));
  const c = events.filter((e) => e.type === "callout").map((e) => e.text);
  assert.deepEqual(c.filter((t) => /^\d+$/.test(t)), ["1000", "500", "100", "50", "40", "30", "20", "10"]); assert.ok(c.includes("RETARD"));
});

test("autobrake slows a landing without the pilot touching the brakes", () => {
  const s = createLanding({ mass: 215000, seed: 1, assist: { autobrake: true } }); const { touchdown, events } = flyLanding(s, { brake: 0 });
  assert.equal(events.at(-1).type, "stopped"); assert.ok(s.x - touchdown.x < 1300, `${s.x - touchdown.x}`);
});
test("with the ground steering assist the roll keys steer on the runway", () => {
  const s = createTakeoff({ assist: { groundSteer: true } }); run(s, 12, { lever: 0.6 }); run(s, 2, { lever: 0.6, roll: 1 });
  assert.ok(s.psi > 0.5 * DEG, `${s.psi / DEG}`);
});
