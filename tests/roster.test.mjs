import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import test from "node:test";
import { MISSIONS } from "../src/data/missions.js";

test("every mission has a light picture for the menu", () => {
  let sum = 0; for (const { id } of MISSIONS) { const f = new URL(`../public/missions/${id}.webp`, import.meta.url); assert.ok(existsSync(f), id); sum += statSync(f).size; }
  assert.ok(sum < 250000, `${sum} bytes in all`);
});
