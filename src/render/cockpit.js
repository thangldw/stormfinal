import * as THREE from "three";

// The window frames as the captain sees them. Points are metres from the aircraft centreline at eye height:
// [forward, right, up]. Six fixed panes like the A350: two windshields and two side windows each side.
// Shapes are drawn by eye from the general layout, not from a drawing.
const SEAT = -0.53;
const LEFT = [
  { pane: [[1.55, -0.055, -0.5], [0.86, -0.055, 0.55], [0.56, -0.97, 0.48], [1.13, -1.22, -0.5]], round: 0.1 },
  { pane: [[1.04, -1.27, -0.5], [0.49, -1.03, 0.45], [-0.2, -1.2, 0.4], [-0.12, -1.55, -0.42]], round: 0.12 },
  { pane: [[-0.24, -1.57, -0.38], [-0.31, -1.22, 0.38], [-0.72, -1.3, 0.3], [-0.98, -1.5, -0.02]], round: 0.3 },
];
const mirror = ({ pane, round }) => ({ pane: pane.map(([f, r, u]) => [f, -r, u]), round });

/** Outline of a pane with rounded corners, as directions [azimuth, elevation] from the captain's eye. */
function outline({ pane, round }) {
  const p = pane.map(([f, r, u]) => new THREE.Vector3(r - SEAT, u, -f)), out = [];
  p.forEach((corner, i) => {
    const a = corner.clone().lerp(p[(i + 3) % 4], round), b = corner.clone().lerp(p[(i + 1) % 4], round), next = p[(i + 1) % 4].clone().lerp(corner, round);
    for (let k = 0; k <= 8; k++) { const t = k / 8; out.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(corner, 2 * t * (1 - t)).addScaledVector(b, t * t)); }
    for (let k = 1; k < 14; k++) out.push(b.clone().lerp(next, k / 14));
  });
  return out.map((v) => new THREE.Vector2(Math.atan2(v.x, -v.z), Math.atan2(v.y, Math.hypot(v.x, v.z))));
}
/** Moves an outline outward by a small angle. */
function grow(points, by) {
  const n = points.length, area = points.reduce((s, p, i) => s + p.x * points[(i + 1) % n].y - points[(i + 1) % n].x * p.y, 0), side = Math.sign(area);
  return points.map((p, i) => { const a = points[(i + n - 2) % n], b = points[(i + 2) % n], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; return new THREE.Vector2(p.x + (dy / d) * by * side, p.y - (dx / d) * by * side); });
}
const RADIUS = 9, toward = ({ x, y }) => [Math.sin(x) * Math.cos(y) * RADIUS, Math.sin(y) * RADIUS, -Math.cos(x) * Math.cos(y) * RADIUS];

export function buildCockpit() {
  const group = new THREE.Group(), light = { value: new THREE.Color(1, 1, 1) };
  const material = (kind) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { light },
    vertexShader: "attribute float edge; varying vec3 d; varying float e; void main(){ d = position; e = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 d; varying float e; uniform vec3 light;
      void main(){ vec3 n = normalize(d); float up = n.y; vec3 c; ${kind === "shell"
    ? "float coaming = smoothstep(-0.27, -0.31, up); c = mix(vec3(0.155,0.175,0.195), vec3(0.075,0.086,0.098), smoothstep(0.05, 0.75, up)); c = mix(c, vec3(0.017,0.019,0.022), coaming); c *= 0.75 + 0.25 * smoothstep(2.2, 0.5, abs(atan(n.x, -n.z)));"
    : "c = mix(vec3(0.012,0.013,0.015), vec3(0.26,0.29,0.32), smoothstep(0.42, 0.55, e)); c = mix(c, vec3(0.155,0.175,0.195), smoothstep(0.6, 1.0, e)); c *= mix(1.0, 0.35, smoothstep(-0.24, -0.3, up));"}
        gl_FragColor = vec4(c * light, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const panes = [...LEFT, ...LEFT.map(mirror)].map(outline);
  const add = (geometry, kind, order) => { const m = new THREE.Mesh(geometry, material(kind)); m.renderOrder = order; m.frustumCulled = false; group.add(m); };

  // The lining: everything around the eye except the panes
  const border = [], A = 2.75, LOW = -1.5, HIGH = 1.45;
  for (let i = 0; i < 40; i++) border.push(new THREE.Vector2(-A + (2 * A * i) / 40, LOW)); for (let i = 0; i < 20; i++) border.push(new THREE.Vector2(A, LOW + ((HIGH - LOW) * i) / 20));
  for (let i = 0; i < 40; i++) border.push(new THREE.Vector2(A - (2 * A * i) / 40, HIGH)); for (let i = 0; i < 20; i++) border.push(new THREE.Vector2(-A, HIGH - ((HIGH - LOW) * i) / 20));
  const shape = new THREE.Shape(border); shape.holes = panes.map((p) => new THREE.Path(p));
  const flat = new THREE.ShapeGeometry(shape), shell = new THREE.BufferGeometry(), q = flat.attributes.position, pos = [];
  for (let i = 0; i < q.count; i++) pos.push(...toward({ x: q.getX(i), y: q.getY(i) }));
  shell.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); shell.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(q.count), 1)); shell.setIndex(flat.index); add(shell, "shell", 20);

  // Around each pane: black seal, then a bevel that catches the daylight
  for (const p of panes) {
    const outer = grow(p, 0.024), points = [], edge = [], index = [], n = p.length;
    for (let i = 0; i < n; i++) { points.push(...toward(p[i]), ...toward(outer[i])); edge.push(0, 1); const a = i * 2, b = ((i + 1) % n) * 2; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(index); add(g, "rim", 21);
  }
  return {
    group,
    /** `quaternion` is the aircraft's attitude, before the pilot turns the head. */
    update(position, quaternion, { night, dull }) { group.position.copy(position); group.quaternion.copy(quaternion); if (night) light.value.setRGB(0.1, 0.11, 0.13); else light.value.setRGB(1, 1, 1).multiplyScalar(1 - 0.35 * dull); },
  };
}
