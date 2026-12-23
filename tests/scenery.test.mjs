import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (code, name) => readFileSync(new URL(`../public/scenery/${code}/${name}`, import.meta.url));
const shorts = (b) => new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));

for (const [code, length] of [["HND", 3000], ["HAN", 3800], ["DAD", 3500]]) {
  test(`${code}: ground is level under the approach and the runway`, () => {
    const g = shorts(read(code, "ground.bin")), n = 512; assert.equal(g.length, n * n);
    for (let x = -8500; x <= 6000; x += 250) for (let y = -1500; y <= 1500; y += 250) assert.equal(g[Math.round(((36000 - x) / 72000) * (n - 1)) * n + Math.round(((y + 36000) / 72000) * (n - 1))], 0, `${x}, ${y}`);
  });
  test(`${code}: no building stands on the runway or under the last of the glide path`, () => {
    const b = shorts(read(code, "buildings.bin")); assert.equal(b.length % 6, 0); assert.ok(b.length / 6 > 50000);
    for (let i = 0; i < b.length; i += 6) {
      const x = b[i] / 1.5, y = b[i + 1] / 1.5, top = b[i + 4] / 10;
      if (Math.abs(y) < 60) { assert.ok(x < -450 || x > length + 450, `building at ${x}, ${y}`); if (x < 0) assert.ok(top < 15 + -x * 0.0524, `${top} m at ${x}`); }
    }
  });
  test(`${code}: far mountains cover every direction`, () => assert.equal(shorts(read(code, "far.bin")).length, 720 * 48));
}
