/** Values set by the on-screen controls and read by the simulation. */
export function createTouch() {
  const t = { pitch: 0, roll: 0, rudder: 0, brake: 0, lever: null };
  const pending = new Set();
  return {
    set(values) { Object.assign(t, values); },
    press(name) { pending.add(name); },
    addTo(c, invertPitch) {
      c.pitch += t.pitch * (invertPitch ? -1 : 1); c.roll += t.roll; c.rudder += t.rudder; c.brake = Math.max(c.brake, t.brake);
      if (t.lever !== null) { c.lever = t.lever; t.lever = null; } // sent once, so the speed assist is not switched off again and again
      for (const name of pending) c[name] = true;
      pending.clear();
      return c;
    },
    clear() { Object.assign(t, { pitch: 0, roll: 0, rudder: 0, brake: 0, lever: null }); pending.clear(); },
  };
}
