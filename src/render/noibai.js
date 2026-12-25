import * as THREE from "three";

// Nội Bài laid out relative to the 11R threshold: runway 11L/29R lies 257 m to the left (north), both
// terminals to the right (south). Land, buildings and hills come from open data (see scenery.js).
export function buildNoibai({ group, rw, layer, quads, groundMaterial, mainRunway, runwayMarkings, lights, at }) {
  const glow = [];
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const shoulder = groundMaterial("#74777a", 0.3, 0.1);
  const { asphalt } = mainRunway(rw, group);
  layer(group, quads([[540, 3860, -281, -221]]), shoulder, -6.5); layer(group, quads([[597, 3799, -273.5, -228.5]]), asphalt, -6);
  const second = layer(group, quads(runwayMarkings({ length: 3200, width: 45 })), new THREE.MeshLambertMaterial({ color: "#e9ebe8", transparent: true, opacity: 0.93, depthTest: false, depthWrite: false }), -5.8); second.position.copy(at(597, -251));

  const wall = mat("#d6d8d6"), roof = mat("#eef0ef"), glass = mat("#547388"), steel = mat("#8a9196"), white = mat("#f1f2f0"), ochre = mat("#d9c79c");
  glass.emissive.set("#ffcf8f"); glass.emissiveIntensity = 0;
  const box = (x, y, l, w, h, m, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.copy(at(x, y, z + h / 2)); group.add(b); return b; };
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5, 7.5, 80, 14), white); shaft.position.copy(at(1660, 660, 40)); group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 8, 11, 16), glass); cab.position.copy(at(1660, 660, 85.5)); group.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(10, 13, 3, 16), white); cap.position.copy(at(1660, 660, 92.5)); group.add(cap);
  for (let i = 0; i < 4; i++) box(470, -rw.width / 2 - 15 - i * 9, 1.2, 2.4, 0.8, steel);
  for (let x = 30; x <= 900; x += 30) box(-x, 0, 0.6, x === 300 ? 30 : x === 150 ? 18 : 5, 0.8, steel);

  // Airfield lights that are always on, and lamps for the night
  const pts = []; for (let d = 0; d <= 3200; d += 60) for (const y of [-275, -227]) pts.push([597 + d, y, 0.5, "#ffe9c4", 0.8]);
  for (let x = 0; x < 3800; x += 50) { pts.push([x, 171, 0.3, "#3f7dff", 0.6]); if (x > 560 && x < 3420) pts.push([x, 292, 0.3, "#3f7dff", 0.6]); }
  group.add(lights(pts));
  for (let x = 620; x < 3400; x += 95) glow.push([x, 470 + (x % 190 ? 60 : 0), 24, "#fff1d6", 2.6]);
  for (let x = 740; x < 2400; x += 40) glow.push([x, 690, 12, "#ffcf90", 0.9]);
  const beacon = lights([[1660, 660, 96, "#ffffff", 2.4]]); group.add(beacon);
  const dry = new THREE.Color("#666a6c"), wet = new THREE.Color("#2f3438"), snowy = new THREE.Color("#b4babf");
  group.userData.glow = glow;
  group.userData.update = (t, weather) => { beacon.visible = t % 1.6 < 0.16; asphalt.color.copy(weather.snow ? snowy : weather.wet ? wet : dry); glass.emissiveIntensity = weather.night ? 0.28 : 0; };
}
