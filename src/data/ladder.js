import { createLanding } from "../sim/state.js";
import { FT, KT } from "../sim/units.js";

// The storm ladder: short final at Haneda again and again, a little worse each time. The same rung is the same for everybody.
export const CHECKPOINT = 5;
const TIMES = ["day", "dusk", "dawn", "night"], dice = (level, salt) => ((Math.imul(level * 7919 + salt * 104729, 2654435761) >>> 0) % 1000) / 1000;
/** Points before the help factor that a landing must reach to go on. */
export const pointsNeeded = (level) => Math.min(280 + level * 25, 700);
/** Where a new run may begin after reaching `best`. */
export const startRung = (best) => Math.floor(best / CHECKPOINT) * CHECKPOINT + 1;

export function ladderFlight(level) {
  const side = dice(level, 1) < 0.5 ? -1 : 1, time = TIMES[level % 4], wet = level > 4 && dice(level, 2) < 0.35 + level * 0.02, cloud = level < 4 ? null : Math.max(230, Math.round((1900 - level * 110) / 10) * 10);
  return {
    level, runway: "HND34L", mass: Math.min(200 + level * 2, 236) * 1000, cross: side * Math.min(Math.round(3 + level * 1.5), 27), head: Math.min(4 + Math.floor(level / 2), 14), gust: Math.min(Math.max(0, Math.round((level - 2) * 0.8)), 11),
    weather: { ...(time === "night" ? { night: true } : time === "day" ? {} : { time }), ...(cloud ? { cloudBase: cloud * FT } : {}), visibility: Math.max(1500, 26000 - level * 1900), ...(wet ? { wet: true, rain: Math.min(0.3 + level * 0.05, 1) } : {}) },
    engineOut: level >= 8 && level % 4 === 0 ? (side > 0 ? 0 : 1) : null,
  };
}
export function createRung(level, approach = 1, assist = {}) {
  const f = ladderFlight(level);
  return createLanding({ configured: true, runway: f.runway, mass: f.mass, seed: level * 977 + approach * 101, wind: { cross: f.cross * KT, head: f.head * KT, gust: f.gust * KT }, weather: f.weather, engineOut: f.engineOut, assist });
}
