import { MISSIONS } from "../data/missions.js";

/** Stars needed for each rank; all but the last also open three missions. */
export const RANK_STARS = [0, 4, 9, 15, 23, 32, 46];
/** The groups after the ranks hold the destinations and the full circuits. */
export const DESTINATION = 6, CIRCUITS = 7, WEATHER = 8, TRIPS = 9;
const needed = (group) => (group >= DESTINATION ? 4 : RANK_STARS[group]);
export const RECENT = 12;

export const totalStars = (best) => MISSIONS.reduce((n, m) => n + (best[m.id]?.stars ?? 0), 0);
export const rankOf = (best) => { const n = totalStars(best); return RANK_STARS.findLastIndex((need) => n >= need); };

/** Open by stars, by finishing every mission of the group before, or because it was already flown. */
export function isOpen(best, mission) {
  const group = Math.floor((mission.number - 1) / 3);
  if (best[mission.id] || totalStars(best) >= needed(group)) return true;
  return MISSIONS.filter((m) => Math.floor((m.number - 1) / 3) === group - 1).every((m) => best[m.id]);
}
/** The first open mission without a result, or the first one with stars left to win. */
export const nextMission = (best) => MISSIONS.find((m) => isOpen(best, m) && !best[m.id]) ?? MISSIONS.find((m) => (best[m.id]?.stars ?? 0) < 3) ?? MISSIONS[0];

export const emptyLog = () => ({ flights: 0, landings: 0, takeoffs: 0, goArounds: 0, failed: 0, fpmSum: 0, softest: null, seconds: 0, recent: [] });
const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
/** Days flown in a row, still alive if the last one was yesterday. */
export const streakOn = (daily, day) => (daily && dayNumber(day) - dayNumber(daily.day) <= 1 ? daily.streak : 0);

function recordDaily(old, day, { ok, score, stars }) {
  if (!ok || (old && dayNumber(day) < dayNumber(old.day))) return old;
  if (old?.day === day) return score > old.score ? { ...old, score, stars } : old;
  const streak = streakOn(old, day) + 1;
  return { day, score, stars, streak, longest: Math.max(streak, old?.longest ?? 0) };
}

/** Adds one finished flight. `id` is a mission id, "daily" or null for a free flight. Never changes its input. */
export function recordFlight(progress, { id, day, at, mode, runway, seconds, goArounds = 0, level = 0 }, judged) {
  const { ok, score, stars } = judged, log = { ...progress.log }, fpm = judged.touchdown && ok ? judged.touchdown.fpm : null;
  log.flights++; log.goArounds += goArounds; log.seconds += Math.round(seconds);
  if (!ok) log.failed++; else if (mode === "takeoff") log.takeoffs++; else log.landings++;
  if (fpm !== null) { log.fpmSum += fpm; log.softest = log.softest === null ? fpm : Math.min(log.softest, fpm); }
  log.recent = [{ id, at, mode, runway, ok, score, stars, fpm }, ...log.recent].slice(0, RECENT);

  const rung = id === "ladder" && ok ? level : 0;
  const old = id === "ladder" ? { score: progress.ladder ?? 0 } : id === "daily" ? (progress.daily?.day === day ? progress.daily : null) : progress.best[id];
  const record = Boolean(id && ok && (id === "ladder" ? rung > old.score : !old || score > old.score));
  const best = record && id !== "daily" && id !== "ladder" ? { ...progress.best, [id]: { score, stars } } : progress.best;
  const daily = id === "daily" ? recordDaily(progress.daily, day, judged) : progress.daily;
  const opened = MISSIONS.filter((m) => isOpen(best, m) && !isOpen(progress.best, m)).map((m) => m.id);
  const rank = rankOf(best);
  return { progress: { ...progress, best, daily, log, ladder: Math.max(progress.ladder ?? 0, rung) }, record, opened, rankUp: rank > rankOf(progress.best) ? rank : null };
}
