import { A350 } from "../data/a350.js";
import { AIM_X, RUNWAYS } from "../data/runways.js";
import { managedSpeed, targetSpeed } from "../sim/performance.js";
import { inPattern, outline } from "../sim/circuit.js";
import { compass, wantedHeading } from "../sim/guidance.js";
import { DEG, FT, KT, clamp } from "../sim/units.js";
import { C, clip, engine, line, pfd, text } from "./instruments.js";

// What each of the six wide displays shows. Every drawing uses a 540 x 337 area, like the real 15-inch screens split in two.
export const SCREEN = [540, 337];
const black = (g) => { g.fillStyle = "#04060a"; g.fillRect(0, 0, ...SCREEN); };
const airport = (s) => RUNWAYS[s.runway];
const toGo = (s) => (inPattern(s) && !s.onGround ? Math.hypot(s.x, s.y) : Math.max(0, -s.x)) / 1852;

/** Navigation display: heading arc with the runway ahead, and the vertical profile below it. */
function navigation(g, s) {
  const rw = airport(s), hdg = rw.headingMag + s.psi / DEG, cx = 100, cy = 176, R = 128, reach = toGo(s) > 4 || inPattern(s) ? 5 : 2.5, k = R / reach; // px per NM
  clip(g, 0, 0, 200, 212, () => {
    g.strokeStyle = C.white; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.17, Math.PI * 1.83); g.stroke();
    g.setLineDash([4, 5]); g.strokeStyle = C.grey; g.beginPath(); g.arc(cx, cy, R / 2, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); g.setLineDash([]);
    for (let h = Math.ceil((hdg - 58) / 5) * 5; h < hdg + 58; h += 5) { const a = (h - hdg) * DEG, r = h % 10 ? 5 : 9, sx = Math.sin(a), cs = -Math.cos(a); line(g, C.white, 1.3, cx + sx * R, cy + cs * R, cx + sx * (R + r), cy + cs * (R + r)); if (h % 30 === 0) text(g, String((((h + 360) % 360) || 360) / 10), cx + sx * (R + 17), cy + cs * (R + 17), 12, C.white, "center"); }
    line(g, C.yellow, 3, cx, cy - R - 11, cx, cy - R + 3);
    const put = (x, y) => { const dx = (x - s.x) / 1852, dy = (y - s.y) / 1852, c = Math.cos(s.psi), q = Math.sin(s.psi); return [cx + (dy * c - dx * q) * k, cy - (dx * c + dy * q) * k]; };
    clip(g, 0, 28, 200, 182, () => { if (s.leg && !s.goAround) { const p = outline(s); for (let i = 1; i < p.length; i++) line(g, C.green, 1.6, ...put(...p[i - 1]), ...put(...p[i])); } g.setLineDash([6, 5]); line(g, s.mode === "landing" ? C.magenta : C.green, 1.8, ...put(-22000, 0), ...put(s.mode === "landing" ? 0 : 22000, 0)); g.setLineDash([]); line(g, C.white, 5, ...put(0, 0), ...put(rw.length, 0)); });
    const track = Math.atan2(s.vy, s.vx) - s.psi; if (s.gs > 20) line(g, C.green, 1.6, cx, cy - 10, cx + Math.sin(track) * R, cy - Math.cos(track) * R);
    line(g, C.yellow, 3, cx - 13, cy, cx + 13, cy); line(g, C.yellow, 3, cx, cy - 8, cx, cy + 16); line(g, C.yellow, 3, cx - 6, cy + 13, cx + 6, cy + 13);
  });
  const head = Math.round(-s.wind.x / KT), cross = Math.round(Math.abs(s.wind.y) / KT), from = (rw.headingMag + Math.atan2(-s.wind.y, -s.wind.x) / DEG + 720) % 360, total = Math.round(Math.hypot(head, cross));
  text(g, `GS${String(Math.round(s.gs / KT)).padStart(4)}`, 4, 11, 12, C.green); text(g, total ? `${String(Math.round(from / 10) * 10).padStart(3, "0")}°/${total}` : "CALM", 4, 26, 12, C.green);
  text(g, s.mode === "landing" ? `ILS${rw.number}${rw.side}` : `${rw.airport}${rw.number}${rw.side}`, 197, 11, 12, C.magenta, "right"); text(g, s.x < 0 || (inPattern(s) && !s.onGround) ? `${toGo(s).toFixed(1)} NM` : `${Math.max(0, Math.round((rw.length - s.x) / 10) * 10)} M`, 197, 26, 12, C.green, "right"); text(g, String(reach), 178, 140, 11, C.cyan);
  // Vertical display
  line(g, C.grey, 1, 0, 214, 200, 214); const px = (x) => 152 + (x / 9000) * 138, py = (h) => 316 - h * 0.17;
  g.fillStyle = "#5a3c22"; g.fillRect(0, 317, 200, 20); line(g, C.white, 4, px(0), 317, Math.min(px(rw.length), 198), 317);
  for (const ft of [1000, 2000]) { line(g, "#39434c", 1, 26, py(ft * FT), 200, py(ft * FT)); text(g, String(ft), 2, py(ft * FT), 10, C.grey); }
  if (s.mode === "landing") { g.setLineDash([5, 5]); line(g, C.magenta, 1.5, px(AIM_X), 316, px(-9000), py(9291 * Math.tan(3 * DEG))); g.setLineDash([]); }
  g.save(); g.translate(clamp(px(s.x), 30, 192), clamp(py(s.h), 222, 315)); g.rotate(-s.theta); line(g, C.yellow, 2.4, -9, 0, 9, 0); line(g, C.yellow, 2.4, -7, -6, -7, 0); g.restore();
}

/** Below the flight display: slats, flaps, gear, spoilers, as on the lower part of the real screen. */
function configuration(g, s) {
  const y = 270; line(g, C.grey, 1, 0, y - 12, 326, y - 12);
  const moving = Math.abs(s.flapPos - s.flaps) > 0.02; g.fillStyle = "#56616a"; g.beginPath(); g.moveTo(52, y + 14); g.lineTo(104, y + 6); g.lineTo(108, y + 16); g.lineTo(54, y + 24); g.fill();
  const f = s.flapPos / 4; line(g, moving ? C.cyan : C.green, 4, 46, y + 18, 46 - f * 20, y + 18 + f * 16); line(g, moving ? C.cyan : C.green, 4, 113, y + 12, 113 + f * 34, y + 12 + f * 26); text(g, "S", 14, y + 10, 11, C.white); text(g, "F", 150, y + 8, 11, C.white); text(g, A350.flapNames[s.flaps], 80, y + 46, 16, moving ? C.cyan : s.flaps ? C.green : C.white, "center");
  for (const [i, x] of [[0, 190], [1, 210], [2, 230]]) { g.strokeStyle = s.gear > 0.99 ? C.green : s.gear < 0.01 ? "#56616a" : C.red; g.lineWidth = 2; const py = y + 8 + (i === 1 ? 0 : 14); g.beginPath(); g.moveTo(x - 8, py); g.lineTo(x + 8, py); g.lineTo(x, py + 14); g.closePath(); g.stroke(); }
  text(g, "L/G", 210, y + 48, 11, s.gear > 0.99 ? C.green : C.grey, "center");
  text(g, "SPLR", 256, y + 8, 11, C.grey); text(g, s.spoiler > 0.05 ? "OUT" : s.spoilerArmed ? "ARM" : "IN", 322, y + 8, 13, s.spoiler > 0.05 || s.spoilerArmed ? C.green : C.white, "right");
  text(g, "BRK", 256, y + 27, 11, C.grey); text(g, s.brake > 0.02 ? "▮".repeat(Math.ceil(s.brake * 5)) : s.assist.autobrake ? (s.mode === "takeoff" ? "RTO" : "MED") : "MAN", 322, y + 27, 13, s.brake > 0.02 ? C.green : C.white, "right");
  text(g, "GW", 256, y + 46, 11, C.grey); text(g, `${Math.round(s.mass / 1000)} T`, 322, y + 46, 13, C.white, "right");
}

/** In front of the captain: flight display on the left, navigation on the right. */
export function flight(g, s) {
  black(g); g.save(); g.scale(0.815, 0.845); pfd(g, s); g.restore(); configuration(g, s); line(g, "#2b343c", 2, 332, 0, 332, 337);
  clip(g, 336, 0, 204, 337, () => { g.translate(338, 0); navigation(g, s); });
}

/** Centre top: engines, and the checklist for this phase. */
export function warning(g, s) {
  black(g); clip(g, 0, 0, 268, 337, () => { g.save(); g.scale(0.89, 0.89); engine(g, s); g.restore(); const left = clamp(1 - s.t / 60000, 0, 1) * (s.mode === "takeoff" ? 42 : 11); text(g, "FOB", 18, 300, 12, C.grey); text(g, `${left.toFixed(1)} T`, 249, 300, 14, C.green, "right"); text(g, "CABIN ALT", 18, 321, 12, C.grey); text(g, `${Math.min(6000, Math.round(s.h / FT / 6 / 50) * 50)} FT`, 249, 321, 14, C.green, "right"); });
  line(g, "#2b343c", 2, 270, 0, 270, 337);
  const dead = s.engines.findIndex((e) => e.failed), landing = s.mode === "landing", items = landing
    ? [["LDG GEAR", "DOWN", s.gear > 0.99], ["FLAPS", "FULL", s.flaps === 4], ["SPOILERS", "ARM", s.spoilerArmed || s.spoiler > 0.05], ["AUTOBRAKE", "MED", s.assist.autobrake], ["A/THR", "SPEED", s.autothrust]]
    : [["FLAPS", "T.O", s.flaps > 0], ["SPOILERS", "ARM", s.spoilerArmed || s.spoiler > 0.05], ["AUTOBRAKE", "RTO", s.assist.autobrake], ["THRUST", "TOGA", s.lever > 0.98], ["LDG GEAR", "UP", s.gear < 0.01]];
  text(g, landing ? "LANDING" : "TAKEOFF", 282, 18, 14, C.white); line(g, C.white, 1, 282, 28, landing ? 344 : 340, 28);
  items.forEach(([what, want, done], i) => { const y = 48 + i * 23, color = done ? C.green : C.cyan; g.strokeStyle = color; g.lineWidth = 1.5; g.strokeRect(283, y - 6, 11, 11); if (done) line(g, C.green, 2.4, 285, y, 288, y + 3, 293, y - 5); text(g, what, 302, y, 13, color); text(g, want, 530, y, 13, color, "right"); g.setLineDash([1, 5]); line(g, "#46525c", 1, 302 + what.length * 8.2, y + 3, 526 - want.length * 8.2, y + 3); g.setLineDash([]); });
  line(g, C.grey, 1, 280, 172, 532, 172); let y = 192; const note = (t, c) => { text(g, t, 282, y, 13, c); y += 21; };
  if (dead >= 0) { note(`ENG ${dead + 1} FAIL`, C.amber); note(` -THR LEVER ${dead + 1}......IDLE`, C.cyan); } if (s.windshear) note("WINDSHEAR", C.red); if (s.overspeed) note("OVERSPEED", C.red);
  note("SEAT BELTS", C.green); note("LDG LT ON", C.green); if (s.reversePos > 0.02) note("REVERSE", C.green); if (s.weather.wet) note(s.weather.snow ? "RWY SNOW" : "RWY WET", C.amber);
}

/** Outer screen: the airport from above with our position, and the approach data. */
const FIELD = { HND34L: [[0, 0, 3000, 0], [-586, 1699, 2768, 1699], [2301, -1224, 3348, 1040], [-2020, 695, -1277, 3073]], HAN11R: [[0, 0, 3800, 0], [597, -251, 3799, -251]], DAD35R: [[0, 0, 3500, 0], [152, -213, 3201, -213]] };
export function chart(g, s) {
  black(g); const rw = airport(s), north = -rw.headingTrue * DEG, lines = FIELD[s.runway], round = Boolean(s.leg) && !s.goAround, path = round ? outline(s) : [], mid = round ? [0, 1].map((i) => { const v = path.map((p) => p[i]); return (Math.min(...v) + Math.max(...v)) / 2; }) : s.runway === "HND34L" ? [900, 700] : [airport(s).length / 2, 0], k = round ? 0.0185 : 0.047;
  g.fillStyle = "#e9ecee"; g.fillRect(8, 30, 318, 299); g.fillStyle = "#1d2b3a"; g.fillRect(8, 6, 524, 20); text(g, `${rw.airport}  ${rw.name.toUpperCase()}`, 16, 16, 13, C.white); text(g, `ILS RWY ${rw.number}${rw.side}`, 524, 16, 13, C.white, "right");
  clip(g, 8, 30, 318, 299, () => {
    const put = (x, y) => { const dx = (x - mid[0]) * k, dy = (y - mid[1]) * k, c = Math.cos(-north), q = Math.sin(-north); return [167 + dy * c + dx * q, 180 - dx * c + dy * q]; };
    for (let i = 1; i < path.length; i++) line(g, "#0a7d3a", 1.6, ...put(...path[i - 1]), ...put(...path[i]));
    for (const [a, b, c, d] of lines) line(g, "#20262c", round ? 3.5 : 6, ...put(a, b), ...put(c, d)); g.setLineDash([7, 4]); line(g, "#8a3fb0", 1.6, ...put(-9000, 0), ...put(0, 0)); g.setLineDash([]);
    for (const m of [-1852, -3704]) { const [x, y] = put(m, 0); g.fillStyle = "#8a3fb0"; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); text(g, `${m / -1852}`, x + 7, y, 10, "#8a3fb0"); }
    const [x, y] = put(s.x, s.y); g.save(); g.translate(clamp(x, 16, 318), clamp(y, 38, 321)); g.rotate(s.psi - north); line(g, "#0a7d3a", 3, 0, -9, 0, 9); line(g, "#0a7d3a", 3, -8, 0, 8, 0); line(g, "#0a7d3a", 2.4, -4, 8, 4, 8); g.restore();
    line(g, "#20262c", 2, 304, 62, 304, 40); line(g, "#20262c", 2, 299, 47, 304, 39, 309, 47); text(g, "N", 304, 72, 11, "#20262c", "center"); line(g, "#20262c", 1.5, 20, 318, 20 + 1000 * k, 318); text(g, "1000 m", 20, 309, 9.5, "#20262c");
  });
  const row = (label, value, i, color = C.white) => { text(g, label, 338, 46 + i * 24, 12, C.grey); text(g, value, 530, 46 + i * 24, 13, color, "right"); };
  row("RWY", `${rw.length} × ${rw.width} m`, 0); row("COURSE", `${String(Math.round(rw.headingMag)).padStart(3, "0")}°`, 1); row("ELEV", `${rw.elevationFt} ft`, 2); row("GLIDE", "3.0°", 3); row("MINIMUM", "200 ft", 4, C.cyan); row("VIS", s.weather.visibility > 9999 ? "10 km+" : `${Math.round(s.weather.visibility)} m`, 5, C.green); row("CLOUD", s.weather.cloudBase > 3000 ? "NSC" : `${Math.round(s.weather.cloudBase / FT / 10) * 10} ft`, 6, C.green); row("RUNWAY", s.weather.snow ? "SNOW" : s.weather.wet ? "WET" : "DRY", 7, s.weather.wet ? C.amber : C.green); row("DIST", s.x < 0 || (inPattern(s) && !s.onGround) ? `${toGo(s).toFixed(1)} NM` : "ON RWY", 9, C.green); row("HEIGHT", `${Math.max(0, Math.round(s.h / FT / 10) * 10)} ft`, 10, C.green);
}

/** Lower centre screen: the speeds page. */
export function performance(g, s) {
  black(g); const landing = s.mode === "landing", kt = (v) => String(Math.round(v / KT)); g.fillStyle = "#2d3a46"; g.fillRect(0, 0, 540, 22); text(g, "FMS 1", 10, 11, 13, C.white); text(g, landing ? "PERF / APPR" : "PERF / T.O", 270, 11, 13, C.white, "center"); line(g, "#2b343c", 2, 270, 24, 270, 337);
  const row = (x, label, value, i, color = C.green) => { text(g, label, x + 14, 50 + i * 30, 13, C.white); g.strokeStyle = "#6b7780"; g.lineWidth = 1; g.strokeRect(x + 150, 38 + i * 30, 102, 23); text(g, value, x + 244, 50 + i * 30, 14, color, "right"); };
  if (landing) { row(0, "VAPP", kt(managedSpeed(s.mass, 4, s.headwind)), 0, C.magenta); row(0, "FLAPS", "FULL", 1); row(0, "BARO", "200 FT", 2, C.cyan); row(0, "BRAKE", "MED", 3); } else { row(0, "V1", kt(s.speeds.v1), 0, C.cyan); row(0, "VR", kt(s.speeds.vr), 1, C.cyan); row(0, "V2", kt(s.speeds.v2), 2, C.cyan); row(0, "THRUST", "TOGA", 3); }
  row(0, "GW", `${Math.round(s.mass / 1000)} T`, 4); row(0, "RWY", `${airport(s).number}${airport(s).side}`, 5);
  text(g, "HYD / FLT CTL", 285, 46, 13, C.white); for (const [i, name] of ["GREEN", "YELLOW"].entries()) { text(g, name, 300, 80 + i * 26, 13, C.green); text(g, "5000 PSI", 520, 80 + i * 26, 13, C.green, "right"); }
  s.engines.forEach((e, i) => { text(g, `ENG ${i + 1}`, 300, 150 + i * 26, 13, e.failed ? C.amber : C.green); text(g, e.failed ? "0 PSI" : `${70 + Math.round(e.n1 / 5)} PSI`, 520, 150 + i * 26, 13, e.failed ? C.amber : C.green, "right"); });
}

/** The windows on the flight control unit, 640 x 70. */
export function autopilotWindows(g, s) {
  g.fillStyle = "#101418"; g.fillRect(0, 0, 640, 70); const rw = airport(s), window = (x, w, label, value) => { text(g, label, x + w / 2, 10, 11, "#c7d2da", "center"); g.fillStyle = "#050708"; g.fillRect(x, 20, w, 44); text(g, value, x + w / 2, 43, 30, "#e9f4ff", "center"); };
  window(20, 110, "SPD", String(Math.round((s.mode === "landing" ? targetSpeed(s) : s.speeds.v2) / KT)).padStart(3, "0")); window(150, 110, "HDG", String(compass(s, wantedHeading(s) ?? 0)).padStart(3, "0")); window(330, 150, "ALT", s.leg && !s.goAround ? "01500" : s.mode === "landing" ? "03000" : "05000"); window(500, 120, "V/S", "-----");
}
