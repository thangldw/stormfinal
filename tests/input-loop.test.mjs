import test from "node:test";
import assert from "node:assert/strict";
import { createKeyboard } from "../src/input/keyboard.js";
import { createClock } from "../src/loop.js";
import { createLanding } from "../src/sim/state.js";
import { step } from "../src/sim/step.js";

const key = (target, type, code, extra = {}) => { const e = new Event(type, { cancelable: true }); Object.assign(e, { code, ...extra }); target.dispatchEvent(e); return e; };

test("held keys map to the stick, levers and brakes", () => {
  const t = new EventTarget(), k = createKeyboard(t);
  for (const c of ["ArrowUp", "ArrowLeft", "KeyE", "KeyW", "Space"]) key(t, "keydown", c);
  const c = k.read();
  assert.deepEqual([c.pitch, c.roll, c.rudder, c.throttle, c.brake], [1, -1, 1, 1, 1]);
});
test("pitch can be inverted", () => {
  const t = new EventTarget(), k = createKeyboard(t, { invertPitch: true });
  key(t, "keydown", "ArrowUp"); assert.equal(k.read().pitch, -1);
});
test("one-shot keys fire once per press, even with key repeat", () => {
  const t = new EventTarget(), k = createKeyboard(t);
  key(t, "keydown", "KeyF"); key(t, "keydown", "KeyF", { repeat: true });
  assert.equal(k.read().flapsDown, true); assert.equal(k.read().flapsDown, false);
  key(t, "keydown", "KeyF", { repeat: true }); assert.equal(k.read().flapsDown, false);
});
test("releaseAll clears held and pending keys, as when the window loses focus", () => {
  const t = new EventTarget(), k = createKeyboard(t);
  key(t, "keydown", "ArrowUp"); key(t, "keydown", "KeyG"); k.releaseAll();
  const c = k.read(); assert.equal(c.pitch, 0); assert.equal(c.gear, false);
});
test("browser shortcuts are left alone and flight keys do not scroll the page", () => {
  const t = new EventTarget(), k = createKeyboard(t);
  assert.equal(key(t, "keydown", "KeyR", { metaKey: true }).defaultPrevented, false); assert.equal(k.read().reverse, false);
  assert.equal(key(t, "keydown", "Space").defaultPrevented, true);
});
test("a long stall never makes the simulation jump", () => {
  const clock = createClock(); assert.equal(clock.steps(5), 12); assert.ok(clock.steps(1 / 60) <= 3);
});
test("30 and 60 frames per second give the same flight", () => {
  const fly = (fps) => {
    const s = createLanding({ seed: 4, wind: { cross: 5, head: 3, gust: 4 } }), clock = createClock(), t = new EventTarget(), k = createKeyboard(t);
    let total = 0;
    for (let i = 0; i < fps * 20; i++) {
      if (i === fps * 5) key(t, "keydown", "ArrowUp"); if (i === fps * 6) key(t, "keyup", "ArrowUp"); if (i === fps * 8) key(t, "keydown", "KeyG");
      for (let n = clock.steps(1 / fps); n > 0; n--) { step(s, k.read()); total++; }
    }
    return { total, s };
  };
  const a = fly(30), b = fly(60); assert.equal(a.total, b.total); assert.deepEqual(a.s, b.s);
});
