import { DT } from "./sim/units.js";

const MAX_FRAME = 0.1; // seconds of flight one frame may advance

/** Converts frame times into whole simulation steps and keeps the remainder. */
export function createClock() {
  let owed = 0;
  return {
    steps(seconds) {
      owed += Math.min(Math.max(seconds, 0), MAX_FRAME);
      const n = Math.floor(owed / DT + 1e-6);
      owed = Math.max(0, owed - n * DT);
      return n;
    },
  };
}
