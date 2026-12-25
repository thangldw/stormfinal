import { AIM_X } from "../data/runways.js";
import { duration, sample } from "../replay.js";
import { vapp } from "../sim/performance.js";
import { DEG, FT, KT } from "../sim/units.js";

const GLIDE = Math.tan(3 * DEG), EVERY = 0.5;

/**
 * Looks back at a recorded landing: the path flown on final, and the one thing that went most wrong on the way down.
 * `path` holds [metres to the aiming point, height, metres to the right]; `issue` is null when nothing stood out.
 */
export function debrief(track) {
  if (!track || track.head.mode === "takeoff" && !track.head.circuit) return null;
  const down = track.events.find((e) => e.type === "touchdown")?.t ?? duration(track), want = vapp(track.head.mass, track.head.headwind), path = []; let worst = null, ready = null;
  const blame = (key, size, limit, s) => { const by = Math.abs(size) / limit; if (by > 1 && (!worst || by > worst.by)) worst = { key, by, size: Math.abs(size), ft: Math.round(s.h / FT / 50) * 50, at: path.length - 1 }; };
  for (let t = 0; t <= down; t += EVERY) {
    const s = sample(track, t), away = AIM_X - s.x; if (s.mode !== "landing" || s.goAround || s.x < -9000 || (s.leg && s.leg !== "final") || (!path.length && Math.abs(s.y) > 250)) continue;
    path.push([away, Math.max(s.h, 0), s.y]);
    if (s.gear > 0.99 && s.flaps === 4) ready ??= s.h;
    if (s.h < 20 || s.h > 330) continue;
    const off = s.h - away * GLIDE; blame(off > 0 ? "high" : "low", off, 9 + away * 0.008, s);
    blame(s.y > 0 ? "right" : "left", s.y, 9 + away * 0.006, s);
    if (s.h < 500 * FT) blame(s.ias > want ? "fast" : "slow", (s.ias - want) / KT, 9, s);
  }
  if (path.length < 6) return null;
  if ((ready ?? 0) < 700 * FT && (!worst || worst.by < 2.2)) worst = { key: "late", by: 2.2, size: 0, ft: Math.round((ready ?? 0) / FT / 50) * 50, at: path.findIndex((p) => p[1] <= (ready ?? 0)) };
  return { path, issue: worst };
}
