export const G = 9.80665;
export const RHO = 1.225;
export const KT = 0.514444;
export const FT = 0.3048;
export const FPM = FT / 60;
export const DEG = Math.PI / 180;
export const DT = 1 / 120;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** Move `v` toward `target` by at most `max`. */
export const approach = (v, target, max) => v + clamp(target - v, -max, max);

/** The same angle between -180 and 180 degrees. */
export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
