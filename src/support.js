// When the result screen may mention support. The two keys are shared with the author's other apps on the same
// site, so one reminder a day and one "don't remind me" count for all of them.
const DAY = "thangldw-support:last-prompt-day", MUTED = "thangldw-support:prompt-muted";
export const KOFI = "https://ko-fi.com/thangldw", SPONSORS = "https://github.com/sponsors/thangldw";

const read = (store, key) => { try { return store.getItem(key); } catch { return "blocked"; } };
const write = (store, key, value) => { try { store.setItem(key, value); } catch { /* storage is blocked: never asks */ } };
const dayOf = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Only after a flight to be happy about, from the third finished one, once a day, and never after "don't remind me". */
export function mayAsk(store, { ok, raw, flights }, now = Date.now()) {
  if (!ok || flights < 3 || !(raw >= 800)) return false; // the score before the cut for assistance: beginners fly well too
  return read(store, MUTED) === null && read(store, DAY) !== dayOf(now) && read(store, DAY) !== "blocked";
}
export const asked = (store, now = Date.now()) => write(store, DAY, dayOf(now));
export const mute = (store) => write(store, MUTED, "1");
