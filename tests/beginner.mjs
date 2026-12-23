import { step, neutralControls } from "../src/sim/step.js";
import { flightDirector, nextAction } from "../src/sim/guidance.js";
import { DEG } from "../src/sim/units.js";

// A beginner on the keyboard: full key presses only, follows the bars and the prompts, reacts late.
export function beginner(s, react = 24) {
  let c = neutralControls(), ev = [];
  for (let i = 0; i < 260 * 120 && !s.finished; i++) {
    if (i % react === 0) {
      c = neutralControls();
      const fd = flightDirector(s), a = nextAction(s);
      if (fd) { c.pitch = Math.abs(fd.pitch) > 0.3 ? Math.sign(fd.pitch) : 0; c.roll = Math.abs(fd.roll) > 0.3 ? Math.sign(fd.roll) : 0; }
      if (a === "gearDown") c.gear = true;
      if (a === "flaps3" || a === "flapsFull") c.flapsDown = true;
      if (a === "armSpoiler") c.spoiler = true;
      if (a === "reverse") c.reverse = true;
      if (a === "goAround") c.toga = true;
      if (a === "goAroundPitch") c.pitch = 1;
      if (a === "flapsUp") c.flapsUp = true;
      if (a === "gearUp") c.gear = true;
      if (a === "setThrust") c.throttle = 1;
      if (a === "climbThrust") c.throttle = -1;
      if (a === "rotate") c.pitch = s.q < 3 * DEG ? 1 : 0;
      if (a === "reject") { c.throttle = -1; c.brake = 1; if (s.lever < 0.05 && !s.reverse) c.reverse = true; }
      if (a === "windshear") c.toga = true;
      if (a === "flareIdle" || a === "idle") c.throttle = -1;
      if (a === "flareIdle" || a === "flareHold") c.pitch = s.vz < -1.4 && s.q < 0.02 ? 1 : 0;
      if (s.onGround && !s.finished) { const ahead = s.y + s.vy * 2.5; c.roll = ahead > 1.5 ? -1 : ahead < -1.5 ? 1 : 0; }
    }
    ev.push(...step(s, c)); for (const k of ["gear", "flapsDown", "flapsUp", "spoiler", "reverse", "toga"]) c[k] = false;
  }
  return { ev, touchdown: ev.find((e) => e.type === "touchdown") };
}
