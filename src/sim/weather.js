import { A350 } from "../data/a350.js";
import { FT } from "./units.js";

/** Decision height for these approaches, above the runway. */
export const MINIMUM = 200 * FT;
export const CLEAR = { cloudBase: 9000, visibility: 33000, rain: 0, snow: 0, thunder: false, wet: false };

/** Metres the pilot can see: the reported visibility below cloud, almost nothing inside it. */
export function visibilityAt(weather, eyeHeight) {
  const inside = Math.min(Math.max((eyeHeight - weather.cloudBase) / 18, 0), 1);
  return weather.visibility + (130 - weather.visibility) * inside ** 0.35;
}

/** True when the approach lights or the runway itself can be seen from the cockpit. */
export function runwayInSight(s) {
  const eye = s.h + A350.eye.up + A350.eye.forward * Math.sin(s.theta);
  const ahead = Math.max(-420 - (s.x + A350.eye.forward), 0); // lights start 900 m out; a useful picture needs about half
  return visibilityAt(s.weather, eye) > Math.hypot(ahead, eye, s.y);
}
