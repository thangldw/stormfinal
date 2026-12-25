import { packGhost, unpackGhost } from "../ghost.js";
import { validDay } from "./daily.js";
import { MISSIONS } from "./missions.js";
import { BOLTS, FALLS, SKIES, TIMES } from "./skies.js";
import { RUNWAYS } from "./runways.js";

// `b` marks a landing that turns onto the runway; links from before version 2.1 have none and start lined up, as they were flown.
// A flight that fits in a link: the same wind, weather and failures, the score to beat, and the sender's flight as a ghost.
// The link comes from outside, so everything in it is checked. Scores in it are friendly claims, not proof.
export const FREE = { mode: ["landing", "takeoff", "circuit"], runway: Object.keys(RUNWAYS), wind: ["calm", "cross", "gust", "storm"], sky: Object.keys(SKIES), time: Object.keys(TIMES), fall: Object.keys(FALLS), bolts: BOLTS };
// Older links: first one list held time of day and weather together, then rain and thunderstorm were kinds of sky.
const ONCE = { rain: ["clouds", "rain", "none"], storm: ["clouds", "downpour", "thunder"] };
function separate(o) {
  if (o.length === 4) o = FREE.time.includes(o[3]) ? [...o.slice(0, 3), "clear", o[3]] : [...o, "day"];
  if (o.length !== 5) return o;
  const [sky, fall, bolts] = Object.hasOwn(ONCE, String(o[3])) ? ONCE[o[3]] : [o[3], "none", "none"]; return [...o.slice(0, 3), sky, o[4], fall, bolts];
}
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

export function encodeChallenge({ mission, options, seed, day, first, approach, level, judged, track }) {
  const c = { v: 1, m: mission ?? 0, s: seed, a: approach, p: judged.score, r: judged.stars };
  if (!mission) c.o = [options.mode, options.runway, options.wind, options.sky, options.time, options.fall, options.bolts];
  if (mission === "daily") c.d = day; if (mission === "ladder") c.l = level; if (track.head.arrival) c.b = 1; if (first) c.f = 1; if (judged.touchdown) c.t = Math.round(judged.touchdown.fpm);
  return `${btoa(JSON.stringify(c)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}.${track.head.circuit || judged.trip ? "" : packGhost(track)}`;
}

export function decodeChallenge(text) {
  if (typeof text !== "string" || text.length > 4000) return null;
  const [head, tail = ""] = text.split("."); let c; try { c = JSON.parse(atob(head.replaceAll("-", "+").replaceAll("_", "/"))); } catch { return null; }
  if (c?.v !== 1 || !whole(c.s, 1e6) || !whole(c.a, 1000) || c.a < 1 || !whole(c.p, 1000) || !whole(c.r, 3) || (c.t !== undefined && !whole(c.t, 5000))) return null;
  const out = { mission: c.m === 0 ? null : c.m, seed: c.s, approach: c.a, first: c.f === 1, turn: c.b === 1, score: c.p, stars: c.r, fpm: c.t ?? null, ghost: unpackGhost(tail, c.b === 1) };
  if (c.m === 0) { const keys = Object.keys(FREE), o = Array.isArray(c.o) ? separate(c.o) : null; if (!o || !keys.every((k, i) => FREE[k].includes(o[i]))) return null; out.options = Object.fromEntries(keys.map((k, i) => [k, o[i]])); }
  else if (c.m === "daily") { if (!validDay(c.d)) return null; out.day = c.d; }
  else if (c.m === "ladder") { if (!whole(c.l, 99) || c.l < 1) return null; out.level = c.l; }
  else if (!MISSIONS.some((m) => m.id === c.m)) return null;
  return out;
}
/** The challenge in a page address, if there is one. */
export const challengeIn = (hash) => (hash.startsWith("#c=") ? decodeChallenge(hash.slice(3)) : null);
