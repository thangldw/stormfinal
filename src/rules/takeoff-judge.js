import { RUNWAYS } from "../data/runways.js";
import { onHeading } from "../sim/step.js";
import { DEG, FT, KT, clamp } from "../sim/units.js";
import { ASSIST_FACTOR, band, starsFor } from "./judge.js";

/** Points per part; a rejected takeoff is judged on stopping instead of climbing. */
export const TAKEOFF_POINTS = { centre: 250, rotate: 250, climb: 200, steps: 150, decision: 150 };
export const REJECT_POINTS = { centre: 250, reaction: 250, margin: 200, steps: 150, decision: 150 };

export function takeoffParts(m) {
  const share = { centre: band(m.deviation, -1, 0, 2.5, 12), steps: m.steps / 3 * (m.turned === false ? 0.5 : 1), decision: m.decision ? 1 : 0 };
  if (m.rejected) Object.assign(share, { reaction: band(m.reaction, -1, 0, 1.5, 5), margin: clamp(m.margin / 300, 0, 1) });
  else Object.assign(share, { rotate: band(m.rotateError / KT, -18, -4, 7, 22) / 2 + band(m.rotateRate, 0.5, 2, 4.2, 7) / 2, climb: clamp(m.climb, 0, 1) });
  const points = m.rejected ? REJECT_POINTS : TAKEOFF_POINTS;
  return Object.fromEntries(Object.keys(points).map((k) => [k, Math.round(share[k] * points[k])]));
}

/** Watches a takeoff. Same interface as the landing judge. */
export function createTakeoffJudge({ assistLevel }) {
  const a = { deviation: 0, rotate: null, liftoff: null, climbTime: 0, climbGood: 0, gearUp: false, overspeed: false, reduced: false, turned: false, failureAt: null, idleAt: null, reversed: false, spoilers: false, braked: false, last: null };
  return {
    observe(s, events) {
      const failed = s.engines.some((e) => e.failed);
      if (s.onGround && !a.liftoff) a.deviation = Math.max(a.deviation, Math.abs(s.y));
      if (!a.rotate && s.onGround && s.theta > 1 * DEG) a.rotate = { ias: s.ias, t: s.t, theta: s.theta };
      if (!s.onGround && s.h > 100 * FT && s.h < 1000 * FT) { const over = (s.ias - s.speeds.v2) / KT; a.climbTime++; if (over >= -3 && over <= (failed ? 25 : 45)) a.climbGood++; }
      if (!s.onGround && !s.gearDown && s.h < 600 * FT) a.gearUp = true;
      if (!s.onGround && s.h > 500 * FT && s.lever < 0.95) a.reduced = true;
      if (s.turning && onHeading(s)) a.turned = true;
      if (s.reversePos > 0.9) a.reversed = true;
      if (s.spoiler > 0.9) a.spoilers = true;
      if (s.brake > 0.3) a.braked = true;
      for (const e of events) {
        if (e.type === "liftoff") a.liftoff = { ...e, t: s.t };
        if (e.type === "overspeed") a.overspeed = true;
        if (e.type === "engine-failure") a.failureAt = s.t;
        if (e.type === "stopped" || e.type === "climbed") a.last = e.type;
      }
      if (a.failureAt !== null && a.idleAt === null && s.lever < 0.05) a.idleAt = s.t;
    },
    nextApproach: () => false,
    result(s) {
      const fail = (reason) => ({ ok: false, score: 0, stars: 0, reason, parts: null });
      if (s.crashed) return fail(s.crashed);
      if (s.tailStrike) return fail("tail");
      const rejected = a.last === "stopped", failed = a.failureAt !== null;
      const measured = rejected
        ? { rejected, deviation: a.deviation, reaction: failed && a.idleAt !== null ? a.idleAt - a.failureAt : 99, margin: RUNWAYS[s.runway].length - s.x, steps: [a.spoilers, a.reversed, a.braked].filter(Boolean).length, decision: failed && s.failedBeforeV1 }
        : { rejected, deviation: a.deviation, rotateError: (a.rotate?.ias ?? 0) - s.speeds.vr, rotateRate: a.rotate && a.liftoff ? (a.liftoff.theta - a.rotate.theta) / DEG / Math.max(a.liftoff.t - a.rotate.t, 0.2) : 0, climb: a.climbTime ? a.climbGood / a.climbTime : 0, steps: [a.gearUp, !a.overspeed, failed || a.reduced].filter(Boolean).length, decision: !s.failedBeforeV1, turned: failed || a.turned };
      const parts = takeoffParts(measured), raw = Object.values(parts).reduce((p, q) => p + q, 0), score = Math.round(raw * ASSIST_FACTOR[assistLevel]);
      return { ok: true, takeoff: true, score, raw, stars: starsFor(true, score), parts, measured, failed, reason: null };
    },
  };
}
