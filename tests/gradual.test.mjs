import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";
import { gradually, stripsOf, upload } from "../src/render/gradual.js";

/** A clock that a job moves on by itself, and a count of the pictures drawn in between. */
const bench = () => { const b = { now: 0, pictures: 0, clock: () => b.now, pause: async () => { b.pictures++; } }; return b; };

test("a long job stops for a picture whenever its budget is spent", async () => {
  const b = bench(); let longest = 0, since = 0, seen = 0;
  function* job() { for (let i = 0; i < 100; i++) { if (b.pictures !== seen) { seen = b.pictures; since = b.now; } b.now += 2; longest = Math.max(longest, b.now - since); yield; } }
  assert.equal(await gradually(job(), { ...b, budget: () => 4 }), true);
  assert.ok(longest <= 4, `${longest} ms in one picture`); assert.ok(b.pictures >= 50);
});

test("a job nobody wants any more ends early and cleans up", async () => {
  const b = bench(); let steps = 0, cleaned = false;
  function* job() { try { for (;;) { steps++; b.now += 5; yield; } } finally { cleaned = true; } }
  assert.equal(await gradually(job(), { ...b, wanted: () => steps < 3 }), false); assert.equal(steps, 3); assert.ok(cleaned);
});

test("waiting steps take one picture each, however quick they are", async () => {
  const b = bench(); function* job() { for (let i = 0; i < 5; i++) yield "wait"; }
  await gradually(job(), b); assert.equal(b.pictures, 6);
});

test("strips cover a photo exactly once", () => {
  for (const [w, h] of [[4096, 8192], [4096, 4096], [2048, 2048], [1000, 777]]) { let next = 0; for (const [y, rows] of stripsOf(w, h)) { assert.equal(y, next); assert.ok(rows > 0 && rows * w <= 524288); next += rows; } assert.equal(next, h); }
});

test("a photo is sent in strips, and its smaller copies are made once, at the end", () => {
  const made = [], sent = []; let closed = 0; const image = { width: 4096, height: 1024, close: () => closed++ };
  const texture = { image, source: { dataReady: true }, generateMipmaps: true, version: 0 };
  const renderer = { initTexture: (t) => assert.equal(t.source.dataReady, false), copyTextureToTexture: (from, to, box, at) => { assert.equal(at.y, box.min.y); sent.push(box.max.y - box.min.y); made.push(to.generateMipmaps); } };
  for (const _ of upload(renderer, texture)); assert.equal(sent.reduce((a, b) => a + b), 1024);
  assert.deepEqual(made, [...Array(made.length - 1).fill(false), true]); assert.equal(closed, 1);
});

test("a job can wait for something to arrive, without that counting against its time", async () => {
  const b = bench(); let got = 0; function* job() { yield Promise.resolve().then(() => { b.now += 500; got = 1; }); assert.equal(got, 1); yield; }
  assert.equal(await gradually(job(), { ...b, budget: () => 4 }), true); assert.equal(b.pictures, 1);
});

test("every airport has small photos to show first, far lighter than the full ones", () => {
  const root = new URL("../public/scenery/", import.meta.url), names = ["map0", "map1", "map2", "wet0", "wet1", "wet2"], size = (a, f) => statSync(new URL(`${a}/${f}.webp`, root)).size;
  for (const a of ["HND", "HAN", "DAD"]) { const sum = (end) => names.reduce((n, f) => n + size(a, f + end), 0); assert.ok(sum("-quick") < 1.2e6 && sum("-quick") < sum("") * 0.15, `${a}: ${sum("-quick")} of ${sum("")}`); }
});
