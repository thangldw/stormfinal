import * as THREE from "three";
import { buildGear } from "./gear.js";
import { buildWings, outline as plan } from "./wings.js";
import { HULL, cowlPaint, finPaint, hullPaint } from "./livery.js";

// The player's aircraft from outside. Origin at the main wheels on the ground, nose toward -Z.
// Proportions follow the public dimensions (about 74 m long, 65 m span); shapes are simplified.
const V = (forward, right, up) => new THREE.Vector3(right, up, -forward);

const smooth = (points, n) => new THREE.SplineCurve(points.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n);

/** A wide fan blade: flat at the root, turned into the wind at the tip, its leading edge swept. */
function blade() {
  const g = new THREE.BoxGeometry(1, 1.3, 0.035, 6, 14, 1).translate(0, 0.65, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 1.3, wide = 0.26 + 0.24 * Math.sin(k * 2.4), turn = 0.35 + 0.72 * k, x = p.getX(i) * wide + 0.10 * Math.sin(k * Math.PI) - 0.10 * k * k, z = p.getZ(i) * (1.3 - 0.8 * k) + (0.25 - p.getX(i) ** 2) * 0.10; p.setXYZ(i, x * Math.cos(turn) + z * Math.sin(turn), 0.41 + p.getY(i), -x * Math.sin(turn) + z * Math.cos(turn)); }
  g.computeVertexNormals(); return g;
}

export function buildAircraft(lights, { detail = 4096, fine = true } = {}) {
  const group = new THREE.Group(), mat = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12, ...extra });
  const wing = mat("#aeb8c0", { roughness: 0.5, clearcoat: 0.25 }), dark = mat("#17191c", { roughness: 0.9, clearcoat: 0 }), body = mat("#ffffff", { map: hullPaint(detail) }), panel = mat("#a2adb6", { roughness: 0.5, clearcoat: 0.25 }), metal = mat("#c3c8cc", { metalness: 0.9, roughness: 0.28, clearcoat: 0 }), cowl = mat("#ffffff", { map: cowlPaint() }), tip = mat("#1a4fb4");

  // Fuselage: a lathe from tail to nose, bent up at the tail, painted by position
  const outline = smooth([[35, 0.02], [34.75, 0.62], [34.2, 1.12], [33.4, 1.6], [32.2, 2.08], [30.6, 2.5], [28.4, 2.82], [25.5, 2.98], [10, 2.98], [-6, 2.98], [-14, 2.96], [-22, 2.6], [-29, 1.75], [-35, 0.85], [-38.6, 0.25], [-38.8, 0.02]], fine ? 220 : 110), round = (n) => (fine ? n * 2 : n);
  const hull = new THREE.LatheGeometry(outline.map(({ x: f, y: r }) => new THREE.Vector2(Math.max(r, 0.001), f)).reverse(), round(72)).rotateX(-Math.PI / 2), p = hull.attributes.position;
  hull.setAttribute("raw", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [-p.getZ(i), p.getX(i), p.getY(i)]).flat(), 3)); // forward, right, up before bending
  for (let i = 0; i < p.count; i++) { const f = -p.getZ(i); p.setY(i, p.getY(i) + 5.6 + (f < -14 ? ((f + 14) / 24.8) ** 2 * 2 : 0) - (f > 28 ? ((f - 28) / 7) ** 2 * 0.7 : 0)); }
  hull.computeVertexNormals();
  { const n = hull.attributes.normal, ring = outline.length, last = round(72) * ring, v = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i < ring; i++) { v.fromBufferAttribute(n, i).add(w.fromBufferAttribute(n, last + i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); n.setXYZ(last + i, v.x, v.y, v.z); } } // no seam along the keel
  // Paint: the livery picture, then the black mask that joins the six cockpit panes and sweeps up behind them.
  body.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 raw; varying vec3 vRaw;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRaw = raw;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRaw; float glassy;
      float within(float v, float a, float b){ float w = max(fwidth(v), 0.0005); return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }`)
      .replace("#include <map_fragment>", `
      float f = vRaw.x, side = abs(vRaw.y), u = vRaw.z, along = (${HULL.NOSE.toFixed(1)} - f) / ${HULL.LENGTH.toFixed(1)}, down = clamp(atan(side, u) / 3.14159265, 0.004, 0.996);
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

    // Engine: one smooth cowling that turns in at the lip, fan, spinner, core
    const at = V(7.6, s * 10.5, 2.55), turned = (points, n, m) => { const e = new THREE.Mesh(new THREE.LatheGeometry(smooth(points, round(n)).map(({ x, y }) => new THREE.Vector2(x, y)), round(48)).rotateX(-Math.PI / 2), m); e.position.copy(at); group.add(e); return e; };
    turned([[1.42, -3.3], [1.62, -2.4], [1.88, -0.8], [2, 0.8], [1.99, 2.2], [1.92, 2.9]], 24, cowl); turned([[1.92, 2.9], [1.88, 3.12], [1.79, 3.2], [1.7, 3.08], [1.68, 2.8]], 14, metal); turned([[1.68, 2.8], [1.74, 2.2], [1.76, 1.6]], 6, wing); turned([[1.42, -3.3], [1.3, -3], [1.3, -1.6]], 6, dark);
    turned([[0.02, -5.4], [0.42, -4.4], [0.72, -3.4], [0.95, -2.2]], 12, metal);
    const fan = new THREE.Group(); fan.position.copy(V(9.3, s * 10.5, 2.55)); const back = new THREE.Mesh(new THREE.CircleGeometry(1.75, round(40)), dark); back.rotation.y = Math.PI; back.position.z = 0.12; fan.add(back);
    const blades = new THREE.InstancedMesh(blade(), mat("#5d666e", { metalness: 0.7, roughness: 0.35, clearcoat: 0 }), 22), m4 = new THREE.Matrix4(); for (let i = 0; i < 22; i++) blades.setMatrixAt(i, m4.makeRotationZ((i / 22) * Math.PI * 2)); fan.add(blades);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.85, round(24)).rotateX(-Math.PI / 2), dark); nose.position.z = -0.35; fan.add(nose); const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 20, 4.4), mat("#ffffff")); swirl.position.z = -0.36; fan.add(swirl); group.add(fan); fans.push(fan);
    // Pylon: from the crown of the cowling back into the underside of the wing
    const side = new THREE.Shape([[8.9, 4.35], [7.4, 4.78], [5.4, 5], [3.3, 4.98], [0.4, 4.62], [-0.6, 4.35], [1, 3.95], [3.6, 3.75], [5, 4.1]].map(([f, u]) => new THREE.Vector2(f, u)));
    const pylon = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.13, bevelSegments: 4, curveSegments: 1 }).translate(0, 0, -0.1).rotateY(Math.PI / 2), wing); pylon.position.x = s * 10.5; group.add(pylon);
  }
  const wings = buildWings(group, { fine, skin: wing, panel, tip, metal: mat("#cfd5d9", { metalness: 0.55, roughness: 0.32, clearcoat: 0 }), finish: mat("#ffffff", { map: finPaint() }) });
  const gear = buildGear(group, { fine, paint: mat("#c9ced2", { roughness: 0.5, clearcoat: 0.2 }), chrome: mat("#e4e8ea", { metalness: 0.95, roughness: 0.15, clearcoat: 0 }), rubber: mat("#1b1d20", { roughness: 0.92, clearcoat: 0 }), bay: mat("#dfe5ea") });
  // Belly fairing where wing and fuselage meet
  const belly = new THREE.CylinderGeometry(1, 1, 2, round(56), round(40), true).rotateX(Math.PI / 2), bp = belly.attributes.position; // swells out of the hull and sinks back into it
  for (let i = 0; i < bp.count; i++) { const e = (v) => Math.sign(v) * Math.abs(v) ** 0.78, along = -bp.getZ(i), b = Math.cos((along * Math.PI) / 2) ** 1.1, y = e(bp.getY(i)); bp.setXYZ(i, e(bp.getX(i)) * (2.2 + 1.08 * b), 3.95 + y * (y < 0 ? 1.15 + 0.72 * b : 0.7 + 0.65 * b), -(along * 14.5 + 1.6)); } belly.computeVertexNormals(); group.add(new THREE.Mesh(belly, mat("#d3dae0")));

  const steady = lights([[-12.6, -31.5, 9.75, "#ff3020", 1.5], [-12.6, 31.5, 9.75, "#30ff70", 1.5], [-38.8, 0, 7.8, "#ffffff", 1.2]]), strobe = lights([[-13.8, -31.9, 10.2, "#ffffff", 3], [-13.8, 31.9, 10.2, "#ffffff", 3]]), beacon = lights([[2, 0, 8.8, "#ff3020", 2]]);
  const landing = lights([[9, -3.4, 4.1, "#fff4df", 4], [9, 3.4, 4.1, "#fff4df", 4], [30.4, 0, 2.4, "#fff4df", 3]]); group.add(steady, strobe, beacon, landing);

  // Shadow on the ground: the outline from above with soft edges
  const SPREAD = 84, print = document.createElement("canvas"); print.width = print.height = 1024; const ink = print.getContext("2d"), px = (r, f) => [512 + (r / SPREAD) * 1024, 512 - (f / SPREAD) * 1024];
  ink.fillRect(0, 0, 1024, 1024); ink.fillStyle = "#fff"; ink.shadowColor = "#fff"; ink.shadowBlur = 16; ink.shadowOffsetX = 2048; ink.beginPath(); [...plan, ...plan.map(([r, f]) => [-r, f]).reverse()].forEach(([r, f], i) => { const [x, y] = px(r, f); ink[i ? "lineTo" : "moveTo"](x - 2048, y); }); for (const s of [-1, 1]) { const [x, y] = px(s * 10.5 - 1.9, 10.8); ink.rect(x - 2048, y, (3.8 / SPREAD) * 1024, (7 / SPREAD) * 1024); } ink.fill();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(SPREAD, SPREAD).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", alphaMap: new THREE.CanvasTexture(print), transparent: true, depthWrite: false }));
  shadow.renderOrder = -2; shadow.frustumCulled = false;
  group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  group.rotation.order = "YXZ";
  return {
    group, shadow,
    update(s) {
      group.position.set(s.y, Math.max(s.h, 0) + 0.02, -s.x); group.rotation.set(s.theta, -s.psi, -s.phi);
      wings.update(s); gear.update(s, Math.max(s.h, 0));
      fans.forEach((f, i) => { f.rotation.z = s.t * (4 + s.engines[i].n1 * 0.9); });
      strobe.visible = s.t % 1.2 < 0.07; beacon.visible = s.t % 1.1 > 0.95; landing.visible = s.gear > 0.9;
      const height = Math.max(s.h, 0), size = 1 + height / 160; shadow.position.set(s.y, 0, -s.x); shadow.rotation.y = -s.psi; shadow.scale.set(size, 1, size); shadow.material.opacity = (s.weather.night ? 0.1 : 0.34) * Math.max(0, 1 - height / 150);
    },
  };
}
