import { MAX_POINTS } from "../rules/judge.js";
import { REJECT_POINTS, TAKEOFF_POINTS } from "../rules/takeoff-judge.js";
import { KT } from "../sim/units.js";
import { CRASH, PART_NAMES, TAKEOFF_NAMES } from "./strings.js";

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

const TAKEOFF_TIPS = {
  centre: (m) => `Có lúc lệch tim đường ${m.deviation.toFixed(0)} m. Sửa bằng những lần nhấn ngắn, sớm hơn.`,
  rotate: (m) => (m.rotateError > 7 * KT ? "Nâng mũi muộn. Kéo ngay khi nghe ROTATE." : m.rotateError < -4 * KT ? "Nâng mũi quá sớm. Chờ ROTATE rồi mới kéo." : m.rotateRate > 4.2 ? "Nâng mũi hơi gắt, dễ quệt đuôi. Kéo đều khoảng 3° mỗi giây." : "Nâng mũi hơi chậm. Giữ đều khoảng 3° mỗi giây."),
  climb: () => "Tốc độ leo chưa ổn. Nhanh quá thì nâng mũi, chậm quá thì hạ mũi.",
  reaction: () => "Giảm ga hơi chậm. Hỏng trước V1 thì kéo hết ga về ngay.",
  margin: () => "Dừng khá sát cuối đường băng. Quyết định và phanh sớm hơn.",
  steps: (m) => (m.rejected ? "Thiếu bước khi hủy cất cánh: spoiler, reverse, phanh." : "Thiếu bước: thu càng trước 600 ft, giảm về ga leo sau 800 ft, không để quá tốc flaps."),
};

/** Title, tip and point breakdown for a judged takeoff, flown or rejected. */
export function takeoffSummary(r) {
  if (!r.ok) {
    const [title, tip] = r.reason === "tail" ? ["Đuôi chạm đường băng", "Nâng mũi chậm hơn và dừng ở khoảng 9° cho tới khi rời đất."] : r.reason === "overrun" ? ["Lao khỏi cuối đường băng", "Trước V1 thì dừng ngay, sau V1 thì phải bay tiếp."] : CRASH[r.reason];
    return { ok: false, title, tip, stars: 0, score: 0, bars: [] };
  }
  const m = r.measured, points = m.rejected ? REJECT_POINTS : TAKEOFF_POINTS;
  const lost = Object.keys(points).filter((k) => TAKEOFF_TIPS[k]).map((k) => [k, points[k] - r.parts[k]]).sort((a, b) => b[1] - a[1])[0];
  const kt = Math.round((m.rotateError ?? 0) / KT), detail = {
    centre: `lệch ${m.deviation.toFixed(1)} m`, rotate: `VR ${kt >= 0 ? "+" : "−"}${Math.abs(kt)} kt, ${(m.rotateRate ?? 0).toFixed(1)}°/giây`, climb: `${Math.round((m.climb ?? 0) * 100)}%`,
    reaction: m.reaction < 60 ? `${m.reaction.toFixed(1)} giây` : "không có hỏng hóc", margin: `${Math.round(m.margin ?? 0)} m`, steps: `${m.steps}/3 bước`, decision: m.decision ? "đúng" : "sai",
  };
  const wrong = m.rejected ? (r.failed ? "Hỏng sau V1 thì phải bay tiếp. Lần này còn đủ đường để dừng là nhờ may." : "Máy bay không hỏng gì. Chỉ hủy cất cánh khi có lý do rõ ràng.") : "Hỏng trước V1 thì phải dừng. Lần này bay tiếp được, nhưng biên an toàn rất mỏng.";
  return {
    ok: true, stars: r.stars, score: r.score, raw: r.raw,
    title: m.rejected ? "Đã dừng trong đường băng" : r.failed ? "Cất cánh với một động cơ" : "Cất cánh an toàn",
    tip: !m.decision ? wrong : lost[1] < 12 ? "Gần như hoàn hảo." : TAKEOFF_TIPS[lost[0]](m),
    bars: Object.keys(points).map((k) => ({ key: k, name: TAKEOFF_NAMES[k], points: r.parts[k], max: points[k], detail: detail[k] })),
  };
}
