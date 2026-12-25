import { test } from "node:test";
import assert from "node:assert/strict";
import { createTakeoff } from "../src/sim/state.js";
import { nextAction } from "../src/sim/guidance.js";
import { createTakeoffJudge } from "../src/rules/takeoff-judge.js";
import { freeWeather } from "../src/data/skies.js";
import { decodeChallenge, encodeChallenge } from "../src/data/challenge.js";
import { createRecorder } from "../src/replay.js";
import { DEG, FT, KT } from "../src/sim/units.js";
import { flyTakeoff } from "./pilot.mjs";

const fly = (options, extra) => {
  const s = createTakeoff(options), j = createTakeoffJudge({ assistLevel: "captain" }), prompts = new Set();
  const { events } = flyTakeoff(s, { ...extra, onEvents: (a, e) => { j.observe(a, e); prompts.add(nextAction(a)); } });
  return { s, events, prompts, result: j.result(s) };
};

for (const [runway, side] of [["HND34L", 1], ["HAN11R", 1], ["DAD35R", -1]]) {
  test(`${runway}: the departure turns ${side > 0 ? "right" : "left"} by 45 degrees`, () => {
    const { s, events, prompts, result } = fly({ runway, wind: { cross: 8 * KT, head: 5 * KT } });
    assert.equal(events.at(-1).type, "climbed");
    assert.ok(Math.abs(s.psi - side * 45 * DEG) < 8 * DEG, `heading ${s.psi / DEG}`);
    assert.ok(prompts.has(side > 0 ? "turnRight" : "turnLeft"));
    assert.equal(result.measured.turned, true);
  });
}

test("with an engine out the departure is flown straight ahead", () => {
  const { s, events, prompts } = fly({ failure: { engine: 0, atV1Plus: 2 * KT } });
  assert.equal(events.at(-1).type, "climbed");
  assert.ok(Math.abs(s.psi) < 15 * DEG && !prompts.has("turnRight"));
});

test("missing the turn costs procedure points", () => {
  const good = fly({}).result, straight = fly({}, { noTurn: true }).result;
  assert.equal(straight.measured.turned, false);
  assert.ok(straight.parts.steps < good.parts.steps);
});

test("time of day and weather are chosen separately", () => {
  const w = freeWeather("night", "clouds", "rain");
  assert.ok(w.night && w.rain > 0 && w.wet);
  assert.equal(freeWeather("dusk", "low").time, "dusk");
  assert.ok(freeWeather("dusk", "low").visibility < 3000);
  assert.deepEqual(freeWeather("day", "clear"), {});
});

test("challenge links keep both choices, and old links still open", () => {
  const link = (o) => decodeChallenge(encodeChallenge({ mission: null, options: o, seed: 1, approach: 1, judged: { score: 1, stars: 1 }, track }));
  const s = createTakeoff(), r = createRecorder(); flyTakeoff(s, { onEvents: r.observe }); const track = r.finish(s, {});
  assert.deepEqual(link({ mode: "landing", runway: "HND34L", wind: "calm", sky: "fog", time: "night", fall: "snow", bolts: "thunder" }).options, { mode: "landing", runway: "HND34L", wind: "calm", sky: "fog", time: "night", fall: "snow", bolts: "thunder" });
  const old = btoa(JSON.stringify({ v: 1, m: 0, s: 1, a: 1, p: 1, r: 1, o: ["landing", "HND34L", "calm", "dusk"] }));
  assert.deepEqual(decodeChallenge(old).options, { mode: "landing", runway: "HND34L", wind: "calm", sky: "clear", time: "dusk", fall: "none", bolts: "none" });
  const later = btoa(JSON.stringify({ v: 1, m: 0, s: 1, a: 1, p: 1, r: 1, o: ["landing", "HND34L", "calm", "storm", "night"] })), o = decodeChallenge(later).options;
  assert.deepEqual(freeWeather(o.time, o.sky, o.fall, o.bolts), { night: true, cloudBase: 1000 * FT, visibility: 4500, wet: true, rain: 1, thunder: true });
});
