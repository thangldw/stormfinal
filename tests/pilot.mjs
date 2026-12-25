// A simple test pilot: flies the ILS, flares and brakes through the same controls a player has.
import { neutralControls, step } from "../src/sim/step.js";
import { FT, KT, DEG, clamp } from "../src/sim/units.js";
import { runwayInSight } from "../src/sim/weather.js";
import { A350 } from "../src/data/a350.js";
import { createTripJudge } from "../src/rules/trip-judge.js";
import { keepingSpeed, sentAround } from "../src/sim/traffic.js";
import { joining } from "../src/sim/circuit.js";
import { flightDirector, nextAction } from "../src/sim/guidance.js";
import { createTakeoffJudge } from "../src/rules/takeoff-judge.js";
import { createMission } from "../src/data/missions.js";
import { createCircuitJudge } from "../src/rules/circuit-judge.js";
import { createJudge } from "../src/rules/judge.js";
import { vapp } from "../src/sim/performance.js";

const GS = Math.tan(3 * DEG);

export function flyLanding(s, { flare = true, brake = 0.5, maxSeconds = 260, onStep, onEvents, decide = false, deaf = false, hold = false } = {}) {
  const events = [], samples = [];
  if (s.arrival) flyCircuit(s, { onEvents });
  let thr = s.lever, lastVz = s.vz, climb = 0;
  for (let i = 0; i < maxSeconds * 120; i++) {
    const c = neutralControls();
    climb += ((s.vz - lastVz) * 120 - climb) * 0.1; lastVz = s.vz;
    if (s.goAround) {
      if (s.onGround === false) { c.lever = 1; c.pitch = clamp((11 * DEG - s.theta) * 8 - s.q * 6, -1, 1); c.roll = clamp(-s.phi * 5, -1, 1); if (s.gearDown && s.vz > 1) c.gear = true; if (s.flaps === 4) c.flapsUp = true; }
    } else if (!s.onGround && ((sentAround(s) && !deaf) || (decide && s.windshear))) c.toga = true;
    else if (decide && !s.onGround && s.h < 205 * FT && s.h > 150 * FT && !runwayInSight(s)) c.toga = true;
    else if (!s.onGround) {
      const agl = s.h / FT;
      if (i === 120 && !s.gearDown) c.gear = true;
      if (i === 120 * 14) c.flapsUp = false, c.flapsDown = true;
      if (i === 120 * 22) c.flapsDown = true;
      if (hold) { c.flapsDown = s.flaps < 4 && s.x > -7300 && i % 360 === 0; if (keepingSpeed(s)) thr = Math.max(thr, s.lever); }
      if (i === 120 * 24) c.spoiler = true;
      const want = vapp(s.mass, s.headwind);
      const err = want - s.ias;
      thr = clamp(thr + (err * 0.05 - s.iasRate * 0.35) / 120, 0, 1);
      const retard = flare && agl < 28;
      c.lever = retard ? 0 : thr;
      const height = (291 - s.x) * GS - s.h;
      const gammaWant = -3 * DEG + clamp(height * 0.0022, -0.03, 0.03);
      const gamma = Math.atan2(s.vz, s.gs);
      if (agl > 38 || !flare) c.pitch = clamp((gammaWant - gamma) * 22, -1, 1);
      else c.pitch = clamp((clamp(-0.2 - s.h * 0.33, -4, -0.2) - s.vz) * 0.9 - climb * 0.6, -0.4, 1);
      const latV = clamp(-s.y * 0.07, -5, 5);
      c.roll = clamp((clamp((latV - s.vy) * 2.2 * DEG, -0.3, 0.3) - s.phi) * 6, -1, 1);
      if (agl < 25) { c.rudder = clamp(-s.psi * 6 - s.r * 3, -1, 1); }
    } else {
      c.lever = 0; c.reverse = !s.reverse && s.gs > 40; c.brake = brake;
      c.rudder = clamp(-s.y * 0.05 - s.vy * 0.25 - s.psi * 5, -1, 1);
    }
    onStep?.(s, c);
    const now = step(s, c); onEvents?.(s, now);
    for (const e of now) events.push({ ...e, t: s.t });
    if (i % 12 === 0) samples.push({ t: s.t, x: s.x, y: s.y, h: s.h, vz: s.vz, ias: s.ias, theta: s.theta, n1: s.engines[0].n1 });
    if (s.finished) break;
  }
  return { events, samples, touchdown: events.find((e) => e.type === "touchdown") };
}

export function flyTakeoff(s, { abortAt = null, rudderHelp = true, maxSeconds = 220, decide = true, noTurn = false, onEvents } = {}) {
  const events = [];
  let abort = false;
  for (let i = 0; i < maxSeconds * 120; i++) {
    const c = neutralControls();
    if (abortAt !== null && s.ias > abortAt) abort = true;
    if (decide && s.failedBeforeV1) abort = true;
    if (abort) { c.lever = 0; c.brake = 1; c.reverse = !s.reverse; if (s.spoiler < 0.1 && !s.spoilerArmed) c.spoiler = true; }
    else {
      c.lever = 1;
      if (s.ias >= s.speeds.vr) c.pitch = clamp((3 * DEG - s.q) * 14, 0, 1) * (s.theta < 9 * DEG ? 1 : 0);
      if (!s.onGround) { c.pitch = flightDirector(s).pitch; if (s.h > 850 * FT && !s.engines.some((e) => e.failed)) c.lever = 0.85; if (s.flaps > 0 && s.ias > A350.vfe[s.flaps] - 12 * KT) c.flapsUp = true; }
      if (!s.onGround && s.h > 15 && s.gearDown) c.gear = true;
    }
    if (rudderHelp) c.rudder = clamp(-s.y * 0.04 - s.vy * 0.2 - s.psi * 5 - s.r * 4, -1, 1);
    if (!s.onGround) c.roll = s.turning && !noTurn && !abort ? flightDirector(s).roll : clamp(-s.phi * 5, -1, 1);
    const now = step(s, c); onEvents?.(s, now);
    for (const e of now) events.push({ ...e, t: s.t });
    if (s.finished) break;
  }
  return { events };
}

/** Heavy gusts now and then beat this simple pilot, lined up or not (one engine: about 1 in 20, both: under 1 in 100). There it may try twice. */
const GUSTY = ["one-engine-storm", "storm"];
export function flyMission(mission, seed, assistLevel = "captain", first = true) {
  const once = attempt(mission, seed, assistLevel, first); return once.result.ok || !GUSTY.includes(mission.id) ? once : attempt(mission, seed + 100, assistLevel, first);
}
function attempt(mission, seed, assistLevel, first) {
  if (mission.mode === "takeoff") { const s = createMission(mission, seed, 1, first), j = createTakeoffJudge({ assistLevel }); flyTakeoff(s, { onEvents: j.observe }); return { result: j.result(s), approaches: 1, s }; }
  if (mission.mode === "trip") {
    const judge = createTripJudge({ assistLevel }), out = createMission(mission, seed, 1, first); flyTakeoff(out, { onEvents: judge.observe }); if (!judge.depart(out)) return { result: judge.result(out), approaches: 1, s: out };
    for (let n = 1; ; n++) { const s = createMission(mission, seed, n, first, {}, false, true); flyLanding(s, { decide: true, onEvents: judge.observe }); if (s.goAround && !s.crashed && n < 5) { judge.nextApproach(); continue; } return { result: judge.result(s), approaches: n, s }; }
  }
  const judge = (mission.mode === "circuit" ? createCircuitJudge : createJudge)({ assistLevel });
  for (let n = 1; ; n++) {
    const s = createMission(mission, seed, n, first);
    const round = Boolean(s.circuit); if (round) flyCircuit(s, { onEvents: judge.observe });
    const { events } = flyLanding(s, { decide: true, onStep: round ? (q, c) => { if (!q.onGround) { c.gear = false; c.flapsDown = q.flaps < 4 && Math.round(q.t * 120) % 240 === 0; c.spoiler = !q.spoilerArmed; } } : undefined, onEvents: judge.observe });
    if (events.at(-1).type === "climbed" && s.goAround && n < 5) { judge.nextApproach(); continue; }
    return { result: judge.result(s), approaches: n, s };
  }
}

/** Takes off, follows the flight director around the circuit, then lands with the landing pilot. */
export function flyCircuit(s, { onEvents, bars = true } = {}) {
  const legs = [], prompts = new Set(); let highest = 0;
  for (let i = 0; i < 600 * 120 && !s.finished; i++) {
    const c = neutralControls(), a = nextAction(s); prompts.add(a);
    if (s.mode === "takeoff" && s.onGround) { c.lever = 1; c.rudder = clamp(-s.y * 0.04 - s.vy * 0.2 - s.psi * 5 - s.r * 4, -1, 1); if (s.ias >= s.speeds.vr) c.pitch = clamp((3 * DEG - s.q) * 14, 0, 1) * (s.theta < 9 * DEG ? 1 : 0); }
    else {
      const fd = flightDirector(s); if (fd && bars) { c.pitch = fd.pitch; c.roll = fd.roll; }
      if (s.mode === "takeoff") c.lever = 1; else if (!s.autothrust) c.athr = true;
      if (a === "gearUp" || a === "gearDown") c.gear = true;
      if (s.arrival && s.leg === "final" && !joining(s)) break;
      if (s.leg === "final" && s.gearDown && !joining(s) && s.h < 330) break;
    }
    const now = step(s, c); onEvents?.(s, now, a); for (const e of now) if (e.type === "leg") legs.push({ leg: e.leg, t: s.t, x: s.x, y: s.y, h: s.h }); highest = Math.max(highest, s.h);
  }
  return { legs, prompts, highest };
}
