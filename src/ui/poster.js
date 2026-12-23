import { landingSummary, takeoffSummary } from "./result.js";

const star = (g, x, y, r, on) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI - Math.PI / 2, q = i % 2 ? r * 0.42 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = on ? "#ffab2e" : "#ffffff55"; g.fill(); };
const FONT = '"Be Vietnam Pro", "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", system-ui, sans-serif';

/** Lays the picture of the flight under its result: the 3D view cropped to fill, then name, score and address. */
export function poster(g, view, w, h, { L, judged, mode, title, home }) {
  const k = Math.max(w / view.width, h / view.height), cw = w / k, ch = h / k, u = h / 900; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(view, (view.width - cw) / 2, (view.height - ch) / 2, cw, ch, 0, 0, w, h);
  const shade = g.createLinearGradient(0, h * 0.68, 0, h); shade.addColorStop(0, "#0b101400"); shade.addColorStop(1, "#0b1014e0"); g.fillStyle = shade; g.fillRect(0, h * 0.68, w, h * 0.32);
  g.setTransform(u, 0, 0, u, 0, 0); const W = w / u, r = (mode === "takeoff" ? takeoffSummary : landingSummary)(judged, L); g.textBaseline = "alphabetic"; g.fillStyle = "#ffffff"; g.textAlign = "left";
  g.font = `800 92px ${FONT}`; g.fillText(String(judged.score), 56, 846); const wide = g.measureText(String(judged.score)).width; for (let i = 0; i < 3; i++) star(g, 56 + wide + 50 + i * 52, 813, 23, i < judged.stars);
  g.fillStyle = "#ffffff"; g.font = `600 30px ${FONT}`; g.fillText(judged.touchdown ? `${title}, ${Math.round(judged.touchdown.fpm)} ${L.perMinute}` : `${title}, ${r.title}`, 56, 752, W * 0.6);
  g.textAlign = "right"; g.font = `800 44px ${FONT}`; g.fillText("Stormfinal", W - 56, 806); g.font = `400 25px ${FONT}`; g.fillStyle = "#dfe6ea"; g.fillText(home, W - 56, 846);
}
