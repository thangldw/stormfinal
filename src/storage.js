import { MISSIONS } from "./data/missions.js";
import { RUNWAYS } from "./data/runways.js";
import { RECENT, emptyLog } from "./rules/career.js";

const KEY = "stormfinal-progress";
const empty = () => ({ version: 1, best: {}, daily: null, ladder: 0, log: emptyLog(), settings: {}, saved: true });
const number = (v, most) => (Number.isFinite(v) && v >= 0 ? Math.min(v, most) : null);
const isDay = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));
const result = (b) => { const score = number(b?.score, 1000), stars = number(b?.stars, 3); return score === null || stars === null ? null : { score: Math.round(score), stars: Math.floor(stars) }; };

/** Accepts anything and keeps only what this game could have written. */
function clean(data) {
  const out = empty();
  for (const { id } of MISSIONS) { const b = result(data.best?.[id]); if (b) out.best[id] = b; }
  out.ladder = Math.floor(number(data.ladder, 99) ?? 0);
  const d = data.daily, dr = result(d);
  if (dr && isDay(d.day)) { const streak = number(d.streak, 1e5) ?? 1; out.daily = { day: d.day, ...dr, streak, longest: Math.max(streak, number(d.longest, 1e5) ?? 0) }; }
  const l = data.log && typeof data.log === "object" ? data.log : {};
  for (const k of ["flights", "landings", "takeoffs", "goArounds", "failed", "fpmSum", "seconds"]) out.log[k] = number(l[k], 1e9) ?? 0;
  out.log.softest = number(l.softest, 5000);
  if (Array.isArray(l.recent)) out.log.recent = l.recent.slice(0, RECENT).flatMap((e) => {
    const r = result(e), known = e?.id === null || e?.id === "daily" || e?.id === "ladder" || MISSIONS.some((m) => m.id === e?.id);
    return r && known && Number.isFinite(e.at) && Math.abs(e.at) < 8e15 ? [{ id: e.id, at: e.at, mode: e.mode === "takeoff" ? "takeoff" : "landing", runway: Object.hasOwn(RUNWAYS, String(e.runway)) ? e.runway : "HND34L", ok: e.ok === true, ...r, fpm: number(e.fpm, 5000) }] : [];
  });
  if (data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)) out.settings = { ...data.settings };
  return out;
}

export function loadProgress(store) {
  try { const data = JSON.parse(store.getItem(KEY)); return data?.version === 1 ? clean(data) : empty(); } catch { return empty(); }
}

export function saveProgress(store, progress) {
  const { version, best, daily, ladder, log, settings } = progress;
  try { store.setItem(KEY, JSON.stringify({ version, best, daily, ladder, log, settings })); return { ...progress, saved: true }; } catch { return { ...progress, saved: false }; }
}

export const exportProgress = ({ version, best, daily, ladder, log }) => JSON.stringify({ game: "stormfinal", version, best, daily, ladder, log }, null, 1);

/** Merges an exported file into the progress, keeping the better of each. Returns null when the file is not ours. */
export function importProgress(progress, text) {
  let data; try { data = JSON.parse(text); } catch { return null; }
  if (data?.game !== "stormfinal" || data.version !== 1) return null;
  const other = clean(data), best = { ...progress.best };
  for (const [id, b] of Object.entries(other.best)) if (!best[id] || b.score > best[id].score) best[id] = b;
  const [a, b] = [progress.daily, other.daily];
  const newer = !a || (b && (b.day > a.day || (b.day === a.day && b.score > a.score))) ? b : a;
  const daily = newer && { ...newer, longest: Math.max(a?.longest ?? 0, b?.longest ?? 0) };
  return { ...progress, best, daily, ladder: Math.max(progress.ladder ?? 0, other.ladder), log: other.log.flights > progress.log.flights ? other.log : progress.log };
}
