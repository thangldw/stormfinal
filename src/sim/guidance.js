import { AIM_X } from "../data/runways.js";
export { ilsDeviation } from "./ils.js";
import { A350 } from "../data/a350.js";
import { managedSpeed } from "./performance.js";
import { runwayInSight, MINIMUM } from "./weather.js";
import { stability } from "./stability.js";
import { DEG, FT, KT, clamp } from "./units.js";

/** Flight director: the stick deflection that would bring the aircraft back onto the beam. */
export function flightDirector(s) {
  if (s.onGround || s.goAround || s.mode !== "landing" || s.h < 45 * FT) return null;
  const height = (AIM_X - s.x) * Math.tan(3 * DEG) - s.h;
  const gammaWant = -3 * DEG + clamp(height * 0.0022, -0.035, 0.035);
  const drift = clamp(-s.y * 0.06, -6, 6);
  const bankWant = clamp((drift - s.vy) * 2 * DEG, -0.3, 0.3);
  return {
    pitch: clamp((gammaWant - Math.atan2(s.vz, s.gs)) * 24 - s.q * 6, -1, 1),
    roll: clamp((bankWant - s.phi) * 6 - s.p * 1.5, -1, 1),
  };
}

/** The next thing the pilot flying should do, as a key into the UI strings. */
export function nextAction(s) {
  if (s.finished) return null;
  if (s.mode === "takeoff") {
    if (s.engines.some((e) => e.failed) && s.onGround) return "engineOutGround";
    if (s.onGround) {
      if (s.lever < 0.9) return "setThrust";
      return s.ias < s.speeds.vr - 1 ? "keepCentre" : "rotate";
    }
    if (s.gearDown) return s.h > 8 ? "gearUp" : "holdPitch";
    return s.flaps > 0 && s.h > 120 && s.ias > A350.vfe[s.flaps] - 15 * KT ? "flapsUp" : "climb";
  }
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
  if (s.h > 60 * FT && s.h <= MINIMUM && !runwayInSight(s)) return "goAround";
  if (s.h > 60 * FT && s.h < 450 * FT) { const q = stability(s); if (!q.config || Object.values(q).filter((v) => !v).length >= 2) return "goAround"; }
  if (s.h < 35 * FT) return s.lever > 0.05 ? "flareIdle" : "flareHold";
  if (s.h < 55 * FT) return "flareReady";
  if (!s.gearDown) return "gearDown";
  if (s.flaps < 3) return "flaps3";
  if (s.flaps < 4) return "flapsFull";
  if (!s.spoilerArmed) return "armSpoiler";
  if (!s.autothrust && Math.abs(s.ias - managedSpeed(s.mass, 4, s.headwind)) > 8 * KT) return s.ias > managedSpeed(s.mass, 4, s.headwind) ? "slow" : "fast";
  return s.h > 500 * FT ? "followBars" : "lookOut";
}

const LATE_BELOW = { gearDown: 1200, flaps3: 1050, flapsFull: 900, armSpoiler: 700, flareIdle: 18 };
/** For pilots who only want a reminder when something is late. */
export function overdue(s, action) {
  if (action in LATE_BELOW) return s.h < LATE_BELOW[action] * FT;
  return ["goAround", "goAroundPitch", "slow", "fast", "flapsUp", "idle", "engineOutGround"].includes(action);
}
