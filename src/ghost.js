import { duration, sample } from "./replay.js";

// A second aircraft that repeats an earlier flight. It flies a few seconds ahead, so it stays in view through the windshield.
export const LEAD = 8;
const STEP = 2.5, BYTES = 13, SCALE = [2, 10, 10, 1000, 1000, 1000]; // x to 0.5 m, y and h to 0.1 m, angles to 0.001 rad
const KEYS = ["x", "y", "h", "theta", "phi", "psi"];

/** Thins a recording to a string short enough for a link. */
export function packGhost(track) {
  const end = duration(track), n = Math.min(Math.floor(end / STEP) + 1, 90), out = new DataView(new ArrayBuffer(n * BYTES));
  for (let i = 0; i < n; i++) {
    const s = sample(track, Math.min(i * STEP, end));
    KEYS.forEach((k, j) => out.setInt16(i * BYTES + j * 2, Math.max(-32768, Math.min(32767, Math.round(s[k] * SCALE[j]))), true));
    out.setUint8(i * BYTES + 12, (s.gear > 0.5 ? 1 : 0) | (s.spoiler > 0.5 ? 2 : 0) | (Math.round(s.flapPos) << 2));
  }
  return btoa(String.fromCharCode(...new Uint8Array(out.buffer))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** The opposite of packGhost: `{ end, at(t) }`, or null when the text is damaged. */
export function unpackGhost(text) {
  let raw; try { raw = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)); } catch { return null; }
  const n = raw.length / BYTES; if (!Number.isInteger(n) || n < 4 || n > 90) return null;
  const v = new DataView(raw.buffer), read = (i, j) => v.getInt16(i * BYTES + j * 2, true) / SCALE[j], value = (i, j) => (i < 0 ? 2 * read(0, j) - read(1, j) : i > n - 1 ? 2 * read(n - 1, j) - read(n - 2, j) : read(i, j)), end = (n - 1) * STEP;
  return { end, at(t) {
    const q = Math.min(Math.max(t / STEP, 0), n - 1), i = Math.min(Math.floor(q), n - 2), k = q - i, s = { t };
    KEYS.forEach((key, j) => { const [a, b, c, d] = [value(i - 1, j), value(i, j), value(i + 1, j), value(i + 2, j)]; s[key] = b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))); });
    s.h = Math.max(s.h, 0); const bits = raw[(k > 0.5 ? i + 1 : i) * BYTES + 12]; return Object.assign(s, { gear: bits & 1, spoiler: (bits >> 1) & 1, flapPos: Math.min(bits >> 2, 4) });
  } };
}
export const ghostOf = (track) => ({ end: duration(track), at: (t) => sample(track, t) });
