import { test } from "node:test";
import assert from "node:assert/strict";
import { BOLTS, FALLS, PRESETS, SKIES, TIMES, freeWeather, presetOf, randomSky } from "../src/data/skies.js";
import { createLanding, createTakeoff } from "../src/sim/state.js";
import { LANGS } from "../src/ui/lang/index.js";
import { KT } from "../src/sim/units.js";
import { flyLanding, flyTakeoff } from "./pilot.mjs";

const all = Object.keys(TIMES).flatMap((t) => Object.keys(SKIES).flatMap((s) => Object.keys(FALLS).flatMap((f) => BOLTS.map((b) => [t, s, f, b]))));
test("every combination of the layers is a sensible sky", () => {
  assert.equal(all.length, 160);
  for (const c of all) { const w = freeWeather(...c), name = c.join(" ");
    assert.ok(w.visibility === undefined || w.visibility >= 1300, name); assert.ok(!(w.rain && w.snow), name); assert.equal(Boolean(w.wet), Boolean(w.rain || w.snow), name);
    assert.equal(Boolean(w.thunder), c[3] === "thunder"); if (w.thunder) assert.ok(w.cloudBase < 1000, `${name}: lightning needs a cloud`); if (c[1] === "fog") assert.ok(w.visibility <= 1300);
  }
  assert.equal(freeWeather("day", "clear", "rain").cloudBase, undefined); // a sun shower
  for (const L of Object.values(LANGS)) { for (const k of Object.keys(SKIES)) assert.ok(L.skies[k]); assert.deepEqual(Object.keys(L.falls), Object.keys(FALLS)); assert.deepEqual(Object.keys(L.bolts), BOLTS); }
});
const WIND = { calm: {}, storm: { cross: 23 * KT, head: 12 * KT, gust: 10 * KT } };
for (const runway of ["HND34L", "HAN11R", "DAD35R"]) test(`${runway}: snow is slipperier than rain, and still long enough to stop on`, () => {
  const stop = (fall) => { const s = createLanding({ runway, weather: freeWeather("day", "clouds", fall) }), { events } = flyLanding(s); assert.equal(events.at(-1).type, "stopped", fall); return s.x; };
  const [dry, rain, snow] = ["none", "rain", "snow"].map(stop); assert.ok(dry < rain && rain < snow, `${dry} ${rain} ${snow}`);
  const t = createTakeoff({ runway, weather: freeWeather("day", "clouds", "blizzard"), failure: { engine: 0, atV1Plus: -10 * KT } }); assert.equal(flyTakeoff(t).events.at(-1).type, "stopped");
});
test("a blizzard with storm wind can be landed in", () => {
  let ok = 0; for (let seed = 1; seed <= 8; seed++) { const s = createLanding({ seed, wind: WIND.storm, weather: freeWeather("day", "clouds", "blizzard", "thunder") }); flyLanding(s); if (!s.crashed) ok++; } assert.ok(ok >= 5, `${ok} of 8`);
});
test("a quick pick names every layer, and random stays within what free flight knows", () => {
  const layers = ["wind", "time", "sky", "fall", "bolts"];
  for (const [id, p] of Object.entries(PRESETS)) { assert.deepEqual(Object.keys(p), layers); assert.equal(presetOf({ mode: "landing", ...p }), id); for (const L of Object.values(LANGS)) assert.ok(L.presets[id] && L.presets.random); }
  for (const r of [0, 0.5, 0.999]) { const o = randomSky(() => r); assert.deepEqual(Object.keys(o), layers); for (const L of Object.values(LANGS)) assert.ok(L.winds[o.wind] && L.times[o.time] && L.skies[o.sky] && L.falls[o.fall] && L.bolts[o.bolts]); }
  assert.equal(presetOf({ ...PRESETS.sunshower, wind: "gust" }), null); assert.ok(!freeWeather("day", "clear", "rain").cloudBase); assert.ok(freeWeather("night", "clouds", "downpour", "thunder").thunder);
});
