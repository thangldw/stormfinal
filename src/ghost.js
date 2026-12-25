import { duration, sample } from "./replay.js";

// A second aircraft that repeats an earlier flight. It flies a few seconds ahead, so it stays in view through the windshield.
export const LEAD = 8;
const STEP = 2.5, BYTES = 13, SCALE = [2, 10, 10, 1000, 1000, 1000]; // x to 0.5 m, y and h to 0.1 m, angles to 0.001 rad
const MOST = 130, scaleOf = (wide) => (wide ? [2, 4, ...SCALE.slice(2)] : SCALE); // a flight that is led in begins farther to the side than 3 km
const KEYS = ["x", "y", "h", "theta", "phi", "psi"];

/** Thins a recording to a string short enough for a link. */
export function packGhost(track) {
  const SCALE = scaleOf(track.head.arrival), end = duration(track), n = Math.min(Math.floor(end / STEP) + 1, MOST), out = new DataView(new ArrayBuffer(n * BYTES));
  for (let i = 0; i < n; i++) {
    const s = sample(track, Math.min(i * STEP, end));
    KEYS.forEach((k, j) => out.setInt16(i * BYTES + j * 2, Math.max(-32768, Math.min(32767, Math.round(s[k] * SCALE[j]))), true));
    out.setUint8(i * BYTES + 12, (s.gear > 0.5 ? 1 : 0) | (s.spoiler > 0.5 ? 2 : 0) | (Math.round(s.flapPos) << 2));
  }
  return btoa(String.fromCharCode(...new Uint8Array(out.buffer))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** The opposite of packGhost: `{ end, at(t) }`, or null when the text is damaged. */
export function unpackGhost(text, wide = false) {
  const SCALE = scaleOf(wide); let raw; try { raw = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)); } catch { return null; }
  const n = raw.length / BYTES; if (!Number.isInteger(n) || n < 4 || n > MOST) return null;
  const v = new DataView(raw.buffer), read = (i, j) => v.getInt16(i * BYTES + j * 2, true) / SCALE[j], value = (i, j) => (i < 0 ? 2 * read(0, j) - read(1, j) : i > n - 1 ? 2 * read(n - 1, j) - read(n - 2, j) : read(i, j)), end = (n - 1) * STEP;
  return { end, at(t) {
    const q = Math.min(Math.max(t / STEP, 0), n - 1), i = Math.min(Math.floor(q), n - 2), k = q - i, s = { t };
    KEYS.forEach((key, j) => { const [a, b, c, d] = [value(i - 1, j), value(i, j), value(i + 1, j), value(i + 2, j)]; s[key] = b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))); });
    s.h = Math.max(s.h, 0); const bits = raw[(k > 0.5 ? i + 1 : i) * BYTES + 12]; return Object.assign(s, { gear: bits & 1, spoiler: (bits >> 1) & 1, flapPos: Math.min(bits >> 2, 4) });
  } };
}
export const ghostOf = (track) => ({ end: duration(track), at: (t) => sample(track, t) });

/** A ghost that came in another way: it shows up on final, level in time with the player, and flies on from there. `joined(s)` tells when the player is there. */
export function ghostOnFinal(track, joined) {
  const end = duration(track); let shift = null;
  return { end, on(s) {
    if (shift === null) { if (!joined(s)) return null; let t = 0; while (t < end) { const q = sample(track, t); if (q.x >= s.x && joined(q)) break; t += 0.1; } shift = t - s.t; }
    const t = s.t + shift + LEAD; return t < end ? sample(track, t) : null;
  } };
}
