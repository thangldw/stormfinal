import { A350 } from "../data/a350.js";
import { AIM_X, RUNWAYS } from "../data/runways.js";
import { inPattern } from "../sim/circuit.js";
import { compass, flightDirector, ilsDeviation, wantedHeading } from "../sim/guidance.js";
import { targetSpeed, vls } from "../sim/performance.js";
import { DEG, FPM, FT, KT, clamp, wrap } from "../sim/units.js";

const C = { green: "#3ddc6d", cyan: "#4fd8f0", amber: "#ffab2e", red: "#ff4434", magenta: "#f07af0", white: "#eef2f4", grey: "#7b858d", yellow: "#ffe14a", sky: "#2f8fd6", earth: "#7d5130", tape: "#40484f" };
const FONT = "'B612 Mono', monospace";

export { C, text, line, clip, pfd, engine };
function text(g, str, x, y, size, color = C.white, align = "left") {
  g.font = `${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle"; g.fillText(str, x, y);
}
const line = (g, color, width, ...p) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const clip = (g, x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); };
function diamond(g, x, y, r, color) { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); }

/** Primary flight display, drawn in a 400 x 300 box. */
function pfd(g, s) {
  const cx = 186, cy = 150, R = 84, k = 5.2; // px per degree of pitch
  const pitch = s.theta / DEG, kt = s.ias / KT, ft = Math.max(0, s.h / FT), landing = s.mode === "landing", round = landing && inPattern(s);
  g.fillStyle = "#05070a"; g.fillRect(0, 0, 400, 300);
  g.save(); g.beginPath(); g.roundRect(cx - 78, cy - 92, 156, 184, 26); g.clip();
  g.save(); g.translate(cx, cy); g.rotate(-s.phi); g.translate(0, pitch * k);
  g.fillStyle = C.sky; g.fillRect(-300, -500, 600, 500); g.fillStyle = C.earth; g.fillRect(-300, 0, 600, 500); line(g, C.white, 1.6, -300, 0, 300, 0);
  for (let p = -20; p <= 30; p += 2.5) { if (!p) continue; const w = p % 10 === 0 ? 34 : p % 5 === 0 ? 18 : 9, y = -p * k; line(g, C.white, 1.5, -w, y, w, y); if (p % 10 === 0) { text(g, String(Math.abs(p)), -w - 6, y, 11, C.white, "right"); text(g, String(Math.abs(p)), w + 6, y, 11); } }
  g.restore();
  g.save(); g.translate(cx, cy); // bank scale
  for (const b of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) { g.save(); g.rotate(b * DEG); line(g, C.white, 1.5, 0, -R, 0, -R + (b % 30 === 0 ? -9 : -6)); g.restore(); }
  g.rotate(-s.phi); g.strokeStyle = C.yellow; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -R + 1); g.lineTo(-6, -R + 10); g.lineTo(6, -R + 10); g.closePath(); g.stroke();
  const slip = clamp(s.beta / DEG, -8, 8) * 2; g.strokeRect(-7 + slip, -R + 12, 14, 3.5); g.restore();
  const fd = s.assist.director !== false && flightDirector(s);
  if (fd) { const y = cy - fd.pitch * 34, x = cx + fd.roll * 40; line(g, C.green, 2.4, cx - 44, y, cx + 44, y); line(g, C.green, 2.4, x, cy - 44, x, cy + 44); }
  if (s.h < 2500 * FT && !(s.mode === "takeoff" && s.onGround)) text(g, String(ft > 50 ? Math.round(ft / 10) * 10 : ft > 10 ? Math.round(ft / 5) * 5 : Math.round(ft)), cx, cy + 78, ft < 100 ? 20 : 15, landing && ft < 200 ? C.amber : C.green, "center");
  g.restore();
  g.lineJoin = "miter";
  for (const [w, col] of [[7, "#000"], [3.4, C.yellow]]) { line(g, col, w, cx - 58, cy, cx - 28, cy, cx - 28, cy + 9); line(g, col, w, cx + 58, cy, cx + 28, cy, cx + 28, cy + 9); }
  g.fillStyle = C.yellow; g.fillRect(cx - 2.5, cy - 2.5, 5, 5);

  // Speed tape
  const sy = (v) => cy - (v - kt) * 2.3;
  g.fillStyle = C.tape; g.fillRect(36, 58, 48, 184);
  clip(g, 10, 58, 98, 184, () => {
    for (let v = Math.max(30, Math.floor((kt - 45) / 10) * 10); v < kt + 45; v += 10) { line(g, C.white, 1.5, 78, sy(v), 84, sy(v)); if (v % 20 === 0) text(g, String(v).padStart(3, "0"), 74, sy(v), 14, C.white, "right"); }
    line(g, C.white, 1.5, 84, 58, 84, 242);
    const fast = Math.min(A350.vfe[s.flaps], s.gear > 0.05 ? A350.vle : 999) / KT;
    for (let y = sy(fast); y > 58; y -= 10) { g.fillStyle = C.red; g.fillRect(85, y - 6, 6, 6); }
    if (!s.onGround) { const low = vls(s.mass, s.flaps) / KT, stall = low / 1.23 * 1.06; line(g, C.amber, 2, 88, sy(low), 88, sy(stall)); g.fillStyle = C.red; g.fillRect(85, sy(stall), 6, 300); }
    const mark = (v, label, color) => { line(g, color, 2, 84, sy(v), 93, sy(v)); if (label) text(g, label, 95, sy(v), 12, color); };
    if (landing) { const y = sy(targetSpeed(s) / KT); g.fillStyle = C.magenta; g.beginPath(); g.moveTo(85, y); g.lineTo(98, y - 8); g.lineTo(98, y + 8); g.fill(); }
    else { mark(s.speeds.v1 / KT, "1", C.cyan); mark(s.speeds.vr / KT, "R", C.cyan); mark(s.speeds.v2 / KT, "2", C.magenta); }
    const trend = clamp((s.iasRate * 10) / KT, -38, 38);
    if (Math.abs(trend) > 2) { line(g, C.yellow, 2, 68, cy, 68, sy(kt + trend)); const d = Math.sign(trend) * 6; line(g, C.yellow, 2, 64, sy(kt + trend) + d, 68, sy(kt + trend), 72, sy(kt + trend) + d); }
  });
  g.fillStyle = C.yellow; g.beginPath(); g.moveTo(84, cy); g.lineTo(76, cy - 4); g.lineTo(76, cy + 4); g.fill(); line(g, C.yellow, 3, 28, cy, 40, cy);
  text(g, landing ? String(Math.round(targetSpeed(s) / KT)) : String(Math.round(s.speeds.v2 / KT)), 60, 47, 15, C.magenta, "center");
  text(g, String(Math.round(kt)).padStart(3, " "), 60, 255, 15, C.white, "center");

  // Altitude tape (height above the runway) and vertical speed
  const alt = ft + RUNWAYS[s.runway].elevationFt, ay = (a) => cy - (a - alt) * 0.19;
  g.fillStyle = C.tape; g.fillRect(292, 58, 40, 184);
  clip(g, 288, 58, 62, 184, () => {
    for (let a = Math.floor((alt - 500) / 100) * 100; a < alt + 500; a += 100) { line(g, C.white, 1.5, 332, ay(a), 326, ay(a)); if (a % 500 === 0) text(g, String(Math.abs(a / 100)).padStart(3, "0"), 322, ay(a), 13, C.white, "right"); }
    const gy = ay(RUNWAYS[s.runway].elevationFt); g.fillStyle = C.red; g.fillRect(333, gy, 5, 300);
  });
  g.fillStyle = "#05070a"; g.fillRect(290, cy - 13, 58, 26); g.strokeStyle = C.yellow; g.lineWidth = 1.5; g.strokeRect(290, cy - 13, 58, 26);
  text(g, String(Math.round(alt / 10) * 10), 344, cy, 17, C.green, "right");
  const fpm = s.vz / FPM, vy = cy - clamp(Math.sign(fpm) * (Math.abs(fpm) < 1000 ? Math.abs(fpm) / 1000 * 45 : 45 + (Math.abs(fpm) - 1000) / 1000 * 25), -84, 84);
  g.fillStyle = "#2b3238"; g.beginPath(); g.moveTo(358, 62); g.lineTo(372, 62); g.lineTo(386, 100); g.lineTo(386, 200); g.lineTo(372, 238); g.lineTo(358, 238); g.fill();
  for (const [v, l] of [[45, "1"], [70, "2"]]) for (const q of [-1, 1]) { line(g, C.white, 2, 359, cy + q * v, 365, cy + q * v); text(g, l, 354, cy + q * v, 10, C.white, "right"); }
  const vsColor = landing && !s.onGround && fpm < -1200 ? C.amber : C.green;
  line(g, vsColor, 2.6, 392, cy + (vy - cy) * 0.35, 362, vy);
  if (Math.abs(fpm) > 200) { g.fillStyle = "#05070a"; g.fillRect(364, vy - (fpm < 0 ? -3 : 17), 24, 14); text(g, String(Math.round(Math.abs(fpm) / 100)).padStart(2, "0"), 376, vy + (fpm < 0 ? 10 : -10), 13, vsColor, "center"); }

  // ILS scales
  if (landing && !round && s.ilsOut && !s.goAround) { text(g, "G/S", 279, cy, 13, C.red, "center"); text(g, "LOC", cx, 252, 13, C.red, "center"); }
  else if (landing && !round && !s.goAround) {
    const d = ilsDeviation(s);
    for (const q of [-2, -1, 1, 2]) { g.strokeStyle = C.white; g.lineWidth = 1.4; g.beginPath(); g.arc(279, cy + q * 32, 2.6, 0, 7); g.stroke(); g.beginPath(); g.arc(cx + q * 32, 252, 2.6, 0, 7); g.stroke(); }
    line(g, C.yellow, 2.5, 272, cy, 286, cy); line(g, C.yellow, 2.5, cx, 245, cx, 259);
    if (!s.onGround && s.x < AIM_X - 200) diamond(g, 279, cy - clamp(d.glide, -2.3, 2.3) * 32, 6, C.magenta);
    diamond(g, cx + clamp(d.loc, -2.3, 2.3) * 32, 252, 6, C.magenta);
  }
  if (s.windshear) text(g, "WINDSHEAR", cx, cy + 52, 17, C.red, "center");
  // Heading
  const hdg = RUNWAYS[s.runway].headingMag + s.psi / DEG;
  clip(g, cx - 78, 268, 156, 32, () => { g.fillStyle = C.tape; g.fillRect(cx - 78, 268, 156, 32); for (let h = Math.floor(hdg - 18); h < hdg + 18; h++) { if (h % 5) continue; const x = cx + (h - hdg) * 4.6; line(g, C.white, 1.4, x, 268, x, 268 + (h % 10 ? 5 : 9)); if (h % 10 === 0) text(g, String(((h + 360) % 360) / 10).padStart(2, "0"), x, 286, 12, C.white, "center"); }
    const track = cx + wrap(Math.atan2(s.vy, s.vx) - s.psi) / DEG * 4.6; if (s.gs > 20) diamond(g, track, 275, 4.5, C.green);
    const aim = wantedHeading(s); if (aim !== null) { const off = wrap(aim - s.psi) / DEG, x = cx + clamp(off * 4.6, -72, 72); g.fillStyle = C.cyan; g.beginPath(); g.moveTo(x, 277); g.lineTo(x - 6, 268); g.lineTo(x + 6, 268); g.fill(); if (Math.abs(off) > 15) text(g, String(compass(s, aim)).padStart(3, "0"), cx + Math.sign(off) * 58, 290, 13, C.cyan, "center"); } });
  line(g, C.yellow, 3, cx, 262, cx, 274);
  // Mode line
  line(g, C.grey, 1, 110, 8, 110, 34); line(g, C.grey, 1, 206, 8, 206, 34); line(g, C.grey, 1, 288, 8, 288, 34);
  text(g, s.autothrust ? "SPEED" : s.lever > 0.98 ? "TOGA" : s.lever < 0.02 ? "IDLE" : "MAN THR", 60, 20, 13, s.autothrust ? C.green : C.white, "center");
  text(g, round ? "ALT" : s.mode === "takeoff" || s.goAround ? "SRS" : s.onGround ? "ROLL OUT" : s.h < 50 * FT ? "FLARE" : s.ilsOut ? "VISUAL" : "G/S", 158, 20, 13, C.green, "center");
  text(g, round ? "NAV" : s.mode === "takeoff" ? "RWY" : s.goAround ? "GA TRK" : s.ilsOut ? "" : "LOC", 247, 20, 13, C.green, "center");
  text(g, s.assist.director !== false ? "1FD2" : "", 340, 13, 11); text(g, s.autothrust ? "A/THR" : "", 340, 27, 11);
}

/** Engine and configuration display, 300 x 300. */
function engine(g, s) {
  g.fillStyle = "#05070a"; g.fillRect(0, 0, 300, 300);
  s.engines.forEach((e, i) => {
    const x = 78 + i * 144, y = 78, a = (n) => (-215 + (n / 105) * 225) * DEG, bad = e.failed;
    g.strokeStyle = bad ? C.amber : C.white; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 46, a(0), a(100)); g.stroke();
    g.strokeStyle = C.red; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 46, a(100), a(105)); g.stroke();
    const t = a(s.reverse ? 60 : 22 + 78 * s.lever); g.strokeStyle = C.cyan; g.lineWidth = 2; g.beginPath(); g.arc(x + Math.cos(t) * 50, y + Math.sin(t) * 50, 4, 0, 7); g.stroke();
    line(g, bad ? C.amber : C.green, 3, x, y, x + Math.cos(a(e.n1)) * 44, y + Math.sin(a(e.n1)) * 44);
    text(g, e.n1.toFixed(1), x + 38, y + 26, 18, bad ? C.amber : C.green, "right");
    if (s.reversePos > 0.02 && !bad) { g.fillStyle = "#05070a"; g.fillRect(x - 20, y - 26, 40, 18); text(g, "REV", x, y - 17, 14, s.reversePos > 0.95 ? C.green : C.amber, "center"); }
  });
  text(g, "N1", 150, 72, 13, C.white, "center"); text(g, "%", 150, 88, 11, C.cyan, "center");
  const dead = s.engines.findIndex((e) => e.failed); if (dead >= 0) text(g, `ENG ${dead + 1} FAIL`, 150, 124, 14, C.amber, "center");
  line(g, C.grey, 1, 12, 136, 288, 136);
  text(g, "FLAPS", 20, 158, 12, C.grey); const moving = Math.abs(s.flapPos - s.flaps) > 0.02;
  A350.flapNames.forEach((n, i) => { const x = 92 + i * 44; g.fillStyle = i <= s.flapPos + 0.02 ? C.green : "#2b3238"; g.fillRect(x - 15, 166, 30, 4); text(g, n, x, 154, 13, i === s.flaps ? (moving ? C.cyan : C.green) : C.grey, "center"); });
  const row = (label, value, color, y) => { text(g, label, 20, y, 12, C.grey); text(g, value, 280, y, 14, color, "right"); };
  row("L/G", s.gear > 0.99 ? "▼ ▼ ▼  DOWN" : s.gear < 0.01 ? "UP" : "IN TRANSIT", s.gear > 0.99 ? C.green : s.gear < 0.01 ? C.white : C.amber, 194);
  row("SPOILER", s.spoiler > 0.05 ? "EXTENDED" : s.spoilerArmed ? "ARMED" : "RETRACTED", s.spoiler > 0.05 || s.spoilerArmed ? C.green : C.white, 216);
  row("BRAKE", s.brake > 0.02 ? `${s.assist.autobrake ? "AUTO " : ""}${"▮".repeat(Math.ceil(s.brake * 5))}` : s.assist.autobrake ? (s.mode === "takeoff" ? "RTO" : "AUTO MED") : "MANUAL", s.brake > 0.02 ? C.green : C.white, 238);
  row("GW", `${Math.round(s.mass / 1000)} T`, C.white, 260);
  const cross = Math.round(Math.abs(s.wind.y) / KT), head = Math.round(-s.wind.x / KT);
  row("WIND", `${head >= 0 ? "HEAD" : "TAIL"} ${Math.abs(head)}  ${s.wind.y > 0 ? "L" : "R"} ${cross}`, C.green, 282);
}

/** Side and top view of the approach, 300 x 300. */
function approachView(g, s) {
  g.fillStyle = "#05070a"; g.fillRect(0, 0, 300, 300);
  const nm = Math.max(0, -s.x / 1852);
  text(g, s.mode === "landing" ? "ILS APPR" : "TAKEOFF", 14, 18, 13, C.white); text(g, `${RUNWAYS[s.runway].airport} ${RUNWAYS[s.runway].number}${RUNWAYS[s.runway].side}`, 286, 18, 13, C.cyan, "right");
  text(g, `GS ${Math.round(s.gs / KT)}`, 14, 38, 12, C.green); text(g, s.x < 0 ? `${nm.toFixed(1)} NM` : `${Math.max(0, Math.round((RUNWAYS[s.runway].length - s.x) / 10) * 10)} M LEFT`, 286, 38, 12, C.green, "right");
  const px = (x) => 236 + (x / 9000) * 210, py = (h) => 156 - h * 0.21;
  line(g, C.grey, 1, 14, 156, 286, 156); line(g, C.white, 4, px(0), 157, Math.min(px(RUNWAYS[s.runway].length), 290), 157);
  const beam = s.mode === "landing";
  g.setLineDash([5, 5]); if (beam) line(g, C.magenta, 1.5, px(AIM_X), 156, px(-9000), py(9291 * Math.tan(3 * DEG))); g.setLineDash([]);
  const plane = (x, y, a) => { g.save(); g.translate(clamp(x, 16, 284), y); g.rotate(a); g.strokeStyle = C.yellow; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.moveTo(-2, -7); g.lineTo(-2, 7); g.stroke(); g.restore(); };
  plane(px(s.x), clamp(py(s.h), 54, 156), -s.theta);
  const ly = (y) => 226 + clamp(y * 0.55, -50, 50);
  line(g, C.grey, 1, 14, 172, 286, 172); g.fillStyle = "#3a4249"; g.fillRect(px(0), 219, 54, 14);
  g.setLineDash([5, 5]); if (beam) line(g, C.magenta, 1.5, 14, 226, px(0), 226); g.setLineDash([]);
  plane(px(s.x), ly(s.y), s.psi);
  text(g, `${Math.abs(Math.round(s.y))} M ${s.y > 0.5 ? "RIGHT" : s.y < -0.5 ? "LEFT" : "ON CL"}`, 14, 286, 12, Math.abs(s.y) < 5 ? C.green : C.amber);
}

/** `small` keeps only the primary display, for phones. */
export function drawInstruments(canvas, s, small = false) {
  if (!canvas.clientWidth) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const units = [[approachView, 300], [pfd, 400], [engine, 300]], gap = 16;
  const list = small ? units.slice(1, 2) : W / H > 3.0 ? units : W / H > 1.9 ? units.slice(1) : units.slice(1, 2);
  const total = list.reduce((a, [, w]) => a + w, 0) + gap * (list.length - 1), k = Math.min((H - 20) / 300, (W - 20) / total);
  let x = (W - total * k) / 2; const y = (H - 300 * k) / 2;
  for (const [draw, w] of list) {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = "#0a0d10"; g.beginPath(); g.roundRect(-7, -7, w + 14, 314, 10); g.fill(); g.strokeStyle = "#39424a"; g.lineWidth = 1.5; g.stroke();
    clip(g, 0, 0, w, 300, () => draw(g, s)); g.restore(); x += (w + gap) * k;
  }
}
