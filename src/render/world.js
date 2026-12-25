import * as THREE from "three";
import { A350 } from "../data/a350.js";
import { RUNWAYS } from "../data/runways.js";
import { flashAt } from "../sim/lightning.js";
import { DEG, clamp } from "../sim/units.js";
import { visibilityAt } from "../sim/weather.js";
import { buildAircraft } from "./aircraft.js";
import { buildGhost, buildSmoke } from "./effects.js";
import { buildCockpit } from "./cockpit.js";
import { buildDanang } from "./danang.js";
import { gradually } from "./gradual.js";
import { buildHaneda } from "./haneda.js";
import { buildNoibai } from "./noibai.js";
import { buildJets } from "./parked.js";
import { trafficAt } from "../sim/traffic.js";
import { LEVELS, createGovernor, guess } from "./quality.js";
import { loadScenery } from "./scenery.js";

// three.js mixes fog in after tone mapping, so fogged land would not match the sky behind it. Mix it in first,
// and undo the sRGB conversion three.js applies to the fog colour for the old order.
if (!THREE.ShaderChunk.tonemapping_fragment.includes("USE_FOG")) {
  THREE.ShaderChunk.tonemapping_fragment = `${THREE.ShaderChunk.fog_fragment.replace("fogColor, fogFactor", "mix(pow((fogColor + 0.055) / 1.055, vec3(2.4)), fogColor / 12.92, step(fogColor, vec3(0.04045))), fogFactor")}\n${THREE.ShaderChunk.tonemapping_fragment}`;
  THREE.ShaderChunk.fog_fragment = "";
}

const SUN = new THREE.Vector3(-0.62, 0.3, -0.72).normalize();
/** Light through the day. Sun azimuth is true, height in degrees; `golden` warms the low sky, `glowing` switches city and apron lights on. */
const TIMES = {
  day: { haze: "#c9d3dc", golden: 0, glowing: 0, sun: "#ffe3bd", power: 2.6, fill: 1.7, lamp: 1, expose: 1.05 },
  dusk: { azimuth: 292, height: 3.6, haze: "#b99a92", golden: 1, glowing: 0.75, sun: "#ff9a55", power: 2.5, fill: 1.35, lamp: 1.45, expose: 1.08 },
  dawn: { azimuth: 78, height: 5.5, haze: "#bfb0b4", golden: 0.72, glowing: 0.35, sun: "#ffc088", power: 2.4, fill: 1.4, lamp: 1.3, expose: 1.1 },
  night: { haze: "#c9d3dc", golden: 0, glowing: 1, sun: "#ffe3bd", power: 2.6, fill: 1.7, lamp: 1.75, expose: 1.05 },
};
const HAZE = new THREE.Color("#c9d3dc");
const CLEAR_HAZE = new THREE.Color("#c9d3dc"), STORM_HAZE = new THREE.Color("#8f989f"), CLOUD = new THREE.Color("#b9c0c5"), NIGHT_HAZE = new THREE.Color("#23242a"), NIGHT_CLOUD = new THREE.Color("#20262d");
const AIR = { sun: { value: SUN }, haze: { value: HAZE }, density: { value: 0.000052 }, overcast: { value: 0 }, inside: { value: 0 }, night: { value: 0 }, golden: { value: 0 }, glowing: { value: 0 }, time: { value: 0 }, octaves: { value: 5 }, landed: { value: 0 }, flash: { value: new THREE.Vector4() }, snow: { value: 0 } }; // shared by every hand-written shader
const FLASH = new THREE.Color("#b9c6e6");
const LAMP = { px: { value: 1 }, gain: { value: 1 } }; // screen density and night boost, shared by all lights
const PAPI_X = 470; // where a pilot's eye on the glide path meets the ground

const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
uniform int octaves; // left-out octaves count as their average
float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ if (i >= octaves) break; v += a*noise(p); p = p*2.03+17.0; a *= 0.5; } return v + a - 0.015625; }`;

/** World axes: X right of the centreline, Y up, Z opposite to the landing direction. */
const at = (x, y, h = 0) => new THREE.Vector3(y, h, -x);

function seeded(seed) { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; }

/** Colour of the air in a direction: at sunrise and sunset it glows toward the sun and turns mauve away from it. */
const TINTED = `
vec3 tinted(vec3 d){ float t = dot(normalize(d.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5; return mix(haze, mix(vec3(0.46,0.38,0.47), vec3(1.08,0.56,0.27), pow(t, 4.0)), golden * 0.88 * (1.0 - overcast)); }`;
function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: AIR,
    vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze; uniform float overcast, inside, night, golden; uniform vec4 flash; ${NOISE} ${TINTED}
      void main(){ vec3 n = normalize(d); float h = max(n.y, 0.0);
        // Clear air: deep blue overhead, paler and warmer toward the horizon and the sun
        float s = max(dot(n, sun), 0.0), low = exp(-h * 7.0);
        vec3 c = mix(vec3(0.045,0.150,0.400), vec3(0.170,0.390,0.700), exp(-h * 2.6)); c = mix(c, mix(vec3(0.085,0.125,0.30), vec3(0.50,0.42,0.52), exp(-h * 3.4)), golden); vec3 air = tinted(n); c = mix(c, air, low * 0.92);
        c += (1.0-night) * (mix(vec3(1.0,0.76,0.48), vec3(1.0,0.50,0.20), golden) * (pow(s, 6.0)*0.16 + pow(s, 60.0)*0.35 + golden*pow(s, 420.0)*0.8) + mix(vec3(1.0,0.95,0.85), vec3(1.0,0.72,0.38), golden)*smoothstep(0.99993 - golden*0.00004, 0.99997, s)*8.0);
        // Two layers: high streaks, and fair-weather heaps lit from the sun's side
        vec2 uv = n.xz / (h + 0.10);
        if (h > 0.014 && night < 0.5 && overcast < 0.995) { vec2 hi = n.xz / (h + 0.25);
        float ice = smoothstep(0.45, 0.95, fbm(vec2(hi.x*1.1 + hi.y*0.5, hi.y*4.2 - hi.x*1.6) + 9.0)) * smoothstep(0.05, 0.3, h); c = mix(c, mix(vec3(0.93,0.95,0.98), vec3(1.18,0.70,0.52), golden), ice*0.45);
        vec2 p = n.xz / (h + 0.055) * 0.62 + 4.0; float shape = fbm(p) + 0.32*(fbm(p*4.3) - 0.5), body = smoothstep(0.545, 0.68, shape) * smoothstep(0.015, 0.09, h);
        float toward = fbm(p + normalize(sun.xz)*0.16) + 0.32*(fbm(p*4.3 + normalize(sun.xz)*0.5) - 0.5), light = clamp(0.62 + (shape - toward)*3.2, 0.0, 1.0), thick = smoothstep(0.58, 0.86, shape);
        vec3 heap = mix(mix(vec3(0.50,0.57,0.67), vec3(0.36,0.31,0.43), golden), mix(vec3(1.18,1.12,1.03), vec3(1.35,0.74,0.46), golden), light) * (1.0 - 0.22*thick) + vec3(1.0,0.8,0.55)*pow(s, 12.0)*0.35*(1.0-thick);
        c = mix(c, mix(heap, air, low * 0.75), body*0.94*(1.0-night)); }
        if (night > 0.5) { c = mix(haze, vec3(0.0030,0.0050,0.0120), smoothstep(0.0, 0.42, h));
          vec2 g = n.xz/(n.y + 0.35)*70.0, id = floor(g); float k = hash(id); vec2 o = vec2(hash(id + 7.0), hash(id + 19.0))*0.6 + 0.2;
          c += vec3(0.85,0.9,1.0) * step(0.955, k) * (0.25 + (k - 0.955)*16.0) * smoothstep(0.11, 0.0, length(fract(g) - o)) * smoothstep(0.05, 0.3, h); }
        if (overcast > 0.0) { vec3 grey = haze * (0.86 + 0.26*(h > 0.02 ? fbm(uv*1.6) : 0.5)); c = mix(c, mix(haze, grey, smoothstep(0.02, 0.2, h)*(1.0-inside)), overcast); }
        if (flash.w > 0.0) { float near = max(dot(n, flash.xyz), 0.0); c += vec3(0.62,0.70,1.0) * flash.w * (0.05 + 0.55*pow(near, 5.0)*(h > 0.02 ? 0.45 + fbm(uv*2.2) : 0.9)); } // the cloud lights up from inside
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  return mesh;
}

/** Haze over distance, and the look of open water, shared by the sea and the photographed land. */
const HAZED = `${TINTED} vec3 hazed(vec3 c, float dist){ return mix(c, tinted(w - cameraPosition), 1.0 - exp(-dist*dist*density*density - dist*0.8e-5)); }`;
const WATER = `vec3 waterColor(vec3 w, vec3 v, float dist, vec3 body){
  float fade = smoothstep(16000.0, 9000.0, dist) / (1.0 + dist*0.0011); vec2 p = w.xz*0.045; float e = 0.12;
  vec3 n = vec3(0.0, 1.0, 0.0); if (fade > 0.0) { float a = fbm(p + time*0.11), bx = fbm(p + vec2(e,0) + time*0.11), bz = fbm(p + vec2(0,e) + time*0.11); n = normalize(vec3((a-bx)*1.7*fade, 1.0, (a-bz)*1.7*fade)); }
  float f = 0.03 + 0.97*pow(1.0 - max(dot(n, v), 0.0), 5.0); float lit = 1.0 - night*0.96;
  vec3 up = reflect(-v, n), mirror = mix(vec3(0.42,0.56,0.68), mix(tinted(up), vec3(0.22,0.24,0.38), clamp(up.y*1.6, 0.0, 1.0)), golden); vec3 c = mix(body * (1.0 - 0.45*golden), mirror, f*0.85); c += (fbm(w.xz*0.0011)-0.5)*0.025; c *= lit;
  float g = max(dot(up, sun), 0.0); c = mix(c, haze*(0.30 + 0.45*f), overcast*0.8);
  return c + mix(vec3(1.0,0.82,0.58), vec3(1.0,0.46,0.16), golden)*(pow(g, 160.0)*1.1 + pow(g, 14.0)*0.10)*(1.0-overcast)*lit; }`;

/** Runway surface: grain, repairs, slab joints, wheel tracks, and rubber where aircraft touch down. */
function runwayMaterial(length, width) {
  const m = new THREE.MeshLambertMaterial({ color: "#666a6c", depthTest: false, depthWrite: false });
  m.onBeforeCompile = (sh) => { sh.uniforms.octaves = AIR.octaves;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 rw; varying vec3 seen;").replace("#include <begin_vertex>", "#include <begin_vertex>\nrw = vec2(-position.z, position.x); seen = (modelViewMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 rw; varying vec3 seen;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float dist = length(seen), close = exp(-dist / 220.0), mid = exp(-dist / 1500.0), end = min(rw.x, ${length.toFixed(1)} - rw.x), off = abs(rw.y);
        float tone = 1.0 + (fbm(rw * vec2(0.02, 0.09)) - 0.5) * 0.34 + (hash(floor(vec2(rw.x / 60.0, (rw.y + 100.0) / 7.5))) - 0.5) * 0.10 * mid;
        vec2 r1 = mat2(0.8, 0.6, -0.6, 0.8) * rw, r2 = mat2(0.42, 0.9075, -0.9075, 0.42) * rw, fw = fwidth(rw); float px = max(fw.x, fw.y); // each grain size fades out before it is finer than the screen
        tone *= 1.0 + (noise(r1 * 9.0) - 0.5) * 0.16 * (1.0 - smoothstep(0.02, 0.07, px)) + (noise(r2 * 23.0) - 0.5) * 0.16 * (1.0 - smoothstep(0.008, 0.028, px)) + (noise(r1 * 57.0) - 0.5) * 0.12 * (1.0 - smoothstep(0.003, 0.011, px)) + (noise(r2 * 0.9) - 0.5) * 0.07 * (1.0 - smoothstep(0.2, 0.7, px));
        vec2 thin = fwidth(rw) + 0.04; float joint = smoothstep(3.75 - thin.y, 3.75, abs(fract(rw.y / 7.5) - 0.5) * 7.5) + 0.7 * smoothstep(30.0 - thin.x, 30.0, abs(fract(rw.x / 60.0) - 0.5) * 60.0); tone *= 1.0 - 0.16 * joint * mid;
        float groove = 0.5 + 0.5 * sin(rw.x * 34.0); tone *= 1.0 - 0.045 * groove * (1.0 - smoothstep(0.012, 0.045, fw.x));
        float zone = smoothstep(120.0, 330.0, end) * (1.0 - smoothstep(620.0, 1050.0, end)), tracks = exp(-pow((off - 4.9) / 2.3, 2.0)) + 0.35 * exp(-pow(off / 6.5, 2.0));
        float streak = 0.55 + 0.45 * noise(vec2(rw.x * 0.012, rw.y * 2.6)) + 0.35 * (noise(vec2(rw.x * 0.05, rw.y * 6.0)) - 0.5);
        diffuseColor.rgb *= tone * (1.0 - clamp(tracks * streak * (0.68 * zone + 0.14), 0.0, 0.78));
        diffuseColor.rgb *= 1.0 - 0.18 * smoothstep(${(width / 2 - 6).toFixed(1)}, ${(width / 2).toFixed(1)}, off);`);
  };
  m.customProgramCacheKey = () => `runway${length}-${width}`; return m;
}

/** Large flat surface drawn before everything else; ground layers stack by render order, not height. */
function water() {
  const m = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: AIR,
    vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 w; uniform vec3 sun, haze; uniform float time, density, overcast, night, golden, landed; ${NOISE} ${HAZED} ${WATER}
      void main(){ if (landed > 0.5 && max(abs(w.x), abs(w.z)) < 35900.0) discard; // the photographed land brings its own water
        vec3 v = cameraPosition - w; float dist = length(v); v /= dist;
        vec3 c = hazed(waterColor(w, v, dist, vec3(0.030,0.105,0.140)), dist);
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
  m.onBeforeCompile = (sh) => { sh.uniforms.octaves = AIR.octaves;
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

function lights(points, reach = 11000) {
  const pos = [], col = [], size = [];
  for (const [x, y, h, color, s = 1] of points) { pos.push(y, h, -x); const c = new THREE.Color(color); col.push(c.r, c.g, c.b); size.push(s); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...LAMP, density: AIR.density, reach: { value: reach } },
    vertexShader: `attribute vec3 color; attribute float size; varying vec3 c; varying float a; uniform float px, gain, density, reach;
      void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); float d = max(-p.z, 1.0); c = color * (0.35 + 0.65 * gain);
        gl_PointSize = px * gain * clamp(size * 620.0 / d, 1.7 * size, 9.0 * size); a = clamp(1.25 - d/reach, 0.0, 1.0) * exp(-pow(d*density*0.62, 2.0)); gl_Position = projectionMatrix * p; }`,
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

/** Surface, paint, rubber and number of the runway in use, at the origin. */
function mainRunway(rw, group) {
  const L = rw.length, W = rw.width, asphalt = runwayMaterial(L, W);
  layer(group, quads([[-60, L + 60, -W / 2 - 7.5, W / 2 + 7.5]]), groundMaterial("#74777a", 0.3, 0.1), -5.5);
  layer(group, quads([[0, L, -W / 2, W / 2]]), asphalt, -5);
  layer(group, quads(runwayMarkings(rw)), new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false }), -4);
  const number = new THREE.Mesh(new THREE.PlaneGeometry(15, 30).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: numberTexture(rw), transparent: true, depthTest: false, depthWrite: false }));
  number.position.copy(at(64, 0)); number.renderOrder = -4; group.add(number);
  return { asphalt };
}

function airfield(rw, group) {
  const kit = { group, rw, layer, quads, groundMaterial, runwayMaterial, mainRunway, runwayMarkings, numberTexture, lights, at, buildJets, PAPI_X, seeded };
  return { HND: buildHaneda, HAN: buildNoibai, DAD: buildDanang }[rw.airport](kit);
}

/** Rain as short lines in a box around the pilot, stretched along the relative airflow. */
function rainStreaks() {
  const N = 900, SIZE = 26, rnd = seeded(9), seed = Array.from({ length: N * 3 }, rnd), pos = new Float32Array(N * 6);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#e6edf2", transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
  lines.frustumCulled = false; lines.renderOrder = 8;
  lines.userData.update = (eye, s, amount) => {
    const v = [s.wind.cross, -9, s.wind.head], rel = [v[0] - s.vy, v[1] - s.vz, v[2] + s.vx], count = Math.round(N * clamp(amount, 0, 1));
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
      const e = k === 0 ? eye.x : k === 1 ? eye.y : eye.z, raw = seed[i * 3 + k] * SIZE + v[k] * s.t - e, p = ((raw % SIZE) + SIZE) % SIZE - SIZE / 2 + e;
      pos[i * 6 + k] = p; pos[i * 6 + 3 + k] = p - rel[k] * 0.016;
    }
    g.setDrawRange(0, count * 2); g.attributes.position.needsUpdate = true;
  };
  return lines;
}

/** Snowflakes in a box around the pilot: soft dots, drawn out into short lines when the aircraft is fast. They drift with the steady wind; gusts would make them jump. */
function snowfall() {
  const N = 1500, SIZE = 24, rnd = seeded(31), seed = Array.from({ length: N * 3 }, rnd), dots = new Float32Array(N * 3), ends = new Float32Array(N * 6), group = new THREE.Group();
  const c = document.createElement("canvas"); c.width = c.height = 32; const p = c.getContext("2d"), r = p.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(0.45, "rgba(255,255,255,.8)"); r.addColorStop(1, "rgba(255,255,255,0)"); p.fillStyle = r; p.fillRect(0, 0, 32, 32);
  const made = (array) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(array, 3).setUsage(THREE.DynamicDrawUsage)); return g; };
  const look = { color: "#f4f8fc", transparent: true, depthWrite: false, fog: false }, flakes = new THREE.Points(made(dots), new THREE.PointsMaterial({ ...look, size: 0.09, map: new THREE.CanvasTexture(c) })), trails = new THREE.LineSegments(made(ends), new THREE.LineBasicMaterial(look));
  for (const o of [flakes, trails]) { o.frustumCulled = false; o.renderOrder = 8; group.add(o); }
  group.userData.update = (eye, s, amount, night) => {
    const v = [s.wind.cross, -1.4, s.wind.head], rel = [v[0] - s.vy, v[1] - s.vz, v[2] + s.vx], count = Math.round(N * clamp(amount, 0, 1)), e = [eye.x, eye.y, eye.z], fast = clamp(Math.hypot(...rel) / 60, 0, 1);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
      const drift = k === 1 ? 0 : 0.35 * Math.sin(s.t * 1.3 + i * 1.7 + k), raw = seed[i * 3 + k] * SIZE + v[k] * s.t + drift - e[k], at = ((raw % SIZE) + SIZE) % SIZE - SIZE / 2 + e[k];
      dots[i * 3 + k] = ends[i * 6 + k] = at; ends[i * 6 + 3 + k] = at - rel[k] * 0.009;
    }
    flakes.material.opacity = (night ? 0.4 : 0.95) * (1 - 0.35 * fast); trails.material.opacity = (night ? 0.16 : 0.5) * fast;
    for (const o of [flakes, trails]) o.geometry.attributes.position.needsUpdate = true; flakes.geometry.setDrawRange(0, count); trails.geometry.setDrawRange(0, count * 2);
  };
  return group;
}

/** The other aircraft of a flight, with lights to find them in the dark and in cloud. */
function buildTraffic() {
  const MOST = 3, group = new THREE.Group(), fleet = buildJets([[0, 0, 0, 0.8, 5], [0, 0, 0, 0.9, 1], [0, 0, 0, 0.9, 4]], at), spots = [[-38, 0, 8, "#ffffff"], [-14, -26, 7, "#ff4030"], [-14, 26, 7, "#36e07a"], [0, 0, 9.5, "#ff2a1c"], [33, 0, 3, "#fff4dc"]];
  const pos = new Float32Array(MOST * spots.length * 3), hue = new Float32Array(pos.length), g = new THREE.BufferGeometry(), c = new THREE.Color(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("color", new THREE.BufferAttribute(hue, 3).setUsage(THREE.DynamicDrawUsage));
  const lamps = new THREE.Points(g, new THREE.PointsMaterial({ size: 3.5, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); lamps.frustumCulled = false; lamps.renderOrder = 6; group.add(fleet.group, lamps);
  return { group, show(s, eye) {
    const list = trafficAt(s.traffic, s.runway, s.t), dim = s.weather.night ? 1 : 0.35; group.visible = list.length > 0; fleet.count(list.length); g.setDrawRange(0, list.length * spots.length);
    list.forEach((q, i) => { fleet.move(i, q.x, q.y, q.h, q.heading, q.pitch); spots.forEach(([f, r, u, tone], k) => { const n = (i * spots.length + k) * 3, p = at(q.x + f * Math.cos(q.heading) - r * Math.sin(q.heading), q.y + f * Math.sin(q.heading) + r * Math.cos(q.heading), q.h + u); pos.set([p.x, p.y, p.z], n); c.set(tone).multiplyScalar(k === 3 && (s.t + i * 0.4) % 1.2 > 0.16 ? 0 : dim * Math.exp(-((p.distanceTo(eye) * AIR.density.value) ** 2))); /* added light has to fade to nothing in cloud, not to grey */ hue.set([c.r, c.g, c.b], n); }); });
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  } };
}

/** One lightning bolt from the cloud to the ground, drawn anew for each strike. */
function buildBolt() {
  const MOST = 90, pos = new Float32Array(MOST * 18), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: "#e6ecff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; let drawn = null;
  const draw = (n, top, wide) => {
    const rnd = seeded(n * 97 + 13); for (let i = 0; i < 4; i++) rnd(); let count = 0;
    const branch = (x, y, end, w, lean, steps) => {
      const drop = (y - end) / steps;
      for (let i = 0; i < steps && count < MOST; i++) {
        const nx = x + (rnd() - 0.5 + lean) * drop * 1.3, ny = y - drop, a = w * (1 - i / steps * 0.6), b = w * (1 - (i + 1) / steps * 0.6);
        pos.set([x - a, y, 0, x + a, y, 0, nx + b, ny, 0, x - a, y, 0, nx + b, ny, 0, nx - b, ny, 0], count++ * 18);
        if (w === wide && i > 2 && rnd() < 0.3) branch(nx, ny, ny * (0.25 + rnd() * 0.4), w * 0.45, rnd() < 0.5 ? -0.7 : 0.7, 6);
        x = nx; y = ny;
      }
    };
    branch(0, top, 0, wide, 0, 22); g.setDrawRange(0, count * 6); g.attributes.position.needsUpdate = true;
  };
  return { mesh, show(flash, eye, weather, hidden) {
    mesh.visible = Boolean(flash) && !hidden; if (!mesh.visible) { drawn = null; return; }
    const d = flash.km * 1000;
    if (drawn !== flash.n) { drawn = flash.n; draw(flash.n, Math.min(weather.cloudBase, 1500) + 60, d * 0.0011); mesh.position.set(eye.x + Math.sin(flash.azimuth) * d, 0, eye.z - Math.cos(flash.azimuth) * d); mesh.rotation.y = -flash.azimuth; }
    mesh.material.opacity = Math.min(1, flash.power * 1.3) * Math.exp(-d / (weather.visibility * 1.6));
  } };
}

const FADE = 180; // ms, as in styles.css
const TOWER = { HND34L: [1000, 820, 112], HAN11R: [1660, 660, 94], DAD35R: [1867, 289, 52] }; // eye of the outside observer

export function createWorld(canvas, { reducedMotion = false, graphics = "auto", tuned } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), handheld = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  // Slow machines get a simpler picture, never slower physics.
  const gl = renderer.getContext(), named = gl.getExtension("WEBGL_debug_renderer_info");
  const speed = createGovernor({ choice: graphics, dpr: window.devicePixelRatio || 1, start: tuned ?? guess({ gpu: String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency, handheld }) });
  scene.fog = new THREE.FogExp2(HAZE, 0.000052);
  const camera = new THREE.PerspectiveCamera(48, 1, 3, 60000);
  camera.rotation.order = "YXZ";
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const dome = sky(), sea = water(), fill = new THREE.HemisphereLight("#cfe0f2", "#6e7358", 1.7), rain = rainStreaks(), bolt = buildBolt(), flakes = snowfall(), traffic = buildTraffic();
  const smoke = buildSmoke(seeded, AIR); scene.add(dome, sea, fill, rain, flakes, traffic.group, bolt.mesh, smoke.points);
  const beam = new THREE.SpotLight("#fff2dc", 0, 900, 0.36, 0.85, 1.15); scene.add(beam, beam.target); // landing lights, night only
  const sun = new THREE.DirectionalLight("#ffe3bd", 2.6); sun.position.copy(SUN); scene.add(sun, sun.target);
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 260 }); sun.shadow.bias = -0.0022; sun.shadow.normalBias = 0.12; // the aircraft shades itself
  // Reflections: the sky, blurred once
  const studio = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer); studio.add(sky()); let mirror = pmrem.fromScene(studio, 0, 0.1, 100), hour = "day";
  const papi = Array.from({ length: 4 }, () => [PAPI_X, 0, 0.9, "#ffffff", 1.9]);
  let ready = Promise.resolve(), group = null, papiPoints = null, current = null, wanted = null, turn = 0, hidden = false, frozen = false, whole = false, rehearse = false, warming = null, jolt = 0, sway = 0, ratio = 1, yaw = 0, tilt = 0;
  const look = { yaw: 0, tilt: 0 }, target = new THREE.Vector3(), jet = buildAircraft(lights, { detail: Math.min(renderer.capabilities.maxTextureSize, handheld ? 2048 : (navigator.deviceMemory ?? 8) >= 8 && renderer.capabilities.maxTextureSize >= 16384 ? 8192 : 4096, LEVELS[speed.level].hull), fine: !handheld && speed.level !== "low" }), ghost = buildGhost(jet, AIR); scene.add(jet.group, jet.shadow, ghost.group); let touches = [], moment = null;
  jet.group.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.envMap = mirror.texture; });
  const cockpit = buildCockpit(mirror.texture, { sharp: Math.min(LEVELS[speed.level].sharp, Math.max(1.4, window.devicePixelRatio || 1)) }), attitude = new THREE.Quaternion(); renderer.autoClear = false; renderer.info.autoReset = false;
  let level = null, width = 1, height = 1, wide = 48;
  // With the 3D flight deck the windshield is the upper part of the picture and the panel the rest.
  const PANEL = 0.36; let deck = false, seated = null;
  const wideFor = (aspect) => clamp(48 * Math.sqrt(1.9 / aspect), 34, 66);
  function seat(inside) {
    const share = inside && deck ? PANEL : 0, high = height * (1 - share); if (seated === `${inside}${width}x${height}${share}`) return; seated = `${inside}${width}x${height}${share}`;
    for (const c of [camera, cockpit.camera]) { c.aspect = width / high; wide = wideFor(c.aspect); c.fov = wide; if (share) c.setViewOffset(width, high, 0, 0, width, height); else c.clearViewOffset(); c.updateProjectionMatrix(); }
    const slant = Math.tan((wide / 2) * DEG); cockpit.fit(slant, (slant * (height - high / 2)) / (high / 2), share > 0);
  }
  const fit = () => { ratio = (speed.screen(window.devicePixelRatio || 1), speed.ratio); renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); };
  /** Puts the chosen level into effect: everything here can change between two pictures. */
  function suit() {
    if (level !== speed.level) {
      level = speed.level; const l = LEVELS[level]; AIR.octaves.value = l.octaves; cockpit.pace(l.screens); group?.userData.detail?.(l);
      if (l.shadow) { sun.shadow.mapSize.set(l.shadow, l.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    }
    fit();
  }
  /** Turns the sun, the sky and the reflections to a time of day. */
  function setHour(name, heading) {
    const t = TIMES[name], key = `${name}${heading}`; if (key === hour) return; hour = key;
    if (t.azimuth === undefined) SUN.set(-0.62, 0.3, -0.72).normalize(); else { const a = (t.azimuth - heading) * DEG, e = t.height * DEG; SUN.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
    CLEAR_HAZE.set(t.haze); HAZE.copy(CLEAR_HAZE); AIR.golden.value = t.golden; AIR.overcast.value = AIR.inside.value = AIR.night.value = AIR.flash.value.w = 0; sun.color.set(t.sun); fill.color.set(t.golden ? "#b4bcd4" : "#cfe0f2"); renderer.toneMappingExposure = t.expose;
    const old = mirror; mirror = pmrem.fromScene(studio, 0, 0.1, 100); jet.group.traverse((o) => { if (o.material?.envMap) o.material.envMap = mirror.texture; }); cockpit.scene.environment = mirror.texture; old.dispose();
  }
  /** Places the camera for an outside view and returns its height. */
  let free = null;
  function outside(s, view) {
    jet.group.localToWorld(target.set(0, 5.5, 0));
    if (view === "tower") {
      const [x, y, h] = TOWER[current]; camera.position.copy(at(x, y, h)); const d = camera.position.distanceTo(target);
      camera.fov = clamp((2 * Math.atan(75 / d)) / DEG, 2.2, wide);
    } else if (view === "moment" && moment) {
      // Beside the runway, a little past the place it happens, on the sunny side
      const side = SUN.x < 0 ? -1 : 1; camera.position.copy(at(moment.x + 150, side * 52, 2.4)); const d = camera.position.distanceTo(target); camera.fov = clamp((2 * Math.atan(29 / d)) / DEG, 6, 62);
    } else {
      const a = s.psi + Math.PI + 0.35 - yaw * 1.6, up = clamp(0.2 + tilt * 1.4, 0.02, 1.3), d = 92;
      camera.position.copy(at(s.x + Math.cos(a) * Math.cos(up) * d, s.y + Math.sin(a) * Math.cos(up) * d, Math.max(s.h + 5.5 + Math.sin(up) * d, 2.5))); camera.fov = wide;
    }
    if (free) { const [f, r, u, tf, tr, tu, fov] = free; camera.position.set(r, u, -f); jet.group.localToWorld(camera.position); jet.group.localToWorld(target.set(tr, tu, -tf)); camera.fov = fov; }
    camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateProjectionMatrix(); return camera.position.y;
  }

  const release = (g) => g?.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.userData.textures?.forEach((t) => t.dispose()); o.material.dispose(); } });
  /** Fades the picture out or in. The browser does it by itself, so it stays smooth whatever happens here. */
  const veil = (on) => { hidden = frozen = on; canvas.classList.toggle("veiled", on); };
  /** Gets the shaders of some objects ready beside the game instead of in the middle of a picture. */
  function* shaders(root, view, within, waiting) {
    const done = new Set(), all = []; root.traverse((o) => { if (o.material) all.push(o); });
    for (const o of all) { if (done.has(o.material)) continue; done.add(o.material); const kids = o.children; o.children = []; try { waiting.push(renderer.compileAsync(o, view, within)); } finally { o.children = kids; } yield; }
  }
  const pictures = async (n) => { while (n-- > 0) await gradually([][Symbol.iterator]()); }, pause = (ms) => new Promise((done) => setTimeout(done, ms)), compiled = (waiting) => Promise.race([Promise.all(waiting), pause(4000)]);
  /** Runway, paint, lights and the simple surroundings, before any photo. */
  function ground(id, g) {
    const rw = RUNWAYS[id]; airfield(rw, g); g.add(lights(airfieldLights(rw)));
    papi.forEach((p, i) => { p[1] = -rw.width / 2 - 15 - i * 9; }); g.add(g.userData.papi = lights(papi));
    // Paint is transparent, so it is drawn after solid objects: let it be hidden by whatever stands on it.
    g.traverse((o) => { if (o.material?.transparent) o.material.depthTest = true; });
  }
  function place(id, g) { if (group && group !== g) { scene.remove(group); release(group); } group = g; current = id; papiPoints = g.userData.papi; AIR.landed.value = 0; whole = false; scene.add(g); }
  /**
   * Brings in an airport. The last one stays in view while files arrive; then the picture fades for a moment, and the work is
   * spread over many pictures. On a slow connection the bare airfield comes first and the photos join it later.
   */
  async function bring(id, mine) {
    const asked = () => mine === turn, budget = () => (!hidden ? 4 : first ? 40 : 11), first = !group, g = new THREE.Group(), land = new THREE.Group(); let parts = null, shown = false;
    const show = () => { shown = true; ground(id, g); place(id, g); }; // made only now, when the picture has faded: at the press of a button it would be a hitch
    const give = () => { if (!shown) release(g); release(land); parts?.drop(); };
    try {
      const files = loadScenery({ code: RUNWAYS[id].airport, group: g, renderer, air: AIR, glsl: { NOISE, WATER, HAZED, TINTED }, at, lights, buildJets, seeded, most: renderer.capabilities.maxTextureSize, light: speed.level === "low", detail: () => LEVELS[speed.level] });
      const loaded = files.then((p) => p.loaded).then(() => true); loaded.catch(() => {});
      // Nothing to look at yet: build with whatever has arrived. On a slow connection the bare airfield shows meanwhile.
      if (first) { show(); veil(true); warm(); Promise.race([loaded, pause(2500)]).then((all) => { if (!all && asked()) veil(false); }, () => {}); }
      else if (!(await Promise.race([loaded, pause(2500)]))) {
        if (!asked()) { files.then((p) => p.drop(), () => {}); give(); return; }
        if (!shown) { veil(true); await pause(FADE); if (!asked()) { files.then((p) => p.drop(), () => {}); give(); return; } show(); }
        veil(false);
      }
      if (!first) await loaded; parts = await files; if (!asked()) { give(); return; }
      if (!shown) { veil(true); await pause(FADE); if (!asked()) { give(); return; } show(); } // one airport at a time in the memory of the graphics card
      const waiting = [], made = await gradually(parts.build(land), { budget, wanted: asked }) && await gradually(shaders(g, camera, scene, waiting), { budget, wanted: asked }) && await gradually(shaders(land, camera, scene, waiting), { budget, wanted: asked });
      if (!made) { give(); return; }
      await compiled(waiting); await warming; if (!asked()) { give(); return; }
      g.add(land); AIR.landed.value = 1; whole = true; canvas.classList.remove("arriving"); speed.fresh();
      if (hidden) { frozen = false; await pictures(2); if (!asked()) return; veil(false); } // the first pictures are the slow ones: draw them unseen
      if (!(await gradually(parts.sharpen(), { wanted: () => group === g }))) parts.drop();
    } catch (error) { console.warn("Scenery did not load", error); if (asked()) { canvas.classList.remove("arriving"); if (!shown) show(); veil(false); } }
  }
  function load(id) {
    if (wanted === id) return; wanted = id; turn++; canvas.classList.add("arriving");
    if (current === id && whole) { canvas.classList.remove("arriving"); veil(false); ready = Promise.resolve(); } else ready = bring(id, turn);
  }
  /** Prepares the flight deck and the aircraft while the menu is up, so that a flight starts at once. */
  function warm() {
    const waiting = []; warming = (async () => { await gradually(shaders(cockpit.scene, cockpit.camera, cockpit.scene, waiting), { budget: () => 8 }); await gradually(shaders(scene, camera, scene, waiting), { budget: () => 8 }); await compiled(waiting); rehearse = true; })().catch(() => {});
  }
  const white = new THREE.Color("#fff6e6"), red = new THREE.Color("#ff2416");
  const eye = new THREE.Vector3();

  suit();
  let limit = [1.35, 0.35], shown = "cockpit"; const caster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  return {
    load,
    ready: () => ready,
    /** Whether the airport asked for is still being put in place: time should stand still. */
    busy: () => hidden || current !== wanted,
    /** The step the picture has settled on, to start from next time. */
    tuned: () => speed.notch,
    /** Changes the graphics setting, and fetches the scenery again if it needs other files. */
    setGraphics(choice) { const was = speed.level === "low"; speed.choose(choice); suit(); if (wanted && was !== (speed.level === "low")) { const id = wanted; wanted = null; whole = false; load(id); } },
    /** Drawing cost of the last picture, for checks. */
    cost: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, ratio, level }),
    /** Head movement in radians; the view eases toward it. */
    look(y, t) { look.yaw = clamp(y, -limit[0], limit[0]); look.tilt = clamp(t, -limit[1], limit[1]); return look; },
    /** Where tyres met the runway: { t, x, y, v, k }. */
    setTouches(list) { touches = list; },
    /** The place the "moment" camera waits for. */
    setMoment(m) { moment = m; },
    /** An earlier flight to draw as a ghost, or null. */
    setGhost(g) { ghost.show(g); },
    /** The control of the flight deck under a point of the picture (0 to 1 from the top left), or null. */
    pick(x, y) { if (!deck || shown !== "cockpit") return null; caster.setFromCamera(pointer.set(x * 2 - 1, 1 - y * 2), cockpit.camera); return caster.intersectObjects(cockpit.hits, false)[0]?.object.userData.act ?? null; },
    /** Draws one picture of a given size and hands the canvas over before the screen is updated. */
    snap(s, view, w, h, use) { const [oldW, oldH, oldRatio] = [width, height, ratio]; width = w; height = h; ratio = Math.max(1, h / 900); renderer.setPixelRatio(1); renderer.setSize(w, h, false); seated = null; this.render(s, 0, view); use(canvas); width = oldW; height = oldH; ratio = oldRatio; fit(); seated = null; },
    /** A camera fixed to the aircraft, for checking the model. */
    set free(v) { free = v; },
    looking: () => [look.yaw, look.tilt],
    jolt(strength) { if (!reducedMotion) jolt = Math.max(jolt, clamp(strength, 0, 1)); },
    resize(w, h) { width = Math.max(w, 1); height = Math.max(h, 1); fit(); seated = null; },
    /** Whether the cockpit view includes the instrument panel. */
    setDeck(on) { deck = on; },
    /** `calm` marks a moment when the picture may change without disturbing anyone. */
    render(s, dt, view = "cockpit", calm = false) {
      if (!group) return; if (!calm && current !== wanted && !hidden) veil(true); // a flight never starts over the wrong airport
      if (frozen) return;
      if (speed.frame(dt, calm)) suit();
      if (view !== shown) { shown = view; limit = view === "chase" ? [2, 0.8] : [1.35, 0.35]; look.yaw = look.tilt = yaw = tilt = 0; seated = null; }
      const inside = view === "cockpit"; seat(inside); if (inside && deck) limit = [1.35, 0.75]; jet.group.visible = jet.shadow.visible = !inside; sun.castShadow = LEVELS[level].shadow > 0; renderer.shadowMap.autoUpdate = !inside; // the same lights in every view, or all shaders would be made again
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
      yaw += (look.yaw - yaw) * clamp(dt * 9, 0, 1); tilt += (look.tilt - tilt) * clamp(dt * 9, 0, 1);
      camera.rotation.set(s.theta + shake * 0.012, -s.psi, -s.phi);
      attitude.copy(camera.quaternion); camera.rotateY(-yaw); camera.rotateX(tilt);
      if (!inside) { jet.update(s); jet.group.updateMatrixWorld(); sun.target.position.copy(jet.group.position); sun.position.copy(SUN).multiplyScalar(130).add(jet.group.position); sun.target.updateMatrixWorld(); eh = outside(s, view); eye.copy(camera.position); }
      const w = s.weather, name = w.night ? "night" : w.time ?? "day", light = TIMES[name] ?? TIMES.day; setHour(TIMES[name] ? name : "day", RUNWAYS[current].headingTrue);
      const seen = visibilityAt(w, eh), dull = clamp((14000 - w.visibility) / 8000 + (w.cloudBase < 1500 ? 0.6 : 0), 0, 1), inCloud = clamp((eh - w.cloudBase) / 12, 0, 1);
      HAZE.copy(CLEAR_HAZE).lerp(STORM_HAZE, dull * (w.rain > 0.5 ? 1 : 0.35)).lerp(CLOUD, inCloud * 0.6);
      const night = w.night ? 1 : 0; AIR.night.value = night;
      if (night) HAZE.copy(NIGHT_HAZE).lerp(NIGHT_CLOUD, inCloud);
      // Lightning: the air, the cloud and the ground light up for a moment. Left out for players who asked for less motion.
      const flash = w.thunder && !reducedMotion ? flashAt(s.t) : null, blaze = flash?.power ?? 0;
      if (flash) { HAZE.lerp(FLASH, blaze * (night ? 0.3 : 0.35)); AIR.flash.value.set(Math.sin(flash.azimuth) * 0.95, 0.3, -Math.cos(flash.azimuth) * 0.95, blaze); } else AIR.flash.value.w = 0;
      bolt.show(flash, eye, w, inCloud > 0.5);
      scene.fog.color.copy(HAZE); AIR.density.value = scene.fog.density = 1.73 / seen; AIR.overcast.value = Math.max(dull, inCloud);
      AIR.inside.value = inCloud; const { far } = group.userData; if (far) { far.visible = seen > 15000; far.material.color.setScalar(night ? 0.03 : 1); }
      AIR.glowing.value = Math.max(light.glowing, AIR.overcast.value * 0.25); sun.intensity = light.power * (1 - 0.93 * AIR.overcast.value); fill.intensity = light.fill - 0.25 * dull;
      const shine = night ? 0.03 : 0.6 - 0.3 * AIR.overcast.value; jet.group.traverse((o) => { if (o.material?.envMap) o.material.envMapIntensity = shine; });
      if (night) { sun.intensity = 0.06; fill.intensity = 0.2; } fill.intensity += blaze * 1.1;
      if (group.userData.lamps) group.userData.lamps.visible = light.glowing > 0.3; if (group.userData.guide) group.userData.guide.visible = light.glowing > 0.3 || w.visibility < 6000;
      beam.intensity = night * 1500; beam.position.set(ey, eh - 3, -ex); beam.target.position.set(ey + 100 * sp, eh - 3 + 100 * Math.tan(s.theta - 5.5 * DEG), -(ex + 100 * cp)); beam.target.updateMatrixWorld();
      rain.material.opacity = night ? 0.1 : 0.3;
      traffic.show(s, eye);
      flakes.visible = w.snow > 0; if (flakes.visible) flakes.userData.update(eye, s, w.snow, night > 0); AIR.snow.value = w.snow ? 0.75 + 0.25 * w.snow : 0;
      rain.visible = w.rain > 0.05; if (rain.visible) rain.userData.update(eye, s, w.rain);
      smoke.update(s, touches, renderer.domElement.height);
      sea.position.set(eye.x, 0, eye.z); AIR.time.value = s.t;
      sea.visible = RUNWAYS[current].airport !== "HAN"; // by the sea
      group.userData.update?.(s.t, w, camera);
      LAMP.px.value = ratio; LAMP.gain.value = light.lamp;
      const angle = Math.atan2(eh - 0.9, inside ? PAPI_X - ex : Math.max(PAPI_X + eye.z, 1)) / DEG;
      const col = papiPoints.geometry.attributes.color;
      [3.5, 3.17, 2.83, 2.5].forEach((limit, i) => { const c = angle > limit ? white : red; col.setXYZ(i, c.r, c.g, c.b); });
      col.needsUpdate = true;
      // Skip the part of the outside that the panel hides while looking ahead
      const plain = inside && deck && Math.abs(yaw) < 0.03 && Math.abs(tilt) < 0.03, open = Math.ceil(height * (1 - PANEL)) + 4;
      const panel = (on) => { cockpit.update(s, attitude, SUN, { night, dull: AIR.overcast.value, yaw, tilt, shake: reducedMotion ? 0 : shake }); if (on) renderer.clearDepth(); renderer.render(cockpit.scene, cockpit.camera); };
      if (rehearse) { rehearse = false; if (!inside) { seat(true); panel(false); seat(false); } } // covered at once by the real picture
      renderer.info.reset(); renderer.clear(); if (plain) { renderer.setScissorTest(true); renderer.setScissor(0, height - open, width, open); }
      renderer.render(scene, camera); renderer.setScissorTest(false);
      if (inside) panel(true);
    },
    dispose() { turn++; release(scene); release(cockpit.scene); release(studio); mirror.dispose(); pmrem.dispose(); renderer.dispose(); },
  };
}
