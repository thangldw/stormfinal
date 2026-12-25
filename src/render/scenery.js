import * as THREE from "three";
import { upload } from "./gradual.js";
import { askEarly, photo } from "./photos.js";

// The real surroundings of an airport, made by scripts/scenery from open data (credits in NOTICE):
// satellite and aerial photos in three levels, ground heights, building outlines, trees and far mountains.
const LEVELS = {
  HND: [[-36000, -36000, 72000], [-12500, -10240, 20480], [-2200, -2100, 6144]],
  HAN: [[-36000, -36000, 72000], [-12500, -10240, 20480], [-1100, -2300, 6144]],
  DAD: [[-36000, -36000, 72000], [-10000, -10240, 20480], [-1100, -2900, 6144]],
};
const HEIGHTS = 512, small = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

/** The sharpest photo, 0.5 m to a pixel: first x, first y, length and width of what it covers. */
const NEAR = { HND: [-600, -700, 4096, 2048] };

/** Colour of the photographed ground and how wet it is, at x/z in world axes. */
const GROUND = `
uniform sampler2D near; uniform vec4 l3; uniform float sharp;
uniform sampler2D map0, map1, map2, wet0, wet1, wet2; uniform vec3 l0, l1, l2;
vec2 inLevel(vec3 l, vec2 w){ return vec2((w.x - l.y) / l.z, (l.x + l.z + w.y) / l.z); }
float cover(vec2 u, float soft){ vec2 e = min(u, 1.0 - u); return smoothstep(0.0, soft, min(e.x, e.y)); }
/** 1 where the sharpest photo covers the ground. */
float covered(vec2 w){ vec2 d = vec2((w.x - l3.y) / l3.w, (l3.x + l3.z + w.y) / l3.z), e = min(d, 1.0 - d); return sharp * smoothstep(0.0, 0.02, e.y) * smoothstep(0.0, 0.035, e.x); }
vec4 ground(vec2 w){ vec2 a = inLevel(l0, w), b = inLevel(l1, w), c = inLevel(l2, w);
  vec4 g = vec4(texture2D(map0, a).rgb, texture2D(wet0, a).r), g1 = vec4(texture2D(map1, b).rgb, texture2D(wet1, b).r), g2 = vec4(texture2D(map2, c).rgb, texture2D(wet2, c).r);
  g = mix(mix(g, g1, cover(b, 0.06)), g2, cover(c, 0.05)); vec3 g3 = texture2D(near, vec2((w.x - l3.y) / l3.w, (l3.x + l3.z + w.y) / l3.z)).rgb; g.rgb = mix(g.rgb, g3, covered(w)); return g; }`;

async function texture(url, color, limit) {
  let image = await photo(absolute(url));
  if (image.width > limit) { const smaller = await createImageBitmap(image, { resizeWidth: limit, resizeHeight: limit, resizeQuality: "high" }); image.close(); image = smaller; }
  const t = new THREE.Texture(image); t.flipY = false; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = color ? 8 : 2; return t;
}
const folder = (code) => `${import.meta.env?.BASE_URL ?? "./"}scenery/${code}/`, FIRST = ["map0", "map1", "map2", "wet0", "wet1", "wet2"];
/** Starts on the photos of an airport before the 3D world exists. */
export const prepareScenery = (code) => askEarly(FIRST.map((name) => absolute(`${folder(code)}${name}-quick.webp`)));
const absolute = (path) => new URL(path, document.baseURI).href; // the worker lives in another folder
const numbers = async (url) => new Int16Array(await (await fetch(url)).arrayBuffer());

/**
 * Fetches everything, then returns `build(land)`, a generator that puts it into a group step by step, `sharpen()`, which
 * replaces the small photos by the full ones afterwards, and `drop()`, which frees the photos if nobody wants them any more.
 */
export async function loadScenery({ code, group, renderer, air, glsl, at, lights, buildJets, seeded, most = 4096, light = false, detail = () => ({ houses: 1, casts: true }) }) {
  const { NOISE, WATER, HAZED, TINTED } = glsl, base = folder(code), phone = small(), plain = phone || light, limit = plain ? 2048 : 4096;
  const fine = !plain && most >= 8192 ? NEAR[code] : null;
  const loading = FIRST.map((name) => texture(`${base}${name}-quick.webp`, name.startsWith("map"), limit)), loaded = Promise.all(loading); loaded.catch(() => {});
  const [extras, heights, far, boxes, shapes, woods] = await Promise.all([
    NEAR[code] ? fetch(`${base}near.json`).then((r) => r.json()).catch(() => null) : null,
    numbers(`${base}ground.bin`), numbers(`${base}far.bin`), numbers(`${base}buildings.bin`), fetch(`${base}shapes.json`).then((r) => r.json()), code !== "HND" ? numbers(`${base}trees.bin`) : new Int16Array(),
  ]);
  const photos = {}, levels = LEVELS[code]; let dropped = false;
  const uniforms = { ...air, ...Object.fromEntries(FIRST.map((k) => [k, { value: null }])), ...Object.fromEntries(levels.map((l, i) => [`l${i}`, { value: new THREE.Vector3(...l) }])) };
  uniforms.near = { value: null }; uniforms.sharp = { value: 0 }; uniforms.l3 = { value: new THREE.Vector4(...(fine ?? [0, 0, 1, 1])) };
  const HEAD = `uniform vec3 sun, haze; uniform float time, density, overcast, night, golden, glowing, snow; ${NOISE} ${HAZED} ${GROUND}`;
  const TAIL = "gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
  const [x0, y0, side] = levels[0];
  const heightAt = (x, y) => {
    const c = ((y - y0) / side) * (HEIGHTS - 1), r = ((x0 + side - x) / side) * (HEIGHTS - 1), ci = Math.min(Math.max(Math.floor(c), 0), HEIGHTS - 2), ri = Math.min(Math.max(Math.floor(r), 0), HEIGHTS - 2), u = c - ci, v = r - ri, i = ri * HEIGHTS + ci;
    return (heights[i] * (1 - u) + heights[i + 1] * u) * (1 - v) + (heights[i + HEIGHTS] * (1 - u) + heights[i + HEIGHTS + 1] * u) * v;
  };
  function* sharpen() {
    // Nearest to the runway first. A photo that does not arrive leaves the small one in place.
    for (const name of ["map2", "map1", "map0", "wet2", "wet1", "wet0"]) {
      let full = null; yield texture(`${base}${name}.webp`, name.startsWith("map"), limit).then((t) => { if (dropped) t.image.close(); else full = t; }, () => {}); if (dropped) return; if (!full) continue;
      mine.push(full); yield* upload(renderer, full);
      const small = photos[name]; uniforms[name].value = photos[name] = full; if (uniforms.near.value === small) uniforms.near.value = full; mine.splice(mine.indexOf(small), 1); small.dispose();
    }
    if (!fine) return; let near = null; yield texture(`${base}near.webp`, true, 8192).then((t) => { if (dropped) t.image.close(); else near = t; }, () => {}); if (!near) return;
    photos.near = near; mine.push(near); yield* upload(renderer, near); uniforms.near.value = near;
    for (const start = performance.now(); uniforms.sharp.value < 1;) { uniforms.sharp.value = Math.min(1, (performance.now() - start) / 700); yield "wait"; }
  }
  const mine = []; // what the ground has to free with itself
  const drop = () => { dropped = true; for (const p of loading) p.then((t) => { t.image?.close?.(); t.dispose(); }, () => {}); };

  function* build(land) {
    const add = (mesh, order = 0) => { mesh.renderOrder = order; mesh.frustumCulled = false; land.add(mesh); return mesh; };
    for (const [i, name] of FIRST.entries()) { let t = null; yield loading[i].then((v) => { t = v; }); uniforms[name].value = photos[name] = t; mine.push(t); yield* upload(renderer, t); }
    uniforms.near.value = photos.map2;
    // Land and inland water in one surface
    const step = plain ? 3 : 2, n = Math.floor((HEIGHTS - 1) / step) + 1, pos = new Float32Array(n * n * 3), index = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const k = r * n + c, rr = Math.min(r * step, HEIGHTS - 1), cc = Math.min(c * step, HEIGHTS - 1), d = side / (HEIGHTS - 1);
      pos.set([y0 + cc * d, heights[rr * HEIGHTS + cc], -(x0 + side - rr * d)], k * 3);
      if (r && c) index.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
    }
    yield; const relief = new THREE.BufferGeometry(); relief.setAttribute("position", new THREE.BufferAttribute(pos, 3)); relief.setIndex(index); relief.computeVertexNormals(); yield;
    const soil = new THREE.ShaderMaterial({
      uniforms, vertexShader: "varying vec3 w, nn; void main(){ w = position; nn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y - 0.5, position.z, 1.0); }", // a little under the paint of the runways
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8,
      fragmentShader: `varying vec3 w, nn; ${HEAD} ${WATER}
        void main(){ vec3 v = cameraPosition - w; float dist = length(v); v /= dist; vec4 g = ground(w.xz); vec3 n = normalize(nn);
          float around = exp(-dist / 900.0) * smoothstep(3600.0, 2600.0, dist), mid = exp(-dist / 3500.0) * smoothstep(9000.0, 6500.0, dist); vec2 thin = fwidth(w.xz) * 1.2 + 0.035; vec3 c = g.rgb;
          float close = exp(-dist / 260.0) * smoothstep(1200.0, 900.0, dist), clear = covered(w.xz), leafy = smoothstep(0.004, 0.030, g.g - max(g.r, g.b) * 0.98), pale = smoothstep(0.26, 0.40, min(g.r, g.b));
          if (mid > 0.0) c *= 1.0 + (fbm(w.xz * 0.16) - 0.5) * 0.5 * mid * (1.0 - 0.75 * clear);
          // Close up the photo runs out: blades and clumps in the grass, grain and slab joints on concrete
          if (around > 0.0) { float clump = fbm(w.xz * vec2(1.1, 0.9)), blades = 0.5, grain = 0.5; if (close > 0.0) { blades = noise(w.xz * vec2(9.0, 5.0)) * 0.6 + noise(w.xz * 23.0) * 0.4; grain = noise(w.xz * 14.0) * 0.5 + noise(w.xz * 3.1) * 0.5; }
          c *= 1.0 + mix((grain - 0.5) * 0.24 * close, (clump - 0.5) * 0.55 * around + (blades - 0.5) * 0.6 * close, leafy);
          vec2 slab = abs(fract(w.xz / 7.5) - 0.5) * 7.5;  c *= 1.0 - 0.16 * pale * around * (1.0 - leafy) * clamp(smoothstep(3.75 - thin.x, 3.75, slab.x) + smoothstep(3.75 - thin.y, 3.75, slab.y), 0.0, 1.0); }
          // Snow lies on fields and level ground, thinner on what people clear and drive on
          if (snow > 0.0) { float patchy = fbm(w.xz * 0.021) * 0.6 + fbm(w.xz * 0.19) * 0.4, road = max(pale * (1.0 - leafy), clear) * 0.45; c = mix(c, vec3(0.80,0.85,0.92) * (0.93 + 0.14 * patchy), snow * smoothstep(0.10, 0.42, patchy + 0.12) * (0.94 - road) * smoothstep(0.55, 0.85, n.y)); }
          float day = max(dot(n, sun), 0.0) / max(sun.y, 0.24); c *= mix(mix(0.45 + 0.55 * day, 1.0, 0.25), 0.55, overcast) * 0.86; c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), ${{ HND: "0.04", HAN: "0.30", DAD: "0.16" }[code]} + 0.2 * overcast); c *= mix(vec3(1.0), vec3(1.02,0.80,0.72), golden * (1.0 - overcast));
          c *= mix(vec3(1.0), vec3(0.016, 0.019, 0.030), night); float town = smoothstep(0.05, 0.0, max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b))) * smoothstep(0.03, 0.12, g.g); if (night > 0.0) c += vec3(1.0,0.62,0.30) * town * fbm(w.xz * 0.006) * 0.035 * night * (1.0 - around);
          float wet = smoothstep(0.50, 0.60, g.a) * step(w.y, 400.0); if (wet > 0.0) c = mix(c, waterColor(w, v, dist, ${code !== "HAN" ? "vec3(0.030,0.105,0.140)" : "mix(vec3(0.05,0.09,0.08), g.rgb, 0.6)"}), wet);
          c = hazed(c, dist); ${TAIL} }`,
    });
    soil.userData.textures = mine; add(new THREE.Mesh(relief, soil), -9);

    // Buildings: roofs take their colour from the photo, walls get floors and windows
    const shade = `varying vec3 w, nn; varying vec4 q; ${HEAD}
      void main(){ float dist = distance(cameraPosition, w); vec3 n = normalize(nn); vec3 c; float glow = 0.0;
        if (n.y > 0.5) c = mix(ground(w.xz).rgb * 0.8, vec3(0.74,0.79,0.86), snow * 0.88);
        else { vec3 own = ground(q.xy).rgb; float grey = dot(own, vec3(0.33)); float s = hash(floor(q.xy * 0.37)); c = mix(vec3(grey), own, 0.35) * 0.4 + mix(vec3(0.24,0.23,0.22), vec3(0.62,0.60,0.56), s) * 0.5;
          if (q.w > 60.0 && s > 0.45) c = mix(c, vec3(0.16,0.21,0.26), 0.7);
          float along = dot(w.xz, vec2(-n.z, n.x)); vec2 cell = vec2(along / 3.2, q.z / 3.5), id = floor(cell), f = fract(cell); float seen = 1.0 - smoothstep(0.35, 0.9, max(fwidth(cell.x), fwidth(cell.y)));
          float slab = step(0.5, hash(floor(q.xy * 0.37) + 3.0)); // some have separate windows, some have ribbons of glass
          float pane = step(0.30, f.x + slab) * step(f.x - slab, 0.74) * step(0.34, f.y) * step(f.y, 0.74); float homes = smoothstep(13.0, 24.0, q.w); float k = mix(0.18 + 0.12 * slab, pane, seen) * mix(0.35, 1.0, homes);
          c = mix(c, vec3(0.05,0.075,0.10) + 0.10 * haze * s, k * 0.6); glow = mix(0.12, step(0.72, hash(id + floor(q.xy))), seen) * k; c *= 0.72 + 0.28 * smoothstep(0.0, 14.0, q.z); }
        float direct = max(dot(n, sun), 0.0); c *= mix(vec3(0.36,0.43,0.54) * (1.0 - 0.18 * golden) + mix(vec3(1.35,1.16,0.90), vec3(1.55,0.86,0.46), golden) * direct, vec3(0.62), overcast);
        c *= mix(1.0, 0.02, night); c += vec3(1.0,0.72,0.38) * glow * max(night, glowing) * 0.8;
        c = hazed(c, dist); ${TAIL} }`;
    // Sorted into square blocks so that those outside the view cost nothing; in each, the bulkiest come first and a simpler picture drops the rest
    const total = boxes.length / 6, BLOCK = 9000, sorted = new Map(), blocks = [], bulk = (i) => boxes[i * 6 + 4] * Math.sqrt(boxes[i * 6 + 2] * boxes[i * 6 + 3]);
    for (let i = 0; i < total; i++) { const key = `${Math.floor(boxes[i * 6] / 1.5 / BLOCK)},${Math.floor(boxes[i * 6 + 1] / 1.5 / BLOCK)}`; if (!sorted.has(key)) sorted.set(key, []); sorted.get(key).push(i); }
    yield; const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), walls = new THREE.ShaderMaterial({ uniforms, fragmentShader: shade, vertexShader: `attribute vec4 place, size; varying vec3 w, nn; varying vec4 q;
      void main(){ float c = cos(place.w), s = sin(place.w); vec3 p = position * size.xyz; w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + place.xyz; nn = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z); q = vec4(place.xz, p.y, size.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }` });
    for (const all of sorted.values()) {
      all.sort((a, b) => bulk(b) - bulk(a)); if (phone) all.length = Math.ceil(all.length * Math.min(1, 24000 / total));
      const count = all.length, place = new Float32Array(count * 4), size = new Float32Array(count * 4), box = new THREE.Box3(), p = new THREE.Vector3();
      all.forEach((k, i) => {
        const [px, py, l, d, h, a] = boxes.subarray(k * 6, k * 6 + 6), x = px / 1.5, y = py / 1.5; // l runs along angle a, which is measured from forward to right
        place.set([y, heightAt(x, y) - 1, -x, a / 10000], i * 4); size.set([d / 10, h / 10 + 1, l / 10, 0], i * 4); box.expandByPoint(p.set(y, place[i * 4 + 1], -x)); box.expandByPoint(p.setY(p.y + h / 10 + 1));
      });
      const many = new THREE.InstancedBufferGeometry(); many.index = cube.index; many.attributes.position = cube.attributes.position; many.attributes.normal = cube.attributes.normal;
      many.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4)); many.setAttribute("size", new THREE.InstancedBufferAttribute(size, 4));
      many.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); many.boundingSphere.radius += 400; // room for long buildings and their shadows
      const middle = many.boundingSphere.center; add(new THREE.Mesh(many, walls)).frustumCulled = true; blocks.push({ many, count, middle, reach: many.boundingSphere.radius, close: middle.length() < 9000 }); yield;
    }
    const verts = [], normals = [], about = [];
    for (const [h, flat] of shapes.outlines) {
      const ring = []; for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i + 1], -flat[i])); if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
      const mid = ring[0], put = (p, y, nx, ny, nz) => { verts.push(p.x, y, p.y); normals.push(nx, ny, nz); about.push(mid.x, mid.y, y, h); };
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], d = a.distanceTo(b) || 1, nx = (b.y - a.y) / d, nz = -(b.x - a.x) / d; for (const [p, y] of [[a, 0], [b, 0], [b, h], [a, 0], [b, h], [a, h]]) put(p, y, nx, 0, nz); });
      for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of t) put(ring[i], h, 0, 1, 0);
      yield;
    }
    const halls = new THREE.BufferGeometry(); halls.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3)); halls.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); halls.setAttribute("about", new THREE.Float32BufferAttribute(about, 4));
    add(new THREE.Mesh(halls, new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, fragmentShader: shade, vertexShader: "attribute vec4 about; varying vec3 w, nn; varying vec4 q; void main(){ w = position; nn = normal; q = about; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }" })));

    // Shadows on the ground: the same shapes flattened along the sunlight. The stencil keeps overlapping ones from adding up.
    let casting = true, hallCast = null;
    if (!phone) {
      const cast = (attributes, solid) => new THREE.ShaderMaterial({
        uniforms: air, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
        vertexShader: `${attributes} uniform vec3 sun; varying float far; void main(){ ${solid} w.xz -= sun.xz / max(sun.y, 0.2) * up; w.y = floorY + 0.12; far = distance(cameraPosition, w); gl_Position = far > 7000.0 ? vec4(0.0, 0.0, -9.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: "uniform float overcast, night, golden; varying float far; void main(){ float a = (0.42 - 0.14 * golden) * (1.0 - overcast) * (1.0 - night) * (1.0 - smoothstep(2500.0, 6500.0, far)); if (a < 0.01) discard; gl_FragColor = vec4(0.02, 0.035, 0.06, a); }",
      });
      const low = cast("attribute vec4 place, size;", "float c = cos(place.w), s = sin(place.w); vec3 p = position * size.xyz; float up = max(p.y - 1.0, 0.0), floorY = place.y + 1.0; vec3 w = vec3(c * p.x - s * p.z, 0.0, s * p.x + c * p.z) + place.xyz;"); for (const b of blocks) { b.cast = add(new THREE.Mesh(b.many, low), -1); b.cast.frustumCulled = true; }
      hallCast = add(new THREE.Mesh(halls, cast("", "vec3 w = position; float up = w.y, floorY = 0.0;")), -1);
    }

    /** Draws more or less of what is already here. */
    const woodland = []; let plainTrees = false;
    group.userData.detail = ({ houses, casts }) => { casting = casts; plainTrees = !casts; for (const w of woodland) w.count = Math.ceil(w.userData.count * (casts ? 1 : 0.6)); if (hallCast) hallCast.visible = casts; for (const b of blocks) b.many.instanceCount = Math.ceil(b.count * (phone ? 1 : b.close ? Math.min(1, houses * 1.8) : houses)); };

    yield; // Tanks, chimneys, towers
    const rnd = seeded(5), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), scale = new THREE.Vector3(), tint = new THREE.Color();
    const solid = (geometry, list, put) => { if (!list.length) return; const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), list.length); list.forEach((it, i) => put(mesh, it, i)); add(mesh); };
    solid(new THREE.CylinderGeometry(0.93, 1, 1, 18), shapes.things.filter((t) => t[4] < 330), (mesh, [kind, x, y, r, h], i) => { mesh.setMatrixAt(i, m.compose(v.set(y, heightAt(x, y) + h / 2, -x), turn.identity(), scale.set(r, h, r))); mesh.setColorAt(i, tint.set(kind === 2 ? "#dfe2df" : i % 2 ? "#c9c9c4" : "#c0674a")); });
    // Trees in square blocks too: plain ones far away, where the difference is under a pixel or two
    const crown = (detail) => { const g = new THREE.IcosahedronGeometry(0.6, detail), tp = g.attributes.position; for (let i = 0; i < tp.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(tp.getX(i) * 19 + tp.getY(i) * 31 + tp.getZ(i) * 23)); tp.setXYZ(i, tp.getX(i) * k, tp.getY(i) * k, tp.getZ(i) * k); } g.computeVertexNormals(); return g; };
    const tree = crown(1), bush = crown(0), stands = new Map(), leaves = new THREE.MeshLambertMaterial();
    for (let i = 0; i < Math.floor(woods.length / (phone ? 6 : 2)); i++) { const key = `${Math.floor(woods[i * 2] / 1.5 / 2500)},${Math.floor(woods[i * 2 + 1] / 1.5 / 2500)}`; if (!stands.has(key)) stands.set(key, []); stands.get(key).push(i); }
    for (const list of stands.values()) {
      const mesh = new THREE.InstancedMesh(tree, leaves, list.length); woodland.push(mesh); mesh.userData.count = list.length;
      list.forEach((i, n) => { const x = woods[i * 2] / 1.5, y = woods[i * 2 + 1] / 1.5, h = 3.5 + rnd() * 5, t = rnd(); mesh.setMatrixAt(n, m.compose(v.set(y, heightAt(x, y) + h * 0.42, -x), turn.setFromAxisAngle(up, t * 6), scale.set(h * 1.05, h, h * 1.05))); mesh.setColorAt(n, tint.setHSL(0.25 + t * 0.06, 0.24, 0.10 + rnd() * 0.07)); });
      mesh.computeBoundingSphere(); add(mesh).frustumCulled = true; yield;
    }
    group.userData.detail(detail());
    const parked = shapes.jets.slice().sort((a, b) => Math.hypot(a[0] - 1200, a[1]) - Math.hypot(b[0] - 1200, b[1])).slice(0, phone ? 24 : light ? 45 : 110).map(([x, y, heading], i) => { const k = [0.62, 1, 0.86, 0.62, 0.9][i % 5], back = 30 * k; return [x - back * Math.cos(heading), y - back * Math.sin(heading), heading, k, (i * 5) % 9]; });
    // Traffic: one airliner landing on the parallel runway every two minutes, one taxiing home
    const fleet = buildJets(code === "HND" ? [...parked, [0, 0, 0, 1, 2], [0, 0, 0, 0.9, 5]] : parked, at); land.add(fleet.group); yield;
    const old = group.userData.update; group.userData.update = (t, weather, camera) => {
      old?.(t, weather); const frost = air.snow.value; leaves.color.setRGB(1 + 7 * frost, 1 + 3.7 * frost, 1 + 5.8 * frost); for (const b of blocks) if (b.cast) b.cast.visible = casting && camera.position.distanceTo(b.middle) - b.reach < 7000;
      for (const w of woodland) w.geometry = camera.position.distanceTo(w.boundingSphere.center) - w.boundingSphere.radius < (plainTrees ? 300 : 1200) ? tree : bush; fleet.shade.opacity = 0.36 * (1 - air.overcast.value) * (1 - air.night.value) * (1 - 0.5 * air.golden.value); if (code !== "HND") return;
      const q = (t + 48) % 125, touch = -290, v = 72, x = q < 95 ? -7000 + v * q : 0, rolled = x - touch, s = rolled < 0 ? x : 0;
      if (q < 95 && rolled < 0) fleet.move(parked.length, x, 1699, -s < 0 ? 0 : Math.max(0, (touch - x) * 0.0524), 0, 0.06); else { const u = Math.min(q - (touch + 7000) / v, 50); fleet.move(parked.length, touch + v * u - (0.5 * v * u * u) / 50, 1699, 0, 0); }
      const d = (t * 8) % 2400; fleet.move(parked.length + 1, 2600 - d, 1512, 0, Math.PI);
    };
    if (extras) {
      // Passenger bridges: a tunnel on legs from the terminal to the door
      const legs = extras.bridges.flatMap((p) => Array.from({ length: p.length / 2 - 1 }, (_, i) => p.slice(i * 2, i * 2 + 4))), slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#cfd5d8" }), legs.length * 2); const place = new THREE.Matrix4(), spin = new THREE.Quaternion(), y1 = new THREE.Vector3(0, 1, 0);
      legs.forEach(([ax, ay, bx, by], i) => { const l = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax); spin.setFromAxisAngle(y1, -a); slabs.setMatrixAt(i * 2, place.compose(at((ax + bx) / 2, (ay + by) / 2, 5.6), spin, new THREE.Vector3(3, 2.8, l))); slabs.setMatrixAt(i * 2 + 1, place.compose(at(bx, by, 2.1), spin, new THREE.Vector3(2.2, 4.2, 0.8))); });
      add(slabs);
      const green = []; for (let i = 0; i < extras.taxi.length; i += phone ? 4 : 2) green.push([extras.taxi[i], extras.taxi[i + 1], 0.2, "#35e07c", 0.5]); const guide = lights(green, 5000); guide.visible = false; add(guide, 5); group.userData.guide = guide;
    }

    yield; // Mountains past the map, pulled in to fit the drawing distance; seen from the airport the angles stay true
    const A = 720, R = 48, peaks = new Float32Array((A + 1) * R * 3), extra = new Float32Array((A + 1) * R * 2), faces = [];
    for (let k = 0; k < R; k++) for (let i = 0; i <= A; i++) {
      const r = 33000 + (k / (R - 1)) ** 1.4 * 125000, a = (i / A) * 2 * Math.PI, near = 35000 + (r - 33000) * 0.17, h = far[k * A + (i % A)], j = k * (A + 1) + i;
      const seen = Math.max(h - (r * r) / (2 * 7.4e6), -200) * (near / r) * (k ? 1 : 0); peaks.set([Math.sin(a) * near, seen, -Math.cos(a) * near], j * 3); extra.set([h, r], j * 2);
      if (k && i) faces.push(j - A - 2, j - A - 1, j - 1, j - A - 1, j, j - 1);
    }
    yield; const ridge = new THREE.BufferGeometry(); ridge.setAttribute("position", new THREE.BufferAttribute(peaks, 3)); ridge.setAttribute("extra", new THREE.BufferAttribute(extra, 2)); ridge.setIndex(faces); ridge.computeVertexNormals(); yield;
    const rock = new THREE.ShaderMaterial({
      uniforms: air, side: THREE.DoubleSide, vertexShader: "attribute vec2 extra; varying vec2 k; varying vec3 nn, w; void main(){ w = position; k = extra; nn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 k; varying vec3 nn, w; uniform vec3 sun, haze; uniform float night, golden, overcast, snow; ${NOISE} ${TINTED}
        void main(){ if (k.x < 2.0) discard; vec3 n = normalize(nn); if (n.y < 0.0) n = -n; vec3 c = mix(vec3(0.10,0.15,0.12), vec3(0.20,0.19,0.18), smoothstep(900.0, 2200.0, k.x)); c = mix(c, vec3(1.9,1.92,1.98), smoothstep(${code === "HND" ? "1900.0, 2500.0" : "5000.0, 6000.0"}, k.x)); c = mix(c, vec3(0.80,0.85,0.92), snow * 0.8);
          c *= 0.55 + 0.75 * max(dot(n, sun), 0.0) ; float veil = 1.0 - exp(-k.y / 130000.0) * 0.92; veil *= mix(0.92, 0.38, smoothstep(100.0, 2500.0, k.x)); c = mix(c * (1.0 - night * 0.97), tinted(w - cameraPosition) * mix(mix(vec3(0.55,0.70,0.90), vec3(0.50,0.46,0.66), golden), vec3(1.0), veil * veil), veil); ${TAIL} }`,
    });
    rock.color = new THREE.Color(); const range = add(new THREE.Mesh(ridge, rock), -9.5); group.userData.far = range;

    const glow = [...(group.userData.glow ?? [])]; for (let i = 0; i < shapes.lamps.length; i += phone ? 4 : 2) { const x = shapes.lamps[i], y = shapes.lamps[i + 1]; glow.push([x, y, heightAt(x, y) + 9, i % 6 ? "#ffc27a" : "#fff0d8", 0.85]); }
    const lamps = lights(glow, 24000); lamps.visible = false; add(lamps, 5); group.userData.lamps = lamps;
  }
  return { build, sharpen, drop, loaded };
}
