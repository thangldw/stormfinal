import { MAX_POINTS } from "../rules/judge.js";
import { DEG, KT } from "../sim/units.js";
import { CRASH, PART_NAMES } from "./strings.js";

const TIPS = {
  soft: (r) => (r.touchdown.fpm > 180 ? "Chạm đất hơi mạnh. Bắt đầu kéo mũi ở khoảng 30 ft và giữ đến khi chạm." : "Rất êm, nhưng máy bay lướt lâu. Để nó chạm dứt khoát hơn một chút."),
  zone: (r) => (r.touchdown.x > 600 ? "Chạm đất hơi xa. Giảm hết ga khi nghe RETARD và đừng kéo mũi quá nhiều." : "Chạm đất sát đầu đường băng. Giữ đúng dốc 3° tới 50 ft."),
  centre: (r) => `Lệch ${r.touchdown.y < 0 ? "trái" : "phải"} ${Math.abs(r.touchdown.y).toFixed(0)} m. Sửa hướng xong trước khi xuống 100 ft.`,
  speed: (r) => (r.speedError > 0 ? "Qua 50 ft còn nhanh. Giảm ga sớm hơn để về Vapp trước 500 ft." : "Qua 50 ft hơi chậm. Đừng giảm ga trước 50 ft."),
  stable: () => "Tiếp cận chưa ổn định. Xong càng và flaps trước 1.000 ft, giữ hai kim ILS ở giữa từ 500 ft.",
  procedure: () => "Thiếu bước trong quy trình: càng, flaps FULL, đặt spoiler, rồi reverse sau khi chạm.",
};

/** Title, one tip and the point breakdown for a judged landing. */
export function landingSummary(r) {
  if (!r.ok) { const [title, tip] = CRASH[r.reason]; return { ok: false, title, tip, stars: 0, score: 0, bars: [] }; }
  const lost = Object.keys(MAX_POINTS).map((k) => [k, MAX_POINTS[k] - r.parts[k]]).sort((a, b) => b[1] - a[1])[0];
  const t = r.touchdown, detail = {
    soft: `${t.fpm} ft/phút`, zone: `${Math.round(t.x)} m`, centre: `${Math.abs(t.y).toFixed(1)} m`,
    speed: `Vapp ${r.speedError >= 0 ? "+" : "−"}${Math.abs(Math.round(r.speedError / KT))} kt`, stable: r.credit ? "Bay lại đúng lúc" : `${Math.round((r.parts.stable / MAX_POINTS.stable) * 100)}%`, procedure: `${Math.round(r.parts.procedure / 12.5)}/4 bước`,
  };
  return {
    ok: true, stars: r.stars, score: r.score, raw: r.raw,
    title: t.fpm > 600 ? "Hạ cánh cứng" : t.fpm > 360 ? "Hạ cánh hơi mạnh" : t.fpm > 180 ? "Hạ cánh tốt" : "Hạ cánh rất êm",
    tip: r.bounces ? "Máy bay nảy lên. Giữ nguyên góc mũi sau khi chạm, đừng đẩy xuống." : lost[1] < 12 ? "Gần như hoàn hảo." : TIPS[lost[0]](r),
    bars: Object.keys(MAX_POINTS).map((k) => ({ key: k, name: PART_NAMES[k], points: r.parts[k], max: MAX_POINTS[k], detail: detail[k] })),
  };
}

/** Takeoffs are not scored yet; report how it went. */
export function takeoffSummary(s, events) {
  if (s.crashed) { const [title, tip] = CRASH[s.crashed]; return { ok: false, title, tip, bars: [], rows: [] }; }
  if (events.at(-1)?.type === "stopped") return { ok: true, title: "Đã dừng trong đường băng", tip: "Hủy cất cánh an toàn.", bars: [], rows: [] };
  const lift = events.find((e) => e.type === "liftoff");
  return {
    ok: !s.tailStrike, bars: [], title: s.tailStrike ? "Đuôi chạm đường băng" : "Cất cánh an toàn",
    tip: s.tailStrike ? "Nâng mũi chậm hơn và dừng ở khoảng 10° cho tới khi rời đất." : "Nâng mũi đều tay ngay khi thấy ROTATE.",
    rows: [["Tốc độ rời đất", `${Math.round(lift.ias / KT)} kt`], ["Góc mũi lúc rời đất", `${(lift.theta / DEG).toFixed(1)}°`], ["Quãng chạy", `${Math.round(lift.x)} m`]],
  };
}
