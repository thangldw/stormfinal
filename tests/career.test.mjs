import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS } from "../src/data/missions.js";
import { createDaily, dailyFlight, dayId } from "../src/data/daily.js";
import { emptyLog, isOpen, nextMission, rankOf, recordFlight, streakOn, totalStars } from "../src/rules/career.js";
import { exportProgress, importProgress, loadProgress, saveProgress } from "../src/storage.js";
import { createJudge } from "../src/rules/judge.js";
import { createTakeoffJudge } from "../src/rules/takeoff-judge.js";
import { flyLanding, flyTakeoff } from "./pilot.mjs";

const fresh = () => ({ version: 1, best: {}, daily: null, ladder: 0, log: emptyLog(), settings: {}, saved: true });
const flight = (id, over = {}) => ({ id, day: "2027-01-10", at: 1, mode: "landing", runway: "HND34L", seconds: 120, ...over });
const good = (score = 720, stars = 2, fpm = 150) => ({ ok: true, score, stars, touchdown: { fpm } });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("stars open mission groups and raise the rank", () => {
  const best = {}; assert.deepEqual(MISSIONS.filter((m) => isOpen(best, m)).map((m) => m.number), [1, 2, 3]); assert.equal(rankOf(best), 0);
  best.first = { stars: 3, score: 900 }; best.departure = { stars: 1, score: 600 }; assert.equal(totalStars(best), 4); assert.equal(rankOf(best), 1); assert.ok(isOpen(best, MISSIONS[5])); assert.ok(!isOpen(best, MISSIONS[6]));
  for (const m of MISSIONS) best[m.id] = { stars: 3, score: 900 }; assert.equal(rankOf(best), 6);
});
test("one star each is enough to reach the last mission", () => {
  let p = fresh(); for (const m of MISSIONS) { assert.ok(isOpen(p.best, m), `${m.number}`); assert.equal(nextMission(p.best), m); p = recordFlight(p, flight(m.id), good(500, 1)).progress; }
});
test("a flight updates best, log, rank and unlocks without changing the old progress", () => {
  const p = fresh(), r = recordFlight(p, flight("first", { goArounds: 1 }), good(900, 3, 90)); assert.deepEqual(p, fresh());
  assert.ok(r.record); assert.equal(r.progress.log.landings, 1); assert.equal(r.progress.log.goArounds, 1); assert.equal(r.progress.log.softest, 90);
  const w = recordFlight(r.progress, flight("first"), good(500, 1, 300)); assert.ok(!w.record); assert.equal(w.progress.best.first.score, 900); assert.equal(w.progress.log.fpmSum, 390);
  const up = recordFlight(w.progress, flight("heavy"), good(710, 2)); assert.equal(up.rankUp, 1); assert.deepEqual(up.opened, ["crosswind", "night", "rain-departure", "danang", "danang-bay", "danang-night", "circuit-haneda", "circuit-danang", "circuit-storm", "snow", "snow-departure", "thunder", "trip-danang", "trip-tokyo", "trip-hanoi"]);
  const bad = recordFlight(p, flight("first"), { ok: false, score: 0, stars: 0, touchdown: { fpm: 1200 } }); assert.equal(bad.progress.log.failed, 1); assert.equal(bad.progress.log.softest, null); assert.deepEqual(bad.progress.best, {});
});
test("the daily streak grows by day, survives until tomorrow, and a missed day restarts it", () => {
  const fly = (p, day, j = good()) => recordFlight(p, flight("daily", { day }), j).progress;
  let p = fly(fresh(), "2027-02-28"); p = fly(p, "2027-03-01"); assert.equal(p.daily.streak, 2); p = fly(p, "2027-03-01", good(800)); assert.deepEqual([p.daily.streak, p.daily.score], [2, 800]);
  assert.equal(streakOn(p.daily, "2027-03-02"), 2); assert.equal(streakOn(p.daily, "2027-03-03"), 0);
  assert.equal(fly(p, "2027-02-20").daily.day, "2027-03-01"); // clock set back
  const again = fly(p, "2027-03-05", good(300, 1)); assert.deepEqual([again.daily.streak, again.daily.longest, again.daily.score], [1, 2, 300]);
  assert.equal(fly(p, "2027-03-02", { ok: false, score: 0, stars: 0 }).daily.day, "2027-03-01"); assert.deepEqual(p.best, {});
});
test("the daily flight is the same for everyone, changes, and can be completed", () => {
  assert.equal(dayId(Date.UTC(2027, 0, 1, 23, 59)), "2027-01-01"); assert.deepEqual(dailyFlight("2027-01-01"), dailyFlight("2027-01-01"));
  const kinds = new Set();
  for (let i = 0; i < 60; i++) {
    const day = dayId(Date.UTC(2026, 11, 23 + i)), d = dailyFlight(day); kinds.add(`${d.mode}${d.runway}${d.sky}`);
    const j = (d.mode === "takeoff" ? createTakeoffJudge : createJudge)({ assistLevel: "captain" }); let s, n = 1;
    for (; n < 5; n++) { s = createDaily(day, n); if (d.mode === "takeoff") flyTakeoff(s, { onEvents: j.observe }); else flyLanding(s, { onEvents: j.observe, decide: true }); if (!s.goAround || s.crashed) break; j.nextApproach(); }
    const r = j.result(s); assert.ok(r.ok, `${day} ${JSON.stringify(d)} ${r.reason}`);
  }
  assert.ok(kinds.size > 12);
});
test("progress survives a round trip; damaged files and foreign values are cleaned", () => {
  const store = memory(); let p = recordFlight(fresh(), flight("first"), good()).progress; p = recordFlight(p, flight("daily"), good()).progress; saveProgress(store, p); assert.deepEqual(loadProgress(store), p);
  for (const bad of ["", "null", "[]", "{", '{"version":2}', '{"version":1,"best":7,"daily":[],"log":"x","settings":[]}', '{"version":1,"log":{"recent":[null,{"id":"first"},{"id":"x","score":1,"stars":1,"at":1}],"flights":-3}}']) { store.setItem("stormfinal-progress", bad); assert.deepEqual(loadProgress(store), fresh(), bad); }
  store.setItem("stormfinal-progress", '{"version":1,"best":{"first":{"score":99999,"stars":77},"nope":{"score":5,"stars":1}}}'); assert.deepEqual(loadProgress(store).best, { first: { score: 1000, stars: 3 } });
});
test("importing merges and never loses a better result", () => {
  const a = recordFlight(fresh(), flight("first"), good(900, 3)).progress; let b = recordFlight(fresh(), flight("first"), good(600, 1)).progress; b = recordFlight(b, flight("heavy"), good(710, 2)).progress;
  const m = importProgress(a, exportProgress(b)); assert.equal(m.best.first.score, 900); assert.equal(m.best.heavy.score, 710); assert.equal(m.log.flights, 2);
  for (const bad of ["", "{}", "[1]", '{"version":1,"best":{}}']) assert.equal(importProgress(a, bad), null);
});
