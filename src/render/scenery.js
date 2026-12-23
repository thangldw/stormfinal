import * as THREE from "three";

// The real surroundings of an airport, made by scripts/scenery from open data (credits in NOTICE):
// satellite and aerial photos in three levels, ground heights, building outlines, trees and far mountains.
const LEVELS = {
  HND: [[-36000, -36000, 72000], [-12500, -10240, 20480], [-2200, -2100, 6144]],
  HAN: [[-36000, -36000, 72000], [-12500, -10240, 20480], [-1100, -2300, 6144]],
};
const HEIGHTS = 512, small = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

/** Colour of the photographed ground and how wet it is, at x/z in world axes. */
const GROUND = `
uniform sampler2D map0, map1, map2, wet0, wet1, wet2; uniform vec3 l0, l1, l2;
vec2 inLevel(vec3 l, vec2 w){ return vec2((w.x - l.y) / l.z, (l.x + l.z + w.y) / l.z); }
float cover(vec2 u, float soft){ vec2 e = min(u, 1.0 - u); return smoothstep(0.0, soft, min(e.x, e.y)); }
vec4 ground(vec2 w){ vec2 a = inLevel(l0, w), b = inLevel(l1, w), c = inLevel(l2, w);
  vec4 g = vec4(texture2D(map0, a).rgb, texture2D(wet0, a).r), g1 = vec4(texture2D(map1, b).rgb, texture2D(wet1, b).r), g2 = vec4(texture2D(map2, c).rgb, texture2D(wet2, c).r);
  return mix(mix(g, g1, cover(b, 0.06)), g2, cover(c, 0.05)); }`;

async function texture(url, color, limit) {
  const blob = await (await fetch(url)).blob(); let image = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  if (image.width > limit) { const smaller = await createImageBitmap(image, { resizeWidth: limit, resizeHeight: limit, resizeQuality: "high" }); image.close(); image = smaller; }
  const t = new THREE.Texture(image); t.flipY = false; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = color ? 8 : 2; t.needsUpdate = true;
  t.onUpdate = () => { image.close(); t.onUpdate = null; }; return t;
}
const numbers = async (url) => new Int16Array(await (await fetch(url)).arrayBuffer());

/** Fetches everything, then returns a function that puts it into the group in one go. */
export async function loadScenery({ code, group, air, glsl, at, lights, parkedJet, seeded }) {
  const { NOISE, WATER, HAZED } = glsl, base = `${import.meta.env?.BASE_URL ?? "./"}scenery/${code}/`, phone = small(), limit = phone ? 2048 : 4096;
  const [map0, map1, map2, wet0, wet1, wet2, heights, far, boxes, shapes, woods] = await Promise.all([
    ...[0, 1, 2].map((i) => texture(`${base}map${i}.webp`, true, limit)), ...[0, 1, 2].map((i) => texture(`${base}wet${i}.webp`, false, limit)),
    numbers(`${base}ground.bin`), numbers(`${base}far.bin`), numbers(`${base}buildings.bin`), fetch(`${base}shapes.json`).then((r) => r.json()), code === "HAN" ? numbers(`${base}trees.bin`) : new Int16Array(),
  ]);
  const photos = { map0, map1, map2, wet0, wet1, wet2 }, levels = LEVELS[code];
  const uniforms = { ...air, ...Object.fromEntries(Object.entries(photos).map(([k, value]) => [k, { value }])), ...Object.fromEntries(levels.map((l, i) => [`l${i}`, { value: new THREE.Vector3(...l) }])) };
  const HEAD = `uniform vec3 sun, haze; uniform float time, density, overcast, night; ${NOISE} ${HAZED} ${GROUND}`;
  const TAIL = "gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
  const [x0, y0, side] = levels[0];
  const heightAt = (x, y) => {
    const c = ((y - y0) / side) * (HEIGHTS - 1), r = ((x0 + side - x) / side) * (HEIGHTS - 1), ci = Math.min(Math.max(Math.floor(c), 0), HEIGHTS - 2), ri = Math.min(Math.max(Math.floor(r), 0), HEIGHTS - 2), u = c - ci, v = r - ri, i = ri * HEIGHTS + ci;
    return (heights[i] * (1 - u) + heights[i + 1] * u) * (1 - v) + (heights[i + HEIGHTS] * (1 - u) + heights[i + HEIGHTS + 1] * u) * v;
  };
  const add = (mesh, order = 0) => { mesh.renderOrder = order; mesh.frustumCulled = false; group.add(mesh); return mesh; };

  return () => {
    // Land and inland water in one surface
    const step = phone ? 3 : 2, n = Math.floor((HEIGHTS - 1) / step) + 1, pos = new Float32Array(n * n * 3), index = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const k = r * n + c, rr = Math.min(r * step, HEIGHTS - 1), cc = Math.min(c * step, HEIGHTS - 1), d = side / (HEIGHTS - 1);
      pos.set([y0 + cc * d, heights[rr * HEIGHTS + cc], -(x0 + side - rr * d)], k * 3);
      if (r && c) index.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
    }
    const land = new THREE.BufferGeometry(); land.setAttribute("position", new THREE.BufferAttribute(pos, 3)); land.setIndex(index); land.computeVertexNormals();
    const soil = new THREE.ShaderMaterial({
      uniforms, vertexShader: "varying vec3 w, nn; void main(){ w = position; nn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y - 0.5, position.z, 1.0); }", // a little under the paint of the runways
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8,
      fragmentShader: `varying vec3 w, nn; ${HEAD} ${WATER}
        void main(){ vec3 v = cameraPosition - w; float dist = length(v); v /= dist; vec4 g = ground(w.xz); vec3 n = normalize(nn);
          float near = exp(-dist / 900.0), mid = exp(-dist / 3500.0); vec3 c = g.rgb;
          c *= 1.0 + (noise(w.xz * 1.7) - 0.5) * 0.35 * near + (fbm(w.xz * 0.16) - 0.5) * 0.5 * mid;
          float day = max(dot(n, sun), 0.0) / sun.y; c *= mix(mix(0.45 + 0.55 * day, 1.0, 0.25), 0.55, overcast) * 0.86; c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), ${code === "HND" ? "0.04" : "0.30"} + 0.2 * overcast);
          c *= mix(vec3(1.0), vec3(0.016, 0.019, 0.030), night); float town = smoothstep(0.05, 0.0, max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b))) * smoothstep(0.03, 0.12, g.g); c += vec3(1.0,0.62,0.30) * town * fbm(w.xz * 0.006) * 0.035 * night * (1.0 - near);
          float wet = smoothstep(0.50, 0.60, g.a) * step(w.y, 400.0); if (wet > 0.0) c = mix(c, waterColor(w, v, dist, ${code === "HND" ? "vec3(0.030,0.105,0.140)" : "mix(vec3(0.05,0.09,0.08), g.rgb, 0.6)"}), wet);
          c = hazed(c, dist); ${TAIL} }`,
    });
    soil.userData.textures = Object.values(photos); add(new THREE.Mesh(land, soil), -9);

    // Buildings: roofs take their colour from the photo, walls get floors and windows
    const shade = `varying vec3 w, nn; varying vec4 q; ${HEAD}
      void main(){ float dist = distance(cameraPosition, w); vec3 n = normalize(nn); vec3 c; float glow = 0.0;
        if (n.y > 0.5) c = ground(w.xz).rgb * 0.8;
        else { vec3 own = ground(q.xy).rgb; float grey = dot(own, vec3(0.33)); float s = hash(floor(q.xy * 0.37)); c = mix(vec3(grey), own, 0.35) * 0.4 + mix(vec3(0.24,0.23,0.22), vec3(0.62,0.60,0.56), s) * 0.5;
          if (q.w > 60.0 && s > 0.45) c = mix(c, vec3(0.16,0.21,0.26), 0.7);
          float along = dot(w.xz, vec2(-n.z, n.x)); vec2 cell = vec2(along / 3.2, q.z / 3.5), id = floor(cell), f = fract(cell); float seen = 1.0 - smoothstep(0.35, 0.9, max(fwidth(cell.x), fwidth(cell.y)));
          float slab = step(0.5, hash(floor(q.xy * 0.37) + 3.0)); // some have separate windows, some have ribbons of glass
          float pane = step(0.30, f.x + slab) * step(f.x - slab, 0.74) * step(0.34, f.y) * step(f.y, 0.74); float homes = smoothstep(13.0, 24.0, q.w); float k = mix(0.18 + 0.12 * slab, pane, seen) * mix(0.35, 1.0, homes);
          c = mix(c, vec3(0.05,0.075,0.10) + 0.10 * haze * s, k * 0.6); glow = mix(0.12, step(0.72, hash(id + floor(q.xy))), seen) * k; c *= 0.72 + 0.28 * smoothstep(0.0, 14.0, q.z); }
        float direct = max(dot(n, sun), 0.0); c *= mix(vec3(0.36,0.43,0.54) + vec3(1.35,1.16,0.90) * direct, vec3(0.62), overcast);
        c *= mix(1.0, 0.02, night); c += vec3(1.0,0.72,0.38) * glow * night * 0.8;
        c = hazed(c, dist); ${TAIL} }`;
    const total = boxes.length / 6, count = phone ? Math.min(total, 24000) : total, place = new Float32Array(count * 4), size = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [px, py, l, d, h, a] = boxes.subarray(i * 6, i * 6 + 6), x = px / 1.5, y = py / 1.5; // l runs along angle a, which is measured from forward to right
      place.set([y, heightAt(x, y) - 1, -x, a / 10000], i * 4); size.set([d / 10, h / 10 + 1, l / 10, 0], i * 4);
    }
    const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), many = new THREE.InstancedBufferGeometry(); many.index = cube.index; many.attributes.position = cube.attributes.position; many.attributes.normal = cube.attributes.normal;
    many.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4)); many.setAttribute("size", new THREE.InstancedBufferAttribute(size, 4)); many.instanceCount = count;
    add(new THREE.Mesh(many, new THREE.ShaderMaterial({ uniforms, fragmentShader: shade, vertexShader: `attribute vec4 place, size; varying vec3 w, nn; varying vec4 q;
      void main(){ float c = cos(place.w), s = sin(place.w); vec3 p = position * size.xyz; w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + place.xyz; nn = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z); q = vec4(place.xz, p.y, size.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }` })));
    const verts = [], normals = [], about = [];
    for (const [h, flat] of shapes.outlines) {
      const ring = []; for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i + 1], -flat[i])); if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
      const mid = ring[0], put = (p, y, nx, ny, nz) => { verts.push(p.x, y, p.y); normals.push(nx, ny, nz); about.push(mid.x, mid.y, y, h); };
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], d = a.distanceTo(b) || 1, nx = (b.y - a.y) / d, nz = -(b.x - a.x) / d; for (const [p, y] of [[a, 0], [b, 0], [b, h], [a, 0], [b, h], [a, h]]) put(p, y, nx, 0, nz); });
      for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of t) put(ring[i], h, 0, 1, 0);
    }
    const halls = new THREE.BufferGeometry(); halls.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3)); halls.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); halls.setAttribute("about", new THREE.Float32BufferAttribute(about, 4));
    add(new THREE.Mesh(halls, new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, fragmentShader: shade, vertexShader: "attribute vec4 about; varying vec3 w, nn; varying vec4 q; void main(){ w = position; nn = normal; q = about; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }" })));

    // Shadows on the ground: the same shapes flattened along the sunlight. The stencil keeps overlapping ones from adding up.
    if (!phone) {
      const cast = (attributes, solid) => new THREE.ShaderMaterial({
        uniforms: air, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
        vertexShader: `${attributes} uniform vec3 sun; varying float far; void main(){ ${solid} w.xz -= sun.xz / max(sun.y, 0.2) * up; w.y = floorY + 0.12; far = distance(cameraPosition, w); gl_Position = far > 7000.0 ? vec4(0.0, 0.0, -9.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: "uniform float overcast, night; varying float far; void main(){ float a = 0.42 * (1.0 - overcast) * (1.0 - night) * (1.0 - smoothstep(2500.0, 6500.0, far)); if (a < 0.01) discard; gl_FragColor = vec4(0.02, 0.035, 0.06, a); }",
      });
      add(new THREE.Mesh(many, cast("attribute vec4 place, size;", "float c = cos(place.w), s = sin(place.w); vec3 p = position * size.xyz; float up = max(p.y - 1.0, 0.0), floorY = place.y + 1.0; vec3 w = vec3(c * p.x - s * p.z, 0.0, s * p.x + c * p.z) + place.xyz;")), -1);
      add(new THREE.Mesh(halls, cast("", "vec3 w = position; float up = w.y, floorY = 0.0;")), -1);
    }

    // Tanks, chimneys, towers
    const rnd = seeded(5), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), scale = new THREE.Vector3(), tint = new THREE.Color();
    const solid = (geometry, list, put) => { if (!list.length) return; const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), list.length); list.forEach((it, i) => put(mesh, it, i)); add(mesh); };
    solid(new THREE.CylinderGeometry(0.93, 1, 1, 18), shapes.things.filter((t) => t[4] < 330), (mesh, [kind, x, y, r, h], i) => { mesh.setMatrixAt(i, m.compose(v.set(y, heightAt(x, y) + h / 2, -x), turn.identity(), scale.set(r, h, r))); mesh.setColorAt(i, tint.set(kind === 2 ? "#dfe2df" : i % 2 ? "#c9c9c4" : "#c0674a")); });
    const tree = new THREE.IcosahedronGeometry(0.6, 1), tp = tree.attributes.position; for (let i = 0; i < tp.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(tp.getX(i) * 19 + tp.getY(i) * 31 + tp.getZ(i) * 23)); tp.setXYZ(i, tp.getX(i) * k, tp.getY(i) * k, tp.getZ(i) * k); } tree.computeVertexNormals();
    solid(tree, Array.from({ length: Math.floor(woods.length / (phone ? 6 : 2)) }, (_, i) => i), (mesh, i) => { const x = woods[i * 2] / 1.5, y = woods[i * 2 + 1] / 1.5, h = 3.5 + rnd() * 5, t = rnd(); mesh.setMatrixAt(i, m.compose(v.set(y, heightAt(x, y) + h * 0.42, -x), turn.setFromAxisAngle(up, t * 6), scale.set(h * 1.05, h, h * 1.05))); mesh.setColorAt(i, tint.setHSL(0.25 + t * 0.06, 0.24, 0.10 + rnd() * 0.07)); });
    for (const [x, y, heading] of shapes.jets.slice().sort((a, b) => Math.hypot(a[0] - 1200, a[1]) - Math.hypot(b[0] - 1200, b[1])).slice(0, phone ? 14 : 70)) group.add(parkedJet(x - 24 * Math.cos(heading), y - 24 * Math.sin(heading), heading));

    // Mountains past the map, pulled in to fit the drawing distance; seen from the airport the angles stay true
    const A = 720, R = 48, peaks = new Float32Array((A + 1) * R * 3), extra = new Float32Array((A + 1) * R * 2), faces = [];
    for (let k = 0; k < R; k++) for (let i = 0; i <= A; i++) {
      const r = 33000 + (k / (R - 1)) ** 1.4 * 125000, a = (i / A) * 2 * Math.PI, near = 35000 + (r - 33000) * 0.17, h = far[k * A + (i % A)], j = k * (A + 1) + i;
      const seen = Math.max(h - (r * r) / (2 * 7.4e6), -200) * (near / r) * (k ? 1 : 0); peaks.set([Math.sin(a) * near, seen, -Math.cos(a) * near], j * 3); extra.set([h, r], j * 2);
      if (k && i) faces.push(j - A - 2, j - A - 1, j - 1, j - A - 1, j, j - 1);
    }
    const ridge = new THREE.BufferGeometry(); ridge.setAttribute("position", new THREE.BufferAttribute(peaks, 3)); ridge.setAttribute("extra", new THREE.BufferAttribute(extra, 2)); ridge.setIndex(faces); ridge.computeVertexNormals();
    const rock = new THREE.ShaderMaterial({
      uniforms: air, side: THREE.DoubleSide, vertexShader: "attribute vec2 extra; varying vec2 k; varying vec3 nn; void main(){ k = extra; nn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 k; varying vec3 nn; uniform vec3 sun, haze; uniform float night; ${NOISE}
        void main(){ if (k.x < 2.0) discard; vec3 n = normalize(nn); if (n.y < 0.0) n = -n; vec3 c = mix(vec3(0.10,0.15,0.12), vec3(0.20,0.19,0.18), smoothstep(900.0, 2200.0, k.x)); c = mix(c, vec3(1.9,1.92,1.98), smoothstep(${code === "HND" ? "1900.0, 2500.0" : "5000.0, 6000.0"}, k.x));
          c *= 0.55 + 0.75 * max(dot(n, sun), 0.0) ; float veil = 1.0 - exp(-k.y / 130000.0) * 0.92; veil *= mix(0.92, 0.38, smoothstep(700.0, 2300.0, k.x)); c = mix(c * (1.0 - night * 0.97), haze * mix(vec3(0.55,0.70,0.90), vec3(1.0), veil * veil), veil); ${TAIL} }`,
    });
    rock.color = new THREE.Color(); const range = add(new THREE.Mesh(ridge, rock), -9.5); range.userData.far = true;

    const glow = [...(group.userData.glow ?? [])]; for (let i = 0; i < shapes.lamps.length; i += phone ? 4 : 2) { const x = shapes.lamps[i], y = shapes.lamps[i + 1]; glow.push([x, y, heightAt(x, y) + 9, i % 6 ? "#ffc27a" : "#fff0d8", 0.85]); }
    const lamps = lights(glow, 24000); lamps.visible = false; add(lamps, 5); group.userData.lamps = lamps;
  };
}
