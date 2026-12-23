// A simple test pilot: flies the ILS, flares and brakes through the same controls a player has.
import { neutralControls, step } from "../src/sim/step.js";
import { FT, KT, DEG, clamp } from "../src/sim/units.js";
import { runwayInSight } from "../src/sim/weather.js";
import { createLanding } from "../src/sim/state.js";
import { missionFlight } from "../src/data/missions.js";
import { createJudge } from "../src/rules/judge.js";
import { vapp } from "../src/sim/performance.js";

const GS = Math.tan(3 * DEG);

export function flyLanding(s, { flare = true, brake = 0.5, maxSeconds = 260, onStep, onEvents, decide = false } = {}) {
  const events = [], samples = [];
  let thr = s.lever, lastVz = s.vz, climb = 0;
  for (let i = 0; i < maxSeconds * 120; i++) {
    const c = neutralControls();
    climb += ((s.vz - lastVz) * 120 - climb) * 0.1; lastVz = s.vz;
    if (s.goAround) {
      if (s.onGround === false) { c.lever = 1; c.pitch = clamp((11 * DEG - s.theta) * 8 - s.q * 6, -1, 1); c.roll = clamp(-s.phi * 5, -1, 1); if (s.gearDown && s.vz > 1) c.gear = true; if (s.flaps === 4) c.flapsUp = true; }
    } else if (decide && !s.onGround && s.h < 205 * FT && s.h > 150 * FT && !runwayInSight(s)) c.toga = true;
    else if (!s.onGround) {
      const agl = s.h / FT;
      if (i === 120) c.gear = true;
      if (i === 120 * 14) c.flapsUp = false, c.flapsDown = true;
      if (i === 120 * 22) c.flapsDown = true;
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

export function flyTakeoff(s, { abortAt = null, rudderHelp = true, maxSeconds = 150 } = {}) {
  const events = [];
  let abort = false;
  for (let i = 0; i < maxSeconds * 120; i++) {
    const c = neutralControls();
    if (abortAt !== null && s.ias > abortAt) abort = true;
    if (abort) { c.lever = 0; c.brake = 1; c.reverse = !s.reverse; if (s.spoiler < 0.1 && !s.spoilerArmed) c.spoiler = true; }
    else {
      c.lever = 1;
      if (s.ias >= s.speeds.vr && s.h < 300) c.pitch = clamp((12 * DEG - s.theta) * 12, -1, 1);
      if (!s.onGround && s.theta > 8 * DEG) c.pitch = clamp((s.ias - s.speeds.v2 - 5 * KT) * 0.08, -0.5, 0.5);
      if (!s.onGround && s.h > 15 && s.gearDown) c.gear = true;
    }
    if (rudderHelp) c.rudder = clamp(-s.y * 0.04 - s.vy * 0.2 - s.psi * 5 - s.r * 4, -1, 1);
    if (!s.onGround) c.roll = clamp(-s.phi * 5, -1, 1);
    for (const e of step(s, c)) events.push({ ...e, t: s.t });
    if (s.finished) break;
  }
  return { events };
}

export function flyMission(mission, seed, assistLevel = "captain") {
  const judge = createJudge({ assistLevel });
  for (let n = 1; ; n++) {
    const s = createLanding(missionFlight(mission, seed, n));
    const { events } = flyLanding(s, { decide: true, onEvents: judge.observe });
    if (events.at(-1).type === "climbed" && s.goAround && n < 5) { judge.nextApproach(); continue; }
    return { result: judge.result(s), approaches: n, s };
  }
}
