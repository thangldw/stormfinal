import { freeWeather } from "./skies.js";
import { createLanding, createTakeoff } from "../sim/state.js";
import { FT, KT } from "../sim/units.js";

/** Calendar day in UTC, so everybody flies the same conditions. */
export const dayId = (now) => new Date(now).toISOString().slice(0, 10);

export const validDay = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));
function dice(day) {
  let h = 2166136261;
  for (const c of `stormfinal-${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SKIES = {
  sunshower: freeWeather("day", "clear", "rain"), storm: freeWeather("day", "clouds", "downpour", "thunder"), snow: freeWeather("day", "clouds", "snow"), snowNight: freeWeather("night", "clouds", "snow"),
  clear: {}, haze: { visibility: 9000 }, rain: { cloudBase: 1000 * FT, visibility: 5000, wet: true, rain: 0.9 },
  low: { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.15 }, night: { night: true, visibility: 16000 }, dawn: { time: "dawn", visibility: 18000 }, dusk: { time: "dusk", visibility: 22000 }, nightRain: { night: true, cloudBase: 900 * FT, visibility: 6500, wet: true, rain: 0.7 },
};

/** The flight of the day. `cross` and `gust` are in knots for display. */
export function dailyFlight(day) {
  const r = dice(day), pick = (list) => list[Math.floor(r() * list.length)];
  const mode = r() < 0.7 ? "landing" : "takeoff", landing = mode === "landing", runway = pick(["HND34L", "HAN11R", "DAD35R"]);
  const sky = pick(landing ? Object.keys(SKIES) : ["clear", "haze", "rain", "night", "nightRain", "dawn", "dusk", "sunshower", "storm", "snow", "snowNight"]);
  const cross = Math.round(r() * 13) * (r() < 0.5 ? -1 : 1), head = Math.round(2 + r() * 8), gust = r() < 0.45 ? Math.round(2 + r() * 5) : 0;
  const mass = landing ? Math.round(196 + r() * 38) * 1000 : Math.round(256 + r() * 28) * 1000;
  const seed = Math.floor(r() * 1e6), twist = r(), where = r(), side = r() < 0.5 ? 0 : 1;
  const out = { day, mode, runway, sky, cross, head, gust, mass, seed, engineOut: landing && twist < 0.14 ? side : null, shear: null, failure: null };
  if (landing && twist > 0.86) out.shear = { x: -2300 + 900 * where, radius: 620, outflow: 11, downdraft: 4 };
  if (!landing && twist < 0.5) out.failure = { engine: side, atV1Plus: (twist < 0.25 ? -(8 + 20 * where) : 1 + 2 * where) * KT };
  return out;
}

export function createDaily(day, approach, assist = {}, straight = false) {
  const d = dailyFlight(day);
  const options = { runway: d.runway, mass: d.mass, seed: d.seed + approach * 101, wind: { cross: d.cross * KT, head: d.head * KT, gust: d.gust * KT }, weather: { ...SKIES[d.sky] }, assist, tower: "busy" };
  if (d.mode === "takeoff") return createTakeoff({ ...options, failure: d.failure });
  return createLanding({ ...options, arrival: !straight && approach === 1, engineOut: d.engineOut, shear: approach === 1 ? d.shear : null });
}
