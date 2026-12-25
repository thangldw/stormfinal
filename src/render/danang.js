import * as THREE from "three";

// Đà Nẵng laid out relative to the 35R threshold: runway 35L/17R lies 213 m to the left (west), both terminals to
// the right (east), the Hàn river and its bridges beyond them. Bridges stand where OpenStreetMap has them; their
// heights and shapes, and the height of the control tower, are drawn by eye. Land and buildings: see scenery.js.
export function buildDanang({ group, rw, layer, quads, groundMaterial, mainRunway, runwayMarkings, lights, at }) {
  const mat = (color) => new THREE.MeshLambertMaterial({ color }), shoulder = groundMaterial("#74777a", 0.3, 0.1), { asphalt } = mainRunway(rw, group);
  layer(group, quads([[92, 3261, -243, -183]]), shoulder, -6.5); layer(group, quads([[152, 3201, -235.5, -190.5]]), asphalt, -6);
  const second = layer(group, quads(runwayMarkings({ length: 3049, width: 45 })), new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false }), -5.8); second.position.copy(at(152, -213));

  const steel = mat("#8a9196"), white = mat("#f1f2f0"), stone = mat("#c9ccca"), gold = mat("#e0a429"), glass = mat("#547388"); glass.emissive.set("#ffcf8f"); glass.emissiveIntensity = 0; gold.emissive.set("#ff9a1e"); gold.emissiveIntensity = 0; white.emissive.set("#cfe2ff"); white.emissiveIntensity = 0;
  const box = (x, y, l, w, h, m, z = 0, turn = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(at(x, y, z + h / 2)); b.rotation.y = turn; group.add(b); return b; };
  const tube = (points, r, m, n = 48) => group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, 8), m));
  const rods = new Map(), rod = (a, b, r, m) => { if (!rods.has(m)) rods.set(m, []); rods.get(m).push([a, b, r]); }; // straight ones share one cylinder, see below
  const round = (x, y, r0, r1, h, z, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 16), m); c.position.copy(at(x, y, z + h / 2)); group.add(c); };
  const TX = 1867, TY = 289; round(TX, TY, 5.5, 4.2, 38, 0, stone); round(TX, TY, 6, 8.5, 6, 38, glass); round(TX, TY, 9, 7.5, 2, 44, stone);
  for (let i = 0; i < 4; i++) box(470, -rw.width / 2 - 15 - i * 9, 1.2, 2.4, 0.8, steel);
  for (let x = 30; x <= 900; x += 30) box(-x, 0, 0.6, x === 300 ? 30 : x === 150 ? 18 : 5, 0.8, steel);

  // Bridges over the Hàn, from south to north. A deck runs from a to b, `along` gives a point on it.
  const deck = (a, b, w, z) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = -Math.atan2(b[1] - a[1], b[0] - a[0]), along = (k, h) => at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, h); box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l, w, 2.2, stone, z, turn); for (let d = 60; d < l - 20; d += 75) { const p = along(d / l, 0); box(-p.z, p.x, 4, w * 0.6, z, stone, 0, turn); } return along; };
  // Trần Thị Lý: one mast leaning west with a fan of cables
  const ly = deck([1927, 2870], [1927, 3610], 30, 9), foot = ly(0.46, 9), top = ly(0.42, 145); rod(foot, top, 4, white); for (let i = 1; i <= 14; i++) { rod(foot.clone().lerp(top, 0.45 + i * 0.038), ly(0.46 + i * 0.027, 11), 0.35, white); if (i % 2) rod(foot.clone().lerp(top, 0.45 + i * 0.038), ly(0.46 - i * 0.02, 11), 0.35, white); }
  // Cầu Rồng: the golden dragon swims east, its head over the far bank
  const dragon = deck([3168, 2806], [3096, 3563], 37, 8), wave = (k) => 13 + 27 * Math.abs(Math.sin((k - 0.06) / 0.86 * Math.PI * 3.5)) * (k < 0.06 ? 0 : 1), spine = Array.from({ length: 61 }, (_, i) => { const k = 0.06 + (i / 60) * 0.86; return dragon(k, wave(k)); });
  for (const s of [-2.6, 0, 2.6]) tube(spine.map((p) => p.clone().add(new THREE.Vector3(0, s === 0 ? 2.2 : 0, s))), 1.7, gold, 180); for (let i = 2; i < 60; i += 2) rod(spine[i], spine[i].clone().setY(10), 0.45, gold);
  const head = new THREE.Mesh(new THREE.ConeGeometry(6, 20, 10).rotateZ(-Math.PI / 2), gold); head.position.copy(dragon(0.94, 40)); group.add(head); for (const s of [-3, 3]) rod(dragon(0.92, 43).add(new THREE.Vector3(0, 0, s)), dragon(0.9, 54).add(new THREE.Vector3(0, 0, s * 1.8)), 0.7, gold);
  // Sông Hàn: the swing bridge with two short masts. Thuận Phước: the long suspension bridge at the river mouth
  const han = deck([4359, 3028], [4356, 3522], 13, 8); for (const k of [0.44, 0.56]) { rod(han(k, 8), han(k, 42), 1.3, steel); for (const d of [0.05, 0.1, 0.15]) for (const s of [-1, 1]) rod(han(k, 41), han(k + d * s, 10), 0.3, steel); }
  const bay = deck([6471, 2254], [7122, 3339], 18, 27), A = 0.34, B = 0.66, sag = (k) => (k < A ? 29 + 63 * (k - 0.17) / (A - 0.17) : k > B ? 29 + 63 * (0.83 - k) / (0.83 - B) : 33 + 59 * ((k - 0.5) / 0.16) ** 2), turnBay = -Math.atan2(1085, 651);
  for (const k of [A, B]) { const p = bay(k, 0); box(-p.z, p.x, 6, 24, 92, white, 0, turnBay); }
  tube(Array.from({ length: 41 }, (_, i) => { const k = 0.17 + (i / 40) * 0.66; return bay(k, sag(k)); }), 1.1, white, 120); for (let k = 0.2; k < 0.82; k += 0.02) rod(bay(k, sag(k)), bay(k, 29), 0.25, white);
  // Quan Âm on the slope of Sơn Trà, 67 m tall
  const Q = [6616, 8976, 60]; round(Q[0], Q[1], 12, 9, 10, Q[2] - 4, white); round(Q[0], Q[1], 8, 4.6, 48, Q[2] + 6, white); round(Q[0], Q[1], 4.2, 2, 11, Q[2] + 55, white);

  // A tube for each of the hundred cables and posts would hold the picture when the airport is chosen
  const one = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), m4 = new THREE.Matrix4(), turned = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const [m, list] of rods) { const many = new THREE.InstancedMesh(one, m, list.length); list.forEach(([a, b, r], i) => { const l = way.subVectors(b, a).length(); many.setMatrixAt(i, m4.compose(mid.addVectors(a, b).multiplyScalar(0.5), turned.setFromUnitVectors(up, way.divideScalar(l)), new THREE.Vector3(r, l, r))); }); group.add(many); }

  // Ships in the bay and off Mỹ Khê
  const ships = []; for (const [x, y, l, c, v] of [[10500, -1500, 190, "#7a2e24", 4], [12500, 2600, 150, "#24445e", -5], [9100, 900, 60, "#e8eae8", 6], [3000, 8800, 45, "#2f6d8f", 2], [-1500, 10500, 160, "#5b2a2a", 4]]) {
    const s = new THREE.Group(), add = (sx, sy, sz, m, pz, py) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(0, py, pz); s.add(b); }; add(l * 0.15, l * 0.07, l, mat(c), 0, l * 0.03); add(l * 0.13, l * 0.1, l * 0.12, stone, l * 0.36, l * 0.11); s.rotation.y = Math.PI / 2 + (v < 0 ? Math.PI : 0); group.add(s); ships.push({ s, x, y, v });
  }

  const pts = []; for (let d = 0; d <= 3049; d += 60) for (const y of [-237, -189]) pts.push([152 + d, y, 0.5, "#ffe9c4", 0.8]);
  for (let x = 0; x < 3500; x += 50) { pts.push([x, 96, 0.3, "#3f7dff", 0.6]); pts.push([x, 119, 0.3, "#3f7dff", 0.6]); }
  group.add(lights(pts));
  const glow = group.userData.glow = []; for (let x = 2330; x < 3020; x += 62) glow.push([x, 345, 22, "#fff1d6", 2.5]); for (let x = 700; x < 1700; x += 120) glow.push([x, 330, 18, "#ffe2b0", 1.5]);
  const lamp = (p, color, size) => glow.push([-p.z, p.x, p.y, color, size]); spine.forEach((p) => lamp(p, "#ffb52e", 1.3)); for (let k = 0.17; k <= 0.83; k += 0.022) lamp(bay(k, sag(k)), k < 0.5 ? "#6fb4ff" : "#c58bff", 1.1); for (let k = 0.02; k < 1; k += 0.05) { lamp(ly(k, 12), "#fff0d0", 0.9); lamp(han(k, 11), "#ffd08a", 0.9); lamp(foot.clone().lerp(top, k), "#9fd0ff", 1); }
  const beacon = lights([[TX, TY, 47, "#ffffff", 2.4]]); group.add(beacon); const dry = new THREE.Color("#666a6c"), wet = new THREE.Color("#2f3438"), snowy = new THREE.Color("#b4babf");
  group.userData.update = (t, weather) => { for (const { s, x, y, v } of ships) s.position.copy(at(x, y + v * t)); beacon.visible = t % 1.6 < 0.16; asphalt.color.copy(weather.snow ? snowy : weather.wet ? wet : dry); const lit = weather.night ? 1 : weather.time === "dusk" ? 0.4 : 0; glass.emissiveIntensity = lit * 0.28; gold.emissiveIntensity = lit * 0.75; white.emissiveIntensity = lit * 0.16; };
}
