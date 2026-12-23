import * as THREE from "three";
import { DEG } from "../sim/units.js";

// The player's aircraft from outside. Origin at the main wheels on the ground, nose toward -Z.
// Proportions follow the public dimensions (about 74 m long, 65 m span); shapes are simplified.
const V = (forward, right, up) => new THREE.Vector3(right, up, -forward);

/** A lifting surface through stations {span, le, te, up, t}; `place` turns forward/span/up into a point. */
function surface(stations, place, material) {
  const pos = [], rows = stations.map(({ span, le, te, up, t }) => [[le, 0], [le + (te - le) * 0.35, t], [te, 0], [le + (te - le) * 0.35, -t * 0.7]].map(([f, z]) => place(f, span, up, z)));
  const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z); };
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < 4; k++) quad(rows[i - 1][k], rows[i - 1][(k + 1) % 4], rows[i][(k + 1) % 4], rows[i][k]);
  quad(...rows.at(-1));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

export function buildAircraft(lights) {
  const group = new THREE.Group(), mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...extra });
  const wing = mat("#c3cad0"), dark = mat("#23292e"), body = mat("#ffffff"), fin = mat("#22303c"), accent = mat("#ffab2e"), metal = mat("#8d969d"), white = mat("#f4f5f4");

  // Fuselage: a lathe from tail to nose, bent up at the tail, painted by position
  const outline = [[35, 0.05], [34.75, 0.62], [34.2, 1.12], [33.4, 1.6], [32.2, 2.08], [30.6, 2.5], [28.4, 2.82], [25.5, 2.98], [-14, 2.98], [-22, 2.6], [-29, 1.75], [-35, 0.85], [-38.6, 0.25], [-38.8, 0.02]];
  const hull = new THREE.LatheGeometry(outline.map(([f, r]) => new THREE.Vector2(r, f)).reverse(), 40).rotateX(-Math.PI / 2), p = hull.attributes.position;
  hull.setAttribute("raw", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [-p.getZ(i), p.getX(i), p.getY(i)]).flat(), 3)); // forward, right, up before bending
  for (let i = 0; i < p.count; i++) { const f = -p.getZ(i); p.setY(i, p.getY(i) + 5.6 + (f < -14 ? ((f + 14) / 24.8) ** 2 * 2 : 0) - (f > 28 ? ((f - 28) / 7) ** 2 * 0.7 : 0)); }
  hull.computeVertexNormals();
  // Paint: grey belly, cabin windows, and the black mask that joins the six cockpit panes and sweeps up behind them.
  body.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 raw; varying vec3 vRaw;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRaw = raw;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRaw;
      float within(float v, float a, float b){ float w = max(fwidth(v), 0.0005); return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float f = vRaw.x, side = abs(vRaw.y), u = vRaw.z;
      vec3 paint = mix(vec3(0.46,0.52,0.56), vec3(0.90,0.91,0.90), smoothstep(-1.75, -1.65, u));
      float row = within(u, 0.42, 0.80) * within(f, -27.0, 27.0) * step(1.0, side), blur = clamp(fwidth(f) * 2.2, 0.0, 1.0);
      paint = mix(paint, vec3(0.03,0.04,0.05), row * mix(within(fract(f / 0.62), 0.24, 0.70), 0.45, blur));
      float back = clamp((31.2 - f) / 2.3, 0.0, 1.0), low = 0.92 + 0.80 * back * back * back, high = 2.02 - 0.12 * back;
      float mask = within(u, low, high) * within(f, 28.9, 34.05);
      paint = mix(paint, vec3(0.012,0.014,0.016), mask);
      float pane = within(u, low + 0.10, high - 0.09) * within(f, 29.35, 33.92);
      float posts = max(1.0 - within(side, 0.055, 9.0), max(within(f + (u - 1.5) * 0.55, 31.72, 31.84), within(f + (u - 1.5) * 0.25, 30.46, 30.56)));
      paint = mix(paint, mix(vec3(0.05,0.075,0.095), vec3(0.16,0.21,0.25), smoothstep(1.0, 2.0, u)), pane * (1.0 - posts));
      diffuseColor.rgb = paint;`);
  };
  group.add(new THREE.Mesh(hull, body));
  const box = (f, r, u, l, w, h, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(V(f, r, u)); group.add(b); return b; };
  for (const s of [-1, 1]) {
    const place = (f, span, up, z) => V(f, s * span, up + z);
    group.add(surface([{ span: 2.2, le: 12.5, te: -5.5, up: 4.1, t: 0.95 }, { span: 11, le: 5.6, te: -6.3, up: 4.9, t: 0.6 }, { span: 26, le: -5.2, te: -10.4, up: 6.5, t: 0.25 }, { span: 30, le: -8.6, te: -12.2, up: 7.3, t: 0.16 }, { span: 32, le: -11.6, te: -14.2, up: 9.2, t: 0.08 }], place, wing));
    group.add(surface([{ span: 0.4, le: -28.2, te: -35.6, up: 7.7, t: 0.35 }, { span: 9.6, le: -34.6, te: -37.9, up: 8.5, t: 0.12 }], place, wing));

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.35, 6.2, 22, 1, true).rotateX(-Math.PI / 2), white); pod.position.copy(V(7.6, s * 10.5, 2.55)); group.add(pod);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.93, 0.14, 8, 22), metal); lip.position.copy(V(10.7, s * 10.5, 2.55)); group.add(lip);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(1.85, 22), dark); fan.position.copy(V(10, s * 10.5, 2.55)); group.add(fan); fan.rotation.y = Math.PI;
    const core = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.4, 16).rotateX(Math.PI / 2), metal); core.position.copy(V(3.8, s * 10.5, 2.55)); group.add(core);
    box(5.5, s * 10.5, 4.45, 5, 0.4, 1, wing);
  }
  const upright = (f, span, up, z) => V(f, z, span);
  group.add(surface([{ span: 8, le: -23.5, te: -35.5, up: 0, t: 0.45 }, { span: 16.9, le: -32.6, te: -38, up: 0, t: 0.18 }], upright, fin), surface([{ span: 14.2, le: -29.6, te: -37.45, up: 0, t: 0.27 }, { span: 17, le: -32.55, te: -38.1, up: 0, t: 0.2 }], upright, accent));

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
  group.rotation.order = "YXZ";
  return {
    group, shadow,
    update(s) {
      group.position.set(s.y, Math.max(s.h, -0.3) + 0.3, -s.x); group.rotation.set(s.theta, -s.psi, -s.phi);
      for (const l of legs) { l.visible = s.gear > 0.02; l.scale.setScalar(Math.max(s.gear, 0.02)); }
      for (const h of panels) h.rotation.x = s.spoiler * 48 * DEG;
      strobe.visible = s.t % 1.2 < 0.07; beacon.visible = s.t % 1.1 > 0.95; landing.visible = s.gear > 0.9;
      const height = Math.max(s.h, 0), size = 1 + height / 160; shadow.position.set(s.y, 0, -s.x); shadow.rotation.y = -s.psi; shadow.scale.set(size, 1, size); shadow.material.opacity = (s.weather.night ? 0.1 : 0.34) * Math.max(0, 1 - height / 150);
    },
  };
}
