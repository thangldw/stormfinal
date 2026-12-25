import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { outline, wing } from "./wings.js";

// Airliners on the ground and in the traffic: one light model in the shape of the player's aircraft, drawn many times.
const V = (f, r, u) => [r, u, -f];
function skin(rows) { // rows of points of equal length, joined into a closed-looking sheet
  const pos = rows.flat(2), index = [], n = rows[0].length;
  for (let i = 1; i < rows.length; i++) for (let k = 1; k < n; k++) { const a = (i - 1) * n + k - 1, b = a + 1, c = i * n + k, d = c - 1; index.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const paint = (g, color) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); return g; };
const blade = (stations) => skin(stations.map(([le, te, r, u, t]) => [V(te, r, u), V(le - (le - te) * 0.3, r, u + t), V(le, r, u), V(le - (le - te) * 0.35, r, u - t), V(te, r, u)]));

function shapes() {
  const hull = [[35, 0.05], [34.3, 1.05], [32.6, 1.95], [29.5, 2.7], [25, 2.98], [-12, 2.98], [-20, 2.6], [-28, 1.8], [-35, 0.8], [-38.8, 0.05]];
  const lift = (f) => 5.6 + (f < -14 ? ((f + 14) / 24.8) ** 2 * 2 : 0), ring = Array.from({ length: 21 }, (_, i) => (i / 20) * 2 * Math.PI), body = skin(hull.map(([f, r]) => ring.map((a) => V(f, Math.sin(a) * r, lift(f) + Math.cos(a) * r))));
  const parts = [paint(body, "#f4f6f7")];
  // A dark row of windows and the flight deck glass
  for (const s of [-1, 1]) parts.push(paint(skin([[26, 0.62], [26, 0.9]].map(([, u]) => [26.5, 10, -10, -21].map((f) => V(f, s * (f < -14 ? 2.58 : 2.97), lift(f) + u)))), "#5d6b78"));
  parts.push(paint(skin([1.0, 1.75].map((u) => Array.from({ length: 9 }, (_, i) => { const a = -1.15 + (i / 8) * 2.3; return V(32.75 - Math.abs(a) * 1.5 - (u - 1) * 1.1, Math.sin(a) * 1.98, 5.6 + u); }))), "#10151a"));
  for (const s of [-1, 1]) {
    parts.push(paint(blade([1.5, 6, 11, 18, 25, 28.8, 31.3, 32.3].map((r) => { const w = wing(r); return [w.le, w.te, s * r, w.up, (w.le - w.te) * w.t * 0.5]; })), "#b4bec6"), paint(blade([[-28.5, -35.1, s * 0.4, 7, 0.3], [-34.4, -37.1, s * 9.3, 7.95, 0.12]]), "#b4bec6"));
    parts.push(paint(skin([[10.8, 1.75], [10.4, 1.98], [6, 1.95], [4, 1.35], [2, 0.3]].map(([f, r]) => ring.filter((_, i) => i % 2 === 0).map((a) => V(f, s * 10.5 + Math.sin(a) * r, 2.6 + Math.cos(a) * r)))), "#e3e8eb"), paint(skin([[10.6, 1.72], [10.6, 0.02]].map(([f, r]) => ring.filter((_, i) => i % 2 === 0).map((a) => V(f, s * 10.5 + Math.sin(a) * r, 2.6 + Math.cos(a) * r)))), "#23282d"));
    parts.push(paint(new THREE.BoxGeometry(1.8, 1.4, 4.4).translate(s * 5.3, 0.7, 0), "#1c1f22"), paint(new THREE.BoxGeometry(0.5, 3, 0.6).translate(s * 5.3, 2.6, 0), "#c3cacf"));
  }
  parts.push(paint(new THREE.BoxGeometry(1, 1.05, 1.05).translate(0, 0.52, -30), "#1c1f22"), paint(new THREE.BoxGeometry(0.3, 2, 0.3).translate(0, 2, -30), "#c3cacf"));
  const fin = (f0, u0) => V(f0, 0, u0), side = (x) => skin([[fin(-24, 8.2), fin(-34.7, 7.7)], [fin(-34.6, 16.9), fin(-37.9, 17)]].map((row) => row.map(([, u, z], i) => [x * (i ? 0.1 : 0.7), u, z])));
  const indexed = (g) => { if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); return g; };
  const flat = new THREE.ShapeGeometry(new THREE.Shape([...outline, ...outline.map(([r, f]) => [-r, f]).reverse()].map(([r, f]) => new THREE.Vector2(r, f)))).rotateX(-Math.PI / 2);
  return { plane: mergeGeometries(parts.map(indexed)), tail: mergeGeometries([side(1), side(-1)].map((g) => { g.deleteAttribute("uv"); return g; })), flat };
}
const TAILS = ["#12408f", "#c3272f", "#1a6fb5", "#e08a1e", "#0f7a6c", "#5a2d82", "#d9dee2", "#12408f", "#c3272f"];

/** `list` holds [x, y, heading, scale, tail colour index]. `move(i, x, y, h, heading, pitch)` places one again. */
export function buildJets(list, at) {
  const { plane, tail, flat } = shapes(), group = new THREE.Group(), n = list.length;
  const make = (g, m) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; group.add(o); return o; };
  const a = make(plane, new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 60, specular: "#39424a" })), b = make(tail, new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 60, specular: "#39424a" }));
  const c = make(flat, new THREE.MeshBasicMaterial({ color: "#05080c", transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); c.renderOrder = -1;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), s = new THREE.Vector3(), hue = new THREE.Color();
  const move = (i, x, y, h, heading, pitch = 0) => { const k = list[i][3] ?? 1; q.setFromEuler(e.set(pitch, -heading, 0)); m.compose(p.copy(at(x, y, h)), q, s.setScalar(k)); a.setMatrixAt(i, m); b.setMatrixAt(i, m); m.compose(p.copy(at(x, y, h > 60 ? -40 : 0.15)), q.setFromEuler(e.set(0, -heading, 0)), s.setScalar(k)); c.setMatrixAt(i, m); for (const o of [a, b, c]) o.instanceMatrix.needsUpdate = true; };
  list.forEach(([x, y, heading, , tone = i], i) => { move(i, x, y, 0, heading); b.setColorAt(i, hue.set(TAILS[tone % TAILS.length])); });
  return { group, move, count(n) { for (const o of [a, b, c]) o.count = n; }, shade: c.material };
}
