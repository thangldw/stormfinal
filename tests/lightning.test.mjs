import { test } from "node:test";
import assert from "node:assert/strict";
import { flashAt, strike, thunderBetween } from "../src/sim/lightning.js";
import { createRadio } from "../src/radio.js";
import { createTakeoff } from "../src/sim/state.js";
import { flyTakeoff } from "./pilot.mjs";

test("every flash is followed by its own thunder, later when it is farther away", () => {
  const seen = new Set(); for (let t = 0; t < 300; t += 1 / 60) { const f = flashAt(t); if (f) { assert.ok(f.power >= 0 && f.power <= 1); seen.add(f.n); } }
  assert.ok(seen.size > 25);
  const heard = []; for (let t = 0; t < 340; t += 1 / 60) heard.push(...thunderBetween(t, t + 1 / 60).map((s) => ({ ...s, t })));
  assert.equal(new Set(heard.map((s) => s.n)).size, heard.length); for (const n of seen) assert.ok(heard.some((s) => s.n === n), `${n}`);
  for (const s of heard) assert.ok(Math.abs(s.t - strike(s.n).at - s.km / 0.343) < 0.05);
});
test("the tower gives the heading of the departure turn", () => {
  for (const [runway, line] of [["HND34L", /turn right heading 023/], ["HAN11R", /turn right heading 154/], ["DAD35R", /turn left heading 308/]]) {
    const r = createRadio(), said = []; flyTakeoff(createTakeoff({ runway }), { onEvents: (s, e) => said.push(...r.observe(s, e)) });
    assert.ok(said.some((l) => line.test(l.text)), said.map((l) => l.text).join("; ")); assert.ok(said.some((l) => /contact Departure/.test(l.text)));
  }
});
