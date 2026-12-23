import { clamp } from "../sim/units.js";
import { createGamepad } from "./gamepad.js";
import { createKeyboard } from "./keyboard.js";
import { createTouch } from "./touch.js";

/** Keyboard, touch and gamepad together, as one controls object. */
export function createInputs(target, { invertPitch = false, gamepads = () => [] } = {}) {
  const keys = createKeyboard(target, { invertPitch }), pad = createGamepad(gamepads), touch = createTouch();
  return {
    pad, touch,
    read() {
      const c = touch.addTo(pad.addTo(keys.read(), invertPitch), invertPitch);
      for (const k of ["pitch", "roll", "rudder", "throttle"]) c[k] = clamp(c[k], -1, 1);
      return c;
    },
    releaseAll() { keys.releaseAll(); pad.clear(); touch.clear(); },
    dispose() { keys.dispose(); },
  };
}
