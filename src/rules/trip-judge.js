import { ASSIST_FACTOR, MAX_POINTS, createJudge, starsFor } from "./judge.js";
import { createTakeoffJudge } from "./takeoff-judge.js";

/** A flight between two airports: seven tenths for the landing, the rest for the departure. */
export const TRIP_POINTS = { ...Object.fromEntries(Object.entries(MAX_POINTS).map(([k, v]) => [k, v * 0.7])), departure: 300 };

/** Watches the takeoff, then the landing. Same interface as the other judges, plus `depart`. */
export function createTripJudge({ assistLevel }) {
  const takeoff = createTakeoffJudge({ assistLevel: "captain" }), landing = createJudge({ assistLevel }); let left = null;
  return {
    observe(s, events) { (left ? landing : takeoff).observe(s, events); },
    /** The climb is over. Returns whether the flight goes on to its destination. */
    depart(s) { const r = takeoff.result(s); if (!r.ok || r.measured.rejected) return false; left = r; return true; },
    nextApproach: () => landing.nextApproach(),
    result(s) {
      if (!left) { const r = takeoff.result(s); return r.ok ? { ok: false, score: 0, stars: 0, reason: "stayed", parts: null } : r; }
      const r = landing.result(s); if (!r.ok) return r;
      const parts = Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, Math.round(v * 0.7)])); parts.departure = Math.round(left.raw * 0.3);
      const raw = Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0) - (r.fine ?? 0)), score = Math.round(raw * ASSIST_FACTOR[assistLevel]);
      return { ...r, trip: true, parts, raw, score, stars: starsFor(true, score), departure: left.raw };
    },
  };
}
