import { sentAround, towerOrders } from "./traffic.js";
import { A350 } from "../data/a350.js";
import { RUNWAYS } from "../data/runways.js";
import { advance } from "./circuit.js";
import { spool, thrust, yawMoment } from "./engines.js";
import { targetSpeed } from "./performance.js";
import { DEG, DT, FPM, FT, G, KT, RHO, approach, clamp, lerp, wrap } from "./units.js";
import { MINIMUM } from "./weather.js";
import { shearDanger, updateWind } from "./wind.js";

export const neutralControls = () => ({
  pitch: 0, roll: 0, rudder: 0, throttle: 0, lever: null, brake: 0,
  flapsUp: false, flapsDown: false, gear: false, spoiler: false, reverse: false, toga: false, athr: false, speed: 0,
});

const STRUT_K = 7.7e6; // N/m, both main legs
const STRUT_C = 1.6e6; // N s/m
const TURN_ABOVE = 500 * FT;
const HEIGHT_CALLS = [1000, 500, 100, 50, 40, 30, 20, 10];

/** Interpolate a per-flap table at a fractional flap position. */
function flapValue(table, pos) {
  const i = Math.min(Math.floor(pos), table.length - 2);
  return lerp(table[i], table[i + 1], pos - i);
}

function liftCoefficient(s, alpha) {
  const max = flapValue(A350.clMax, s.flapPos);
  const cl = flapValue(A350.cl0, s.flapPos) + A350.clAlpha * alpha;
  return cl <= max ? Math.max(cl, -1) : Math.max(max - (cl - max) * 0.9, 0.5); // past the stall lift falls away
}

/** Medium autobrake: aims for 2.6 m/s2 once the spoilers are out. */
function autobrake(s) {
  if (!s.assist.autobrake || !s.onGround || s.spoiler < 0.5) return 0;
  const target = s.mode === "landing" ? 2.6 : 5; // rejected takeoff uses everything
  return clamp(s.brake + (target - s.decel) * 0.6 * DT, 0, s.mode === "landing" ? 0.8 : 1);
}

function moveControls(s, c, events) {
  const stick = s.stick;
  // Assist: on the ground the roll keys also steer, so a beginner needs one hand.
  // A held key turns the nose to a small angle instead of spinning it ever further, and never steers against the key.
  if (s.assist.groundSteer && s.onGround && c.roll && !c.rudder) {
    const dir = Math.sign(c.roll), most = lerp(14, 2.6, clamp(s.gs / 45, 0, 1)) * DEG;
    c = { ...c, roll: 0, rudder: dir * clamp((most - dir * s.psi) * 22 - dir * s.r * 14, 0, Math.abs(c.roll)) };
  }
  // Deflection builds with time held and recentres faster, so taps on a key are small inputs.
  for (const [axis, build] of [["pitch", 1.9], ["roll", 2.4], ["rudder", 1.8]]) {
    const target = clamp(c[axis], -1, 1);
    const releasing = Math.abs(target) < Math.abs(stick[axis]) || target * stick[axis] < 0;
    stick[axis] = approach(stick[axis], target, (releasing ? 5 : build) * DT);
  }
  const held = s.autothrust && s.h > 100 * FT; // the speed assist ignores stray lever input until the flare
  if (c.lever !== null && !held) { s.lever = clamp(c.lever, 0, 1); s.autothrust = false; }
  else if (c.throttle && !held) {
    s.lever = clamp(s.lever + c.throttle * 0.42 * DT, 0, 1); s.autothrust = false; }
  s.brake = clamp(Math.max(c.brake, autobrake(s)), 0, 1);

  if (c.flapsDown && s.flaps < 4) {
    if (s.ias > A350.vfe[s.flaps + 1]) events.push({ type: "refused", reason: "flap-speed" });
    else s.flaps++;
  }
  if (c.flapsUp && s.flaps > 0) s.flaps--;
  if (c.gear) {
    if (s.onGround) events.push({ type: "refused", reason: "gear-ground" });
    else if (s.ias > A350.vle) events.push({ type: "refused", reason: "gear-speed" });
    else s.gearDown = !s.gearDown;
  }
  if (c.spoiler) s.spoilerArmed = !s.spoilerArmed;
  if (c.reverse) {
    if (s.reverse) s.reverse = false;
    else if (s.onGround) { s.reverse = true; s.lever = 0; s.autothrust = false; }
    else events.push({ type: "refused", reason: "reverse-air" });
  }
  if (c.speed) s.speedOffset = clamp(s.speedOffset + c.speed * KT, -5 * KT, 15 * KT);
  if (c.athr && !s.onGround) s.autothrust = !s.autothrust;
  if (c.toga && !(s.onGround && s.mode === "landing")) {
    s.lever = 1; s.autothrust = false; s.reverse = false;
    if (s.mode === "landing" && !s.goAround && (!s.leg || s.leg === "final")) { s.goAround = true; events.push({ type: "go-around" }); }
  }
}

function moveSystems(s, events) {
  s.flapPos = approach(s.flapPos, s.flaps, DT / 5);
  s.gear = approach(s.gear, s.gearDown ? 1 : 0, DT / 9);
  s.reversePos = approach(s.reversePos, s.reverse ? 1 : 0, DT / 1.4);
  const deploy = (s.spoilerArmed || s.reverse) && s.onGround && s.lever < 0.05 && s.gs > 5 && (s.mode === "landing" || s.gs > 35 || s.spoiler > 0);
  s.spoiler = approach(s.spoiler, deploy ? 1 : 0, DT / 1.1);

  if (s.autothrust && !s.onGround) {
    const target = targetSpeed(s);
    s.lever = clamp(s.lever + ((target - s.ias) * 0.03 - s.iasRate * 0.3) * DT, 0, s.engines.some((e) => e.failed) ? 1 : 0.85); // the engine that is left may give all it has
  }
  const f = s.failure;
  if (f && !s.engines[f.engine].failed && s.mode === "takeoff" && s.ias >= s.speeds.v1 + f.atV1Plus) {
    s.engines[f.engine].failed = true;
    s.failedBeforeV1 = s.ias < s.speeds.v1;
    events.push({ type: "callout", text: "ENGINE FAIL" });
    events.push({ type: "engine-failure", engine: f.engine });
  }
  const idle = !s.onGround && s.flaps >= 3 ? 28 : 22;
  const command = s.reversePos > 0.95 && s.reverse ? 0.62 : s.lever;
  for (const e of s.engines) spool(e, command, idle, DT);
}

/** Fly-by-wire: the stick asks for a change of path or roll rate; neutral holds what you have. */
function attitude(s, qbar, weightOnWheels) {
  const { stick } = s;
  const flapCl0 = flapValue(A350.cl0, s.flapPos);
  const alphaMax = (flapValue(A350.clMax, s.flapPos) - flapCl0) / A350.clAlpha;
  let qCmd;
  if (s.onGround) {
    const authority = clamp((s.ias - 40) / 25, 0, 1);
    const up = stick.pitch > 0 ? stick.pitch * 3.6 * DEG * authority : stick.pitch * 3 * DEG;
    const settle = s.theta > 0 && stick.pitch < 0.15 ? -1.9 * DEG : 0;
    qCmd = up + settle;
  } else if (s.flareHeight !== null && !s.goAround) {
    // Flare law: hold attitude, with a slow nose-down bias the pilot has to pull against.
    qCmd = stick.pitch * 3.2 * DEG - 0.28 * DEG;
  } else {
    const gamma = Math.asin(clamp((s.vz - s.wind.z) / Math.max(s.tas, 1), -1, 1));
    const n = Math.cos(gamma) / Math.max(Math.cos(clamp(s.phi, -0.58, 0.58)), 0.8);
    const cl = (s.mass * G * n) / (Math.max(qbar, 400) * A350.wingArea);
    const needed = (cl - flapCl0) / A350.clAlpha;
    qCmd = stick.pitch * 2.6 * DEG + (needed - s.alpha) * 0.9;
  }
  if (!s.onGround) {
    qCmd = Math.min(qCmd, (alphaMax - 0.8 * DEG - s.alpha) * 1.6); // angle-of-attack protection
    qCmd = clamp(qCmd, (-14 * DEG - s.theta) * 1.5, (22 * DEG - s.theta) * 1.5);
  }
  s.q += (qCmd - s.q) * clamp(4.2 * DT, 0, 1);
  s.theta += s.q * DT;
  if (s.onGround && s.theta <= 0) { s.theta = 0; s.q = Math.max(s.q, 0); }
  s.noseDown = s.onGround && s.theta < 0.4 * DEG;

  let pCmd = stick.roll * 11 * DEG;
  if (Math.abs(s.phi) > 33 * DEG && !stick.roll) pCmd = -Math.sign(s.phi) * 4 * DEG;
  pCmd = clamp(pCmd, (-45 * DEG - s.phi) * 2, (45 * DEG - s.phi) * 2);
  if (s.onGround) pCmd = pCmd * 0.15 - s.phi * 5 * weightOnWheels;
  s.p += (pCmd - s.p) * clamp(3.2 * DT, 0, 1);
  s.phi += s.p * DT;
}

function yaw(s, qbar, thrusts, weightOnWheels, wetFactor) {
  const k = qbar / 3445;
  const uneven = yawMoment(thrusts);
  // In the air the flight computers trim out most of an engine failure within a few seconds; on the ground the pilot does it.
  s.yawTrim += ((s.onGround ? 0 : -0.94 * uneven) - s.yawTrim) * clamp(DT / (s.onGround ? 1.2 : 2.6), 0, 1);
  const moment = uneven + s.yawTrim;
  const coordinated = s.onGround ? 0 : (G * Math.tan(s.phi)) / Math.max(s.tas, 40);
  const airGrip = s.onGround ? 1 - 0.7 * weightOnWheels : 1;
  let rDot = 0.5 * k * s.beta * airGrip + 0.1 * k * s.stick.rudder + moment - 0.85 * (s.tas / 75) * (s.r - coordinated) * airGrip;
  if (s.onGround) {
    const nose = s.noseDown ? 1 : 0.25;
    const angle = s.stick.rudder * lerp(7, 1.6, clamp(s.gs / 60, 0, 1)) * DEG;
    const steer = (s.gs * Math.tan(angle)) / A350.wheelbase;
    rDot += 1.9 * weightOnWheels * nose * wetFactor * (steer - s.r);
  }
  s.r += rDot * DT;
  s.psi += s.r * DT;
}

export function step(s, c) {
  const events = [];
  if (s.finished) return events;
  const rw = RUNWAYS[s.runway];
  s.t += DT;
  updateWind(s, DT);
  if (s.shear && !s.windshear && !s.onGround && shearDanger(s)) { s.windshear = true; events.push({ type: "windshear" }, { type: "callout", text: "WINDSHEAR" }); }
  if (s.windshear && s.x > s.shear.x + s.shear.radius * 2.2) s.windshear = false;
  moveControls(s, c, events);
  moveSystems(s, events);

  const ct = Math.cos(s.theta), st = Math.sin(s.theta), cp = Math.cos(s.psi), sp = Math.sin(s.psi), cr = Math.cos(s.phi), sr = Math.sin(s.phi);
  const f = [ct * cp, ct * sp, st];
  const r0 = [-sp, cp, 0], u0 = [-st * cp, -st * sp, ct];
  const r = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, -u0[2] * sr];
  const u = [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr];

  const a = [s.vx - s.wind.x, s.vy - s.wind.y, s.vz - s.wind.z];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  s.tas = Math.max(Math.hypot(a[0], a[1], a[2]), 0.1);
  const forward = dot(a, f);
  s.alpha = s.tas > 5 ? Math.atan2(-dot(a, u), Math.max(forward, 1)) : 0;
  s.beta = s.tas > 5 ? Math.asin(clamp(dot(a, r) / s.tas, -1, 1)) : 0;
  const ias = Math.max(forward, 0);
  s.iasRate += ((ias - s.ias) / DT - s.iasRate) * clamp(DT * 1.4, 0, 1);
  s.ias = ias;

  const qbar = 0.5 * RHO * s.tas * s.tas;
  const ratio = (16 * (s.h + A350.wingHeight)) / A350.span;
  const ground = (ratio * ratio) / (1 + ratio * ratio); // induced drag left in ground effect
  let cl = liftCoefficient(s, s.alpha) * (1 + 0.06 * Math.exp(-s.h / 14));
  const cd = A350.cd0 + flapValue(A350.cdFlaps, s.flapPos) + A350.cdGear * s.gear + A350.cdSpoiler * s.spoiler + A350.inducedK * cl * cl * ground;
  cl *= 1 - 0.72 * s.spoiler;
  const lift = qbar * A350.wingArea * cl, drag = qbar * A350.wingArea * cd;
  const v = [a[0] / s.tas, a[1] / s.tas, a[2] / s.tas];
  const uv = dot(u, v);
  const side = -qbar * A350.wingArea * 0.75 * s.beta;
  const thrusts = s.engines.map((e) => {
    const t = thrust(e, s.tas);
    return s.reversePos > 0 && !e.failed ? t * lerp(1, -0.34, s.reversePos) : t;
  });
  const push = thrusts[0] + thrusts[1];

  // Main legs: spring and damper. The struts carry load whenever they are compressed.
  const overRunway = Math.abs(s.y) <= rw.width / 2 + 4 && s.x >= -5 && s.x <= rw.length + 60;
  let normal = 0;
  if (s.h < 0) normal = Math.max(0, -STRUT_K * s.h - STRUT_C * s.vz * (s.vz > 0 ? 1.5 : 1));
  const weight = s.mass * G;
  const load = clamp(normal / weight, 0, 1.5);

  const force = [0, 0, 0];
  for (let i = 0; i < 3; i++) force[i] = lift * (u[i] - uv * v[i]) - drag * v[i] + side * r[i] + push * f[i];
  s.nz = (lift * (u[2] - uv * v[2]) + normal) / weight;
  force[2] += normal - weight;

  // Tyres: rolling resistance and brakes along the heading, cornering force across it.
  const grip = s.weather.snow ? 0.15 : s.wet ? 0.2 : 0.4; // packed snow, water, dry
  const along = s.vx * cp + s.vy * sp, across = -s.vx * sp + s.vy * cp;
  let ax = force[0] / s.mass, ay = force[1] / s.mass;
  const az = force[2] / s.mass;
  if (load > 0 && s.gear > 0.99) {
    const slip = Math.atan2(across, Math.max(Math.abs(along), 3));
    const cornering = -clamp(slip / 0.09, -1, 1) * grip * 1.25 * normal / s.mass;
    const resist = (0.014 + grip * s.brake) * normal / s.mass;
    const hold = Math.min(resist, Math.abs(along) / DT); // never push backwards through zero
    ax += -Math.sign(along) * hold * cp - cornering * sp;
    ay += -Math.sign(along) * hold * sp + cornering * cp;
  }

  const sinkBefore = s.vz;
  s.vx += ax * DT; s.vy += ay * DT; s.vz += az * DT;
  attitude(s, qbar, clamp(load, 0, 1));
  yaw(s, qbar, thrusts, clamp(load, 0, 1), s.weather.snow ? 0.5 : s.wet ? 0.6 : 1);
  const hBefore = s.h;
  s.decel = -(ax * cp + ay * sp);
  s.x += s.vx * DT; s.y += s.vy * DT; s.h += s.vz * DT;
  s.gs = Math.hypot(s.vx, s.vy);
  s.strut = clamp(-s.h, 0, A350.strutTravel);

  towerOrders(s, DT, events);
  if (advance(s)) events.push({ type: "leg", leg: s.leg });
  if (s.leg === "final") s.psi = wrap(s.psi); // a whole turn has been flown
  contact(s, hBefore, sinkBefore, overRunway, events);
  callouts(s, hBefore, events);
  outcome(s, rw, events);
  return events;
}

/** A departure ends on the new heading, or higher up if the turn was never flown. */
function climbedOut(s) {
  if ((s.mode !== "takeoff" || s.leg) && !s.goAround) return false;
  if (s.engines.some((e) => e.failed)) return s.h > 800 * FT;
  if (s.mode !== "takeoff") return s.h > 1500 * FT;
  return s.h > 3500 * FT || (s.h > 1500 * FT && onHeading(s));
}
export const onHeading = (s) => Math.abs(s.psi - s.turnTo) < 6 * DEG;

const end = (s, events, type, extra = {}) => { s.finished = true; events.push({ type, ...extra }); };
function crash(s, reason, events) { s.crashed = reason; end(s, events, "crash", { reason }); }

function contact(s, hBefore, sink, onRunway, events) {
  if (s.h < 0 && !s.onGround) {
    const fpm = Math.round(-sink / FPM);
    if (!onRunway) return crash(s, s.x < 0 ? "short" : s.x > RUNWAYS[s.runway].length ? "overrun" : "off-runway", events);
    if (s.mode === "landing" && sentAround(s)) return crash(s, "occupied", events); // somebody is still on the runway
    if (s.gear < 0.99) return crash(s, "gear-up", events);
    if (fpm > 1100) return crash(s, "impact", events);
    if (Math.abs(s.phi) > 9 * DEG) return crash(s, "wing-strike", events);
    const info = { fpm, x: s.x, y: s.y, ias: s.ias, theta: s.theta, phi: s.phi, drift: s.psi - Math.atan2(s.vy, s.vx) };
    events.push({ type: s.touched ? "bounce" : "touchdown", ...info });
    s.onGround = true;
    s.touched = true;
  } else if (s.onGround && s.h > 0.12) {
    s.onGround = false;
    if (s.mode === "takeoff" && !s.lifted) { s.lifted = true; events.push({ type: "liftoff", ias: s.ias, theta: s.theta, x: s.x }); }
  }
  if (s.h < 1.5 && s.theta > A350.tailStrikePitch && !s.tailStrike && s.gs > 20) {
    s.tailStrike = true;
    events.push({ type: "tail-strike" });
  }
}

function callouts(s, hBefore, events) {
  const say = (key, text = key) => { if (!s.called[key]) { s.called[key] = true; events.push({ type: "callout", text: String(text) }); } };
  if (s.mode === "landing") {
    if (s.flareHeight === null && s.h < 50 * FT && s.vz < 0) s.flareHeight = s.h;
    if (!s.goAround && s.vz < 0) {
      for (const ft of HEIGHT_CALLS) if (hBefore > ft * FT && s.h <= ft * FT) say(ft);
      if (s.h <= MINIMUM) say("MINIMUM");
      if (s.h < 20 * FT) say("RETARD");
    }
    if (s.onGround && s.spoiler > 0.8) say("SPOILERS");
    if (s.onGround && s.reversePos > 0.9) say("REVERSE GREEN");
    if (s.onGround && s.gs < 70 * KT) say("SEVENTY KNOTS");
  } else {
    if (s.ias > 100 * KT) say("ONE HUNDRED");
    if (s.ias > s.speeds.v1) say("V1");
    if (s.ias > s.speeds.vr) say("ROTATE");
    if (s.lifted && s.h > 8 && s.vz > 1) say("POSITIVE CLIMB");
    // With both engines the departure turns; with one it goes straight ahead.
    if (!s.leg && s.lifted && s.h > TURN_ABOVE && !s.engines.some((e) => e.failed)) s.turning = true;
  }
  const over = s.ias > A350.vfe[s.flaps] + 4 * KT || (s.gear > 0.05 && s.ias > A350.vle + 4 * KT);
  if (over && !s.overspeed) events.push({ type: "overspeed" });
  s.overspeed = over;
}

function outcome(s, rw, events) {
  if (s.finished) return;
  if (s.onGround) {
    if (Math.abs(s.y) > rw.width / 2 + 4) return crash(s, "off-runway", events);
    if (s.x > rw.length + 60) return crash(s, "overrun", events);
    const rolling = s.mode === "landing" ? s.gs < 60 * KT : s.lever < 0.05 && s.called["ONE HUNDRED"] && s.gs < 3 * KT;
    if (rolling && s.touched) return end(s, events, "stopped");
  } else if (climbedOut(s)) return end(s, events, "climbed");
  else if (s.mode === "landing" && !s.goAround && !s.touched && (!s.leg || s.leg === "final") && s.x > rw.length) return end(s, events, "missed");
  if (Math.abs(s.y) > (s.route ? 12000 : s.turning || s.leg ? 9000 : 2500) || Math.abs(s.x) > 22000 || s.h < -3) crash(s, s.h < -3 ? "impact" : "lost", events);
}
