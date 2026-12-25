// Lightning follows from the time alone, so a replay shows the same storm. It only changes what you see and hear.
const EVERY = 9, SOUND = 0.343; // seconds between strikes on average, km per second
const dice = (n, salt) => { let h = Math.imul(n * 7919 + salt * 104729 + 17, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Strike number `n`: moment, direction in radians and distance in km. */
export const strike = (n) => ({ n, at: n * EVERY + 1 + 6.5 * dice(n, 1), azimuth: dice(n, 2) * 2 * Math.PI, km: 1.5 + 6 * dice(n, 3) });

/** The flash at time `t`: two quick pulses, never more than that in a second. `power` is 0 to 1; null when the sky is dark. */
export function flashAt(t) {
  const s = strike(Math.floor(t / EVERY)), d = t - s.at; if (d < 0 || d > 0.7) return null;
  return { ...s, power: Math.min(1, Math.exp(-d * 9) + (d > 0.16 ? 0.7 * Math.exp(-(d - 0.16) * 8) : 0)) * (1.1 - s.km / 12) };
}

/** Strikes whose thunder arrives between two moments; the sound needs about 3 seconds per km. */
export function thunderBetween(from, to) {
  const out = []; for (let n = Math.max(0, Math.floor(from / EVERY) - 4); n <= Math.floor(to / EVERY); n++) { const s = strike(n), heard = s.at + s.km / SOUND; if (heard > from && heard <= to) out.push(s); }
  return out;
}
