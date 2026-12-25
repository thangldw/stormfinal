import { LEGS } from "./sim/circuit.js";
import { wrap } from "./sim/units.js";

// A flight recorder: 20 samples a second, enough to redraw the flight with the normal renderer and instruments.
const SMOOTH = ["t", "x", "y", "h", "vx", "vy", "vz", "theta", "phi", "psi", "ias", "iasRate", "gs", "tas", "beta", "nz", "lever", "flapPos", "gear", "spoiler", "reversePos", "brake"];
const FLAGS = ["autothrust", "onGround", "goAround", "windshear", "spoilerArmed", "reverse", "gearDown", "overspeed"];
const STICK = ["pitch", "roll", "rudder"]; // added in version 2, after everything else
const LEG_AT = FLAGS.length + 2; // after the two engines
const N = SMOOTH.length, EVERY = 6, widthOf = (track) => N + (track.version === 1 ? 6 : 9);
const PSI = SMOOTH.indexOf("psi");
const KEEP = new Set(["callout", "touchdown", "bounce", "crash", "engine-failure", "tail-strike", "windshear", "liftoff"]);

export function createRecorder() {
  let rows = [], events = [], count = 0;
  const write = (s) => {
    for (const k of SMOOTH) rows.push(s[k]);
    rows.push(s.engines[0].n1, s.engines[1].n1, s.wind.x, s.wind.y, s.flaps);
    let bits = 0; FLAGS.forEach((k, i) => { if (s[k]) bits |= 1 << i; }); s.engines.forEach((e, i) => { if (e.failed) bits |= 1 << (FLAGS.length + i); });
    if (s.leg) bits |= (LEGS.indexOf(s.leg) + 1) << LEG_AT;
    rows.push(bits, ...STICK.map((k) => s.stick[k]));
  };
  return {
    observe(s, now) {
      if (count++ % EVERY === 0) write(s);
      for (const e of now) if (KEEP.has(e.type)) events.push({ t: s.t, type: e.type, ...(e.text && { text: e.text }), ...(e.fpm && { fpm: e.fpm }) });
    },
    finish(s, meta = {}) {
      write(s);
      const { mode, runway, mass, weather, headwind, speeds = null } = s;
      return { version: 2, meta, head: { circuit: Boolean(s.circuit), arrival: Boolean(s.arrival), ...(s.route && { route: s.route }), ...(s.traffic && { traffic: s.traffic }), ilsOut: Boolean(s.ilsOut), mode, runway, mass, weather: { ...weather }, headwind, speeds, gust: s.wind.gust }, events, data: Float32Array.from(rows) };
    },
  };
}

export const duration = (track) => track.data[track.data.length - widthOf(track)];

/** The aircraft at time `t`, blended between two samples. */
export function sample(track, t) {
  const { data, head } = track, WIDTH = widthOf(track), count = data.length / WIDTH;
  let lo = 0, hi = count - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (data[mid * WIDTH] <= t) lo = mid; else hi = mid; }
  const a = lo * WIDTH, b = hi * WIDTH, span = data[b] - data[a], k = span > 0 ? Math.min(Math.max((t - data[a]) / span, 0), 1) : 1;
  const at = (i) => data[a + i] + (data[b + i] - data[a + i]) * k, bits = data[(k === 1 ? b : a) + N + 5];
  const s = { ...head, stick: Object.fromEntries(STICK.map((key, i) => [key, track.version === 1 ? 0 : at(N + 6 + i)])), assist: { director: false, autobrake: true }, called: {}, finished: false, crashed: null };
  SMOOTH.forEach((key, i) => { s[key] = at(i); });
  FLAGS.forEach((key, i) => { s[key] = Boolean(bits & (1 << i)); });
  s.psi = data[a + PSI] + wrap(data[b + PSI] - data[a + PSI]) * k; // the short way round
  const leg = LEGS[((bits >> LEG_AT) & 7) - 1]; if (leg) { s.leg = leg; s.mode = leg === "upwind" ? "takeoff" : "landing"; }
  s.engines = [0, 1].map((i) => ({ n1: at(N + i), failed: Boolean(bits & (1 << (FLAGS.length + i))) }));
  s.flaps = data[(k === 1 ? b : a) + N + 4];
  s.wind = { x: at(N + 2), y: at(N + 3), z: 0, gx: 0, gy: 0, gz: 0, gust: head.gust };
  return s;
}

/** Points for the graph: time, height in metres and vertical speed. */
export function profile(track, points = 240) {
  const WIDTH = widthOf(track), count = track.data.length / WIDTH, h = SMOOTH.indexOf("h"), vz = SMOOTH.indexOf("vz"), out = [];
  for (let i = 0; i < points; i++) { const o = Math.round((i / (points - 1)) * (count - 1)) * WIDTH; out.push({ t: track.data[o], h: Math.max(track.data[o + h], 0), vz: track.data[o + vz] }); }
  return out;
}

/** Where the tyres met the runway, for the smoke they leave. */
export const touchesOf = (track) => track.events.filter((e) => e.type === "touchdown" || e.type === "bounce").map((e) => touchAt(sample(track, e.t), e));
export const touchAt = (s, e) => ({ t: s.t, x: s.x, y: s.y, v: s.vx, k: Math.min(1, 0.45 + (e.fpm ?? 0) / 700) });

export function validTrack(t) {
  return (t?.version === 1 || t?.version === 2) && t.data instanceof Float32Array && t.data.length >= 2 * widthOf(t) && t.data.length % widthOf(t) === 0 && Array.isArray(t.events) && Boolean(t.head?.runway);
}
