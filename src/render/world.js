import * as THREE from "three";
import { A350 } from "../data/a350.js";
import { RUNWAYS } from "../data/runways.js";
import { DEG, clamp } from "../sim/units.js";

const SUN = new THREE.Vector3(-0.62, 0.3, -0.72).normalize();
const HAZE = new THREE.Color("#c9d3dc");
const PAPI_X = 470; // where a pilot's eye on the glide path meets the ground

const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ v += a*noise(p); p = p*2.03+17.0; a *= 0.5; } return v; }`;

/** World axes: X right of the centreline, Y up, Z opposite to the landing direction. */
const at = (x, y, h = 0) => new THREE.Vector3(y, h, -x);

function seeded(seed) { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; }

function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { sun: { value: SUN }, haze: { value: HAZE } },
    vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze; ${NOISE}
      void main(){ vec3 n = normalize(d); float h = max(n.y, 0.0);
        vec3 c = mix(haze, vec3(0.30,0.50,0.72), smoothstep(0.0, 0.32, h)); c = mix(c, vec3(0.10,0.25,0.50), smoothstep(0.25, 0.95, h));
        float s = max(dot(n, sun), 0.0);
        c += vec3(1.0,0.72,0.42) * (pow(s, 8.0)*0.28 + pow(s, 90.0)*0.4) + vec3(1.0,0.95,0.85)*smoothstep(0.99993, 0.99997, s)*6.0;
        vec2 uv = n.xz / (h + 0.10); float cl = smoothstep(0.50, 0.80, fbm(uv*0.9 + 4.0)) * smoothstep(0.02, 0.16, h);
        vec3 cc = mix(vec3(0.74,0.79,0.86), vec3(1.06,1.0,0.93), 0.45 + 0.55*pow(s, 2.0));
        gl_FragColor = vec4(mix(c, cc, cl*0.75), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  return mesh;
}

/** Large flat surface drawn before everything else; ground layers stack by render order, not height. */
function water() {
  const m = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { sun: { value: SUN }, haze: { value: HAZE }, time: { value: 0 } },
    vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 w; uniform vec3 sun, haze; uniform float time; ${NOISE}
      void main(){ vec3 v = cameraPosition - w; float dist = length(v); v /= dist;
        float fade = 1.0 / (1.0 + dist*0.0011); vec2 p = w.xz*0.045; float e = 0.12;
        float a = fbm(p + time*0.11), bx = fbm(p + vec2(e,0) + time*0.11), bz = fbm(p + vec2(0,e) + time*0.11);
        vec3 n = normalize(vec3((a-bx)*1.7*fade, 1.0, (a-bz)*1.7*fade));
        float f = 0.03 + 0.97*pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 c = mix(vec3(0.030,0.105,0.140), vec3(0.42,0.56,0.68), f*0.85); c += (fbm(w.xz*0.0011)-0.5)*0.025;
        float g = max(dot(reflect(-v, n), sun), 0.0); c += vec3(1.0,0.82,0.58)*(pow(g, 160.0)*1.1 + pow(g, 14.0)*0.10);
        c = mix(c, haze, 1.0 - exp(-dist*dist*2.2e-9 - dist*1.6e-5));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), m);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}

function quads(list) {
  const pos = [], idx = [];
  for (const [x0, x1, y0, y1] of list) {
    const n = pos.length / 3;
    pos.push(y0, 0, -x0, y1, 0, -x0, y1, 0, -x1, y0, 0, -x1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/** Flat ground colour with noise so speed and height can be read from the texture. */
function groundMaterial(color, contrast, scale) {
  const m = new THREE.MeshLambertMaterial({ color, depthTest: false, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 gw;").replace("#include <begin_vertex>", "#include <begin_vertex>\ngw = (modelMatrix * vec4(position,1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 gw;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\nfloat gn = fbm(gw*${scale.toFixed(4)})*0.6 + fbm(gw*${(scale * 0.09).toFixed(5)})*0.4; diffuseColor.rgb *= 1.0 + (gn-0.5)*${contrast.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `ground${contrast}-${scale}`;
  return m;
}

function layer(group, geometry, material, order) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = order; mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}

function runwayMarkings(rw) {
  const L = rw.length, W = rw.width, q = [];
  for (const [near, dir] of [[0, 1], [L, -1]]) {
    const put = (a, b, y0, y1) => q.push([near + dir * (dir > 0 ? a : b), near + dir * (dir > 0 ? b : a), y0, y1]);
    const n = W >= 60 ? 8 : 6;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const y = side * (2.7 + i * 3.4); put(6, 36, y - 0.9, y + 0.9); }
    for (const side of [-1, 1]) {
      put(400, 460, side * 14 - 4.5, side * 14 + 4.5);
      for (const [d, count] of [[150, 3], [300, 3], [600, 2], [750, 1], [900, 1]])
        for (let k = 0; k < count; k++) { const y = side * (11.5 + k * 3.3); put(d, d + 22.5, y - 0.9, y + 0.9); }
    }
  }
  for (let x = 90; x < L - 90; x += 60) q.push([x, x + 30, -0.45, 0.45]);
  for (const side of [-1, 1]) q.push([0, L, side * (W / 2 - 1) - 0.45, side * (W / 2 - 1) + 0.45]);
  return q;
}

function numberTexture(rw) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#e9ebe8"; g.textAlign = "center"; g.textBaseline = "middle";
  g.setTransform(1, 0, 0, 1.55, 128, 0);
  g.font = "700 190px Arial, sans-serif"; g.fillText(rw.number, 0, 90);
  g.font = "700 180px Arial, sans-serif"; g.fillText(rw.side, 0, 245);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function lights(points) {
  const pos = [], col = [], size = [];
  for (const [x, y, h, color, s = 1] of points) { pos.push(y, h, -x); const c = new THREE.Color(color); col.push(c.r, c.g, c.b); size.push(s); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 1 } },
    vertexShader: `attribute vec3 color; attribute float size; varying vec3 c; varying float a; uniform float px;
      void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); float d = max(-p.z, 1.0); c = color;
        gl_PointSize = px * clamp(size * 620.0 / d, 1.7 * size, 9.0 * size); a = clamp(1.25 - d/11000.0, 0.0, 1.0); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 c; varying float a; void main(){ float r = length(gl_PointCoord-0.5)*2.0; float k = smoothstep(1.0,0.0,r); gl_FragColor = vec4(c*(k+k*k*k*1.5), a*k); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5;
  return p;
}

function airfieldLights(rw) {
  const L = rw.length, W = rw.width / 2 + 1.5, p = [];
  const warm = "#ffe9c4", red = "#ff3b26", green = "#3dff8a", amber = "#ffb032";
  for (let x = 0; x <= L; x += 60) for (const s of [-1, 1]) p.push([x, s * W, 0.5, x > L - 600 ? amber : warm]);
  for (let x = 30; x < L; x += 30) p.push([x, 0, 0.1, x > L - 300 ? red : x > L - 900 && (x / 30) % 2 ? red : "#fff3dd", 0.6]);
  for (let y = -W; y <= W; y += 3) { p.push([-2, y, 0.4, green, 0.9]); p.push([L + 2, y, 0.4, red, 0.9]); }
  for (let x = 30; x <= 900; x += 30) {
    for (const y of [-2, -1, 0, 1, 2]) p.push([-x, y, 1, warm, 1.15]);
    if (x <= 270) for (const s of [-1, 1]) for (const y of [9, 10.5, 12]) p.push([-x, s * y, 1, red]);
  }
  for (const [x, half] of [[150, 9], [300, 15]]) for (let y = -half; y <= half; y += 1.5) p.push([-x, y, 1, warm, 1.15]);
  for (let x = 30; x <= 900; x += 30) for (const s of [-1, 1]) for (const y of [9, 10.5, 12]) p.push([x, s * y, 0.1, "#fff3dd", 0.6]);
  return p;
}

function airfield(rw, group) {
  const L = rw.length, island = rw.airport === "HND";
  if (!island) layer(group, new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), groundMaterial("#6d8a4c", 0.9, 0.012), -9);
  else {
    layer(group, quads([[-120, L + 420, -330, 2300]]), new THREE.MeshLambertMaterial({ color: "#7f8584", depthTest: false, depthWrite: false }), -9);
    layer(group, quads([[-920, -120, -3.5, 3.5]]), new THREE.MeshLambertMaterial({ color: "#8c908e", depthTest: false, depthWrite: false }), -9);
  }
  layer(group, quads([[-105, L + 405, -315, 2285]]), groundMaterial(island ? "#7d8f58" : "#76924f", 0.75, 0.05), -8);
  const taxi = [[60, L - 60, 180, 205], [0, L, 420, 446], [500, L - 400, 700, 1300]];
  for (let x = 30; x < L; x += (L - 85) / 5) taxi.push([x, x + 25, 30, 700]);
  layer(group, quads(taxi), groundMaterial("#80847f", 0.35, 0.08), -7);
  layer(group, quads([[-60, L + 60, -rw.width / 2 - 7.5, rw.width / 2 + 7.5]]), groundMaterial("#74777a", 0.3, 0.1), -6);
  layer(group, quads([[0, L, -rw.width / 2, rw.width / 2]]), groundMaterial("#54585c", 0.45, 0.14), -5);
  const rubber = new THREE.MeshBasicMaterial({ color: "#15171a", transparent: true, opacity: 0.2, depthTest: false, depthWrite: false });
  const marks = new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false });
  const streaks = []; const rnd = seeded(41);
  for (let i = 0; i < 46; i++) { const x = 240 + rnd() * 380, y = (rnd() < 0.5 ? -1 : 1) * (4.4 + rnd() * 2.2); streaks.push([x, x + 90 + rnd() * 160, y - 0.4, y + 0.4]); }
  layer(group, quads(runwayMarkings(rw)), marks, -4);
  layer(group, quads(streaks), rubber, -3);
  const number = new THREE.Mesh(new THREE.PlaneGeometry(15, 30).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: numberTexture(rw), transparent: true, depthTest: false, depthWrite: false }));
  number.position.copy(at(64, 0)); number.renderOrder = -4; group.add(number);

  const wall = new THREE.MeshLambertMaterial({ color: "#c8ccce" }), glass = new THREE.MeshLambertMaterial({ color: "#5c7488" }), dark = new THREE.MeshLambertMaterial({ color: "#8a9196" });
  const box = (x, y, l, w, h, m, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(at(x, y, z + h / 2)); group.add(b); return b; };
  box(1500, 1000, 760, 60, 14, glass); box(1500, 1000, 780, 74, 4, wall, 14);
  for (const x of [1210, 1400, 1600, 1790]) box(x, 900, 22, 160, 11, wall);
  box(2250, 1150, 240, 130, 32, wall); box(2520, 1150, 200, 130, 32, dark);
  box(1010, 1080, 13, 13, 78, wall); box(1010, 1080, 24, 24, 9, glass, 78); box(1010, 1080, 27, 27, 2, wall, 87);
  for (const [x, y, r] of [[1230, 840, 1], [1420, 840, -1], [1620, 840, 1], [900, 780, 1], [2050, 850, -1]]) group.add(parkedJet(x, y, r * 90 * DEG));
  for (let i = 0; i < 4; i++) box(PAPI_X, -rw.width / 2 - 15 - i * 9, 1.2, 2.4, 0.8, dark);
  if (island) for (let x = 150; x <= 900; x += 30) box(-x, 0, 1.4, 11, 0.7, dark, 0);
}

function parkedJet(x, y, heading) {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: "#f1f3f4" }), tail = new THREE.MeshLambertMaterial({ color: "#1f4f7a" }), grey = new THREE.MeshLambertMaterial({ color: "#a9b1b7" });
  const add = (geo, m, px, py, pz, rx = 0, ry = 0, rz = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(px, py, pz); k.rotation.set(rx, ry, rz); g.add(k); };
  add(new THREE.CapsuleGeometry(2.9, 48, 6, 14), white, 0, 5.4, 0, Math.PI / 2);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(28, 0.6, 6), grey, s * 14, 4.6, 5, 0, -s * 0.5); add(new THREE.CylinderGeometry(1.7, 1.5, 6, 14), white, s * 9.5, 3, -1, Math.PI / 2); add(new THREE.BoxGeometry(9, 0.4, 3.4), grey, s * 4.8, 6.6, 25, 0, -s * 0.45); }
  add(new THREE.BoxGeometry(0.6, 10, 6), tail, 0, 12, 25, -0.45);
  g.position.copy(at(x, y)); g.rotation.y = -heading;
  return g;
}

function surroundings(rw, group) {
  const rnd = seeded(rw.airport === "HND" ? 77 : 123), items = [];
  const city = rw.airport === "HND";
  for (let i = 0; i < (city ? 1500 : 700); i++) {
    let x, y, h, w;
    if (city) {
      const band = rnd();
      if (band < 0.55) { y = -4200 - rnd() * 5200; x = -7000 + rnd() * 19000; } else { x = 7200 + rnd() * 6000; y = -6000 + rnd() * 12500; }
      const centre = Math.exp(-(((x - 9000) / 2600) ** 2 + ((y + 3000) / 2600) ** 2));
      h = 12 + rnd() * 34 + centre * rnd() * 210; w = 22 + rnd() * 46;
    } else { x = -9000 + rnd() * 20000; y = (rnd() < 0.5 ? -1 : 1) * (900 + rnd() * 5200) + (rnd() < 0.5 ? 1700 : 0); h = 5 + rnd() * 9; w = 9 + rnd() * 16; if (y > -400 && y < 2500 && x > -400 && x < rw.length + 700) continue; }
    items.push([x, y, h, w, w * (0.7 + rnd() * 0.8), rnd()]);
  }
  if (city) layer(group, quads([[-9000, 14500, -11000, -3900], [6900, 14500, -4000, 7500]]), groundMaterial("#8b9590", 0.6, 0.01), -9);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), items.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  items.forEach(([x, y, h, w, d, t], i) => { m.makeScale(w, h, d).setPosition(y, h / 2, -x); mesh.setMatrixAt(i, m); mesh.setColorAt(i, city ? c.setHSL(0.58, 0.05 + t * 0.08, 0.5 + t * 0.28) : c.setHSL(t < 0.5 ? 0.03 : 0.12, 0.32, 0.5 + t * 0.25)); });
  mesh.frustumCulled = false; group.add(mesh);

  // Distant mountains: Fuji to the left at Haneda, the Ba Vi and Tam Dao ridges at Noi Bai.
  const peak = (x, y, r, h, snow) => {
    const pts = []; for (let i = 0; i <= 24; i++) { const k = i / 24; pts.push(new THREE.Vector2(r * (0.035 + 0.965 * (1 - k)), h * (snow ? k ** 1.75 : k ** 1.15))); }
    const geo = new THREE.LatheGeometry(pts, 40), col = [];
    const p = geo.attributes.position, low = new THREE.Color("#8ba0b5"), top = new THREE.Color("#eef2f6"), wood = new THREE.Color("#7f97a3");
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h, a = Math.atan2(p.getZ(i), p.getX(i)); if (!snow) p.setY(i, p.getY(i) * (1 - (1 - k) * 0.35 * (0.5 + 0.5 * Math.sin(a * 5 + x)))); const cc = snow && k > 0.5 + 0.09 * Math.sin(a * 13) ? top : snow ? low : wood; const f = cc.clone().lerp(HAZE, 0.42 * (1 - k) + 0.2); col.push(f.r, f.g, f.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const mesh2 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false }));
    mesh2.position.copy(at(x, y)); mesh2.renderOrder = -15; mesh2.frustumCulled = false; group.add(mesh2);
  };
  if (city) { peak(17000, -27000, 6800, 1250, true); for (let i = 0; i < 9; i++) peak(12000 + i * 2600, -30000 + i * 2100, 5200, 330 + (i % 3) * 90, false); }
  else for (let i = 0; i < 12; i++) peak(14000 + (i % 5) * 1800, -24000 + i * 4200, 4600, 480 + (i % 4) * 190, false);
}

export function createWorld(canvas, { reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, 0.000052);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.8, 60000);
  camera.rotation.order = "YXZ";
  const dome = sky(), sea = water();
  scene.add(dome, sea, new THREE.HemisphereLight("#cfe0f2", "#6e7358", 1.7));
  const sun = new THREE.DirectionalLight("#ffe3bd", 2.6); sun.position.copy(SUN); scene.add(sun);
  const papi = Array.from({ length: 4 }, () => [PAPI_X, 0, 0.9, "#ffffff", 1.9]);
  let group = null, lightPoints = null, papiPoints = null, current = null, jolt = 0, sway = 0, ratio = 1;

  const release = (g) => g?.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
  function load(id) {
    if (current === id) return;
    if (group) { scene.remove(group); release(group); }
    const rw = RUNWAYS[id]; current = id; group = new THREE.Group();
    airfield(rw, group); surroundings(rw, group);
    lightPoints = lights(airfieldLights(rw)); group.add(lightPoints);
    papi.forEach((p, i) => { p[1] = -rw.width / 2 - 15 - i * 9; });
    papiPoints = lights(papi); group.add(papiPoints);
    scene.add(group);
  }
  const white = new THREE.Color("#fff6e6"), red = new THREE.Color("#ff2416");
  const eye = new THREE.Vector3();

  return {
    load,
    jolt(strength) { if (!reducedMotion) jolt = Math.max(jolt, clamp(strength, 0, 1)); },
    resize(w, h) { ratio = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / Math.max(h, 1); camera.fov = clamp(48 * Math.sqrt(1.9 / camera.aspect), 44, 66); camera.updateProjectionMatrix(); },
    render(s, dt) {
      const ct = Math.cos(s.theta), st = Math.sin(s.theta), cp = Math.cos(s.psi), sp = Math.sin(s.psi);
      const { forward, up } = A350.eye;
      let ex = s.x + (forward * ct - up * st) * cp, ey = s.y + (forward * ct - up * st) * sp;
      let eh = Math.max(s.h, -0.35) + forward * st + up * ct;
      let shake = 0;
      if (!reducedMotion) {
        jolt *= Math.exp(-dt * 4.5);
        const rumble = s.onGround ? clamp(s.gs / 75, 0, 1) * 0.022 : 0;
        const air = s.onGround ? 0 : s.wind.gust * 0.0032;
        const t = s.t;
        shake = (rumble + jolt * 0.16) * Math.sin(t * 71) + rumble * Math.sin(t * 43.7 + 1) + air * Math.sin(t * 17 + 2 * Math.sin(t * 5.1));
        sway += (clamp((s.nz - 1) * -0.22, -0.3, 0.3) - sway) * clamp(dt * 7, 0, 1);
        eh += shake + sway;
      }
      eye.set(ey, eh, -ex); camera.position.copy(eye);
      camera.rotation.set(s.theta + shake * 0.012, -s.psi, -s.phi);
      sea.position.set(ey, 0, -ex); sea.material.uniforms.time.value = s.t;
      sea.visible = RUNWAYS[current].airport === "HND";
      lightPoints.material.uniforms.px.value = ratio; papiPoints.material.uniforms.px.value = ratio;
      const angle = Math.atan2(eh - 0.9, PAPI_X - ex) / DEG;
      const col = papiPoints.geometry.attributes.color;
      [3.5, 3.17, 2.83, 2.5].forEach((limit, i) => { const c = angle > limit ? white : red; col.setXYZ(i, c.r, c.g, c.b); });
      col.needsUpdate = true;
      renderer.render(scene, camera);
    },
    dispose() { release(scene); renderer.dispose(); },
  };
}
