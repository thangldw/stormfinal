import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { handle, goodName } from "../server/worker.js";
import { createBoard } from "../src/board.js";
import { createDaily, dailyFlight, dayId } from "../src/data/daily.js";
import { createJudge } from "../src/rules/judge.js";
import { flyLanding } from "./pilot.mjs";

let NOW = Date.parse("2026-12-26T12:00:00Z"); while (dailyFlight(dayId(NOW)).mode !== "landing" || dailyFlight(dayId(NOW)).engineOut !== null) NOW += 86400000;
const day = dayId(NOW), HOME = "https://thangldw.github.io";
function server(limit) {
  const sql = new DatabaseSync(":memory:"); sql.exec(readFileSync("server/schema.sql", "utf8"));
  const DB = { prepare(q) { const st = sql.prepare(q); let args = []; const me = { bind(...a) { args = a; return me; }, all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) ?? null, run: async () => st.run(...args) }; return me; } };
  return { sql, env: { DB, ...(limit && { LIMIT: { limit: async () => ({ success: false }) } }) } };
}
const fly = () => { for (let n = 1; ; n++) { const j = createJudge({ assistLevel: "captain" }), s = createDaily(day, n); flyLanding(s, { decide: true, onEvents: j.observe }); if (!s.goAround) return j.result(s); } };
const player = (env, byte, store = new Map()) => createBoard({ base: "https://board", random: (a) => a.fill(byte), store: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, send: (url, o = {}) => handle(new Request(url, { method: o.method ?? "GET", headers: { ...o.headers, Origin: HOME }, body: o.body }), env, NOW) });

test("scores are sent, ranked, improved and forgotten", async () => {
  const { env, sql } = server(), a = player(env, 1), b = player(env, 2), judged = fly(); assert.ok(judged.ok);
  assert.deepEqual((await a.day(day)).top, []); const first = await a.submit(day, "student", judged, "  Mây  Nhỏ "); assert.equal(first.mine.rank, 1); assert.equal(first.top[0].name, "Mây Nhỏ"); assert.equal(first.top[0].score, Math.round(judged.raw * 0.7)); assert.ok(first.top[0].me);
  const second = await b.submit(day, "captain", judged, "Sora"); assert.equal(second.mine.rank, 1); assert.equal(second.players, 2); assert.equal(second.top[1].me, false); assert.ok(!JSON.stringify(second).includes("player\""));
  assert.equal((await b.submit(day, "student", judged, "Sora2")).top[0].score, judged.raw); // a worse flight keeps the better score
  await b.forget(); assert.equal((await a.day(day)).players, 1); assert.equal(b.known(), false);
  assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM scores").all()).includes("0101010101")); // the id itself is not kept
});
test("made-up scores, names, days and pages are turned away", async () => {
  const { env } = server(), a = player(env, 3), j = fly(), bad = (o, d = day, name = "Sora") => assert.rejects(a.submit(d, "captain", { ...j, ...o }, name), { status: 400 });
  await bad({ parts: { ...j.parts, soft: 299 } }); await bad({ parts: { ...j.parts, procedure: 51 } }); await bad({ parts: { ...j.parts, more: 1 } }); await bad({ parts: null }); await bad({ fine: -5 }); await bad({}, "2020-01-01"); await bad({}, dayId(NOW + 86400000));
  for (const n of ["", "x", "a".repeat(17), "http://x.co", "evil.com", "<b>hi</b>", "a\u202eb"]) { assert.equal(goodName(n), null, n); } assert.equal(goodName("Nguyễn 9"), "Nguyễn 9"); assert.equal(goodName("空のソラ"), "空のソラ");
  const other = await handle(new Request("https://board/v1/score", { method: "POST", headers: { Origin: "https://elsewhere.example" }, body: "{}" }), env, NOW); assert.equal(other.status, 403);
  await assert.rejects(player(server(true).env, 4).submit(day, "captain", j, "Sora"), { status: 429 });
});
test("without a server there is no leaderboard", () => { assert.equal(createBoard({ base: "", store: {}, send: null, random: null }).on, false); });
