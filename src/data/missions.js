import { createCircuit, createLanding, createTakeoff } from "../sim/state.js";
import { freeWeather } from "./skies.js";
import { FT, KT } from "../sim/units.js";

// Titles and briefs are in src/ui/lang. Order and content follow section 7 of the design; ids are stable because best scores are stored under them.
const RAIN = { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 1 };
const LOW = { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.15 };
const HND = "HND34L", HAN = "HAN11R", DAD = "DAD35R";
export const MISSIONS = [
  { id: "first", number: 1, mode: "landing", runway: HND, mass: 210000, wind: {}, weather: {} },
  { id: "departure", number: 2, mode: "takeoff", runway: HND, mass: 280000, wind: { head: 4 * KT }, weather: {} },
  { id: "heavy", number: 3, mode: "landing", runway: HAN, mass: 236000, wind: { cross: 4 * KT, head: 3 * KT }, weather: {} },
  { id: "crosswind", number: 4, mode: "landing", runway: HND, mass: 215000, wind: { cross: -12 * KT, head: 6 * KT, gust: 1.5 * KT }, weather: {} },
  { id: "night", number: 5, mode: "landing", runway: HAN, mass: 210000, wind: { cross: 5 * KT, head: 4 * KT, gust: 1 * KT }, weather: { night: true, visibility: 16000 } },
  { id: "rain-departure", number: 6, mode: "takeoff", runway: HAN, mass: 285000, wind: { cross: 14 * KT, head: 5 * KT, gust: 4 * KT }, weather: RAIN },
  { id: "minimums", number: 7, mode: "landing", runway: HND, mass: 215000, wind: { cross: 4 * KT, head: 4 * KT, gust: 1 * KT }, weather: LOW, hidden: { cloudBase: 110 * FT, visibility: 550 } },
  { id: "storm", number: 8, mode: "landing", runway: HND, mass: 220000, wind: { cross: 12 * KT, head: 11 * KT, gust: 8 * KT }, weather: { ...RAIN, thunder: true } },
  { id: "early", number: 9, mode: "takeoff", runway: HAN, mass: 275000, wind: { cross: 5 * KT, head: 3 * KT }, weather: { visibility: 12000 }, surprise: "before" },
  { id: "heavy-departure", number: 10, mode: "takeoff", runway: HND, mass: 285000, wind: { cross: -5 * KT, head: 4 * KT }, weather: {}, surprise: "after" },
  { id: "windshear", number: 11, mode: "landing", runway: HAN, mass: 215000, wind: { cross: 5 * KT, head: 8 * KT, gust: 4 * KT }, weather: { cloudBase: 1700 * FT, visibility: 8000, wet: true, rain: 0.5, thunder: true }, shear: true },
  { id: "single-engine", number: 12, mode: "landing", runway: HND, mass: 215000, wind: { cross: 7 * KT, head: 6 * KT, gust: 3 * KT }, weather: { cloudBase: 900 * FT, visibility: 6500, wet: true, rain: 0.7, night: true }, engineOut: 0 },
  // From here on the prompts and, in the last group, the speed assist are taken away.
  { id: "sunset", number: 13, mode: "landing", runway: HND, mass: 215000, wind: { cross: 18 * KT, head: 7 * KT, gust: 5 * KT }, weather: { time: "dusk", visibility: 24000 }, help: "officer" },
  { id: "visual", number: 14, mode: "landing", runway: HND, mass: 208000, wind: { cross: -8 * KT, head: 4 * KT, gust: 2 * KT }, weather: { time: "dawn", visibility: 20000 }, ilsOut: true, help: "officer" },
  { id: "fog", number: 15, mode: "landing", runway: HND, mass: 218000, wind: { cross: 6 * KT, head: 5 * KT, gust: 2 * KT }, weather: { cloudBase: 235 * FT, visibility: 1300, wet: true, rain: 0.1, night: true }, hidden: { cloudBase: 120 * FT, visibility: 500 }, help: "officer" },
  { id: "typhoon", number: 16, mode: "landing", runway: HND, mass: 224000, wind: { cross: -24 * KT, head: 12 * KT, gust: 10 * KT }, weather: { cloudBase: 700 * FT, visibility: 3600, wet: true, rain: 1, thunder: true }, help: "captain" },
  { id: "one-engine-storm", number: 17, mode: "landing", runway: HND, mass: 232000, wind: { cross: 16 * KT, head: 9 * KT, gust: 8 * KT }, weather: { cloudBase: 500 * FT, visibility: 3200, wet: true, rain: 0.9, thunder: true, time: "dusk" }, engineOut: 1, help: "captain" },
  { id: "stormfinal", number: 18, mode: "landing", runway: HND, mass: 236000, wind: { cross: 20 * KT, head: 10 * KT, gust: 10 * KT }, weather: { cloudBase: 330 * FT, visibility: 2400, wet: true, rain: 1, thunder: true, night: true }, shear: true, ilsOut: true, help: "captain" },
  // Destinations: open early, apart from the ranks
  { id: "danang", number: 19, mode: "landing", runway: DAD, mass: 210000, wind: { cross: 4 * KT, head: 5 * KT }, weather: { time: "dawn", visibility: 26000 } },
  { id: "danang-bay", number: 20, mode: "takeoff", runway: DAD, mass: 278000, wind: { cross: 8 * KT, head: 5 * KT, gust: 2 * KT }, weather: { time: "dusk", visibility: 26000 } },
  { id: "danang-night", number: 21, mode: "landing", runway: DAD, mass: 218000, wind: { cross: 15 * KT, head: 6 * KT, gust: 5 * KT }, weather: { night: true, visibility: 20000 } },
  // Full circuits: takeoff, four turns and a landing
  { id: "circuit-haneda", number: 22, mode: "circuit", runway: HND, mass: 208000, wind: { head: 5 * KT }, weather: {} },
  { id: "circuit-danang", number: 23, mode: "circuit", runway: DAD, mass: 212000, wind: { cross: 8 * KT, head: 6 * KT, gust: 2 * KT }, weather: { time: "dusk", visibility: 28000 } },
  { id: "circuit-storm", number: 24, mode: "circuit", runway: HAN, mass: 218000, wind: { cross: -14 * KT, head: 8 * KT, gust: 6 * KT }, weather: { cloudBase: 2100 * FT, visibility: 14000, wet: true, rain: 0.6, thunder: true, night: true }, help: "officer" },
  // Snow and thunder
  { id: "snow", number: 25, mode: "landing", runway: HND, mass: 212000, wind: { cross: 7 * KT, head: 5 * KT, gust: 2 * KT }, weather: freeWeather("day", "clouds", "snow") },
  { id: "snow-departure", number: 26, mode: "takeoff", runway: HND, mass: 272000, wind: { cross: -8 * KT, head: 5 * KT, gust: 2 * KT }, weather: freeWeather("night", "clouds", "snow") },
  { id: "thunder", number: 27, mode: "landing", runway: DAD, mass: 216000, wind: { cross: -15 * KT, head: 8 * KT, gust: 7 * KT }, weather: freeWeather("dusk", "clouds", "downpour", "thunder"), help: "officer" },
  // From one airport to another: takeoff, a jump over the cruise, and a landing in other weather
  { id: "trip-danang", number: 28, mode: "trip", runway: HAN, mass: 235000, wind: { cross: 4 * KT, head: 5 * KT }, weather: {}, arrival: { runway: DAD, mass: 208000, wind: { cross: 6 * KT, head: 5 * KT, gust: 2 * KT }, weather: freeWeather("dusk", "clear", "rain") } },
  { id: "trip-tokyo", number: 29, mode: "trip", runway: DAD, mass: 272000, wind: { cross: 7 * KT, head: 5 * KT, gust: 2 * KT }, weather: freeWeather("day", "clouds", "rain"), arrival: { runway: HND, mass: 214000, wind: { cross: -9 * KT, head: 6 * KT, gust: 3 * KT }, weather: freeWeather("night", "clouds", "snow") } },
  { id: "trip-hanoi", number: 30, mode: "trip", runway: HND, mass: 278000, wind: { cross: -8 * KT, head: 6 * KT, gust: 3 * KT }, weather: freeWeather("dawn", "clouds", "snow"), arrival: { runway: HAN, mass: 220000, wind: { cross: 14 * KT, head: 7 * KT, gust: 6 * KT }, weather: freeWeather("night", "clouds", "rain", "thunder") }, help: "officer" },
];
const HELP = ["student", "officer", "captain"];
/** The help actually given: a hard mission can ask for less than the player chose. */
export const helpFor = (mission, chosen) => { const most = MISSIONS.find((m) => m.id === mission)?.help; return most && HELP.indexOf(most) > HELP.indexOf(chosen) ? most : chosen; };

/** Repeatable number in [0, 1) for a mission attempt. */
const chance = (seed, salt) => ((Math.imul((seed + salt * 7919) ^ ((seed + salt) >>> 3), 2654435761) >>> 0) % 1000) / 1000;

/** The scripted failure on the first flight; afterwards it may come early, late or not at all. */
function surprise(kind, seed, first) {
  const roll = chance(seed, 3), when = first ? kind : roll < 0.38 ? "before" : roll < 0.76 ? "after" : "none";
  if (when === "none") return null;
  const engine = chance(seed, 5) < 0.5 ? 0 : 1;
  return { engine, atV1Plus: when === "before" ? -(8 + 22 * chance(seed, 7)) * KT : (1 + 2 * chance(seed, 7)) * KT };
}

/** Whether a first approach turns onto the runway. Without an ILS under low cloud nothing would show the way, so that one starts lined up. */
const turnsIn = (o) => !(o.ilsOut && o.weather.cloudBase < 200);

/** Options for the simulation. The runway may stay hidden on the first two tries, never on the third. */
export function missionFlight(mission, seed, approach = 1, first = true) {
  const hide = mission.hidden && approach < 3 && chance(seed, approach) < 0.45;
  const out = { runway: mission.runway, mass: mission.mass, seed: seed + approach * 101, wind: { ...mission.wind }, weather: { ...mission.weather, ...(hide ? mission.hidden : {}) } };
  if (mission.surprise) out.failure = surprise(mission.surprise, seed, first);
  if (mission.shear && approach === 1) out.shear = { x: -2300 + 900 * chance(seed, 11), radius: 620, outflow: 11, downdraft: 4 };
  if (mission.ilsOut) out.ilsOut = true;
  if (mission.engineOut !== undefined) out.engineOut = mission.engineOut;
  return out;
}

/** `there`: a trip has reached its destination. The very first mission stays without surprises from the tower. */
export function createMission(mission, seed, approach, first, assist = {}, straight = mission.id === "first", there = false) { // the very first landing is just the landing: no turns onto final
  const options = { ...missionFlight(there ? { ...mission, ...mission.arrival } : mission, seed, approach, first), assist, tower: mission.id === "first" ? "quiet" : "busy" };
  if (mission.mode === "trip" && !there) return createTakeoff(options);
  if (mission.mode === "circuit" && approach === 1) return createCircuit(options); // after a go-around only the approach is flown again
  return mission.mode === "takeoff" ? createTakeoff(options) : createLanding({ ...options, arrival: !straight && approach === 1 && turnsIn(options) });
}
