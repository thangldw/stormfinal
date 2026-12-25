import { vapp } from "../sim/performance.js";
import { stability } from "../sim/stability.js";
import { FT, KT, clamp } from "../sim/units.js";
import { sentAround, speedKept } from "../sim/traffic.js";
import { MINIMUM, runwayInSight } from "../sim/weather.js";

export const ASSIST_FACTOR = { student: 0.7, officer: 0.85, captain: 1 };
export const MAX_POINTS = { soft: 300, zone: 200, centre: 150, speed: 150, stable: 150, procedure: 50 };

/** 1 inside [fullLow, fullHigh], falling in a straight line to 0 at zeroLow and zeroHigh. */
export function band(v, zeroLow, fullLow, fullHigh, zeroHigh) {
  if (v < fullLow) return clamp((v - zeroLow) / (fullLow - zeroLow), 0, 1);
  return v > fullHigh ? clamp((zeroHigh - v) / (zeroHigh - fullHigh), 0, 1) : 1;
}

export function scoreParts({ fpm, x, y, speedError, stable, procedure }) {
  const share = {
    soft: fpm < 60 ? 0.85 + 0.15 * clamp(fpm / 60, 0, 1) : band(fpm, 0, 60, 180, 600),
    zone: band(x, 0, 300, 600, 900),
    centre: band(Math.abs(y), -1, 0, 2, 12),
    speed: band(speedError / KT, -20, -5, 5, 20),
    stable: clamp(stable, 0, 1),
    procedure: procedure / 4,
  };
  return Object.fromEntries(Object.entries(share).map(([k, v]) => [k, Math.round(v * MAX_POINTS[k])]));
}

export const starsFor = (ok, score) => (!ok ? 0 : score >= 880 ? 3 : score >= 700 ? 2 : 1);

/** Watches a flight step by step. It reads the simulation and never changes it. */
export function createJudge({ assistLevel }) {
  let credit = false; // earned by a justified go-around
  let a;
  const reset = () => { a = { time: 0, met: 0, touchdown: null, speedError: 0, armed: false, reversed: false, blind: false, warned: false, speedSeen: false, before: null, justified: false, bounces: 0, tail: false, flapsFull: false, gear: false }; };
  reset();
  return {
    observe(s, events) {
      if (!s.onGround && !s.goAround && !a.touchdown) {
        const q = stability(s);
        if (s.h <= 500 * FT && s.h >= 100 * FT) { a.time++; a.met += Object.values(q).filter(Boolean).length / 5; }
        if (s.h <= MINIMUM && s.h > 100 * FT && s.h < MINIMUM - 12 && !runwayInSight(s)) a.blind = true;
        if (!a.speedSeen && s.h <= 50 * FT) { a.speedSeen = true; a.speedError = s.ias - vapp(s.mass, s.headwind); }
        // What the pilot saw just before deciding; the go-around itself upsets these numbers.
        if (s.windshear) a.warned = true;
        a.before = { shear: s.windshear, unstable: s.h < 1000 * FT && Object.values(q).some((v) => !v), blind: s.h <= MINIMUM + 15 && !runwayInSight(s) };
      }
      for (const e of events) {
        if (e.type === "touchdown") { a.touchdown = e; a.armed = s.spoilerArmed; a.flapsFull = s.flaps === 4; a.gear = s.gear > 0.99; }
        if (e.type === "bounce") a.bounces++;
        if (e.type === "tail-strike") a.tail = true;
        if (e.type === "go-around") a.justified = Boolean(sentAround(s) || a.before?.unstable || a.before?.blind || a.before?.shear);
      }
      if (s.reversePos > 0.9) a.reversed = true;
    },
    /** Start another approach after a go-around. Returns whether the decision earned credit. */
    nextApproach() { const good = a.justified; credit ||= good; reset(); return good; },
    result(s) {
      const fail = (reason) => ({ ok: false, score: 0, stars: 0, reason, parts: null, touchdown: a.touchdown, credit });
      if (s.crashed) return fail(s.crashed);
      if (!a.touchdown) return fail("missed");
      if (a.tail) return fail("tail");
      if (a.blind) return fail("no-sight");
      const t = a.touchdown;
      const parts = scoreParts({ fpm: t.fpm, x: t.x, y: t.y, speedError: a.speedError, stable: a.warned ? 0 : credit ? 1 : a.time ? a.met / a.time : 0, procedure: [a.gear, a.flapsFull, a.armed, a.reversed].filter(Boolean).length });
      const kept = speedKept(s), fine = kept === null ? 0 : Math.round(40 * (1 - clamp(kept * 1.25, 0, 1)));
      const raw = Math.max(0, Object.values(parts).reduce((p, q) => p + q, 0) - fine), score = Math.round(raw * ASSIST_FACTOR[assistLevel]);
      return { ok: true, score, raw, stars: starsFor(true, score), parts, touchdown: t, speedError: a.speedError, bounces: a.bounces, credit, reason: null, ...(kept !== null && { kept, fine }) };
    },
  };
}
