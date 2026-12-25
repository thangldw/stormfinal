import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const DRY = 40, TOUCHES = 3, SPRAY = 110, LIFE = 3.4;

/** Tyre smoke at touchdown and spray from a wet runway. Every puff follows from the time alone, so replays show the same cloud. */
export function buildSmoke(seeded, air) {
  const N = DRY * TOUCHES + SPRAY, rnd = seeded(77), luck = Array.from({ length: N * 4 }, rnd), pos = new Float32Array(N * 3), look = new Float32Array(N * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("look", new THREE.BufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  const tall = { value: 800 }, m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...air, tall },
    vertexShader: `attribute vec3 look; varying float a, turn; uniform float tall; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); float d = max(-p.z, 0.5); a = look.y * smoothstep(2.0, 9.0, d); turn = look.z; gl_PointSize = min(look.x * tall * projectionMatrix[1][1] / d, 900.0); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float a, turn; uniform vec3 haze; uniform float night, golden, overcast; float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0, c = cos(turn), s = sin(turn); q = mat2(c, -s, s, c) * q; float body = smoothstep(1.0, 0.15, r + (n(q * 5.0 + turn * 9.0) - 0.5) * 0.9 + (n(q * 11.0 + turn) - 0.5) * 0.35); if (a * body < 0.004) discard;
        vec3 tone = mix(mix(vec3(0.90,0.91,0.93), vec3(1.0,0.76,0.62), golden * 0.7), vec3(0.62), overcast) * (0.86 - q.y * 0.45) * mix(1.0, 0.09, night); gl_FragColor = vec4(tone, a * body);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 7; points.visible = false;
  return {
    points,
    /** `touches`: { t, x, y, v, k } with time, place, speed and strength. */
    update(s, touches, pixels) {
      let used = 0; const put = (x, y, h, size, alpha, turn) => { pos[used * 3] = y; pos[used * 3 + 1] = h; pos[used * 3 + 2] = -x; look[used * 3] = size; look[used * 3 + 1] = alpha; look[used * 3 + 2] = turn; used++; };
      const wet = Boolean(s.weather.wet), powder = s.weather.snow ? 1.6 : 1;
      touches.slice(-TOUCHES).forEach((q, n) => {
        for (let i = 0; i < DRY; i++) {
          const [a1, a2, a3, a4] = luck.slice((n * DRY + i) * 4, (n * DRY + i) * 4 + 4), born = (i / DRY) * 0.32, age = s.t - q.t - born; if (age < 0 || age > LIFE) continue;
          const left = 1 - age / LIFE; put(q.x - 1.6 + q.v * born + (6 + 20 * a1) * (1 - Math.exp(-age * 1.7)) + s.wind.x * age * 0.5, q.y + (i % 2 ? 5.35 : -5.35) + (a2 - 0.5) * (1.8 + 3.4 * age) + s.wind.y * age * 0.6, 0.35 + a3 * (0.5 + 1.7 * age), (0.9 + 2.6 * Math.sqrt(age)) * (0.7 + 0.7 * a4), (wet ? 0.24 : 0.5) * q.k * left * left * Math.min(age * 14, 1), a1 * 6.3 + age * (a2 - 0.5));
        }
      });
      const splash = wet && s.onGround ? Math.min(Math.max((s.gs - 18) / 40, 0), 1) : 0;
      if (splash > 0) for (let i = 0; i < SPRAY; i++) { const [a1, a2, a3, a4] = luck.slice((DRY * TOUCHES + i) * 4, (DRY * TOUCHES + i) * 4 + 4), k = (a1 + s.t * 1.15) % 1, age = k * 0.95; put(s.x - 2 - s.gs * age * 0.82, s.y + (i % 2 ? 5.35 : -5.35) + (a2 - 0.5) * (2 + 7 * k), 0.2 + a3 * 3.4 * k, (0.8 + 2.7 * k) * (0.7 + 0.6 * a4), 0.26 * powder * splash * (1 - k) * Math.min(k * 12, 1), a1 * 6.3); }
      points.visible = used > 0; if (!used) return;
      g.setDrawRange(0, used); g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true; tall.value = pixels;
    },
  };
}

/** One surface of the whole aircraft in the pose of `s`, in its own axes. */
function shell(jet, s) {
  jet.update({ x: 0, y: 0, h: 0, t: 0, theta: 0, psi: 0, phi: 0, spoiler: 0, weather: {}, engines: [{ n1: 0 }, { n1: 0 }], stick: { pitch: 0, roll: 0, rudder: 0 }, ...s }); jet.group.updateMatrixWorld(true);
  const home = jet.group.matrixWorld.clone().invert(), parts = [];
  const walk = (o) => { if (!o.visible) return; if (o.isMesh && !o.isInstancedMesh) { const g = o.geometry, out = new THREE.BufferGeometry(); for (const k of ["position", "normal"]) out.setAttribute(k, g.attributes[k].clone()); out.setIndex(g.index ? g.index.clone() : [...Array(g.attributes.position.count).keys()]); parts.push(out.applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld))); } o.children.forEach(walk); };
  jet.group.children.forEach(walk); const all = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return all;
}

/** A glassy copy of the aircraft that repeats an earlier flight. Built the first time it is needed. */
export function buildGhost(jet, air) {
  const group = new THREE.Group(); group.rotation.order = "YXZ"; group.visible = false; let poses = null;
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), glow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, side: THREE.DoubleSide, uniforms: { density: air.density, night: air.night },
    vertexShader: "varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 n, v; uniform float density, night; void main(){ float d = length(v), rim = pow(1.0 - abs(dot(normalize(n), v / d)), 1.6), a = (0.20 + 0.75 * rim) * smoothstep(45.0, 130.0, d) * exp(-pow(d * density, 2.0)); gl_FragColor = vec4(mix(vec3(0.10,0.62,0.92), vec3(0.75,0.97,1.0), rim) * mix(1.0, 0.7, night), a); }",
  });
  const build = () => { poses = [0, 1].map((gear) => { const geometry = shell(jet, { gear, flapPos: gear ? 4 : 2 }), g = new THREE.Group(); for (const [m, order] of [[depth, 5.5], [glow, 6]]) { const o = new THREE.Mesh(geometry, m); o.renderOrder = order; o.frustumCulled = false; g.add(o); } group.add(g); return g; }); };
  return { group, show(s) { group.visible = Boolean(s); if (!s) return; if (!poses) build(); poses.forEach((g, i) => { g.visible = i === (s.gear > 0.5 ? 1 : 0); }); group.position.set(s.y, Math.max(s.h, 0) + 0.02, -s.x); group.rotation.set(s.theta, -s.psi, -s.phi); } };
}
