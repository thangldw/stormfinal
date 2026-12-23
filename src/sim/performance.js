import { A350 } from "../data/a350.js";
import { G, KT, RHO, clamp } from "./units.js";

export const stallSpeed = (mass, flaps) => Math.sqrt((2 * mass * G) / (RHO * A350.wingArea * A350.clMax[flaps]));
export const vls = (mass, flaps) => 1.23 * stallSpeed(mass, flaps);
/** Full-flap approach speed: VLS + 5 kt, or + a third of the headwind up to 15 kt. */
export const vapp = (mass, headwind = 0) => vls(mass, 4) + clamp(headwind / 3, 5 * KT, 15 * KT);
/** Speed autothrust holds for the current configuration. */
export const managedSpeed = (mass, flaps, headwind = 0) =>
  flaps === 4 ? vapp(mass, headwind) : vls(mass, flaps) + (flaps === 3 ? 8 : 15) * KT;
/** The managed speed plus what the pilot dialled in, m/s. */
export const targetSpeed = (s) => managedSpeed(s.mass, s.flaps, s.headwind) + (s.speedOffset ?? 0);
export function takeoffSpeeds(mass, flaps) {
  const vs = stallSpeed(mass, flaps);
  const vr = 1.13 * vs;
  return { v1: vr - 4 * KT, vr, v2: 1.2 * vs };
}
