import { AIM_X, RUNWAYS } from "../data/runways.js";
import { DEG, FT, clamp, wrap } from "./units.js";

// A full circuit: take off, fly a rectangle beside the runway at 1,500 ft, and land on the same runway.
export const LEGS = ["upwind", "crosswind", "downwind", "base", "final", "vector"]; // "vector" comes before "base" in some landings; last here, because recordings store the place in this list
export const PATTERN = { height: 1500 * FT, turnAt: 700 * FT, offset: 4500, base: -8000, radius: 1750 }; // metres beside and before the threshold; radius includes rolling in
// The way a landing is led in: the controller picks other headings in every flight. `course` is the angle from the runway, `x`, `y` the corner where that heading ends.
const lead = (turn) => 1400 * Math.tan(Math.abs(turn) / 2) + 350; // metres before a corner at which the turn begins
const far = ({ x, y, course }, metres) => ({ x: x - metres * Math.cos(course), y: y - metres * Math.sin(course) });
/** Repeatable random numbers for the plan of a flight; the gusts have their own. */
export function dice(seed) { let h = Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/**
 * The controller's plan for a landing, the same for the same seed: null for straight in, else `{ side, start, vector, base }`; `vector` is null when one turn is enough.
 * In a strong crosswind the aircraft comes from the side that gives a headwind until the turn.
 */
export function arrivalRoute({ seed = 1, runway, cross = 0 }) {
  const r = dice(seed), between = (a, b) => a + (b - a) * r(), kind = r(), chance = r() < 0.5 ? 1 : -1, side = Math.abs(cross) > 5 ? -Math.sign(cross) : chance, mag = RUNWAYS[runway].headingMag;
  if (kind < 0.12) return null;
  const heading = (angle) => (Math.round((mag - side * angle) / 10) * 10 - mag) * DEG, two = kind > 0.5, angle = two ? between(30, 70) : between(30, 90); // spoken headings end in a zero
  const base = { x: -between(9900, 10400), y: 0, course: heading(angle) };
  if (!two) return { side, vector: null, base, start: far(base, lead(base.course) + between(1200, 2400)) };
  const change = between(30, 60), course = heading(angle - change > 0 && r() < 0.5 ? angle - change : angle + change), turn = lead(course - base.course);
  const vector = { ...far(base, lead(base.course) + turn + between(700, 1300)), course };
  return { side, vector, base, start: far(vector, turn + between(900, 1600)) };
}
/** 1 when the circuit is flown to the right of the runway, -1 to the left; an arrival has its own side. */
export const sideOf = (s) => s.route?.side ?? Math.sign(RUNWAYS[s.runway].departureTurn);
const COURSE = { upwind: 0, crosswind: 90, downwind: 180, base: 270, final: 0 };
/** Direction of a leg, as an angle from the runway between -180 and 180 degrees. */
export const courseOf = (s, leg = s.leg) => s.route?.[leg]?.course ?? wrap(sideOf(s) * COURSE[leg] * DEG);
/** In the part of the circuit where the ILS is not used yet. */
export const inPattern = (s) => Boolean(s.leg) && s.leg !== "final" && !s.goAround;

/** Moves on to the next leg by position. Returns whether it changed. */
export function advance(s) {
  if (!s.leg || s.goAround || s.onGround) return false;
  if (s.route) {
    const at = s.route[s.leg]; if (!at) return false;
    const next = s.leg === "vector" ? "base" : "final"; if ((at.x - s.x) * Math.cos(at.course) + (at.y - s.y) * Math.sin(at.course) > lead(courseOf(s, next) - at.course)) return false;
    s.leg = next; return true;
  }
  const y = s.y * sideOf(s), { offset, base, radius, turnAt } = PATTERN;
  const next = { upwind: s.lifted && s.h > turnAt, crosswind: y > offset - radius, downwind: s.x < base + radius, base: y < radius }[s.leg];
  if (!next) return false;
  if (s.leg === "upwind") {
    // From here on it is an arrival: the approach speed, the landing checklist and a fresh touchdown
    Object.assign(s, { mode: "landing", touched: false, spoilerArmed: false, headwind: s.wind.head, autothrust: s.assist.autothrust }); s.flareHeight = null;
  }
  s.leg = LEGS[LEGS.indexOf(s.leg) + 1]; return true;
}

/** How far the aircraft is to the right of the line of its leg, in metres; 0 on the legs that have no line. */
export function offLine(s) {
  const c = courseOf(s), on = s.route?.[s.leg], [x, y] = on ? [on.x, on.y] : { downwind: [0, sideOf(s) * PATTERN.offset], base: [PATTERN.base, 0], final: [0, 0] }[s.leg] ?? [s.x, s.y];
  return -(s.x - x) * Math.sin(c) + (s.y - y) * Math.cos(c);
}
/** Direction over the ground that leads back to the line. */
export const wantedTrack = (s) => courseOf(s) - clamp(offLine(s) * 0.0005, -0.5, 0.5);
/** Angle still to turn, positive to the right. */
export const toTurn = (s) => wrap(wantedTrack(s) - Math.atan2(s.vy, s.vx));
/** Turning onto final: the beam is not close enough to be followed yet. */
export const joining = (s) => s.leg === "final" && !s.goAround && !s.onGround && s.h > 500 * FT && (Math.abs(s.y) > 220 || Math.abs(toTurn(s)) > 12 * DEG);

/** Flight director for the circuit: hold the height, fly the legs, bank up to 25 degrees. */
export function patternDirector(s) {
  const height = s.leg === "final" ? Math.min(PATTERN.height, Math.max(AIM_X - s.x, 0) * Math.tan(3 * DEG)) : PATTERN.height;
  const climb = clamp((height - s.h) * 0.12, -6, 8), bank = clamp(toTurn(s) * 1.6, -25 * DEG, 25 * DEG);
  return { pitch: clamp((Math.atan2(climb, s.gs) - Math.atan2(s.vz, s.gs)) * 18 - s.q * 6, -1, 1), roll: clamp((bank - s.phi) * 6 - s.p * 1.5, -1, 1) };
}

/** What to do next on the circuit, as a key into the UI strings; null when the landing prompts take over. */
export function patternAction(s) {
  if (!inPattern(s) && !joining(s)) return null;
  if (s.leg === "crosswind" && s.gearDown) return "gearUp";
  const turn = toTurn(s) / DEG;
  if (Math.abs(turn) > 15) return turn > 0 ? "legRight" : "legLeft";
  if (Math.abs(s.phi) > 7 * DEG) return "rollOut";
  if (s.leg === "crosswind" || PATTERN.height - s.h > 60) return s.leg === "final" ? null : "climbPattern";
  if (s.leg === "downwind" && s.x < 0 && !s.gearDown) return "gearDown";
  if (s.leg === "vector") return "holdHeading";
  if (s.leg === "base" && s.gearDown && s.flaps < 3 && s.order?.type !== "speed") return "flaps3"; // the tower is about to ask for speed
  return s.leg === "final" ? null : s.leg === "base" ? "holdBase" : "holdDownwind";
}

/** The corners of the circuit, for the maps. */
export const outline = (s) => { if (s.route) return [s.route.start, s.route.vector, s.route.base, { x: 0, y: 0 }].filter(Boolean).map((p) => [p.x, p.y]); const y = sideOf(s) * PATTERN.offset, far = RUNWAYS[s.runway].length + 2200; return [[PATTERN.base, 0], [far, 0], [far, y], [PATTERN.base, y], [PATTERN.base, 0]]; };
