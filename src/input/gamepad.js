// Standard mapping: https://w3c.github.io/gamepad/#remapping
const PRESS = { 0: "reverse", 2: "spoiler", 3: "gear", 14: "flapsUp", 15: "flapsDown", 11: "toga" };
const DEAD = 0.12;
const axis = (v = 0) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD));

/** Reads the first standard gamepad once per frame. `list` returns the browser's gamepads. */
export function createGamepad(list) {
  let before = new Set(), pad = null;
  const pending = new Set();
  return {
    /** Returns the buttons that went down since the last call, or null without a gamepad. */
    poll() {
      pad = [...(list() ?? [])].find((p) => p?.connected && p.mapping === "standard") ?? null;
      if (!pad) { before = new Set(); return null; }
      const down = new Set(pad.buttons.flatMap((b, i) => (b.pressed ? [i] : []))), fresh = new Set([...down].filter((i) => !before.has(i)));
      before = down;
      for (const i of fresh) if (PRESS[i]) pending.add(PRESS[i]);
      return fresh;
    },
    active: () => Boolean(pad && (pad.buttons.some((b) => b.pressed) || pad.axes.some((v) => Math.abs(v) > 0.35))),
    look: () => (pad ? [axis(pad.axes[2]), axis(pad.axes[3])] : [0, 0]),
    addTo(c, invertPitch) {
      if (!pad) return c;
      const value = (i) => pad.buttons[i]?.value ?? 0;
      c.roll += axis(pad.axes[0]); c.pitch += -axis(pad.axes[1]) * (invertPitch ? -1 : 1);
      c.rudder += value(5) - value(4); c.throttle += value(7) - value(6); c.brake = Math.max(c.brake, value(1));
      for (const name of pending) c[name] = true;
      pending.clear();
      return c;
    },
    clear() { pending.clear(); },
  };
}
