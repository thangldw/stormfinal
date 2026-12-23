import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { buildFrames } from "./frames.js";
import { SCREEN, autopilotWindows, chart, flight, performance as speeds, warning } from "./screens.js";

// The captain's side of an A350 flight deck, drawn as its own small scene around the eye, in metres: x right, y up, z back.
// Layout follows photographs: six equal wide screens, four across and one more below the centre, the flight control
// unit raised on the glareshield, sidestick on the left, thrust levers between keyboards on the pedestal.
const WIDE = 0.404, TALL = 0.2526, CENTRE = 0.46;

function picture(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const LEGEND = "#cfd8de";
/** Rows of small square buttons with legends. */
const buttons = (cols, rows, base = "#4d6070", lit = 0) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h); const cw = w / cols, rh = h / rows; let k = 7;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { k = (k * 73 + 41) % 997; const x = c * cw + cw * 0.14, y = r * rh + rh * 0.16; g.fillStyle = "#15191d"; g.beginPath(); g.roundRect(x, y, cw * 0.72, rh * 0.66, 3); g.fill(); g.fillStyle = k % 100 < lit ? "#7ff0a0" : LEGEND; g.fillRect(x + cw * 0.18, y + rh * 0.26, cw * 0.36, Math.max(1.5, rh * 0.09)); }
};

export function buildCockpit(mirror, { sharp = 2 } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30); camera.rotation.order = "YXZ"; scene.environment = mirror;
  const frames = buildFrames(); scene.add(frames.group);
  const sun = new THREE.DirectionalLight("#fff0dc", 2), sky = new THREE.HemisphereLight("#dfeaf5", "#3a4048", 1); scene.add(sun, sky, sun.target);
  const lamp = new THREE.PointLight("#ffd9a8", 0, 2.2, 1.6); lamp.position.set(0.3, 0.35, 0.1); scene.add(lamp); // flood light, night
  const deck = new THREE.Group(); scene.add(deck);
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.05, ...extra });
  const blue = mat("#5a6873"), slate = mat("#34434f"), top = mat("#20272e", { roughness: 0.95 }), black = mat("#0c0e10", { roughness: 0.55 }), rubber = mat("#15171a", { roughness: 0.95 }), knobs = mat("#c9ced1", { roughness: 0.35, metalness: 0.3 }), grey = mat("#8b98a3");
  const put = (geometry, material, x, y, z, parent = deck, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
  const box = (w, h, d, m, x, y, z, parent, rx, ry, rz) => put(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.22), m, x, y, z, parent, rx, ry, rz);
  const plate = (w, h, texture, x, y, z, parent, rx, ry) => put(new THREE.PlaneGeometry(w, h), mat("#ffffff", { map: texture }), x, y, z, parent, rx, ry);
  const knob = (x, y, z, r = 0.011, parent = deck) => { put(new THREE.CylinderGeometry(r, r * 1.12, 0.022, 20).rotateX(Math.PI / 2), knobs, x, y, z, parent); return put(new THREE.BoxGeometry(r * 0.25, r * 1.6, 0.003), black, x, y, z + 0.0115, parent); };

  // Screens. A canvas is shared where both pilots see the same thing.
  const canvases = [], surfaceOf = (draw, every, [w, h] = SCREEN) => {
    const c = document.createElement("canvas"); c.width = Math.round(w * sharp); c.height = Math.round(h * sharp); const g = c.getContext("2d"), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    canvases.push({ draw: (s) => { g.setTransform(sharp, 0, 0, sharp, 0, 0); g.lineCap = "butt"; g.lineJoin = "miter"; draw(g, s); t.needsUpdate = true; }, every, due: canvases.length }); return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  };
  const looks = { flight: surfaceOf(flight, 1), warning: surfaceOf(warning, 5), chart: surfaceOf(chart, 7), speeds: surfaceOf(speeds, 13), windows: surfaceOf(autopilotWindows, 11, [640, 70]) };
  const glass = new THREE.MeshPhysicalMaterial({ color: "#000000", transparent: true, opacity: 0.05, roughness: 0.08, metalness: 0 });
  const display = (look, x, y, z, parent = deck, rx = 0, ry = 0) => { const d = new THREE.Group(); d.position.set(x, y, z); d.rotation.set(rx, ry, 0); parent.add(d); box(WIDE + 0.022, TALL + 0.022, 0.02, black, 0, 0, -0.0105, d); put(new THREE.PlaneGeometry(WIDE, TALL), looks[look], 0, 0, 0.0012, d); put(new THREE.PlaneGeometry(WIDE, TALL), glass, 0, 0, 0.0022, d); return d; };

  box(2.7, 0.5, 0.02, rubber, 0.46, -0.27, -0.07); box(4, 0.02, 3.4, rubber, 0.46, -0.98, 1.2); box(4, 0.8, 0.02, rubber, 0.46, -0.62, -0.42);
  // Main panel. The origin of `deck` is the top centre of the captain's screen.
  const row = -TALL / 2 - 0.014; box(2.05, 0.31, 0.03, blue, CENTRE, row - 0.012, -0.03);
  display("flight", 0, row, 0); display("warning", CENTRE, row, 0); display("flight", CENTRE * 2, row, 0);
  display("chart", -0.424, row, 0.034, deck, 0, 0.17); display("chart", CENTRE * 2 + 0.424, row, 0.034, deck, 0, -0.17);
  const strip = picture(56, 260, (g) => { g.fillStyle = "#5a6873"; g.fillRect(0, 0, 56, 260); g.fillStyle = LEGEND; g.font = "7px sans-serif"; g.textAlign = "center"; g.fillText("AIR DATA", 28, 116); g.fillText("ATT HDG", 28, 176); g.fillStyle = "#3c4e5e"; for (let i = 0; i < 9; i++) g.fillRect(12, 18 + i * 9, 32, 4); });
  for (const x of [0.23, 0.69]) plate(0.046, 0.25, strip, x, row, -0.0135); knob(0.23, row - 0.022, -0.004); knob(0.23, row - 0.08, -0.004);
  const gearLever = new THREE.Group(); gearLever.position.set(0.69, row - 0.03, -0.005); deck.add(gearLever); box(0.007, 0.07, 0.012, grey, 0, 0.028, 0.012, gearLever); put(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 20).rotateZ(Math.PI / 2), knobs, 0, 0.066, 0.022, gearLever); knob(0.69, row - 0.09, -0.004);
  box(0.42, 0.03, 0.09, slate, 0, -0.298, 0.03); box(0.36, 0.006, 0.1, rubber, 0, -0.281, 0.035); // table under the screen

  // Glareshield: dark top, blue lip, the control unit standing up in the middle
  box(2.56, 0.03, 0.4, top, CENTRE, -0.052, -0.17, deck, -0.4); box(2.56, 0.026, 0.02, blue, CENTRE, 0.02, 0.022);
  const lip = picture(512, 32, (g, w, h) => { g.fillStyle = "#5a6873"; g.fillRect(0, 0, w, h); for (const x of [20, 60, 118, 150, 182, 270, 330, 362, 430]) { g.fillStyle = "#15191d"; g.fillRect(x, 8, 20, 15); g.fillStyle = LEGEND; g.fillRect(x + 5, 14, 10, 2); } g.fillStyle = "#c8382e"; g.fillRect(462, 7, 20, 8); g.fillStyle = "#ffb02e"; g.fillRect(462, 16, 20, 8); });
  plate(0.36, 0.0225, lip, -0.09, 0.02, 0.0325); plate(0.36, 0.0225, lip, CENTRE * 2 + 0.09, 0.02, 0.0325);
  box(0.62, 0.07, 0.13, slate, CENTRE, 0.033, -0.028, deck, -0.3); box(0.6, 0.066, 0.014, blue, CENTRE, 0.05, 0.034);
  put(new THREE.PlaneGeometry(0.3, 0.0328), looks.windows, CENTRE, 0.062, 0.0418); for (const x of [-0.115, -0.05, 0.055, 0.115]) knob(CENTRE + x, 0.03, 0.05, 0.008);
  const efis = picture(240, 128, buttons(6, 3)); for (const s of [-1, 1]) { plate(0.115, 0.034, efis, CENTRE + s * 0.225, 0.062, 0.0418); knob(CENTRE + s * 0.255, 0.03, 0.05, 0.008); knob(CENTRE + s * 0.2, 0.03, 0.05, 0.008); }

  // Centre: lower screen, then the pedestal
  const slope = new THREE.Group(); slope.position.set(CENTRE, -0.275, 0.0); slope.rotation.x = -0.62; deck.add(slope); box(0.62, 0.34, 0.03, blue, 0, -0.16, -0.03, slope); display("speeds", 0, -0.145, 0, slope); plate(0.07, 0.2, picture(80, 220, buttons(2, 6, "#4d6070", 18)), -0.262, -0.145, -0.013, slope); plate(0.07, 0.2, picture(80, 220, buttons(2, 6)), 0.262, -0.145, -0.013, slope);
  const pedestal = new THREE.Group(); pedestal.position.set(CENTRE, -0.555, 0.19); pedestal.rotation.x = 0.1; deck.add(pedestal); box(0.6, 0.4, 0.95, slate, 0, -0.205, 0.46, pedestal); box(0.58, 0.012, 0.93, blue, 0, 0, 0.46, pedestal);
  const flat = -Math.PI / 2, keys = picture(256, 176, buttons(10, 7, "#3f5060")), radio = picture(256, 176, (g, w, h) => { buttons(8, 6)(g, w, h); g.fillStyle = "#04060a"; g.fillRect(12, 8, 150, 66); g.fillStyle = "#e9f4ff"; g.font = "18px monospace"; g.fillText("118.100", 22, 32); g.fillText("121.500", 22, 58); });
  for (const s of [-1, 1]) { plate(0.17, 0.125, keys, s * 0.2, 0.0075, 0.09, pedestal, flat); const pad = put(new THREE.SphereGeometry(0.05, 24, 16), rubber, s * 0.22, 0.004, 0.2, pedestal); pad.scale.set(0.9, 0.5, 1.15); put(new THREE.SphereGeometry(0.014, 20, 14), black, s * 0.165, 0.012, 0.18, pedestal); plate(0.17, 0.125, radio, s * 0.2, 0.0075, 0.34, pedestal, flat); }
  plate(0.2, 0.12, picture(256, 160, buttons(7, 4, "#4d6070", 12)), 0, 0.0075, 0.4, pedestal, flat);
  box(0.13, 0.05, 0.2, slate, 0, 0.012, 0.15, pedestal);
  const levers = [-1, 1].map((s) => { const l = new THREE.Group(); l.position.set(s * 0.027, -0.02, 0.16); pedestal.add(l); box(0.03, 0.12, 0.05, grey, 0, 0.085, 0, l); box(0.046, 0.034, 0.05, black, 0, 0.16, 0.004, l); put(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 14).rotateZ(Math.PI / 2), mat("#d23a30"), s * 0.026, 0.16, 0.004, l); return l; });
  const handle = (x, z) => { box(0.05, 0.008, 0.17, black, x, 0.008, z, pedestal); const h = new THREE.Group(); h.position.set(x, -0.01, z); pedestal.add(h); box(0.01, 0.08, 0.014, grey, 0, 0.05, 0, h); box(0.05, 0.022, 0.026, black, 0, 0.095, 0, h); return h; };
  const speedbrake = handle(-0.17, 0.53), flaps = handle(0.17, 0.53); for (const x of [-0.06, 0, 0.06]) { const k = put(new THREE.CylinderGeometry(0.012, 0.014, 0.022, 20), knobs, x, 0.018, 0.53, pedestal); k.castShadow = false; }

  // Labels, and the invisible boxes that a mouse can press
  const label = (w, h, texts) => picture(w * 1000, h * 1000, (g, W, H) => { g.fillStyle = "#15191d"; g.beginPath(); g.roundRect(1, 1, W - 2, H - 2, 6); g.fill(); g.strokeStyle = "#7d8b96"; g.lineWidth = 1.5; g.stroke(); g.fillStyle = "#e9f1f6"; g.font = `600 ${Math.round(H * 0.46)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(texts, W / 2, H / 2 + 1); });
  plate(0.074, 0.03, label(0.074, 0.03, "TOGA"), 0, 0.0085, 0.022, pedestal, flat); plate(0.074, 0.03, label(0.074, 0.03, "REV"), 0, 0.0085, 0.285, pedestal, flat); plate(0.1, 0.026, label(0.1, 0.026, "FLAPS"), 0.17, 0.0085, 0.645, pedestal, flat); plate(0.1, 0.026, label(0.1, 0.026, "SPD BRK"), -0.17, 0.0085, 0.645, pedestal, flat);
  plate(0.044, 0.02, label(0.044, 0.02, "A/THR"), CENTRE, 0.03, 0.0422); const armed = put(new THREE.PlaneGeometry(0.026, 0.0028), new THREE.MeshBasicMaterial({ color: "#52ff8f", toneMapped: false }), CENTRE, 0.0405, 0.0424);
  const hits = [], unseen = new THREE.MeshBasicMaterial({ visible: false }), hit = (act, w, h, d, x, y, z, parent = deck) => { const m = put(new THREE.BoxGeometry(w, h, d), unseen, x, y, z, parent); m.userData.act = act; hits.push(m); };
  hit("gear", 0.06, 0.15, 0.08, 0.69, row + 0.01, 0.02); hit("speedDown", 0.03, 0.05, 0.03, CENTRE - 0.131, 0.045, 0.05); hit("speedUp", 0.03, 0.05, 0.03, CENTRE - 0.1, 0.045, 0.05); hit("athr", 0.05, 0.028, 0.02, CENTRE, 0.033, 0.045);
  hit("thrust", 0.13, 0.2, 0.17, 0, 0.12, 0.15, pedestal); hit("toga", 0.09, 0.02, 0.04, 0, 0.012, 0.022, pedestal); hit("reverse", 0.09, 0.02, 0.05, 0, 0.012, 0.287, pedestal);
  hit("flapsUp", 0.09, 0.11, 0.09, 0.17, 0.055, 0.485, pedestal); hit("flapsDown", 0.09, 0.11, 0.13, 0.17, 0.055, 0.597, pedestal); hit("spoiler", 0.09, 0.12, 0.2, -0.17, 0.055, 0.55, pedestal);

  // Left console with the sidestick and the steering wheel for taxiing
  const side = new THREE.Group(); side.position.set(-0.56, -0.36, 0.42); deck.add(side); box(0.36, 0.3, 0.95, blue, 0, -0.15, 0, side); box(0.33, 0.012, 0.9, slate, 0, 0.002, 0, side); box(0.07, 0.35, 1.2, blue, -0.2, 0.08, 0, side, 0, 0, -0.16);
  plate(0.5, 0.05, picture(400, 40, (g) => { g.fillStyle = "#5a6873"; g.fillRect(0, 0, 400, 40); g.fillStyle = "#0c0e10"; for (let i = 0; i < 34; i++) g.fillRect(8 + i * 11.4, 6, 6, 28); }), -0.148, 0.18, -0.2, side, 0, Math.PI / 2);
  const stick = new THREE.Group(); stick.position.set(0.05, 0.03, -0.2); side.add(stick); for (let i = 0; i < 4; i++) box(0.12 - i * 0.022, 0.014, 0.12 - i * 0.022, rubber, 0.05, 0.008 + i * 0.012, -0.2, side);
  put(new THREE.CapsuleGeometry(0.017, 0.085, 8, 20), black, 0, 0.09, 0, stick, 0.12); const grip = put(new THREE.SphereGeometry(0.024, 24, 18), black, 0, 0.15, 0.004, stick); grip.scale.set(1, 1.15, 1.2); put(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 16), mat("#c8382e"), 0.004, 0.177, 0, stick, 0.2);
  put(new THREE.CylinderGeometry(0.045, 0.05, 0.022, 32), black, -0.06, 0.02, 0.05, side); box(0.09, 0.014, 0.022, black, -0.06, 0.042, 0.05, side); box(0.08, 0.05, 0.34, rubber, 0.09, 0.035, 0.25, side);
  const other = side.clone(); other.scale.x = -1; other.position.x = CENTRE * 2 + 0.56; deck.add(other); // the first officer's

  // Overhead panel
  const roof = new THREE.Group(); roof.position.set(CENTRE, 0.56, -0.2); roof.rotation.x = 0.55; scene.add(roof); box(0.7, 0.05, 0.75, slate, 0, 0.03, 0.2, roof); const upper = picture(700, 720, buttons(16, 17, "#4d6070", 9)); plate(0.66, 0.7, upper, 0, 0.004, 0.2, roof, Math.PI / 2);

  const front = new THREE.Vector3(), back = new THREE.Quaternion(); let frame = 0, still = null;
  return {
    scene, camera, frames, hits,
    /** Places the panel so that it fills the lower part of the view. `slant` is the tangent of the angle down to its top edge, `reach` to the bottom of the view. */
    fit(slant, reach, shown) { deck.visible = roof.visible = shown; if (shown) { const lip = 0.022, d = (TALL + 0.022 + lip) / (reach - slant); deck.position.set(0, -slant * d - lip, -d); } },
    /** `attitude` turns the aircraft into the world, `sunward` points at the sun. */
    update(s, attitude, sunward, { night, dull, yaw, tilt, shake }) {
      back.copy(attitude).invert(); front.copy(sunward).applyQuaternion(back); sun.position.copy(front).multiplyScalar(5); const clear = 1 - 0.85 * dull;
      sun.intensity = night ? 0 : 2.4 * clear; sky.intensity = night ? 0.03 : 1.25 - 0.35 * dull; scene.environmentIntensity = night ? 0.012 : 0.36 - 0.1 * dull; lamp.intensity = night ? 0.16 : 0;
      if (night) frames.light.setRGB(0.1, 0.11, 0.13); else frames.light.setRGB(1, 1, 1).multiplyScalar(1 - 0.35 * dull);
      camera.position.set(0, shake * 0.03, 0); camera.rotation.set(tilt, -yaw, 0);
      if (!deck.visible) return;
      const dim = night ? 0.78 : 1; for (const m of Object.values(looks)) m.color.setScalar(dim);
      const pull = s.reversePos > 0.02 ? 0.5 + 0.25 * s.reversePos : 0.42 - 0.95 * s.lever; for (const l of levers) l.rotation.x = pull;
      gearLever.rotation.x = s.gearDown ? Math.PI * 0.86 : 0; stick.rotation.set(-(s.stick?.pitch ?? 0) * -0.28, 0, -(s.stick?.roll ?? 0) * 0.28); flaps.rotation.x = -0.5 + (s.flapPos / 4) * 1; speedbrake.rotation.x = -0.5 + s.spoiler; armed.visible = s.autothrust;
      frame++; for (const c of canvases) if (still !== s.runway + s.mode || (frame + c.due) % c.every === 0) c.draw(s); still = s.runway + s.mode;
    },
  };
}
