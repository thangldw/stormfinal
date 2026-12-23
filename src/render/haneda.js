import * as THREE from "three";

// Haneda laid out from the published runway coordinates (OurAirports), relative to the 34L threshold:
// C 34R/16L runs parallel 1,699 m to the right, D 05/23 sits on its own platform to the south-east,
// B 04/22 crosses the far end. Buildings are simplified shapes in roughly the right places.
export function buildHaneda({ group, rw, layer, quads, groundMaterial, runwayMarkings, numberTexture, lights, at, parkedJet, PAPI_X, seeded }) {
  const flat = (color) => new THREE.MeshLambertMaterial({ color, depthTest: false, depthWrite: false });
  const polygon = (points) => { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(y, x))); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };
  const shore = [[-150, -240], [-150, 420], [-760, 760], [-1010, 1330], [-1010, 2010], [2960, 2010], [3500, 1500], [3700, 900], [3420, 300], [3380, -200], [2500, -1420], [900, -1360], [250, -900]];
  const inset = shore.map(([x, y]) => [x + Math.sign(1200 - x) * 18, y + Math.sign(500 - y) * 18]);
  layer(group, polygon(shore), flat("#868b89"), -9);
  layer(group, polygon(inset), groundMaterial("#7d8f58", 0.75, 0.05), -8);

  /** A strip between two points, as x/y in runway axes. */
  const strip = ([x0, y0], [x1, y1], width, material, order, grow = 0) => {
    const len = Math.hypot(x1 - x0, y1 - y0) + grow * 2, m = layer(group, quads([[-grow, len - grow, -width / 2, width / 2]]), material, order);
    m.position.copy(at(x0, y0)); m.rotation.y = -Math.atan2(y1 - y0, x1 - x0); return m;
  };
  const asphalt = groundMaterial("#54585c", 0.45, 0.14), shoulder = groundMaterial("#74777a", 0.3, 0.1), concrete = groundMaterial("#8a8d88", 0.3, 0.06), taxi = groundMaterial("#777b7b", 0.35, 0.08);
  const paint = new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false });

  // Aprons and taxiways
  layer(group, quads([[620, 2650, 330, 1330], [1050, 2250, -1050, -330]]), concrete, -7);
  layer(group, quads([[-100, 3000, 170, 195], [-560, 2780, 1500, 1525], [300, 2700, -215, -190]]), taxi, -7);
  for (const x of [20, 640, 1180, 1700, 2250, 2900]) layer(group, quads([[x, x + 26, 30, 340]]), taxi, -7);
  for (const x of [-540, 300, 1000, 1700, 2500]) layer(group, quads([[x, x + 26, 1330, 1670]]), taxi, -7);
  for (const x of [320, 1100, 2100]) layer(group, quads([[x, x + 26, -330, -30]]), taxi, -7);

  // Main runway first, then the others with their own paint
  const others = [{ a: [-583, 1699], b: [2777, 1699], number: "34", side: "R", w: 60 }, { a: [2302, -1223], b: [3362, 1046], number: "04", side: "", w: 60 }, { a: [-2020, 695], b: [-1266, 3082], number: "05", side: "", w: 60 }];
  layer(group, polygon([[-2130, 480], [-1880, 480], [-1080, 3230], [-1480, 3230]]), flat("#969a97"), -9);
  strip([-1700, 1050], [-760, 1050], 60, flat("#969a97"), -9);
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
  const terminal = (x, y, l, side) => {
    box(x, y, l, 90, 16, glass); box(x, y, l + 12, 104, 3, roof, 16); box(x, y - side * 20, l * 0.62, 54, 9, wall, 19); box(x, y - side * 20, l * 0.64, 60, 2, roof, 28);
    for (let i = 0; i < 6; i++) { const px = x - l / 2 + (l * (i + 0.5)) / 6; box(px, y + side * 88, 18, 90, 10, wall); box(px, y + side * 88, 20, 94, 1.4, roof, 10); group.add(parkedJet(px + 42, y + side * 104, side * 90 * (Math.PI / 180) * -1)); }
  };
  terminal(1360, 600, 760, -1); terminal(1700, 1060, 720, 1); terminal(1650, -760, 620, 1);
  box(1500, 830, 700, 90, 18, steel); box(2150, 830, 160, 60, 42, wall); // car parks and hotel
  for (const [x, y] of [[2430, 520], [2560, 700], [2430, 1120], [560, 1180], [420, 1010]]) { box(x, y, 105, 120, 26, wall); box(x, y, 107, 96, 7, roof, 26); }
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
  // Kawasaki chimneys and tanks on the left shore, ships in the bay
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(3, 5, 90 + (i % 3) * 40, 8), i % 2 ? white : rust); c.position.copy(at(-7800 + i * 520, -3500 - (i % 4) * 330, 45 + (i % 3) * 20)); group.add(c); }
  for (let i = 0; i < 16; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 22, 18), white); t.position.copy(at(-7300 + (i % 8) * 420, -3260 - Math.floor(i / 8) * 130, 11)); group.add(t); }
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
  const dry = new THREE.Color("#54585c"), wet = new THREE.Color("#2f3438");
  group.userData.update = (t, weather) => {
    for (const { s, x, y, v } of ships) s.position.copy(at(x, y + v * t));
    beacon.visible = t % 1.6 < 0.16; asphalt.color.copy(weather.wet ? wet : dry); glass.emissiveIntensity = weather.night ? 0.28 : 0;
  };
}
