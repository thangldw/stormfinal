import { dailyFlight, dayId, validDay } from "../src/data/daily.js";
import { ASSIST_FACTOR, MAX_POINTS, scoreParts, starsFor } from "../src/rules/judge.js";
import { REJECT_POINTS, TAKEOFF_POINTS } from "../src/rules/takeoff-judge.js";

// The daily leaderboard: one best score for each player and day. It keeps no address, no account and no cookie.
const HOME = "https://thangldw.github.io", TOP = 20, KEEP_DAYS = 30, DAY = 86400000;
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
/** Letters, digits and a few marks; no links, no invisible characters. */
export const goodName = (v) => { const name = typeof v === "string" ? v.normalize("NFC").trim().replace(/\s+/g, " ") : ""; return /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._-]{1,15}$/u.test(name) && !/\.\p{L}{2}/u.test(name) ? name : null; };

/** Works the score out again from the parts. Stops made-up numbers, not a patient cheat: the flight itself is not sent. */
export function checked(b, now) {
  if (!b || typeof b !== "object" || !validDay(b.day) || ![dayId(now), dayId(now - DAY)].includes(b.day)) return null;
  const name = goodName(b.name), flight = dailyFlight(b.day), landing = flight.mode === "landing"; if (!name || !/^[0-9a-f]{32}$/.test(b.id ?? "") || !Object.hasOwn(ASSIST_FACTOR, String(b.help))) return null;
  const limits = landing ? [MAX_POINTS] : [TAKEOFF_POINTS, REJECT_POINTS], p = b.parts; if (!p || typeof p !== "object") return null;
  const keys = Object.keys(p).sort().join(), most = limits.find((m) => Object.keys(m).sort().join() === keys); if (!most || !Object.keys(most).every((k) => whole(p[k], most[k]))) return null;
  const fine = b.fine ?? 0; if (!whole(fine, 40)) return null;
  if (landing) {
    const t = b.touchdown; if (!t || !whole(t.fpm, 1100) || !Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isFinite(b.speedError)) return null;
    const real = scoreParts({ fpm: t.fpm, x: t.x, y: t.y, speedError: b.speedError, stable: 1, procedure: 4 }); if (["soft", "zone", "centre", "speed"].some((k) => real[k] !== p[k])) return null;
  }
  const raw = Math.max(0, Object.values(p).reduce((x, y) => x + y, 0) - fine), score = Math.round(raw * ASSIST_FACTOR[b.help]);
  return { day: b.day, id: b.id, name, score, stars: starsFor(true, score), help: b.help, fpm: landing ? b.touchdown.fpm : null };
}

const hash = async (id) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`stormfinal ${id}`)))].map((v) => v.toString(16).padStart(2, "0")).join("");
async function table(db, day, player) {
  const { results } = await db.prepare("SELECT name, score, stars, help, fpm, player FROM scores WHERE day = ? ORDER BY score DESC, at LIMIT ?").bind(day, TOP).all();
  const { n } = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE day = ?").bind(day).first(); let mine = null;
  if (player) { const me = await db.prepare("SELECT score, at FROM scores WHERE day = ? AND player = ?").bind(day, player).first(); if (me) { const { ahead } = await db.prepare("SELECT COUNT(*) AS ahead FROM scores WHERE day = ? AND (score > ? OR (score = ? AND at < ?))").bind(day, me.score, me.score, me.at).first(); mine = { rank: ahead + 1, score: me.score }; } }
  return { day, players: n, mine, top: results.map(({ player: who, ...r }) => ({ ...r, me: who === player })) };
}

export async function handle(request, env, now = Date.now()) {
  const from = request.headers.get("Origin"), headers = { "Access-Control-Allow-Origin": env.ORIGIN ?? HOME, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", "Cache-Control": "no-store", Vary: "Origin" };
  const answer = (status, body) => Response.json(body, { status, headers }), url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method === "GET" && url.pathname === "/v1/day") { const day = url.searchParams.get("day"); return validDay(day) ? answer(200, await table(env.DB, day, null)) : answer(400, { error: "day" }); }
  if (request.method !== "POST" || !["/v1/score", "/v1/forget"].includes(url.pathname)) return answer(404, { error: "path" });
  if (from !== (env.ORIGIN ?? HOME)) return answer(403, { error: "origin" });
  // Counted for a minute by the platform; the address is not stored here
  if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "none" })).success) return answer(429, { error: "busy" });
  const text = await request.text(); if (text.length > 2000) return answer(413, { error: "size" }); let body; try { body = JSON.parse(text); } catch { return answer(400, { error: "json" }); }
  if (url.pathname === "/v1/forget") { if (!/^[0-9a-f]{32}$/.test(body?.id ?? "")) return answer(400, { error: "id" }); await env.DB.prepare("DELETE FROM scores WHERE player = ?").bind(await hash(body.id)).run(); return answer(200, { ok: true }); }
  const s = checked(body, now); if (!s) return answer(400, { error: "score" }); const player = await hash(s.id);
  await env.DB.prepare("INSERT INTO scores (day, player, name, score, stars, help, fpm, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (day, player) DO UPDATE SET name = excluded.name, stars = CASE WHEN excluded.score > score THEN excluded.stars ELSE stars END, help = CASE WHEN excluded.score > score THEN excluded.help ELSE help END, fpm = CASE WHEN excluded.score > score THEN excluded.fpm ELSE fpm END, at = CASE WHEN excluded.score > score THEN excluded.at ELSE at END, score = MAX(score, excluded.score)").bind(s.day, player, s.name, s.score, s.stars, s.help, s.fpm, now).run();
  await env.DB.prepare("DELETE FROM scores WHERE day < ?").bind(dayId(now - KEEP_DAYS * DAY)).run();
  return answer(200, await table(env.DB, s.day, player));
}
export default { fetch: (request, env) => handle(request, env).catch(() => Response.json({ error: "server" }, { status: 500 })) };
