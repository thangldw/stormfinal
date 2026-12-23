// How much to draw. Physics never changes with it: only the picture gets simpler on a slower computer.

/** ratio is set by the notch; the rest is what each level draws. */
export const LEVELS = {
  high: { octaves: 5, houses: 1, casts: true, shadow: 2048, screens: 1, hull: 8192, sharp: 2 },
  medium: { octaves: 4, houses: 0.55, casts: true, shadow: 1024, screens: 1, hull: 4096, sharp: 1.6 },
  low: { octaves: 3, houses: 0.25, casts: false, shadow: 0, screens: 2, hull: 2048, sharp: 1.4 },
};
export const CHOICES = ["auto", "high", "medium", "low"];
/** From best to fastest: detail goes first, sharpness only at the end. */
export const NOTCHES = [["high", 2], ["high", 1.5], ["medium", 1.25], ["medium", 1], ["low", 1], ["low", 0.85], ["low", 0.7], ["low", 0.6]];
const FIXED = { high: 0, medium: 2, low: 4 }, LAST = NOTCHES.length - 1;

/** A first guess before anything has been measured. */
export function guess({ gpu = "", memory = 8, cores = 8, handheld = false } = {}) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return LAST - 1;
  if (/intel/i.test(gpu) && !/iris|\barc\b/i.test(gpu)) return 4;
  if (handheld) return 1;
  if (memory <= 4 || cores <= 4) return 3;
  return /intel|radeon(\(tm\))? (vega \d+ )?graphics|geforce (mx|gt )/i.test(gpu) ? 2 : 0;
}

const SLOW = 1 / 49, CRAWL = 1 / 35, GOOD = 1 / 56, WINDOW = 1.5, SETTLE = 1, CALM = 4;

/**
 * Watches frame times and picks the notch. It steps down as soon as pictures come late, and up only
 * in a calm moment and never back to a notch that was too slow. If nothing helps, the limit is not
 * the drawing (a 30 Hz power saver, say), so it gives the good picture back.
 */
export function createGovernor({ choice = "auto", start = 0, dpr = 1 } = {}) {
  let at, auto, best, held, times, sum, wait, calm, before, origin;
  const ratio = (i) => Math.min(dpr, NOTCHES[i][1]), same = (a, b) => NOTCHES[a][0] === NOTCHES[b][0] && ratio(a) === ratio(b);
  const fresh = () => { times = []; sum = 0; wait = SETTLE; };
  const choose = (c, from = start) => { auto = !Object.hasOwn(FIXED, c); at = auto ? Math.min(Math.max(Math.trunc(from) || 0, 0), LAST) : FIXED[c]; best = 0; held = false; calm = 0; before = null; fresh(); };
  const down = (n) => { let i = at; for (; n > 0 && i < LAST; n--) { const was = i; while (i < LAST && same(i, was)) i++; } return i; };
  const up = () => { let i = at; while (i > 0 && same(i, at)) i--; return same(i, at) ? at : i; };
  choose(choice);
  return {
    choose(c) { choose(c, at); }, fresh,
    get notch() { return at; }, get level() { return NOTCHES[at][0]; }, get ratio() { return ratio(at); },
    screen(v) { dpr = v; },
    /** Takes one frame time. Returns true when the notch changed. */
    frame(dt, quiet = false) {
      if (!auto || dt <= 0) return false;
      if (wait > 0) { wait -= dt; return false; }
      times.push(dt); sum += dt; if (sum < WINDOW || times.length < 12) return false;
      // A few hitches (a compile, another program) are not a slow computer
      const kept = times.sort((a, b) => a - b).slice(0, Math.ceil(times.length * 0.9)), mean = kept.reduce((a, b) => a + b) / kept.length, spent = sum; times = []; sum = 0;
      if (mean > SLOW) {
        calm = 0; if (held) return false;
        if (before === null) { before = mean; origin = at; }
        const next = down(mean > CRAWL ? 2 : 1);
        if (next === at) { held = true; if (mean > before * 0.9 && origin !== at) { at = origin; fresh(); return true; } return false; }
        best = Math.max(best, at + 1); at = next; fresh(); return true;
      }
      before = null; calm = quiet && mean < GOOD ? calm + spent : 0;
      const next = up(); if (held || calm < CALM || next < best || next === at) return false;
      at = next; calm = 0; fresh(); return true;
    },
  };
}
