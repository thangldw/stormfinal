import { CIRCUIT_POINTS } from "../rules/circuit-judge.js";
import { MAX_POINTS } from "../rules/judge.js";
import { TRIP_POINTS } from "../rules/trip-judge.js";
import { REJECT_POINTS, TAKEOFF_POINTS } from "../rules/takeoff-judge.js";
import { KT } from "../sim/units.js";
import vi from "./lang/vi.js";

const pointsOf = (r) => (r.trip ? TRIP_POINTS : r.circuit ? CIRCUIT_POINTS : MAX_POINTS);
const signed = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v)}`;
const failed = ([title, tip]) => ({ ok: false, title, tip, stars: 0, score: 0, bars: [] });
const worst = (points, parts, among = Object.keys(points)) => among.map((k) => [k, points[k] - parts[k]]).sort((a, b) => b[1] - a[1])[0];
const bars = (points, parts, L, detail) => Object.keys(points).map((k) => ({ key: k, name: L.parts[k], points: parts[k], max: points[k], detail: detail[k] }));

function landingTip(r, L) {
  const { tips } = L, t = r.touchdown, [part, lost] = worst(pointsOf(r), r.parts);
  if (r.bounces) return tips.bounce;
  if (lost < 12) return tips.perfect;
  if (part === "soft") return t.fpm > 180 ? tips.hard : tips.float;
  if (part === "zone") return t.x > 600 ? tips.long : tips.short;
  if (part === "centre") return tips.centre(t.y < 0, Math.abs(t.y).toFixed(0));
  if (part === "speed") return r.speedError > 0 ? tips.fast : tips.slow;
  return tips[part];
}

/** Title, one tip and the point breakdown for a judged landing. */
export function landingSummary(r, L = vi) {
  if (!r.ok) return failed(L.crash[r.reason]);
  const t = r.touchdown, points = pointsOf(r);
  return {
    ok: true, stars: r.stars, score: r.score, raw: r.raw, tip: landingTip(r, L),
    title: L.titles[t.fpm > 600 ? "hard" : t.fpm > 360 ? "firm" : t.fpm > 180 ? "good" : "soft"],
    bars: bars(points, r.parts, L, {
      soft: `${t.fpm} ${L.perMinute}`, zone: `${Math.round(t.x)} m`, centre: `${Math.abs(t.y).toFixed(1)} m`, speed: `Vapp ${signed(Math.round(r.speedError / KT))} kt`,
      stable: r.credit ? L.details.credit : `${Math.round((r.parts.stable / points.stable) * 100)}%`, procedure: L.details.steps(Math.round((r.parts.procedure / points.procedure) * 4), 4),
      departure: r.trip ? `${r.departure}/1000` : "",
      pattern: r.pattern?.height != null ? L.details.pattern(Math.round(r.pattern.height), Math.round(r.pattern.track)) : "",
    }),
  };
}

function takeoffTip(r, points, L) {
  const { tips } = L, m = r.measured;
  if (!m.decision) return m.rejected ? (r.failed ? tips.stoppedLate : tips.stoppedForNothing) : tips.wentOn;
  const [part, lost] = worst(points, r.parts, Object.keys(points).filter((k) => k !== "decision"));
  if (lost < 12) return tips.perfect;
  if (part === "centre") return tips.drift(m.deviation.toFixed(0));
  if (part === "rotate") return m.rotateError > 7 * KT ? tips.rotateLate : m.rotateError < -4 * KT ? tips.rotateEarly : m.rotateRate > 4.2 ? tips.rotateFast : tips.rotateSlow;
  if (part === "steps") return m.rejected ? tips.stopSteps : tips.climbSteps;
  return tips[part];
}

/** Title, tip and point breakdown for a judged takeoff, flown or rejected. */
export function takeoffSummary(r, L = vi) {
  if (!r.ok) return failed(L.takeoffCrash[r.reason] ?? L.crash[r.reason]);
  const m = r.measured, points = m.rejected ? REJECT_POINTS : TAKEOFF_POINTS, d = L.details;
  return {
    ok: true, stars: r.stars, score: r.score, raw: r.raw, tip: takeoffTip(r, points, L),
    title: L.titles[m.rejected ? "stopped" : r.failed ? "oneEngine" : "takeoff"],
    bars: bars(points, r.parts, L, {
      centre: d.off(m.deviation.toFixed(1)), rotate: `VR ${signed(Math.round((m.rotateError ?? 0) / KT))} kt, ${(m.rotateRate ?? 0).toFixed(1)}°/s`, climb: `${Math.round((m.climb ?? 0) * 100)}%`,
      reaction: m.reaction < 60 ? `${m.reaction.toFixed(1)} ${L.seconds}` : d.noFailure, margin: `${Math.round(m.margin ?? 0)} m`, steps: d.steps(m.steps, 3), decision: m.decision ? d.right : d.wrong,
    }),
  };
}
