import { AIM_X } from "../data/runways.js";
import { DEG, clamp } from "./units.js";

/** ILS deviations in dots (positive: the beam is to the right / above). Full scale is 2.5 dots. */
export function ilsDeviation(s) {
  const range = Math.max(AIM_X - s.x, 60);
  const slope = Math.atan2(s.h, range) / DEG;
  const lateral = Math.atan2(s.y, 3300 - s.x) / DEG;
  return { glide: clamp((3 - slope) / 0.35, -2.5, 2.5), loc: clamp(-lateral / 0.8, -2.5, 2.5) };
}
