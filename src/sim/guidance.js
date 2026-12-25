import { AIM_X, RUNWAYS } from "../data/runways.js";
export { ilsDeviation } from "./ils.js";
import { A350 } from "../data/a350.js";
import { courseOf, inPattern, joining, patternAction, patternDirector } from "./circuit.js";
import { managedSpeed } from "./performance.js";
import { runwayInSight, MINIMUM } from "./weather.js";
import { keepingSpeed, sentAround } from "./traffic.js";
import { stability } from "./stability.js";
import { DEG, FT, KT, clamp } from "./units.js";

/** Flight director: the stick deflection that would bring the aircraft back onto the beam. */
export function flightDirector(s) {
  if (s.onGround) return null;
  if (s.mode === "landing" && (inPattern(s) || joining(s))) return patternDirector(s);
  if (s.goAround || s.mode === "takeoff") {
    // Hold the climb speed with pitch; keep the wings level and drift back to the centreline.
    const target = s.mode === "takeoff" ? s.speeds.v2 + 12 * KT : managedSpeed(s.mass, 4, s.headwind) + 15 * KT;
    const most = s.engines.some((e) => e.failed) ? 12.5 : 17.5;
    const forSpeed = clamp(12.5 + (s.ias - target) / KT * 0.5 + s.iasRate / KT * 1.2, 4, s.windshear ? 17.5 : most) * DEG;
    // Never trade the last few metres for speed: a slow climb comes first.
    const pitch = Math.max(forSpeed, Math.min(s.theta + ((s.h < 12 ? 1 : 0.3) - s.vz) * 1.6 * DEG, 11.5 * DEG));
    const bank = s.turning ? clamp((s.turnTo - s.psi) * 1.4, -22 * DEG, 22 * DEG) : clamp((clamp(-s.y * 0.04, -5, 5) - s.vy) * 1.2 * DEG, -0.2, 0.2);
    return { pitch: clamp((pitch - s.theta) * 9 - s.q * 6, -1, 1), roll: clamp((bank - s.phi) * 6 - s.p * 1.5, -1, 1) };
  }
  if (s.h < 45 * FT || s.ilsOut) return null;
  const height = (AIM_X - s.x) * Math.tan(3 * DEG) - s.h;
  const gammaWant = -3 * DEG + clamp(height * 0.0022, -0.035, 0.035);
  const drift = clamp(-s.y * 0.06, -6, 6);
  const bankWant = clamp((drift - s.vy) * 2 * DEG, -0.3, 0.3);
  return {
    pitch: clamp((gammaWant - Math.atan2(s.vz, s.gs)) * 24 - s.q * 6, -1, 1),
    roll: clamp((bankWant - s.phi) * 6 - s.p * 1.5, -1, 1),
  };
}

/** The heading to fly now, as an angle from the runway, or null when there is none to follow. */
export const wantedHeading = (s) => (s.leg && !s.goAround && !s.onGround && s.leg !== "upwind" && (s.leg !== "final" || joining(s)) ? courseOf(s) : s.turning ? s.turnTo : null);
/** Magnetic heading, 1 to 360, for an angle from the runway. */
export const compass = (s, psi) => ((Math.round(RUNWAYS[s.runway].headingMag + psi / DEG) - 1 + 720) % 360) + 1;

/** The next thing the pilot flying should do, as a key into the UI strings. */
export function nextAction(s) {
  if (s.finished) return null;
  if (s.mode === "takeoff") {
    const failed = s.engines.some((e) => e.failed);
    if (s.onGround) {
      if (s.failedBeforeV1 && !s.lifted) return "reject";
      if (failed && s.ias < s.speeds.vr - 1) return "engineOutGround";
      if (s.lever < 0.99) return "setThrust";
      return s.ias < s.speeds.vr - 1 ? "keepCentre" : "rotate";
    }
    if (failed && s.lever < 0.99) return "setThrust";
    if (s.gearDown) return s.h > 8 ? "gearUp" : "holdPitch";
    if (!failed && !s.leg && s.h > 800 * FT && s.lever > 0.9) return "climbThrust";
    if (s.flaps > 0 && s.h > 60 && s.ias > A350.vfe[s.flaps] - 15 * KT) return "flapsUp";
    if (s.turning && !failed && Math.abs(s.turnTo - s.psi) > 12 * DEG) return s.turnTo > 0 ? "turnRight" : "turnLeft";
    return s.turning && Math.abs(s.phi) > 5 * DEG ? "rollOut" : "climb";
  }
  const leg = patternAction(s); if (leg) return leg;
  if (s.windshear) return s.goAround ? "escape" : "windshear";
  if (s.goAround) {
    if (s.theta < 11 * DEG && s.h < 400) return "goAroundPitch";
    if (s.flaps === 4 || (s.flaps > 0 && s.ias > A350.vfe[s.flaps] - 15 * KT)) return "flapsUp";
    return s.gearDown && s.vz > 1 ? "gearUp" : "climb";
  }
  if (s.onGround) {
    if (s.lever > 0.05) return "idle";
    if (!s.reverse && s.gs > 75 * KT) return "reverse";
    return s.assist.autobrake ? "keepCentre" : "brake";
  }
  if (sentAround(s)) return "sentAround";
  if (s.h > 60 * FT && s.h <= MINIMUM && !runwayInSight(s)) return "goAround";
  if (s.h > 60 * FT && s.h < 450 * FT) { const q = stability(s); if (!q.config || Object.values(q).filter((v) => !v).length >= 2) return "goAround"; }
  if (s.h < 35 * FT) return s.lever > 0.05 ? "flareIdle" : "flareHold";
  if (s.h < 55 * FT) return "flareReady";
  if (!s.gearDown) return "gearDown";
  if (keepingSpeed(s) && s.flaps < 4) return "keepSpeed";
  if (s.flaps < 3) return "flaps3";
  if (s.flaps < 4) return "flapsFull";
  if (!s.spoilerArmed) return "armSpoiler";
  if (!s.autothrust && Math.abs(s.ias - managedSpeed(s.mass, 4, s.headwind)) > 8 * KT) return s.ias > managedSpeed(s.mass, 4, s.headwind) ? "slow" : "fast";
  return s.h > 500 * FT && !s.ilsOut ? "followBars" : "lookOut";
}

const TURNS = ["turnRight", "turnLeft", "legRight", "legLeft", "climbPattern"];
const LATE_BELOW = { gearDown: 1200, flaps3: 1050, flapsFull: 900, armSpoiler: 700, flareIdle: 18 };
/** For pilots who only want a reminder when something is late. */
export function overdue(s, action) {
  if (TURNS.includes(action)) return true; // the tower says it once; there are no guidance bars to show it
  if (inPattern(s) && (action === "gearDown" || action === "flaps3")) return s.leg === "base";
  if (action in LATE_BELOW) return s.h < LATE_BELOW[action] * FT;
  return ["goAround", "sentAround", "keepSpeed", "windshear", "escape", "reject", "climbThrust", "gearUp", "goAroundPitch", "slow", "fast", "flapsUp", "idle", "engineOutGround"].includes(action);
}
