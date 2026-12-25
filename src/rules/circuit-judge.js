import { courseOf, offLine, PATTERN } from "../sim/circuit.js";
import { DEG, FT, wrap } from "../sim/units.js";
import { ASSIST_FACTOR, MAX_POINTS, band, createJudge, starsFor } from "./judge.js";

/** The landing keeps four fifths of the points; the rest is for flying the circuit accurately. */
export const CIRCUIT_POINTS = { ...Object.fromEntries(Object.entries(MAX_POINTS).map(([k, v]) => [k, v * 0.8])), pattern: 200 };

/** Watches a circuit. Same interface as the landing judge. */
export function createCircuitJudge({ assistLevel }) {
  const landing = createJudge({ assistLevel }); let n = 0, height = 0, track = 0, share = 0;
  return {
    observe(s, events) {
      if (!s.leg || s.leg === "final" || s.onGround || s.goAround) landing.observe(s, events);
      // Measured once the turn is over and the aircraft has had time to settle
      const y = Math.abs(s.y);
      if (s.leg === "downwind" && y > PATTERN.offset * 0.6 && s.x < 2500 && Math.abs(wrap(courseOf(s) - Math.atan2(s.vy, s.vx))) < 25 * DEG) {
        const dh = Math.abs(s.h - PATTERN.height) / FT, dy = Math.abs(offLine(s)); n++; height += dh; track += dy;
        share += band(dh, -1, 0, 120, 500) * 0.5 + band(dy, -1, 0, 250, 1200) * 0.5;
      }
    },
    nextApproach: () => landing.nextApproach(),
    result(s) {
      const r = landing.result(s); if (!r.ok) return r;
      const parts = Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, Math.round(v * 0.8)])); parts.pattern = Math.round(CIRCUIT_POINTS.pattern * (n ? share / n : 0));
      const raw = Object.values(parts).reduce((a, b) => a + b, 0) - (r.fine ?? 0), score = Math.round(raw * ASSIST_FACTOR[assistLevel]);
      return { ...r, circuit: true, parts, raw, score, stars: starsFor(true, score), pattern: { height: n ? height / n : null, track: n ? track / n : null } };
    },
  };
}
