import { neutralControls } from "../sim/step.js";

const HELD = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyQ", "KeyE", "KeyW", "KeyS", "Space"]);
const PRESS = { KeyF: "flapsDown", KeyV: "flapsUp", KeyG: "gear", KeyB: "spoiler", KeyR: "reverse", KeyT: "toga" };

/** Turns key events into the controls object the simulation reads. Up arrow raises the nose. */
export function createKeyboard(target, { invertPitch = false } = {}) {
  const held = new Set();
  const pending = new Set();
  const down = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (HELD.has(e.code)) { held.add(e.code); e.preventDefault(); }
    else if (PRESS[e.code]) { if (!e.repeat) pending.add(PRESS[e.code]); e.preventDefault(); }
  };
  const up = (e) => held.delete(e.code);
  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  const axis = (plus, minus) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0);
  return {
    read() {
      const c = neutralControls();
      c.pitch = axis("ArrowUp", "ArrowDown") * (invertPitch ? -1 : 1);
      c.roll = axis("ArrowRight", "ArrowLeft");
      c.rudder = axis("KeyE", "KeyQ");
      c.throttle = axis("KeyW", "KeyS");
      c.brake = held.has("Space") ? 1 : 0;
      for (const name of pending) c[name] = true;
      pending.clear();
      return c;
    },
    releaseAll() { held.clear(); pending.clear(); },
    dispose() { target.removeEventListener("keydown", down); target.removeEventListener("keyup", up); },
  };
}
