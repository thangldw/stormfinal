import test from "node:test";
import assert from "node:assert/strict";
import { cleaned, createMetrics, experience, phaseOf } from "../src/metrics.js";

const make = ({ hostname = "thangldw.github.io", nav = {}, send } = {}) => {
  const sent = [], m = createMetrics({ location: { hostname }, navigator: { onLine: true, language: "vi", ...nav }, screen: { width: 1440, height: 900 }, document: { referrer: "https://example.com/private?q=1" }, send: send ?? ((url, o) => { sent.push({ url, ...JSON.parse(o.body).payload }); return Promise.resolve(); }) });
  return { m, sent };
};
test("a flight is counted once when it starts and once when it ends", () => {
  const { m, sent } = make(); m.end("menu"); assert.equal(sent.length, 0);
  m.begin({ mission: "first", help: "student", flown: "0" }); m.end("done", { stars: 3 }); m.end("closed");
  assert.deepEqual(sent.map((e) => [e.name, e.data.how]), [["flight_start", undefined], ["flight_end", "done"]]);
  assert.deepEqual(sent[1].data, { project: "stormfinal", mission: "first", help: "student", flown: "0", how: "done", stars: "3" });
});
test("only known short fields leave the page, without query, hash or the full referrer", () => {
  assert.deepEqual(cleaned({ mission: "first", email: "a@b.c", reason: "x y", help: undefined, seconds: 40 }), { project: "stormfinal", mission: "first", seconds: "40" });
  const { m, sent } = make(); m.visit(); assert.equal(sent[0].url, "/stormfinal/"); assert.equal(sent[0].referrer, "https://example.com"); assert.equal(sent[0].name, undefined);
});
test("nothing is sent when switched off, not wanted, offline, automated or on another host", () => {
  for (const o of [{ hostname: "localhost" }, { nav: { doNotTrack: "1" } }, { nav: { globalPrivacyControl: true } }, { nav: { onLine: false } }, { nav: { webdriver: true } }]) { const { m, sent } = make(o); m.visit(); m.begin({}); m.end("done"); assert.equal(sent.length, 0, JSON.stringify(o)); }
  const { m, sent } = make(); m.allow(false); m.visit(); assert.equal(sent.length, 0); m.allow(true); m.visit(); assert.equal(sent.length, 1);
});
test("a blocked or broken collector never throws", async () => {
  for (const send of [() => Promise.reject(new Error("blocked")), () => { throw new Error("no"); }]) { const { m } = make({ send }); m.visit(); m.begin({}); m.end("done"); }
  await new Promise((r) => setTimeout(r, 5));
});
test("where a flight stopped, and how experienced the player is", () => {
  assert.deepEqual([[600, false], [200, false], [30, false], [0, true]].map(([h, onGround]) => phaseOf({ mode: "landing", h, onGround })), ["above-1000", "above-200", "below-200", "rollout"]);
  assert.deepEqual([true, false].map((onGround) => phaseOf({ mode: "takeoff", h: 0, onGround })), ["roll", "climb"]);
  assert.deepEqual([0, 1, 5, 20].map(experience), ["0", "1-4", "5-19", "20+"]);
});
