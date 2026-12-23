import * as THREE from "three";

// Landing gear: two six-wheel main legs that fold inward under the wing and a nose leg that folds forward.
const V = (forward, right, up) => new THREE.Vector3(right, up, -forward), clamp = (v, a, b) => Math.min(Math.max(v, a), b), ease = (k) => k * k * (3 - 2 * k);
const HANG = 0.42, R = 0.7, NR = 0.53; // how far an unloaded leg stretches, wheel radii

export function buildGear(group, { fine = true, paint, chrome, rubber, bay }) {
  const steel = paint, tube = (parent, a, b, r, m = steel, r2 = r) => { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, d.length(), fine ? 24 : 14), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(o); return o; };
  const slab = (parent, w, h, l, x, y, z, m = steel) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); parent.add(o); return o; };
  const spinning = [];
  /** Tyre with rounded shoulders and grooves, and a dished hub with a bright rim. */
  const wheel = (parent, r, w, x, y, z) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); const h = w / 2, lathe = (points, m) => { const o = new THREE.Mesh(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), fine ? 56 : 28).rotateZ(Math.PI / 2), m); g.add(o); };
    const grooves = [-0.5, -0.17, 0.17, 0.5].flatMap((q) => [[r, q * h - 0.014], [r - 0.018, q * h - 0.01], [r - 0.018, q * h + 0.01], [r, q * h + 0.014]]);
    lathe([[r * 0.56, -h * 0.86], [r * 0.7, -h], [r * 0.88, -h * 0.94], [r * 0.975, -h * 0.74], ...grooves, [r * 0.975, h * 0.74], [r * 0.88, h * 0.94], [r * 0.7, h], [r * 0.56, h * 0.86]], rubber);
    lathe([[0.001, -h * 0.62], [r * 0.2, -h * 0.62], [r * 0.26, -h * 0.35], [r * 0.46, -h * 0.35], [r * 0.52, -h * 0.84], [r * 0.57, -h * 0.86], [r * 0.57, h * 0.86], [r * 0.52, h * 0.84], [r * 0.46, h * 0.35], [r * 0.26, h * 0.35], [r * 0.2, h * 0.62], [0.001, h * 0.62]], steel);
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; slab(g, 0.012, r * 0.13, r * 0.13, s * h * 0.36, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, rubber); }
    spinning.push([g, r]);
  };

  const mains = [-1, 1].map((side) => {
    // `leg` turns about the trunnion in the wing root; the piston and the bogie hang from it
    const top = 3.72, leg = new THREE.Group(); leg.position.copy(V(0.1, side * 5.35, top)); group.add(leg);
    tube(leg, new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, -1.75, 0), 0.23, steel, 0.27); tube(leg, new THREE.Vector3(0, -1.6, 0), new THREE.Vector3(0, -1.82, 0), 0.27);
    tube(leg, new THREE.Vector3(0, 0.05, -1.1), new THREE.Vector3(0, 0.05, 1.1), 0.16); // trunnion beam
    tube(leg, new THREE.Vector3(0, -0.02, -1), new THREE.Vector3(0, -1.45, -0.16), 0.085); tube(leg, new THREE.Vector3(0, -0.02, 1), new THREE.Vector3(0, -1.45, 0.16), 0.085); // drag braces
    for (const x of [-0.27, 0.27]) tube(leg, new THREE.Vector3(x, -0.2, 0.12), new THREE.Vector3(x * 0.9, -1.9, 0.14), 0.022, rubber); // hoses
    // Tall door carried by the leg on its outer side
    const door = slab(leg, 0.05, 2.35, 1.75, side * 0.5, -0.5, 0, bay); door.rotation.z = side * 0.05; for (const y of [0.15, -1.15]) tube(leg, new THREE.Vector3(side * 0.2, y, 0), new THREE.Vector3(side * 0.5, y, 0), 0.035);
    const piston = new THREE.Group(); leg.add(piston); tube(piston, new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(0, R - top + 0.1, 0), 0.155, chrome); tube(piston, new THREE.Vector3(0, R - top + 0.36, 0), new THREE.Vector3(0, R - top - 0.02, 0), 0.23);
    // Scissor links behind the piston
    const link = (y0, y1, z0, z1, p) => { for (const x of [-0.11, 0.11]) tube(p, new THREE.Vector3(x, y0, z0), new THREE.Vector3(x * 0.6, y1, z1), 0.045); }; link(-1.72, -2.12, 0.22, 0.62, leg); link(R - top + 0.3, -2.12 + 0.02, 0.2, 0.62, piston);
    const bogie = new THREE.Group(); bogie.position.y = R - top; piston.add(bogie); tube(bogie, new THREE.Vector3(0, 0, -1.72), new THREE.Vector3(0, 0, 1.72), 0.15); 
    for (const z of [-1.5, 0, 1.5]) { tube(bogie, new THREE.Vector3(-0.95, 0, z), new THREE.Vector3(0.95, 0, z), 0.085); for (const x of [-0.72, 0.72]) wheel(bogie, R, 0.52, x, 0, z); for (const x of [-0.36, 0.36]) tube(bogie, new THREE.Vector3(x, -0.17, z), new THREE.Vector3(x, -0.17, z + (z > 0 ? -1.2 : 1.2)), 0.025); }
    tube(piston, new THREE.Vector3(0, R - top + 0.75, -0.18), new THREE.Vector3(0, R - top + 0.1, -0.95), 0.05, chrome); // pitch trimmer
    // Side stay from the fuselage; drawn separately because its upper end stays put
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1, 20), steel); group.add(stay);
    // Belly door: opens while the leg is moving
    const hinge = new THREE.Group(); hinge.position.copy(V(-0.1, side * 0.35, 2.12)); group.add(hinge); slab(hinge, 2.5, 0.05, 3.9, side * 1.25, 0, 0, bay);
    return { side, leg, piston, bogie, stay, hinge, root: V(0.1, side * 2.9, 3.5) };
  });

  const nTop = 3.35, nose = new THREE.Group(); nose.position.copy(V(30, 0, nTop)); group.add(nose);
  tube(nose, new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, -1.6, 0), 0.13, steel, 0.16); tube(nose, new THREE.Vector3(0, -1.42, 0), new THREE.Vector3(0, -1.62, 0), 0.18); for (const x of [-0.3, 0.3]) tube(nose, new THREE.Vector3(x, 0.05, -1.25), new THREE.Vector3(x * 0.3, -1.05, -0.05), 0.05); tube(nose, new THREE.Vector3(-0.45, 0.05, 0), new THREE.Vector3(0.45, 0.05, 0), 0.09);
  const foot = new THREE.Group(); nose.add(foot); tube(foot, new THREE.Vector3(0, -1.1, 0), new THREE.Vector3(0, NR - nTop, 0), 0.09, chrome); tube(foot, new THREE.Vector3(0, NR - nTop + 0.24, 0), new THREE.Vector3(0, NR - nTop - 0.1, 0), 0.125); tube(foot, new THREE.Vector3(-0.42, NR - nTop, 0), new THREE.Vector3(0.42, NR - nTop, 0), 0.075); for (const x of [-0.36, 0.36]) wheel(foot, NR, 0.38, x, NR - nTop, 0);
  tube(nose, new THREE.Vector3(0, -1.55, 0.15), new THREE.Vector3(0, -1.95, 0.45), 0.045); tube(foot, new THREE.Vector3(0, NR - nTop + 0.2, 0.12), new THREE.Vector3(0, -1.95, 0.45), 0.045);
  for (const x of [-0.24, 0.24]) { const lamp = tube(nose, new THREE.Vector3(x, -0.95, -0.12), new THREE.Vector3(x, -0.95, -0.24), 0.1, chrome); lamp.name = "lamp"; } slab(nose, 0.5, 0.06, 0.08, 0, -0.95, -0.08);
  const leaves = [-1, 1].map((side) => { const h = new THREE.Group(); h.position.copy(V(31.1, side * 0.62, 2.95)); group.add(h); slab(h, 0.62, 0.04, 2.6, -side * 0.31, 0, 0, bay); return { side, h }; });

  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let rolled = 0, last = null;
  return {
    /** `lift`: height of the wheels above the ground. */
    update(s, lift) {
      const down = ease(clamp((s.gear - 0.12) / 0.76, 0, 1)), shown = s.gear > 0.01, air = clamp(lift / HANG, 0, 1), moving = s.gear > 0.01 && s.gear < 0.99 ? Math.min(1, s.gear / 0.12, (1 - s.gear) / 0.12) : 0;
      if (last !== null && s.x !== last && lift < 0.05) rolled += s.x - last; last = s.x;
      for (const m of mains) {
        m.leg.visible = m.stay.visible = shown; m.leg.rotation.z = m.side * -(1 - down) * 86 * Math.PI / 180;
        m.piston.position.y = -HANG * air * down; m.bogie.rotation.x = (1 - air) * -s.theta + air * 0.2 * down; // the rear wheels hang low and touch first
        m.hinge.visible = moving > 0; m.hinge.rotation.z = -m.side * moving * 1.35;
        a.copy(m.root); m.leg.updateMatrix(); b.set(0, -1.25, 0).applyMatrix4(m.leg.matrix); m.stay.position.copy(a).lerp(b, 0.5); m.stay.scale.y = a.distanceTo(b); m.stay.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
      }
      nose.visible = shown; nose.rotation.x = (1 - down) * 98 * Math.PI / 180; foot.position.y = -0.3 * air * down;
      for (const l of leaves) { l.h.visible = shown; l.h.rotation.z = l.side * -Math.min(1, s.gear / 0.12) * 1.5; }
      for (const [g, r] of spinning) g.rotation.x = -((rolled / r) % (2 * Math.PI));
    },
  };
}
