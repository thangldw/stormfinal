import * as THREE from "three";

// Haneda laid out from the published runway coordinates (OurAirports), relative to the 34L threshold:
// C 34R/16L runs parallel 1,699 m to the right, D 05/23 sits on its own platform to the south-east,
// B 04/22 crosses the far end. Land, water, buildings and mountains come from open data (see scenery.js).
export function buildHaneda({ group, rw, layer, quads, groundMaterial, runwayMarkings, numberTexture, lights, at, PAPI_X, seeded }) {
  /** A strip between two points, as x/y in runway axes. */
  const strip = ([x0, y0], [x1, y1], width, material, order, grow = 0) => {
    const len = Math.hypot(x1 - x0, y1 - y0) + grow * 2, m = layer(group, quads([[-grow, len - grow, -width / 2, width / 2]]), material, order);
    m.position.copy(at(x0, y0)); m.rotation.y = -Math.atan2(y1 - y0, x1 - x0); return m;
  };
  const asphalt = groundMaterial("#666a6c", 0.45, 0.14), shoulder = groundMaterial("#74777a", 0.3, 0.1);
  const paint = new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false });

  // Main runway first, then the others with their own paint
  const others = [{ a: [-583, 1699], b: [2777, 1699], number: "34", side: "R", w: 60 }, { a: [2302, -1223], b: [3362, 1046], number: "04", side: "", w: 60 }, { a: [-2020, 695], b: [-1266, 3082], number: "05", side: "", w: 60 }];
  for (const o of others) {
    const len = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]);
    strip(o.a, o.b, o.w + 15, shoulder, -6.5, 50); strip(o.a, o.b, o.w, asphalt, -6);
    const m = layer(group, quads(runwayMarkings({ length: len, width: o.w })), paint, -5.8); m.position.copy(at(...o.a)); m.rotation.y = -Math.atan2(o.b[1] - o.a[1], o.b[0] - o.a[0]);
  }
  const L = rw.length, W = rw.width;
  layer(group, quads([[-60, L + 60, -W / 2 - 7.5, W / 2 + 7.5]]), shoulder, -5.5);
  layer(group, quads([[0, L, -W / 2, W / 2]]), asphalt, -5);
  layer(group, quads(runwayMarkings(rw)), paint, -4);
  const rnd = seeded(41), streaks = [];
  for (let i = 0; i < 60; i++) { const x = 220 + rnd() * 420, y = (rnd() < 0.5 ? -1 : 1) * (4.2 + rnd() * 2.8); streaks.push([x, x + 80 + rnd() * 190, y - 0.35, y + 0.35]); }
  const rubber = new THREE.MeshBasicMaterial({ color: "#15171a", transparent: true, opacity: 0.17, depthTest: false, depthWrite: false });
  layer(group, quads(streaks), rubber, -3);
  const number = new THREE.Mesh(new THREE.PlaneGeometry(15, 30).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: numberTexture(rw), transparent: true, depthTest: false, depthWrite: false }));
  number.position.copy(at(64, 0)); number.renderOrder = -4; group.add(number);

  // Buildings
  const mat = (color) => new THREE.MeshLambertMaterial({ color }), wall = mat("#d3d6d6"), roof = mat("#eceeed"), glass = mat("#4f6b80"), steel = mat("#8a9196"), rust = mat("#c8552f"), white = mat("#f0f1ef");
  glass.emissive.set("#ffcf8f"); glass.emissiveIntensity = 0;
  const box = (x, y, l, w, h, m, z = 0, turn = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(at(x, y, z + h / 2)); b.rotation.y = turn; group.add(b); return b; };
  // The control tower: slim shaft, wide cab
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8, 98, 14), white); shaft.position.copy(at(1000, 820, 49)); group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(14, 9, 12, 16), glass); cab.position.copy(at(1000, 820, 103)); group.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(12, 14.5, 3, 16), white); cap.position.copy(at(1000, 820, 110.5)); group.add(cap);
  for (let i = 0; i < 4; i++) box(PAPI_X, -W / 2 - 15 - i * 9, 1.2, 2.4, 0.8, steel);

  // Approach light pier over the bay, with its red framework
  box(-520, 0, 760, 3, 0.7, steel, 0);
  for (let x = 150; x <= 900; x += 30) { box(-x, 0, 1.4, x === 300 ? 32 : x === 150 ? 20 : 9, 0.7, rust, 0.3); }

  // Landmarks at their true bearings from the threshold
  const tower = (x, y, h, r, color, tip) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r, h, 8), mat(color)); t.position.copy(at(x, y, h / 2)); group.add(t); const p = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.3, h * 0.05, 10), mat(tip)); p.position.copy(at(x, y, h * 0.62)); group.add(p); };
  tower(13587, 3628, 333, 48, "#d2512c", "#f2f2f0"); tower(15594, 11618, 634, 40, "#b9c6d1", "#dfe6ec");
  const bridge = (x0, y0, x1, y1, h, color) => {
    const len = Math.hypot(x1 - x0, y1 - y0), turn = -Math.atan2(y1 - y0, x1 - x0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    box(mx, my, len * 1.7, 24, 6, mat(color), 50, turn);
    for (const [x, y] of [[x0, y0], [x1, y1]]) box(x, y, 14, 30, h, mat(color), 0, turn);
    const pts = []; for (let i = 0; i <= 24; i++) { const k = i / 24; pts.push(at(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 58 + (h - 58) * (2 * k - 1) ** 2)); }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 3, 5), mat(color)));
  };
  bridge(10750, 3500, 10540, 4070, 126, "#e6eaec"); bridge(5250, 7300, 5370, 7740, 88, "#aab6bf");
  // Ships in the bay
  const ships = [];
  for (const [x, y, l, c, v] of [[-4200, -1500, 170, "#7a2e24", 5], [-6500, 1700, 210, "#24445e", -6], [-2600, -2300, 90, "#e8eae8", 8], [-8000, -600, 130, "#3d4a40", 4], [3900, 5200, 160, "#24445e", -4], [-3300, 4700, 190, "#5b2a2a", 5]]) {
    const s = new THREE.Group(), add = (sx, sy, sz, m, px, py) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(0, py, px); s.add(b); };
    add(l * 0.15, 12, l, mat(c), 0, 5); add(l * 0.13, 18, l * 0.12, white, l * 0.36, 19); add(l * 0.12, 9, l * 0.55, steel, -l * 0.08, 14);
    s.rotation.y = Math.PI / 2 + (v < 0 ? Math.PI : 0) + 0.2; group.add(s); ships.push({ s, x, y, v });
  }
  // Apron and side-runway lights
  const pts = []; for (const o of others) { const len = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), ux = (o.b[0] - o.a[0]) / len, uy = (o.b[1] - o.a[1]) / len; for (let d = 0; d <= len; d += 60) for (const q of [-31, 31]) pts.push([o.a[0] + ux * d - uy * q, o.a[1] + uy * d + ux * q, 0.5, "#ffe9c4", 0.8]); }
  for (let x = 0; x < 2900; x += 55) { pts.push([x, 182, 0.3, "#3f7dff", 0.6]); pts.push([x, 1512, 0.3, "#3f7dff", 0.6]); }
  const side = lights(pts); group.add(side);
  const beacon = lights([[1000, 820, 113, "#ffffff", 2.4]]); group.add(beacon);

  const glow = group.userData.glow = [];
  for (const [x0, x1, y] of [[1000, 1720, 480], [1360, 2050, 1190], [1360, 1940, -620]]) for (let x = x0; x < x1; x += 90) glow.push([x, y, 24, "#fff1d6", 2.4]);
  const dry = new THREE.Color("#666a6c"), wet = new THREE.Color("#2f3438");
  group.userData.update = (t, weather) => {
    for (const { s, x, y, v } of ships) s.position.copy(at(x, y + v * t));
    beacon.visible = t % 1.6 < 0.16; asphalt.color.copy(weather.wet ? wet : dry); glass.emissiveIntensity = weather.night ? 0.28 : 0;
  };
}
