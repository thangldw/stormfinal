import { clamp } from "./units.js";

/** Small seeded generator kept inside the state so a flight can be repeated exactly. */
export function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gaussian = (state) => Math.sqrt(-2 * Math.log(1 - random(state))) * Math.cos(2 * Math.PI * random(state));

/**
 * Air movement in runway axes: x along the landing direction, y to the right, z up.
 * `cross` is positive from the right, `head` positive on the nose.
 */
export function updateWind(state, dt) {
  const w = state.wind;
  const sigma = w.gust * 0.45;
  if (sigma > 0) {
    for (const [axis, tau, k] of [["gx", 3.2, 1], ["gy", 2.6, 1], ["gz", 1.3, 0.55]])
      w[axis] += (-w[axis] / tau) * dt + sigma * k * Math.sqrt((2 * dt) / tau) * gaussian(state);
  }
  const shear = clamp((Math.max(state.h, 1) / 10) ** 0.14, 0.7, 1.7); // stronger wind aloft
  const nearGround = clamp(state.h / 45, 0.08, 1); // vertical gusts die at the surface
  w.x = -w.head * shear + w.gx;
  w.y = -w.cross * shear + w.gy;
  w.z = w.gz * nearGround;
}
