import { A350 } from "../data/a350.js";
import { AIM_X, RUNWAYS } from "../data/runways.js";
import { PATTERN, arrivalRoute, courseOf } from "./circuit.js";
import { createEngine, thrust, yawMoment } from "./engines.js";
import { managedSpeed, takeoffSpeeds } from "./performance.js";
import { DEG, FT, G, RHO, clamp } from "./units.js";
import { CLEAR } from "./weather.js";
import { addTraffic } from "./traffic.js";
import { updateWind } from "./wind.js";

function base({ mass, runway = "HND34L", seed = 1, wind = {}, weather = {}, wet = Boolean(weather.wet), assist = {}, failure = null, shear = null, ilsOut = false }) {
  if (!RUNWAYS[runway]) throw new Error(`Unknown runway ${runway}`);
  return {
    t: 0, weather: { ...CLEAR, ...weather }, mass, runway, wet, rng: seed >>> 0, ilsOut, speedOffset: 0, failure, shear, windshear: false, yawTrim: 0, failedBeforeV1: false,
    assist: { autothrust: false, groundSteer: false, autobrake: false, ...assist },
    wind: { cross: 0, head: 0, gust: 0, ...wind, gx: 0, gy: 0, gz: 0, x: 0, y: 0, z: 0 },
    x: 0, y: 0, h: 0, vx: 0, vy: 0, vz: 0,
    theta: 0, phi: 0, psi: 0, q: 0, p: 0, r: 0,
    alpha: 0, beta: 0, tas: 0, ias: 0, iasRate: 0, gs: 0, nz: 1, headwind: 0,
    stick: { pitch: 0, roll: 0, rudder: 0 }, lever: 0,
    engines: [createEngine(22), createEngine(22)],
    flaps: 0, flapPos: 0, gearDown: true, gear: 1,
    spoilerArmed: false, spoiler: 0, reverse: false, reversePos: 0, brake: 0, decel: 0,
    autothrust: false, onGround: false, noseDown: false, strut: 0,
    flareHeight: null, touched: false,
    called: {}, tailStrike: false, overspeed: false, goAround: false,
    crashed: null, finished: false,
  };
}

/** Pitch attitude that balances weight at this speed and configuration. */
export function trimAlpha(mass, flaps, speed, n = 1) {
  const cl = (mass * G * n) / (0.5 * RHO * speed * speed * A350.wingArea);
  return (cl - A350.cl0[flaps]) / A350.clAlpha;
}

export function createLanding({ mass = 215000, configured = false, crab = true, engineOut = null, arrival = false, tower = null, ...rest } = {}) {
  const s = base({ mass, ...rest });
  const flaps = configured ? 4 : 2;
  const gamma = -3 * DEG;
  s.mode = "landing"; const route = arrival ? arrivalRoute({ seed: rest.seed, runway: s.runway, cross: s.wind.cross }) : null;
  s.h = (configured ? 1000 : 1500) * FT;
  s.x = AIM_X - s.h / Math.tan(3 * DEG);
  s.flaps = flaps; s.flapPos = flaps;
  s.gearDown = configured; s.gear = configured ? 1 : 0;
  s.spoilerArmed = configured;
  updateWind(s, 0);
  s.headwind = s.wind.head; // reported wind, so target speeds do not chase gusts
  const v = managedSpeed(mass, flaps, s.headwind);
  // Track the centreline: point the nose into the wind so the ground track is straight.
  s.psi = crab ? Math.asin(clamp(-s.wind.y / v, -0.5, 0.5)) : 0;
  const along = v * Math.cos(gamma) * Math.cos(s.psi) + s.wind.x;
  s.vx = along;
  s.vy = 0;
  s.vz = along * Math.tan(gamma);
  s.alpha = trimAlpha(mass, flaps, v, Math.cos(gamma));
  s.theta = s.alpha + Math.atan2(s.vz, v);
  s.tas = v; s.ias = v; s.gs = along;
  if (route) beside(s, v, route);
  s.lever = configured ? 0.33 : route ? 0.29 : 0.14;
  const idle = configured ? 28 : 22;
  for (const e of s.engines) e.n1 = idle + (100 - idle) * s.lever;
  if (engineOut !== null) {
    // Joined with the failure already handled: one engine carries the load and the rudder is trimmed.
    s.engines[engineOut] = { n1: 8, failed: true };
    s.lever = Math.min(s.lever * 1.6 + 0.12, 1);
    const live = s.engines[1 - engineOut]; live.n1 = idle + (100 - idle) * s.lever;
    s.yawTrim = -yawMoment(s.engines.map((e) => thrust(e, v)));
  }
  s.autothrust = s.assist.autothrust;
  return tower ? addTraffic(s, rest.seed ?? 1, tower === "busy" && engineOut === null && !rest.shear) : s;
}

/** Moves a landing to the start of its route: level at 1,500 ft, on the first heading the controller gave. */
function beside(s, v, route) {
  Object.assign(s, { arrival: true, route, leg: route.vector ? "vector" : "base" });
  const c = courseOf(s), across = -s.wind.x * Math.sin(c) + s.wind.y * Math.cos(c), along = s.wind.x * Math.cos(c) + s.wind.y * Math.sin(c), aside = Math.asin(clamp(across / v, -0.5, 0.5));
  s.x = route.start.x; s.y = route.start.y; s.h = PATTERN.height; s.psi = c - aside; s.gs = v * Math.cos(aside) + along;
  s.vx = s.gs * Math.cos(c); s.vy = s.gs * Math.sin(c); s.vz = 0; s.alpha = s.theta = trimAlpha(s.mass, s.flaps, v);
}

export function createTakeoff({ mass = 270000, tower = null, ...rest } = {}) {
  const s = base({ mass, ...rest });
  s.mode = "takeoff";
  s.x = 60;
  s.flaps = 2; s.flapPos = 2;
  s.onGround = true; s.noseDown = true; s.touched = true;
  s.spoilerArmed = true;
  s.speeds = takeoffSpeeds(mass, 2);
  s.turnTo = RUNWAYS[s.runway].departureTurn * DEG; s.turning = false;
  updateWind(s, 0);
  return tower ? addTraffic(s, rest.seed ?? 1, false) : s;
}

/** Takeoff, a circuit beside the runway, and a landing. Light enough to land again. */
export function createCircuit({ mass = 215000, ...rest } = {}) {
  return Object.assign(createTakeoff({ mass, ...rest }), { circuit: true, leg: "upwind" });
}
