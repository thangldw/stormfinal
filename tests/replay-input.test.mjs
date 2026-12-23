import test from "node:test";
import assert from "node:assert/strict";
import { createRecorder, duration, profile, sample, validTrack } from "../src/replay.js";
import { createGamepad } from "../src/input/gamepad.js";
import { createInputs } from "../src/input/inputs.js";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { neutralControls, step } from "../src/sim/step.js";
import { FT, KT } from "../src/sim/units.js";
import { flyLanding, flyTakeoff } from "./pilot.mjs";

test("a replay follows the flight closely and keeps its events", () => {
  const s = createLanding({ seed: 4, wind: { cross: 6 * KT, gust: 3 * KT } }), r = createRecorder(), seen = [];
  flyLanding(s, { onEvents: (q, e) => { r.observe(q, e); seen.push([q.t, q.x, q.h, q.theta, q.engines[0].n1, q.flaps]); } });
  const track = structuredClone(r.finish(s, { score: 1 })); assert.ok(validTrack(track)); assert.ok(track.data.byteLength < 700000, `${track.data.byteLength}`);
  assert.ok(Math.abs(duration(track) - s.t) < 1e-3);
  for (let i = 0; i < seen.length; i += 97) { const [t, x, h, theta, n1] = seen[i], q = sample(track, t); assert.ok(Math.abs(q.x - x) < 0.3 && Math.abs(q.h - h) < 0.15 && Math.abs(q.theta - theta) < 0.004 && Math.abs(q.engines[0].n1 - n1) < 1, `${t}`); }
  assert.ok(track.events.some((e) => e.type === "touchdown" && e.fpm > 0)); assert.equal(sample(track, 1e9).x, sample(track, duration(track)).x); assert.ok(sample(track, -5).h > 100);
  assert.equal(sample(track, 0).flaps, 2); assert.equal(sample(track, duration(track)).onGround, true); assert.equal(profile(track).length, 240);
});
test("a replay moves the control surfaces, and recordings from before that still open", () => {
  const s = createLanding({ seed: 4 }), r = createRecorder(); for (let i = 0; i < 24; i++) { s.t = i / 120; Object.assign(s.stick, { pitch: 0.5, roll: -0.25, rudder: 1 }); r.observe(s, []); } const track = r.finish(s);
  const q = sample(track, 0.1).stick; assert.deepEqual([q.pitch, q.roll, q.rudder], [0.5, -0.25, 1]);
  const now = 31, old = { ...track, version: 1, data: track.data.filter((_, i) => i % now < now - 3) }; assert.ok(validTrack(old)); assert.deepEqual(sample(old, 0.1).stick, { pitch: 0, roll: 0, rudder: 0 }); assert.equal(sample(old, 0.1).h, sample(track, 0.1).h);
});
test("a takeoff replay keeps the failed engine", () => {
  const s = createTakeoff({ failure: { engine: 1, atV1Plus: -10 * KT } }), r = createRecorder(); flyTakeoff(s, { onEvents: r.observe }); const t = r.finish(s);
  assert.equal(sample(t, 0).engines[1].failed, false); assert.equal(sample(t, duration(t)).engines[1].failed, true); assert.ok(t.head.speeds.v1 > 0);
});
test("anything else is not a replay", () => { for (const v of [null, {}, { version: 1 }, { version: 1, head: { runway: "x" }, events: [], data: new Float32Array(5) }]) assert.ok(!validTrack(v)); });

const pad = (axes = [0, 0, 0, 0], down = {}) => ({ connected: true, mapping: "standard", axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: Boolean(down[i]), value: down[i] ?? 0 })) });
test("the gamepad maps sticks, triggers and single presses", () => {
  let now = [null, pad([0.5, -1, 0, 0], { 3: 1, 7: 0.5, 1: 1 })]; const g = createGamepad(() => now);
  assert.deepEqual([...g.poll()], [1, 3, 7]); const c = g.addTo(neutralControls(), false); assert.ok(c.pitch === 1 && c.roll > 0.4 && c.roll < 0.5 && c.gear && c.brake === 1 && c.throttle === 0.5);
  g.poll(); assert.equal(g.addTo(neutralControls(), true).gear, false); assert.equal(g.addTo(neutralControls(), true).pitch, -1);
  now = [pad([0.05, 0.05, 0, 0])]; g.poll(); assert.deepEqual(g.addTo(neutralControls(), false), { ...neutralControls(), pitch: 0 }); now = []; assert.equal(g.poll(), null);
});
test("a button already down when the flight starts does nothing", () => { const g = createGamepad(() => [pad([], { 0: 1 })]); g.poll(); g.clear(); g.poll(); assert.equal(g.addTo(neutralControls(), false).reverse, false); });
test("touch, keys and gamepad share one controls object", () => {
  const target = new EventTarget(), i = createInputs(target, { gamepads: () => [pad([1, 0, 0, 0])] }); i.pad.poll(); i.touch.set({ roll: 0.8, pitch: 0.5, lever: 0.3 }); i.touch.press("gear");
  const c = i.read(); assert.deepEqual([c.roll, c.pitch, c.lever, c.gear], [1, 0.5, 0.3, true]); const d = i.read(); assert.deepEqual([d.lever, d.gear, d.pitch], [null, false, 0.5]); i.releaseAll(); assert.equal(i.read().pitch, 0);
});
test("the touch lever cannot switch the speed assist off before the flare", () => {
  const s = createLanding({ assist: { autothrust: true } }); step(s, { ...neutralControls(), lever: 0 }); assert.ok(s.autothrust); s.h = 50 * FT; step(s, { ...neutralControls(), lever: 0 }); assert.ok(!s.autothrust && s.lever === 0);
});
