import * as THREE from "three";

// Wings and tail of the player's aircraft, cut into the pieces that move on the real one: slats, flaps, ailerons,
// spoilers, elevators and rudder. Everything is described in metres as forward, right, up from the main wheels.
const V = (forward, right, up) => new THREE.Vector3(right, up, -forward);
const mix = (a, b, k) => a + (b - a) * k;

/** Half thickness and camber of the section at a fraction of the chord, for a thickness of 1. */
const thick = (c) => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
const camber = (c) => 0.14 * Math.sin(Math.PI * c) * (0.4 + 0.9 * c);

/** Smooth curve through rows of [span, ...values], keeping the slope of the straight part before it. */
function through(rows, x) {
  let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
  const a = rows[Math.max(i - 1, 0)], b = rows[i], c = rows[i + 1], d = rows[Math.min(i + 2, rows.length - 1)], w = c[0] - b[0], t = (x - b[0]) / w, t2 = t * t, t3 = t2 * t;
  return b.slice(1).map((v, k) => { const n = k + 1, m0 = ((c[n] - a[n]) / (c[0] - a[0])) * w, m1 = ((d[n] - b[n]) / (d[0] - b[0])) * w; return v * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[n] * (3 * t2 - 2 * t3) + m1 * (t3 - t2); });
}

// The wing seen from above: straight swept leading edge, trailing edge with a kink behind the engine, then the long tip that curves up and back.
const TIP = [[23, -5.4, -9.95, 6.82], [25, -6.8, -10.68, 7.225], [27, -8.2, -11.42, 7.68], [28.8, -9.6, -12.15, 8.2], [30.2, -10.95, -12.9, 8.8], [31.3, -12.35, -13.75, 9.55], [32, -13.65, -14.6, 10.4], [32.35, -14.75, -15.25, 11.15]];
const rise = (r) => 3.95 + 0.085 * (r - 3) + 0.0029 * (r - 3) ** 2;
export function wing(r) {
  if (r <= 25) { const te = r < 11 ? mix(-5.1, -5.55, (r - 3) / 8) : mix(-5.55, -10.68, (r - 11) / 14), glove = r < 6 ? ((6 - r) / 3) ** 2 * 0.9 : 0; return { le: 8.6 - 0.7 * (r - 3) + glove, te, up: rise(r), t: mix(0.135, 0.1, Math.min(r / 14, 1)), twist: mix(0.055, -0.01, r / 25) }; }
  const [le, te, up] = through(TIP, r); return { le, te, up, t: mix(0.1, 0.085, (r - 25) / 7.35), twist: -0.01 };
}
const tailplane = (r) => { const k = r / 9.35, end = Math.max(0, (k - 0.9) / 0.1); return { le: -28.5 - 6.3 * k - 1.1 * end ** 2.4, te: -35.1 - 2.1 * k, up: 6.95 + 0.105 * r, t: 0.1, twist: 0 }; };
const fin = (h) => { const k = (h - 7.2) / 9.8, end = Math.max(0, (k - 0.86) / 0.14), root = Math.max(0, 1 - (h - 7.2) / 2.2); return { le: -24.6 - 9.4 * k - 1.5 * end ** 2.4 + 1.9 * root ** 2, te: -34.7 - 3.2 * k, up: 0, t: 0.1, twist: 0 }; };

/** Turns span, chord fraction and height above the chord line into a point. */
function space(shape, side, upright) {
  return (r, c, lift) => {
    const s = shape(r), chord = s.le - s.te, turn = (0.25 - c) * chord * s.twist, d = 0.02, slope = Math.atan2(shape(r + d).up - shape(r - d).up, 2 * d), z = lift * chord * s.t + turn, f = s.le - chord * c;
    return upright ? V(f, z, r) : V(f, side * (r - z * Math.sin(slope)), s.up + z * Math.cos(slope));
  };
}

/** A closed piece of a lifting surface between two span stations and two chord fractions. `nose` rounds its front, `shrink` leaves gaps at the ends. */
function piece(at, r0, r1, c0, c1, { nose = false, rows = 8, cols = 18, thin = null, symmetric = false, inset = 1 } = {}) {
  const pos = [], uv = [], index = [], ring = [];
  const cs = Array.from({ length: cols + 1 }, (_, i) => mix(c0, c1, c0 === 0 ? (i / cols) ** 2 : i / cols)), bend = symmetric ? () => 0 : camber;
  const half = (c) => { const k = (c - c0) / (c1 - c0); return thick(Math.min(c, 1)) * (nose ? Math.sqrt(Math.min(1, k / 0.22 + 0.01)) * 0.97 : inset); };
  for (const c of cs) ring.push([c, thin ? bend(c) + thick(c) + thin[1] : bend(c) + half(c)]); for (const c of [...cs].reverse()) ring.push([c, thin ? bend(c) + thick(c) + thin[0] : bend(c) - half(c)]);
  // Upper and lower skins and the closing walls have their own points, so that their edges stay sharp
  const n = cols + 1, strips = [[0, n - 1], [n, 2 * n - 1]], put = (r, [c, z]) => { const p = at(r, c, z); pos.push(p.x, p.y, p.z); uv.push(c, r); return pos.length / 3 - 1; };
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d);
  for (const [a, b] of strips) { const w = b - a + 1, first = pos.length / 3; for (let k = 0; k <= rows; k++) for (let i = a; i <= b; i++) put(mix(r0, r1, k / rows), ring[i]); for (let k = 1; k <= rows; k++) for (let i = 1; i < w; i++) quad(first + (k - 1) * w + i - 1, first + (k - 1) * w + i, first + k * w + i, first + k * w + i - 1); }
  for (const [i, j] of [[n - 1, n], [2 * n - 1, 0]]) { const first = pos.length / 3; for (let k = 0; k <= rows; k++) { put(mix(r0, r1, k / rows), ring[i]); put(mix(r0, r1, k / rows), ring[j]); } for (let k = 1; k <= rows; k++) quad(first + k * 2 - 2, first + k * 2 - 1, first + k * 2 + 1, first + k * 2); }
  for (const r of [r0, r1]) { const first = pos.length / 3; for (const q of ring) put(r, q); for (let i = 1; i < n; i++) quad(first + i - 1, first + i, first + 2 * n - 1 - i, first + 2 * n - i); }
  // Left and right pieces run round in opposite directions; make every face look outward
  const corner = (i) => new THREE.Vector3().fromArray(pos, i * 3); let volume = 0; for (let i = 0; i < index.length; i += 3) volume += corner(index[i]).cross(corner(index[i + 1])).dot(corner(index[i + 2])); if (volume < 0) index.reverse();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  // Round the front: upper and lower skin share their shading where they meet
  if (c0 === 0 || nose) { const q = g.attributes.normal, lower = n * (rows + 1), v = new THREE.Vector3(), w = new THREE.Vector3(); for (let k = 0; k <= rows; k++) { const a = k * n, b = lower + k * n + n - 1; v.fromBufferAttribute(q, a).add(w.fromBufferAttribute(q, b)).normalize(); q.setXYZ(a, v.x, v.y, v.z); q.setXYZ(b, v.x, v.y, v.z); } }
  return g;
}

/** Hangs a piece on a hinge that runs along the span. `set(angle, back, down)`: positive angles lower the rear edge. */
function hinged(parent, geometry, material, at, r0, r1, c, z = 0) {
  const a = at(r0, c, z), axis = at(r1, c, z).sub(a).normalize(), pivot = new THREE.Group(), aft = V(-1, 0, 0), below = V(0, 0, -1), mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(a).negate(); pivot.position.copy(a); pivot.add(mesh); parent.add(pivot); const home = a.clone();
  // Whichever way the span runs, turning must take the rear edge down
  const sense = new THREE.Vector3().crossVectors(axis, aft).dot(below) >= 0 ? 1 : -1;
  return { pivot, set(angle, back = 0, down = 0) { pivot.quaternion.setFromAxisAngle(axis, angle * sense); pivot.position.copy(home).addScaledVector(aft, back).addScaledVector(below, down); } };
}

const GAP = 0.035, D = Math.PI / 180;
/** Flap and slat angles for positions 0, 1, 2, 3, FULL. */
const FLAP = [0, 0, 15, 25, 36], SLAT = [0, 16, 20, 23, 26], DROOP = [0, 0, 5, 8, 10];
const between = (list, v) => { const i = Math.min(Math.floor(v), list.length - 2); return mix(list[i], list[i + 1], v - i); };

export function buildWings(group, { fine = true, skin, panel, tip, metal, finish }) {
  const sides = [-1, 1].map((side) => {
    const at = space(wing, side), add = (g, m = skin) => { const o = new THREE.Mesh(g, m); group.add(o); return o; };
    const CUT = 0.75, INNER = [3.15, 10.75], OUTER = [10.75, 20.6], AILERONS = [[20.6, 23.6], [23.6, 26.4]], SLATS = [[3.9, 8.9], [12.1, 15.3], [15.3, 18.5], [18.5, 21.7], [21.7, 24.9], [24.9, 27.4]];
    // Fixed box, in two parts so that the kink stays crisp; slats cover its nose
    add(piece(at, 1.5, 11, 0.115, CUT, { rows: fine ? 24 : 12, cols: fine ? 36 : 22 })); add(piece(at, 11, 27.4, 0.115, CUT, { rows: fine ? 30 : 18, cols: fine ? 36 : 22 })); add(piece(at, 3.9, 27.4, 0.03, 0.12, { rows: 16, cols: 6, inset: 0.78 }), metal);
    add(piece(at, 1.5, INNER[0], CUT, 1, { rows: 3 })); add(piece(at, AILERONS[1][1], 27.4, CUT, 1, { rows: 2 })); add(piece(at, 27.4, 32.35, 0, 1, { rows: fine ? 56 : 26, cols: fine ? 40 : 26 }), tip);
    // The nose between slats
    for (const [a, b] of [[1.5, 3.9], [8.9, 12.1]]) add(piece(at, a, b, 0, 0.115, { rows: 4, cols: fine ? 18 : 10 }));
    const slats = SLATS.map(([a, b]) => { const g = piece(at, a + GAP, b - GAP, 0, 0.115, { rows: 5, cols: fine ? 18 : 10 }); return hinged(group, g, metal, at, a, b, 0.13, -0.6); });
    const flaps = [INNER, OUTER].map(([a, b]) => hinged(group, piece(at, a + GAP, b - GAP, 0.67, 1, { nose: true, rows: 12, cols: 16 }), skin, at, a, b, 0.76, -0.6));
    const ailerons = AILERONS.map(([a, b]) => hinged(group, piece(at, a + GAP, b - GAP, CUT + 0.004, 1, { rows: 5 }), panel, at, a, b, CUT, 0));
    const spoilers = [[3.7, 7], [7, 10.6], [11.1, 13], [13, 14.9], [14.9, 16.8], [16.8, 18.7], [18.7, 20.5]].map(([a, b]) => hinged(group, piece(at, a + GAP, b - GAP, 0.63, 0.785, { thin: [-0.02, 0.022], rows: 4, cols: 5 }), panel, at, a, b, 0.63, thick(0.63) + camber(0.63)));
    // Fairings over the flap tracks: canoe shapes under the wing whose rear half follows the flap
    const canoe = (length, w, h) => new THREE.LatheGeometry(new THREE.SplineCurve([[0.001, 0], [0.42, 0.07], [0.78, 0.2], [1, 0.42], [0.86, 0.68], [0.45, 0.89], [0.001, 1]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(fine ? 28 : 12).map((p) => p.setX(Math.max(p.x, 0.001))), fine ? 32 : 18).rotateX(Math.PI / 2).scale(w, h, length); // points aft
    const tracks = [[6.7, 0], [13.6, 1], [18.2, 1]].map(([r, k]) => {
      const s = wing(r), chord = s.le - s.te, length = chord * 0.62, start = at(r, 0.5, -0.62), pivot = new THREE.Group(); pivot.position.copy(start); const m = new THREE.Mesh(canoe(length + 0.6, 0.27, 0.42), skin); pivot.add(m); group.add(pivot);
      return { k, set: (angle) => { pivot.rotation.x = 0.03 + angle * 0.5; } };
    });
    const tail = space(tailplane, side); add(piece(tail, 0.3, 9.35, 0, 0.7, { rows: fine ? 40 : 24, cols: fine ? 28 : 18, symmetric: true })); add(piece(tail, 0.3, 1.5, 0.7, 1, { rows: 2, symmetric: true })); add(piece(tail, 8.75, 9.35, 0.7, 1, { rows: 6, symmetric: true }));
    const elevator = hinged(group, piece(tail, 1.5 + GAP, 8.75 - GAP, 0.705, 1, { rows: 6, symmetric: true }), panel, tail, 1.5, 8.75, 0.7);
    return { side, slats, flaps, ailerons, spoilers, tracks, elevator };
  });
  // The fin's paint is laid on flat, so that taper does not squeeze the picture
  const up = space(fin, 1, true), flat = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getZ(i) - 23.6) / 14.6, (p.getY(i) - 7.4) / 9.6); return g; };
  for (const q of [[7.2, 17, 0, 0.68, 26], [7.2, 8.7, 0.68, 1, 3], [16.2, 17, 0.68, 1, 7]]) group.add(new THREE.Mesh(flat(piece(up, q[0], q[1], q[2], q[3], { rows: q[4], cols: fine ? 30 : 18, symmetric: true })), finish));
  const rudder = hinged(group, flat(piece(up, 8.7 + GAP, 16.2 - GAP, 0.685, 1, { rows: 8, symmetric: true })), finish, up, 8.7, 16.2, 0.68);

  return {
    /** Moves everything to match the state of the flight. */
    update(s) {
      const flap = between(FLAP, s.flapPos) * D, slat = between(SLAT, s.flapPos) * D, droop = between(DROOP, s.flapPos) * D, roll = s.stick?.roll ?? 0, pitch = s.stick?.pitch ?? 0, yaw = s.stick?.rudder ?? 0, out = flap / (36 * D);
      for (const w of sides) {
        for (const x of w.slats) x.set(-slat, -0.32 * (slat / (26 * D)), 0.12 * (slat / (26 * D)));
        w.flaps[0].set(flap, 0.95 * Math.min(1, out * 1.5), 0.22 * out); w.flaps[1].set(flap, 0.7 * Math.min(1, out * 1.5), 0.17 * out); for (const t of w.tracks) t.set(flap);
        // Rolling right lifts the right aileron and lowers the left one; on the ground both rise with the spoilers
        for (const a of w.ailerons) a.set(droop - roll * w.side * 20 * D - s.spoiler * 22 * D);
        w.spoilers.forEach((x, i) => x.set(-(Math.max(s.spoiler * (i < 2 ? 38 : 50), i > 1 ? Math.max(0, roll * w.side - 0.25) * 22 : 0)) * D));
        w.elevator.set(-pitch * 22 * D);
      }
      rudder.pivot.rotation.set(0, 0, 0); rudder.pivot.quaternion.setFromAxisAngle(HINGE, yaw * 24 * D);
    },
  };
}
const HINGE = (() => { const at = space(fin, 1, true); return at(16.2, 0.68, 0).sub(at(8.7, 0.68, 0)).normalize(); })();
/** The outline from above, right half, nose to tail; used for the shadow on the ground. */
export const outline = [[0.1, 35], [1.4, 33.6], [2.5, 30.6], [3, 25], [3, 9.4], ...[6, 11, 25, 28.8, 31.3, 32.3].map((r) => [r, wing(r).le]), ...[31.3, 28.8, 25, 11, 3].map((r) => [r, wing(r).te]), [2.9, -14], [2.3, -23], [1.5, -29.4], [9, -34.6], [9.35, -37.2], [0.9, -35.4], [0.1, -38.8]];
