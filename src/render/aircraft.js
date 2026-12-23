import * as THREE from "three";
import { DEG } from "../sim/units.js";
import { HULL, cowlPaint, finPaint, hullPaint } from "./livery.js";

// The player's aircraft from outside. Origin at the main wheels on the ground, nose toward -Z.
// Proportions follow the public dimensions (about 74 m long, 65 m span); shapes are simplified.
const V = (forward, right, up) => new THREE.Vector3(right, up, -forward);

/** A lifting surface through stations {span, le, te, up, t}; `place` turns forward/span/up into a point. */
const CHORD = [[0, 0], [0.015, 0.34], [0.07, 0.68], [0.2, 0.95], [0.38, 1], [0.62, 0.72], [0.85, 0.3], [1, 0.02], [1, -0.02], [0.8, -0.2], [0.5, -0.5], [0.25, -0.62], [0.07, -0.48], [0.015, -0.26]];
function surface(stations, place, material) {
  // Smooth the stations so the leading edge and the tip curve
  const keys = ["span", "le", "te", "up", "t"], fine = [], N = CHORD.length;
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < 5; k++) { const a = stations[i], b = stations[i + 1], f = k / 5; fine.push(Object.fromEntries(keys.map((q) => [q, a[q] + (b[q] - a[q]) * f]))); }
  fine.push(stations.at(-1)); const pos = [], uv = [], index = [], first = stations[0].span, last = stations.at(-1).span;
  for (const { span, le, te, up, t } of fine) for (const [c, z] of CHORD) { const p = place(le + (te - le) * c, span, up, z * t); pos.push(p.x, p.y, p.z); uv.push(c, (span - first) / (last - first)); }
  for (let r = 1; r < fine.length; r++) for (let k = 0; k < N; k++) { const a = (r - 1) * N + k, b = (r - 1) * N + ((k + 1) % N), c = r * N + ((k + 1) % N), d = r * N + k; index.push(a, b, c, a, c, d); }
  const cap = (fine.length - 1) * N; for (let k = 1; k < N - 1; k++) index.push(cap, cap + k, cap + k + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}
const smooth = (points, n) => new THREE.SplineCurve(points.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n);

export function buildAircraft(lights, { detail = 4096 } = {}) {
  const group = new THREE.Group(), mat = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12, ...extra });
  const wing = mat("#aeb8c0", { roughness: 0.5, clearcoat: 0.25 }), dark = mat("#17191c", { roughness: 0.9, clearcoat: 0 }), body = mat("#ffffff", { map: hullPaint(detail) }), metal = mat("#c3c8cc", { metalness: 0.9, roughness: 0.28, clearcoat: 0 }), cowl = mat("#ffffff", { map: cowlPaint() }), tip = mat("#1a4fb4");

  // Fuselage: a lathe from tail to nose, bent up at the tail, painted by position
  const outline = smooth([[35, 0.02], [34.75, 0.62], [34.2, 1.12], [33.4, 1.6], [32.2, 2.08], [30.6, 2.5], [28.4, 2.82], [25.5, 2.98], [10, 2.98], [-6, 2.98], [-14, 2.96], [-22, 2.6], [-29, 1.75], [-35, 0.85], [-38.6, 0.25], [-38.8, 0.02]], 110);
  const hull = new THREE.LatheGeometry(outline.map(({ x: f, y: r }) => new THREE.Vector2(Math.max(r, 0.001), f)).reverse(), 64).rotateX(-Math.PI / 2), p = hull.attributes.position;
  hull.setAttribute("raw", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [-p.getZ(i), p.getX(i), p.getY(i)]).flat(), 3)); // forward, right, up before bending
  for (let i = 0; i < p.count; i++) { const f = -p.getZ(i); p.setY(i, p.getY(i) + 5.6 + (f < -14 ? ((f + 14) / 24.8) ** 2 * 2 : 0) - (f > 28 ? ((f - 28) / 7) ** 2 * 0.7 : 0)); }
  hull.computeVertexNormals();
  // Paint: the livery picture, then the black mask that joins the six cockpit panes and sweeps up behind them.
  body.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 raw; varying vec3 vRaw;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRaw = raw;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRaw; float glassy;
      float within(float v, float a, float b){ float w = max(fwidth(v), 0.0005); return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }`)
      .replace("#include <map_fragment>", `
      float f = vRaw.x, side = abs(vRaw.y), u = vRaw.z, along = (${HULL.NOSE.toFixed(1)} - f) / ${HULL.LENGTH.toFixed(1)}, down = atan(side, u) / 3.14159265;
      vec2 spot = vRaw.y < 0.0 ? vec2(along, 1.0 - down * 0.5) : vec2(1.0 - along, 0.5 - down * 0.5);
      vec3 paint = textureGrad(map, spot, vec2(dFdx(along), -dFdx(down) * 0.5), vec2(dFdy(along), -dFdy(down) * 0.5)).rgb;
      float back = clamp((31.2 - f) / 2.3, 0.0, 1.0), low = 0.92 + 0.80 * back * back * back, high = 2.02 - 0.12 * back;
      float mask = within(u, low, high) * within(f, 28.9, 34.05);
      paint = mix(paint, vec3(0.012,0.014,0.016), mask);
      float pane = within(u, low + 0.10, high - 0.09) * within(f, 29.35, 33.92);
      float posts = max(1.0 - within(side, 0.055, 9.0), max(within(f + (u - 1.5) * 0.55, 31.72, 31.84), within(f + (u - 1.5) * 0.25, 30.46, 30.56)));
      glassy = pane * (1.0 - posts); paint = mix(paint, vec3(0.03,0.045,0.06), glassy);
      diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.05, glassy);");
  };
  group.add(new THREE.Mesh(hull, body));
  const box = (f, r, u, l, w, h, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(V(f, r, u)); group.add(b); return b; };
  const fans = [];
  for (const s of [-1, 1]) {
    const place = (f, span, up, z) => V(f, s * span, up + z);
    group.add(surface([{ span: 2.2, le: 12.5, te: -5.5, up: 4.1, t: 0.95 }, { span: 6.5, le: 8.9, te: -5.9, up: 4.45, t: 0.78 }, { span: 11, le: 5.6, te: -6.3, up: 4.9, t: 0.6 }, { span: 26, le: -5.2, te: -10.4, up: 6.5, t: 0.25 }], place, wing));
    group.add(surface([{ span: 26, le: -5.2, te: -10.4, up: 6.5, t: 0.25 }, { span: 28.4, le: -7.1, te: -11.2, up: 6.85, t: 0.2 }, { span: 30.2, le: -8.9, te: -12.2, up: 7.4, t: 0.15 }, { span: 31.5, le: -10.8, te: -13.4, up: 8.3, t: 0.1 }, { span: 32.2, le: -12.6, te: -14.5, up: 9.5, t: 0.06 }], place, tip));
    group.add(surface([{ span: 0.4, le: -28.2, te: -35.6, up: 7.7, t: 0.35 }, { span: 9.6, le: -34.6, te: -37.9, up: 8.5, t: 0.12 }], place, wing));
    for (const [q, f0, f1, u] of [[8.6, -1.5, -8.2, 4.05], [15.5, -3.5, -9.6, 4.95], [21.5, -6, -11, 5.65]]) { const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, f0 - f1, 6, 12).rotateX(Math.PI / 2), wing); fairing.position.copy(V((f0 + f1) / 2, s * q, u)); fairing.scale.y = 1.3; group.add(fairing); }

    // Engine: one smooth cowling that turns in at the lip, fan, spinner, core
    const at = V(7.6, s * 10.5, 2.55), turned = (points, n, m) => { const e = new THREE.Mesh(new THREE.LatheGeometry(smooth(points, n).map(({ x, y }) => new THREE.Vector2(x, y)), 48).rotateX(-Math.PI / 2), m); e.position.copy(at); group.add(e); return e; };
    turned([[1.42, -3.3], [1.62, -2.4], [1.88, -0.8], [2, 0.8], [1.99, 2.2], [1.92, 2.9]], 24, cowl); turned([[1.92, 2.9], [1.88, 3.12], [1.79, 3.2], [1.7, 3.08], [1.68, 2.8]], 14, metal); turned([[1.68, 2.8], [1.74, 2.2], [1.76, 1.6]], 6, wing); turned([[1.42, -3.3], [1.3, -3], [1.3, -1.6]], 6, dark);
    turned([[0.02, -5.4], [0.42, -4.4], [0.72, -3.4], [0.95, -2.2]], 12, metal);
    const fan = new THREE.Group(); fan.position.copy(V(9.3, s * 10.5, 2.55)); const back = new THREE.Mesh(new THREE.CircleGeometry(1.75, 40), dark); back.rotation.y = Math.PI; back.position.z = 0.12; fan.add(back);
    const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.32, 0.03).translate(0, 1.06, 0), mat("#5d666e", { metalness: 0.7, roughness: 0.35, clearcoat: 0 }), 22), m4 = new THREE.Matrix4(); for (let i = 0; i < 22; i++) blades.setMatrixAt(i, m4.makeRotationZ((i / 22) * Math.PI * 2).multiply(new THREE.Matrix4().makeRotationY(0.7))); fan.add(blades);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.85, 24).rotateX(-Math.PI / 2), dark); nose.position.z = -0.35; fan.add(nose); const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 20, 4.4), mat("#ffffff")); swirl.position.z = -0.36; fan.add(swirl); group.add(fan); fans.push(fan);
    box(5.5, s * 10.5, 4.45, 5, 0.4, 1, wing);
  }
  const upright = (f, span, up, z) => V(f, z, span);
  group.add(surface([{ span: 7.6, le: -20.5, te: -35.5, up: 0, t: 0.45 }, { span: 8.8, le: -24.2, te: -35.8, up: 0, t: 0.42 }, { span: 16.2, le: -31.9, te: -37.9, up: 0, t: 0.2 }, { span: 17, le: -33.6, te: -38.1, up: 0, t: 0.1 }], upright, mat("#ffffff", { map: finPaint() })));

  // Gear legs fold into the belly; the wheels are drawn as pairs
  const legs = [];
  const leg = (f, r, length, wheels) => {
    const g = new THREE.Group(); g.position.copy(V(f, r, length)); const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, length - 0.5, 8), metal); strut.position.y = -(length - 0.5) / 2; g.add(strut);
    for (const [wf, wr] of wheels) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.5, 16).rotateZ(Math.PI / 2), dark); w.position.set(wr, 0.68 - length, -wf); g.add(w); }
    group.add(g); legs.push(g);
  };
  const bogie = [-1.6, 0, 1.6].flatMap((f) => [[f, -0.75], [f, 0.75]]); leg(0, -5.3, 4.2, bogie); leg(0, 5.3, 4.2, bogie); leg(30, 0, 3.4, [[0, -0.45], [0, 0.45]]);
  const panels = [-1, 1].map((s) => { const h = new THREE.Group(); h.position.copy(V(-1.5, s * 12, 5.75)); h.rotation.y = s * 0.2; const b = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 2), metal); b.position.z = 1; h.add(b); group.add(h); return h; });

  const steady = lights([[-11.6, -32, 9.3, "#ff3020", 1.5], [-11.6, 32, 9.3, "#30ff70", 1.5], [-38.8, 0, 7.8, "#ffffff", 1.2]]), strobe = lights([[-12, -32, 9.3, "#ffffff", 3], [-12, 32, 9.3, "#ffffff", 3]]), beacon = lights([[2, 0, 8.8, "#ff3020", 2]]);
  const landing = lights([[9.5, -2.8, 4, "#fff4df", 4], [9.5, 2.8, 4, "#fff4df", 4]]); group.add(steady, strobe, beacon, landing);

  const half = [[0.1, 35], [2, 32], [3, 27], [3, 12], [11, 5.6], [31, -10], [31, -13], [11, -6.3], [3, -5.5], [2.6, -20], [1.4, -29], [9.6, -35], [9.6, -38], [0.4, -36.5], [0.1, -38.8]];
  const shadow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([...half, ...half.map(([r, f]) => [-r, f]).reverse()].map(([r, f]) => new THREE.Vector2(r, f)))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, depthWrite: false }));
  shadow.renderOrder = -2; shadow.frustumCulled = false;
  group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  group.rotation.order = "YXZ";
  return {
    group, shadow,
    update(s) {
      group.position.set(s.y, Math.max(s.h, -0.3) + 0.3, -s.x); group.rotation.set(s.theta, -s.psi, -s.phi);
      for (const l of legs) { l.visible = s.gear > 0.02; l.scale.setScalar(Math.max(s.gear, 0.02)); }
      for (const h of panels) h.rotation.x = s.spoiler * 48 * DEG;
      fans.forEach((f, i) => { f.rotation.z = s.t * (4 + s.engines[i].n1 * 0.9); });
      strobe.visible = s.t % 1.2 < 0.07; beacon.visible = s.t % 1.1 > 0.95; landing.visible = s.gear > 0.9;
      const height = Math.max(s.h, 0), size = 1 + height / 160; shadow.position.set(s.y, 0, -s.x); shadow.rotation.y = -s.psi; shadow.scale.set(size, 1, size); shadow.material.opacity = (s.weather.night ? 0.1 : 0.34) * Math.max(0, 1 - height / 150);
    },
  };
}
