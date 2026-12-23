import { managedSpeed } from "./performance.js";
import { ilsDeviation } from "./ils.js";
import { FPM, KT } from "./units.js";

/** The five stabilised-approach criteria at this moment. */
export function stability(s) {
  const over = (s.ias - managedSpeed(s.mass, 4, s.headwind)) / KT, d = ilsDeviation(s);
  return {
    config: s.gear > 0.99 && s.flaps === 4,
    speed: over >= -5 && over <= 10,
    sink: -s.vz / FPM < 1000,
    glide: Math.abs(d.glide) <= 1,
    loc: Math.abs(d.loc) <= 1,
  };
}
