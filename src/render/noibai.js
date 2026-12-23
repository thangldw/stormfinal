import * as THREE from "three";

// Nội Bài laid out relative to the 11R threshold: runway 11L/29R lies 257 m to the left (north), both
// terminals to the right (south), rice fields and villages all around, the Sóc Sơn hills to the left.
// Buildings, fields and villages are simplified shapes, not a survey.
const VILLAGES = [[-5200, 900, 330], [-3900, -1050, 300], [-2600, 1250, 280], [-1700, -850, 240], [-7600, -700, 360], [-6700, 2100, 300], [900, -1500, 380], [2600, -1700, 420], [4700, -1100, 340], [5600, 900, 420], [6900, -400, 380], [8600, 1300, 420], [4500, 2300, 460], [2900, 3000, 480], [700, 2900, 420], [-900, 2700, 360], [-3300, 3300, 420], [10400, -900, 420], [-9300, 1100, 380], [1500, 4600, 520]];
const inAirport = (x, y) => x > -450 && x < 4350 && y > -560 && y < 1750;

export function buildNoibai({ group, rw, layer, quads, groundMaterial, mainRunway, runwayMarkings, lights, at, parkedJet, seeded }) {
  const rnd = seeded(2024), glow = [];
  const flat = (color) => new THREE.MeshLambertMaterial({ color, depthTest: false, depthWrite: false });
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  layer(group, new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), groundMaterial("#76875f", 0.8, 0.004), -9);

  // Rice fields: parcels grouped in blocks, each block turned its own way, a few of them flooded.
  const greens = ["#84966a", "#748a5e", "#949d70", "#a59f78", "#667d58", "#8d9a97"].map((c) => ({ m: flat(c), pos: [] }));
  for (let bx = -13000; bx < 15000; bx += 900) for (let by = -6300; by < 7200; by += 900) {
    const turn = (rnd() - 0.5) * 0.9, c = Math.cos(turn), s = Math.sin(turn), w = 46 + rnd() * 34, l = 95 + rnd() * 90;
    for (let u = -440; u < 440; u += l + 5) for (let v = -440; v < 440; v += w + 4) {
      const x = bx + u * c - v * s, y = by + u * s + v * c;
      if (rnd() < 0.1 || inAirport(x, y) || (Math.abs(y) < 230 && x > -1000 && x < 0)) continue;
      const pick = rnd(), g = greens[pick < 0.3 ? 0 : pick < 0.55 ? 1 : pick < 0.72 ? 2 : pick < 0.83 ? 3 : pick < 0.94 ? 4 : 5];
      const p = [[0, 0], [0, w], [l, w], [l, 0]].map(([a, b]) => [y + a * s + b * c, 0, -(x + a * c - b * s)]);
      g.pos.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
    }
  }
  for (const { m, pos } of greens) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); m.side = THREE.DoubleSide; layer(group, g, m, -8.8);
  }

  /** A ribbon along points in runway axes, for rivers and roads. */
  const ribbon = (pts, width, m, order) => {
    const pos = [], idx = [];
    pts.forEach(([x, y], i) => {
      const [ax, ay] = pts[Math.max(i - 1, 0)], [bx, by] = pts[Math.min(i + 1, pts.length - 1)], d = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / d, ny = (bx - ax) / d;
      pos.push(y - ny * width / 2, 0, -(x - nx * width / 2), y + ny * width / 2, 0, -(x + nx * width / 2));
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
    m.side = THREE.DoubleSide; return layer(group, g, m, order);
  };
  const curve = (x0, x1, fy, n = 90) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return [x, fy(x)]; });
  const river = (x) => -2300 + 520 * Math.sin(x / 1500) + 210 * Math.sin(x / 610 + 1);
  ribbon(curve(-12000, 14000, river), 115, flat("#a59b7c"), -8.6); ribbon(curve(-12000, 14000, river), 85, flat("#8fa09a"), -8.5);
  for (let i = 0; i < 26; i++) { // ponds
    const x = -9000 + rnd() * 18000, y = (rnd() < 0.5 ? -1 : 1) * (650 + rnd() * 3200); if (inAirport(x, y)) continue;
    const g = new THREE.CircleGeometry(40 + rnd() * 70, 14).rotateX(-Math.PI / 2); g.scale(1, 1, 0.55 + rnd() * 0.8); const p = layer(group, g, flat("#8fa3a3"), -8.5); p.position.copy(at(x, y));
  }
  const road = (pts, width, spacing) => {
    ribbon(pts, width, flat("#85888a"), -8.4);
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay); for (let k = 0; k < d; k += spacing) glow.push([ax + ((bx - ax) * k) / d, ay + ((by - ay) * k) / d, 9, "#ffb768", 1]); }
  };
  road([[1650, 900], [1650, 1500], [1720, 2400], [1500, 4200], [1300, 7000]], 34, 60);
  road(curve(-9000, 12000, (x) => 1620 + 130 * Math.sin(x / 2600), 40), 28, 80);
  road(curve(-9000, 12000, (x) => -1240 - 160 * Math.sin(x / 2100), 40), 12, 170);

  // Airfield: grass, taxiways, both runways
  layer(group, quads([[-420, 4320, -520, 1720]]), groundMaterial("#7c8d62", 0.7, 0.05), -8.2);
  const concrete = groundMaterial("#8d908b", 0.3, 0.06), taxi = groundMaterial("#7c807f", 0.35, 0.08), shoulder = groundMaterial("#74777a", 0.3, 0.1);
  layer(group, quads([[560, 2560, 330, 700], [2620, 3420, 330, 620]]), concrete, -7);
  layer(group, quads([[0, 3800, 172, 195], [560, 3420, 268, 291], [634, 3834, -92, -75]]), taxi, -7);
  for (const x of [0, 620, 1250, 1900, 2550, 3200, 3777]) layer(group, quads([[x, x + 23, 20, 180]]), taxi, -7);
  for (const x of [700, 1300, 1800, 2400, 3000]) layer(group, quads([[x, x + 23, 180, 340]]), taxi, -7);
  for (const x of [634, 1500, 2600, 3811]) layer(group, quads([[x, x + 23, -240, -12]]), taxi, -7);
  const { asphalt } = mainRunway(rw, group);
  layer(group, quads([[574, 3894, -287, -227]]), shoulder, -6.5); layer(group, quads([[634, 3834, -279.5, -234.5]]), asphalt, -6);
  const second = layer(group, quads(runwayMarkings({ length: 3200, width: 45 })), new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false }), -5.8); second.position.copy(at(634, -257));

  const wall = mat("#d6d8d6"), roof = mat("#eef0ef"), glass = mat("#547388"), steel = mat("#8a9196"), white = mat("#f1f2f0"), ochre = mat("#d9c79c");
  glass.emissive.set("#ffcf8f"); glass.emissiveIntensity = 0;
  const box = (x, y, l, w, h, m, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(at(x, y, z + h / 2)); group.add(b); return b; };
  /** A long, gently arched roof along the runway. */
  const arch = (x, y, l, w, z, rise) => {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.quadraticCurveTo(0, rise * 2, w / 2, 0); s.lineTo(w / 2, -1.6); s.quadraticCurveTo(0, rise * 2 - 1.6, -w / 2, -1.6); s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 10 }), roof); m.position.set(y, z, -(x + l / 2)); group.add(m);
  };
  const pier = (x, y, len) => { box(x, y - len / 2, 14, len, 8, glass, 4); box(x, y - len / 2, 16, len, 1.2, roof, 12); };
  // T2: long building with a curved roof; T1: older, shorter, two blocks
  box(1150, 610, 800, 70, 19, glass); arch(1150, 610, 830, 104, 19, 11); box(1150, 555, 860, 26, 11, glass); box(1150, 555, 870, 32, 1.6, roof, 11);
  for (let i = 0; i < 7; i++) { const x = 800 + i * 117; pier(x, 542, 34); if (i !== 3) group.add(parkedJet(x + 40, 480, Math.PI / 2)); }
  box(2110, 610, 420, 80, 20, wall); box(2110, 566, 400, 10, 15, glass, 2); box(2110, 610, 440, 96, 2.4, roof, 20); box(2390, 610, 110, 70, 17, ochre); box(2390, 610, 118, 78, 2, roof, 17);
  for (let i = 0; i < 4; i++) { const x = 1945 + i * 112; pier(x, 562, 40); if (i !== 1) group.add(parkedJet(x + 40, 482, Math.PI / 2)); }
  box(1640, 780, 260, 80, 13, steel); box(1150, 760, 380, 60, 9, steel); // car parks
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5, 7.5, 80, 14), white); shaft.position.copy(at(1660, 660, 40)); group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 8, 11, 16), glass); cab.position.copy(at(1660, 660, 85.5)); group.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(10, 13, 3, 16), white); cap.position.copy(at(1660, 660, 92.5)); group.add(cap);
  for (const [x, y, l, w] of [[2760, 700, 130, 110], [2920, 700, 130, 110], [3140, 700, 200, 90], [3360, 700, 150, 80]]) { box(x, y, l, w, 23, wall); arch(x, y, l + 4, w + 6, 23, 5); }
  for (const x of [2780, 2950, 3180]) group.add(parkedJet(x, 560, Math.PI / 2));
  for (let i = 0; i < 26; i++) box(700 + rnd() * 2700, 930 + rnd() * 560, 25 + rnd() * 50, 18 + rnd() * 30, 8 + rnd() * 16, rnd() < 0.5 ? wall : ochre);
  for (let i = 0; i < 4; i++) box(470, -rw.width / 2 - 15 - i * 9, 1.2, 2.4, 0.8, steel);
  for (let x = 30; x <= 900; x += 30) box(-x, 0, 0.6, x === 300 ? 30 : x === 150 ? 18 : 5, 0.8, steel);

  // Villages: tile roofs over pale walls, bamboo and fruit trees between and around the houses
  const houses = [], trees = [];
  for (const [vx, vy, r] of VILLAGES) for (let i = 0; i < r * 0.42; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = vx + Math.cos(a) * d * 1.5, y = vy + Math.sin(a) * d * 0.8;
    if (inAirport(x, y)) continue;
    if (rnd() < 0.62) { const tall = rnd() < 0.25; houses.push([x, y, 7 + rnd() * 5, 10 + rnd() * 8, tall ? 9 + rnd() * 5 : 4 + rnd() * 2, (Math.floor(rnd() * 4) * Math.PI) / 8, rnd()]); if (rnd() < 0.5) glow.push([x, y, 4, rnd() < 0.75 ? "#ffd9a0" : "#dfe9ff", 0.5 + rnd() * 0.4]); }
    trees.push([x + 9 + rnd() * 14, y + 9 + rnd() * 14, 5 + rnd() * 6, rnd()]);
  }
  for (let i = 0; i < 900; i++) { const x = -12000 + rnd() * 25000, y = (rnd() < 0.5 ? -1 : 1) * (560 + rnd() * 4200); if (!inAirport(x, y)) trees.push([x, y, 5 + rnd() * 6, rnd()]); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  const many = (geo, list, put) => { const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), list.length); list.forEach((it, i) => put(mesh, it, i)); mesh.frustumCulled = false; group.add(mesh); };
  many(new THREE.BoxGeometry(1, 1, 1), houses, (mesh, [x, y, w, l, h, turn, t], i) => { mesh.setMatrixAt(i, m4.compose(v.set(y, h / 2, -x), q.setFromAxisAngle(up, turn), sc.set(w, h, l))); mesh.setColorAt(i, c.setHSL(0.12, 0.25 + t * 0.2, 0.72 + t * 0.14)); });
  const gable = new THREE.CylinderGeometry(0.7072, 0.7072, 1, 4, 1).rotateY(Math.PI / 4); // flattened to a hip roof below
  const p = gable.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.06); p.setZ(i, p.getZ(i) * 0.5); } gable.computeVertexNormals();
  many(gable, houses, (mesh, [x, y, w, l, h, turn, t], i) => { mesh.setMatrixAt(i, m4.compose(v.set(y, h + 1.5, -x), q.setFromAxisAngle(up, turn), sc.set(w + 1.6, 3, l + 1.6))); mesh.setColorAt(i, t < 0.75 ? c.setHSL(0.025 + t * 0.02, 0.5, 0.38 + t * 0.1) : c.setHSL(0.58, 0.12, 0.5)); });
  many(new THREE.IcosahedronGeometry(0.62, 0), trees, (mesh, [x, y, h, t], i) => { mesh.setMatrixAt(i, m4.compose(v.set(y, h * 0.5, -x), q.setFromAxisAngle(up, t * 6), sc.set(h * 0.9, h, h * 0.9))); mesh.setColorAt(i, c.setHSL(0.27 + t * 0.05, 0.36, 0.2 + t * 0.1)); });

  // Airfield lights that are always on, and lamps for the night
  const pts = []; for (let d = 0; d <= 3200; d += 60) for (const y of [-281, -233]) pts.push([634 + d, y, 0.5, "#ffe9c4", 0.8]);
  for (let x = 0; x < 3800; x += 50) { pts.push([x, 171, 0.3, "#3f7dff", 0.6]); if (x > 560 && x < 3420) pts.push([x, 292, 0.3, "#3f7dff", 0.6]); }
  group.add(lights(pts));
  for (let x = 620; x < 3400; x += 95) glow.push([x, 470 + (x % 190 ? 60 : 0), 24, "#fff1d6", 2.6]);
  for (let x = 740; x < 2400; x += 40) glow.push([x, 690, 12, "#ffcf90", 0.9]);
  const beacon = lights([[1660, 660, 96, "#ffffff", 2.4]]); group.add(beacon);
  const dry = new THREE.Color("#54585c"), wet = new THREE.Color("#2f3438");
  group.userData.glow = glow;
  group.userData.update = (t, weather) => { beacon.visible = t % 1.6 < 0.16; asphalt.color.copy(weather.wet ? wet : dry); glass.emissiveIntensity = weather.night ? 0.28 : 0; };
}
