import * as THREE from "three";

// The "Storm Pals" livery: white and two blues with a party of weather creatures. Every character is original to this game.
const INK = "#16305f", DEEP = "#123f9c", LIGHT = "#35a7e8";
const NOSE = 35.2, LENGTH = 74.4; // metres of fuselage covered by the picture

const fill = (g, color, draw, line = 5) => { g.beginPath(); draw(); g.fillStyle = color; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); } };
const oval = (g, color, x, y, rx, ry = rx, turn = 0, line = 5) => fill(g, color, () => g.ellipse(x, y, rx, ry, turn, 0, 7), line);
const poly = (g, color, points, line = 5) => fill(g, color, () => { points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }, line);
function face(g, x, y, gap, r, { cheeks = "#ff9db0", smile = 1 } = {}) {
  for (const s of [-1, 1]) { oval(g, INK, x + s * gap, y, r, r * 1.25, 0, 0); oval(g, "#fff", x + s * gap - r * 0.3, y - r * 0.45, r * 0.38, r * 0.42, 0, 0); if (cheeks) oval(g, cheeks, x + s * gap * 1.65, y + r * 1.5, r * 0.8, r * 0.5, 0, 0); }
  g.beginPath(); g.arc(x, y + r * 0.9, gap * 0.42 * smile, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 4.5; g.lineCap = "round"; g.strokeStyle = INK; g.stroke();
}

// Each creature is drawn about 200 units tall around 0, 0.
const PALS = {
  /** Nimbo, a small storm cloud in rain boots. */
  cloud(g) {
    for (const s of [-1, 1]) { fill(g, "#ffcf3d", () => g.roundRect(s * 30 - 17, 52, 34, 40, 10)); }
    fill(g, "#eaf6ff", () => { g.moveTo(-86, 50); g.bezierCurveTo(-128, 46, -122, -14, -78, -14); g.bezierCurveTo(-80, -72, -14, -90, 8, -52); g.bezierCurveTo(48, -84, 96, -44, 80, -6); g.bezierCurveTo(124, 0, 122, 52, 84, 54); g.closePath(); });
    face(g, 0, 4, 32, 11); poly(g, "#ffe14a", [[92, -72], [70, -34], [88, -36], [76, 0], [116, -46], [96, -44], [110, -74]], 4);
  },
  /** Taifu, a teal hatchling dragon with goggles. */
  dragon(g) {
    fill(g, "#1fb6a6", () => { g.moveTo(40, 60); g.quadraticCurveTo(110, 90, 122, 26); g.quadraticCurveTo(96, 50, 48, 24); }); poly(g, "#ffb648", [[108, 34], [142, 6], [134, 46]], 4);
    fill(g, "#ffb648", () => { g.moveTo(34, -4); g.quadraticCurveTo(92, -70, 104, -18); g.quadraticCurveTo(80, -14, 74, 8); g.quadraticCurveTo(54, 2, 40, 22); });
    oval(g, "#1fb6a6", 0, 38, 52, 56); oval(g, "#dff7e6", -8, 48, 32, 40, 0, 0); oval(g, "#1fb6a6", -34, 92, 24, 13); oval(g, "#1fb6a6", 26, 92, 24, 13);
    for (const s of [-1, 1]) poly(g, "#ffb648", [[s * 34 - 6, -84], [s * 48 - 6, -124], [s * 58 - 6, -74]]); oval(g, "#1fb6a6", -6, -44, 72, 56); oval(g, "#dff7e6", -10, -18, 38, 22, 0, 0); face(g, -8, -36, 32, 11, { cheeks: "#ff8f7a" });
    g.lineWidth = 11; g.strokeStyle = "#6b4a2c"; g.beginPath(); g.moveTo(-72, -72); g.quadraticCurveTo(-6, -92, 60, -72); g.stroke(); for (const s of [-1, 1]) oval(g, "#a9e6ff", s * 24 - 6, -84, 20, 16);
  },
  /** Sola, a lion cub whose mane is the sun. */
  sun(g) {
    g.save(); g.translate(0, -30); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); poly(g, i % 2 ? "#ff8a3c" : "#ffc23d", [[-22, -58], [0, -104], [22, -58]]); } g.restore();
    oval(g, "#ffd98a", 0, 60, 40, 38); for (const s of [-1, 1]) oval(g, "#ffd98a", s * 26, 94, 20, 11); oval(g, "#ffd98a", 0, -30, 62, 56); oval(g, "#fff4dc", 0, -10, 26, 18, 0, 0); face(g, 0, -34, 27, 10); poly(g, "#a4502a", [[-8, -22], [8, -22], [0, -13]], 0);
  },
  /** Kori, a penguin captain. */
  penguin(g) {
    for (const s of [-1, 1]) { oval(g, "#ff9a3c", s * 24, 94, 24, 11); oval(g, "#24467f", s * 62, 28, 15, 44, s * -0.45); }
    oval(g, "#24467f", 0, 14, 62, 80); oval(g, "#ffffff", 0, 30, 43, 58, 0, 0); oval(g, "#ffffff", 0, -20, 45, 32, 0, 0); face(g, 0, -20, 23, 9); poly(g, "#ffb02e", [[-14, -8], [14, -8], [0, 8]], 4);
    fill(g, "#e2443f", () => { g.moveTo(-50, 14); g.quadraticCurveTo(0, 42, 50, 14); g.lineTo(46, 32); g.quadraticCurveTo(0, 58, -46, 32); g.closePath(); });
    fill(g, "#ffffff", () => { g.moveTo(-54, -58); g.quadraticCurveTo(-64, -104, 0, -106); g.quadraticCurveTo(64, -104, 54, -58); g.closePath(); }); fill(g, "#101d36", () => g.roundRect(-52, -64, 104, 15, 6)); poly(g, "#ffd24a", [[0, -94], [6, -82], [18, -80], [9, -72], [12, -60], [0, -67], [-12, -60], [-9, -72], [-18, -80], [-6, -82]], 3);
  },
  /** Ameko, a frog under a lotus-leaf umbrella. */
  frog(g) {
    g.lineWidth = 9; g.strokeStyle = "#3b7d3c"; g.beginPath(); g.moveTo(66, 66); g.quadraticCurveTo(78, -20, 40, -86); g.stroke();
    oval(g, "#8fdc62", 0, 46, 62, 48); oval(g, "#f3ffdc", 0, 58, 40, 32, 0, 0); for (const s of [-1, 1]) { oval(g, "#8fdc62", s * 48, 90, 28, 12); oval(g, "#8fdc62", s * 34, -44, 24, 24); }
    oval(g, "#8fdc62", 0, -10, 70, 44); for (const s of [-1, 1]) { oval(g, "#ffffff", s * 34, -46, 15, 15, 0, 0); oval(g, INK, s * 32, -45, 9, 11, 0, 0); oval(g, "#fff", s * 32 - 3, -50, 3.5, 4, 0, 0); oval(g, "#ff9db0", s * 48, 2, 11, 7, 0, 0); }
    g.beginPath(); g.arc(0, -14, 30, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 4.5; g.stroke();
    fill(g, "#35a45a", () => { g.moveTo(-62, -74); g.quadraticCurveTo(-40, -142, 34, -132); g.quadraticCurveTo(112, -128, 124, -62); g.quadraticCurveTo(96, -84, 72, -66); g.quadraticCurveTo(46, -90, 14, -70); g.quadraticCurveTo(-20, -94, -62, -74); });
  },
  /** Fuwa, a pink balloon bird. */
  bird(g) {
    poly(g, "#ff7fa8", [[58, 34], [112, 6], [104, 44], [118, 66], [62, 62]]); oval(g, "#ffb3cb", 0, 14, 76, 74); oval(g, "#fff2f6", -10, 38, 46, 42, 0, 0); fill(g, "#ff7fa8", () => { g.moveTo(18, 14); g.quadraticCurveTo(72, -10, 74, 40); g.quadraticCurveTo(40, 62, 18, 14); });
    for (const [x, t] of [[-20, -0.5], [0, 0], [20, 0.5]]) oval(g, "#ff7fa8", x * 0.9, -72, 9, 24, t); face(g, -14, 0, 28, 10, { cheeks: "#ff6f8f" }); poly(g, "#ffb02e", [[-28, 10], [0, 10], [-14, 28]], 4); for (const s of [-1, 1]) oval(g, "#ffb02e", s * 22, 92, 16, 8);
  },
};

const puff = (g, x, y, r, color) => { g.fillStyle = color; for (const [dx, dy, k] of [[-1.5, 0.25, 0.7], [-0.7, -0.25, 1], [0.35, -0.5, 1.15], [1.3, 0, 0.85], [0.2, 0.35, 1]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, k * r, 0, 7); g.fill(); } };
const star = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill(); };
const texture = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

/** Both sides of the fuselage, top line to keel, port side in the upper half of the picture. */
export function hullPaint(size) {
  const c = sheet(size, size / 4), g = c.getContext("2d"), k = size / 4096, W = 4096, H = 512;
  for (const port of [true, false]) {
    g.save(); g.scale(k, k); if (!port) g.translate(0, H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    const X = (f) => (port ? ((NOSE - f) / LENGTH) * W : W - ((NOSE - f) / LENGTH) * W), dir = port ? 1 : -1; // dir: toward the tail
    g.fillStyle = "#f7fafc"; g.fillRect(0, 0, W, H);
    // Two-tone sweep that rises to the tail
    const sweep = (color, a, b, c2) => { g.fillStyle = color; g.beginPath(); g.moveTo(X(33), 372); g.bezierCurveTo(X(12), a, X(-4), b, X(-22), c2); g.lineTo(X(-26), -10); g.lineTo(X(-39.5), -10); g.lineTo(X(-39.5), 540); g.lineTo(X(-10), 540); g.bezierCurveTo(X(4), 440, X(18), 400, X(33), 372); g.fill(); };
    sweep(LIGHT, 372, 356, 60); sweep(DEEP, 392, 396, 190);
    const sky = g.createLinearGradient(0, 400, 0, H); sky.addColorStop(0, "#c9d2da00"); sky.addColorStop(0.35, "#c3ccd4"); g.fillStyle = sky; g.fillRect(0, 400, W, 112);
    // All lines meet at the tip of the nose: let the grey belly fade out before it
    const nose = g.createLinearGradient(X(27), 0, X(34), 0); nose.addColorStop(0, "#f7fafc00"); nose.addColorStop(1, "#f7fafc"); g.fillStyle = nose; g.fillRect(Math.min(X(27), X(36)), 385, Math.abs(X(36) - X(27)), 127);
    for (const [f, y, r] of [[-6, 420, 30], [2, 404, 24], [-15, 330, 34], [12, 392, 18], [-24, 250, 30], [20, 384, 13]]) puff(g, X(f), y, r, "#ffffff");
    for (const [f, y, r] of [[-27, 150, 20], [-30, 260, 14], [-21, 130, 13], [-33, 190, 10], [-18, 400, 13], [-9, 340, 10]]) star(g, X(f), y, r, "#ffe14a");
    // The party, all looking toward the nose
    for (const [name, f, y, s] of [["penguin", 22.2, 250, 1.28], ["bird", 15.6, 268, 1.08], ["dragon", 8.2, 250, 1.36], ["cloud", 0.6, 262, 1.22], ["sun", -7, 250, 1.36], ["frog", -14.8, 262, 1.24]]) { g.save(); g.translate(X(f), y); g.scale(s * dir, s); PALS[name](g); g.restore(); }
    // Name, doors, windows
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = DEEP; g.font = "italic 800 62px 'Be Vietnam Pro', sans-serif"; g.fillText("STORMFINAL", X(-1), 96); g.fillStyle = LIGHT; g.font = "800 34px 'Be Vietnam Pro', sans-serif"; g.fillText("STORM PALS JET", X(18), 100);
    g.fillStyle = "#1c2733"; for (let f = 27; f > -27.5; f -= 0.62) { if ([26.4, 13.2, -5.4, -23.6].some((d) => Math.abs(d - f) < 0.9)) continue; g.beginPath(); g.roundRect(X(f) - 7, 212, 14, 22, 6); g.fill(); }
    g.lineWidth = 3; g.strokeStyle = "#7f8d9a"; for (const f of [26.4, 13.2, -5.4, -23.6]) { g.beginPath(); g.roundRect(X(f) - 29, 178, 58, 112, 12); g.stroke(); g.fillStyle = "#1c2733"; g.beginPath(); g.roundRect(X(f) - 5, 212, 10, 18, 5); g.fill(); }
    g.restore();
  }
  return texture(c);
}

/** One side of the fin: x from leading to trailing edge, y from the top down. The picture is mirrored for the other side. */
export function finPaint() {
  const c = sheet(1024, 720), g = c.getContext("2d"); g.fillStyle = DEEP; g.fillRect(0, 0, 1024, 720);
  g.fillStyle = LIGHT; g.beginPath(); g.moveTo(0, 720); g.lineTo(1024, 250); g.lineTo(1024, 430); g.lineTo(420, 720); g.fill(); g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(1024, 250); g.lineTo(0, 720); g.lineTo(0, 690); g.lineTo(1024, 215); g.fill();
  for (const [x, y, r] of [[700, 90, 26], [860, 180, 18], [560, 220, 16], [900, 560, 22]]) star(g, x, y, r, "#ffe14a");
  g.save(); g.translate(690, 400); g.scale(1.5, 1.5); PALS.cloud(g); g.restore(); return texture(c);
}

/** Around an engine cowling, front at the top. */
export function cowlPaint() {
  const c = sheet(1024, 256), g = c.getContext("2d"); g.fillStyle = DEEP; g.fillRect(0, 0, 1024, 256); g.fillStyle = "#ffffff"; g.fillRect(0, 176, 1024, 10); g.fillStyle = LIGHT; g.fillRect(0, 186, 1024, 70);
  for (let i = 0; i < 8; i++) { star(g, 64 + i * 128, 96 + (i % 2) * 24, 20, "#ffe14a"); puff(g, i * 128, 190, 15, "#ffffff"); } return texture(c);
}
export const HULL = { NOSE, LENGTH };
