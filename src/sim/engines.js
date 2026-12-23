import { A350 } from "../data/a350.js";
import { clamp } from "./units.js";

/** Yaw acceleration from uneven thrust; the left engine pushes the nose right. */
export const yawMoment = ([left, right]) => (A350.engineArm * (left - right)) / A350.yawInertia;

export const createEngine = (n1) => ({ n1, failed: false });

/** Spool N1 toward the lever. Slow near idle, faster once the core is spinning. */
export function spool(engine, lever, idle, dt) {
  const target = engine.failed ? 8 : idle + (100 - idle) * lever;
  const up = clamp(3 + 0.24 * (engine.n1 - 20), 3, 14);
  const limit = target > engine.n1 ? up : engine.failed ? 22 : 13;
  engine.n1 += clamp((target - engine.n1) * 1.6, -limit, limit) * dt;
}

export function thrust(engine, airspeed) {
  if (engine.failed) return -6000; // windmilling drag
  return A350.ratedThrust * (engine.n1 / 100) ** 2.2 * (1 - 0.28 * clamp(airspeed / 100, 0, 1.4));
}
