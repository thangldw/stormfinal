import test from "node:test";
import assert from "node:assert/strict";
import { createGovernor, guess, NOTCHES } from "../src/render/quality.js";

/** Runs a pretend computer: `cost(level, ratio)` is seconds per picture on a 60 Hz screen. */
function run(g, cost, seconds, { quiet = false, floor = 1 / 60 } = {}) { let changes = 0; for (let t = 0; t < seconds;) { const dt = Math.max(floor, cost(g.level, g.ratio)); if (g.frame(Math.min(dt, 0.1), quiet)) changes++; t += dt; } return changes; }
const weak = (full) => (level, ratio) => full * { high: 1, medium: 0.6, low: 0.3 }[level] * (0.4 + 0.6 * ratio * ratio);

test("a fast computer keeps the best picture", () => { const g = createGovernor({ dpr: 2 }); assert.equal(run(g, () => 0.004, 60, { quiet: true }), 0); assert.equal(g.notch, 0); });
test("a weak computer reaches a smooth picture within ten seconds and stays there", () => {
  const cost = weak(0.045), g = createGovernor(); run(g, cost, 10); assert.ok(cost(g.level, g.ratio) <= 1 / 49, `${g.level} ${g.ratio}`);
  const settled = g.notch; run(g, cost, 120, { quiet: true }); assert.equal(g.notch, settled);
});
test("detail goes before sharpness", () => { const g = createGovernor(); while (g.level !== "low") { assert.equal(g.ratio, 1); run(g, () => 0.03, 3); } });
test("on a plain screen no step is wasted on a sharpness it cannot show", () => { const g = createGovernor({ dpr: 1 }); run(g, (l) => (l === "high" ? 0.024 : 0.01), 4); assert.equal(g.level, "medium"); });
test("a screen held at 30 Hz gets its picture back", () => { const g = createGovernor({ dpr: 2 }); run(g, () => 1 / 30, 60); assert.equal(g.notch, 0); });
test("short hitches change nothing", () => { const g = createGovernor(); for (let i = 0; i < 3000; i++) g.frame(i % 40 ? 1 / 60 : 0.1); assert.equal(g.notch, 0); });
test("a careful guess is improved, but only in a calm moment", () => { const g = createGovernor({ start: 4, dpr: 2 }); run(g, () => 0.005, 60); assert.equal(g.notch, 4); run(g, () => 0.005, 60, { quiet: true }); assert.equal(g.notch, 0); });
test("a level the pilot chose never changes", () => { for (const [c, level] of [["high", "high"], ["medium", "medium"], ["low", "low"]]) { const g = createGovernor({ choice: c }); run(g, () => 0.09, 30); assert.equal(g.level, level); } });
test("damaged saved values are safe", () => { for (const start of [undefined, null, "x", -4, 99, NaN]) assert.ok(NOTCHES[createGovernor({ choice: "constructor", start }).notch]); });
test("the first guess knows common graphics chips", () => {
  const level = (gpu, more) => NOTCHES[guess({ gpu, ...more })][0];
  assert.equal(level("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)"), "low"); assert.equal(level("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)"), "medium"); assert.equal(level("ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)"), "medium");
  assert.equal(level("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)"), "high"); assert.equal(level("ANGLE (Apple, ANGLE Metal Renderer: Apple M2)"), "high"); assert.equal(level("Google SwiftShader"), "low"); assert.equal(level("", { memory: 4 }), "medium");
});
