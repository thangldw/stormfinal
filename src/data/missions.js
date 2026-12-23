import { createLanding, createTakeoff } from "../sim/state.js";
import { FT, KT } from "../sim/units.js";

// Titles and briefs are in src/ui/lang. Order and content follow section 7 of the design; ids are stable because best scores are stored under them.
const RAIN = { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 1 };
const LOW = { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.15 };
const HND = "HND34L", HAN = "HAN11R";
export const MISSIONS = [
  { id: "first", number: 1, mode: "landing", runway: HND, mass: 210000, wind: {}, weather: {} },
  { id: "departure", number: 2, mode: "takeoff", runway: HND, mass: 280000, wind: { head: 4 * KT }, weather: {} },
  { id: "heavy", number: 3, mode: "landing", runway: HAN, mass: 236000, wind: { cross: 4 * KT, head: 3 * KT }, weather: {} },
  { id: "crosswind", number: 4, mode: "landing", runway: HND, mass: 215000, wind: { cross: -12 * KT, head: 6 * KT, gust: 1.5 * KT }, weather: {} },
  { id: "night", number: 5, mode: "landing", runway: HAN, mass: 210000, wind: { cross: 5 * KT, head: 4 * KT, gust: 1 * KT }, weather: { night: true, visibility: 16000 } },
  { id: "rain-departure", number: 6, mode: "takeoff", runway: HAN, mass: 285000, wind: { cross: 14 * KT, head: 5 * KT, gust: 4 * KT }, weather: RAIN },
  { id: "minimums", number: 7, mode: "landing", runway: HND, mass: 215000, wind: { cross: 4 * KT, head: 4 * KT, gust: 1 * KT }, weather: LOW, hidden: { cloudBase: 110 * FT, visibility: 550 } },
  { id: "storm", number: 8, mode: "landing", runway: HND, mass: 220000, wind: { cross: 12 * KT, head: 11 * KT, gust: 8 * KT }, weather: RAIN },
  { id: "early", number: 9, mode: "takeoff", runway: HAN, mass: 275000, wind: { cross: 5 * KT, head: 3 * KT }, weather: { visibility: 12000 }, surprise: "before" },
  { id: "heavy-departure", number: 10, mode: "takeoff", runway: HND, mass: 285000, wind: { cross: -5 * KT, head: 4 * KT }, weather: {}, surprise: "after" },
  { id: "windshear", number: 11, mode: "landing", runway: HAN, mass: 215000, wind: { cross: 5 * KT, head: 8 * KT, gust: 4 * KT }, weather: { cloudBase: 1700 * FT, visibility: 8000, wet: true, rain: 0.5 }, shear: true },
  { id: "single-engine", number: 12, mode: "landing", runway: HND, mass: 215000, wind: { cross: 7 * KT, head: 6 * KT, gust: 3 * KT }, weather: { cloudBase: 900 * FT, visibility: 6500, wet: true, rain: 0.7, night: true }, engineOut: 0 },
];

/** Repeatable number in [0, 1) for a mission attempt. */
const chance = (seed, salt) => ((Math.imul((seed + salt * 7919) ^ ((seed + salt) >>> 3), 2654435761) >>> 0) % 1000) / 1000;

/** The scripted failure on the first flight; afterwards it may come early, late or not at all. */
function surprise(kind, seed, first) {
  const roll = chance(seed, 3), when = first ? kind : roll < 0.38 ? "before" : roll < 0.76 ? "after" : "none";
  if (when === "none") return null;
  const engine = chance(seed, 5) < 0.5 ? 0 : 1;
  return { engine, atV1Plus: when === "before" ? -(8 + 22 * chance(seed, 7)) * KT : (1 + 2 * chance(seed, 7)) * KT };
}

/** Options for the simulation. The runway may stay hidden on the first two tries, never on the third. */
export function missionFlight(mission, seed, approach = 1, first = true) {
  const hide = mission.hidden && approach < 3 && chance(seed, approach) < 0.45;
  const out = { runway: mission.runway, mass: mission.mass, seed: seed + approach * 101, wind: { ...mission.wind }, weather: { ...mission.weather, ...(hide ? mission.hidden : {}) } };
  if (mission.surprise) out.failure = surprise(mission.surprise, seed, first);
  if (mission.shear && approach === 1) out.shear = { x: -2300 + 900 * chance(seed, 11), radius: 620, outflow: 11, downdraft: 4 };
  if (mission.engineOut !== undefined) out.engineOut = mission.engineOut;
  return out;
}

export function createMission(mission, seed, approach, first, assist = {}) {
  const options = { ...missionFlight(mission, seed, approach, first), assist };
  return mission.mode === "takeoff" ? createTakeoff(options) : createLanding(options);
}
