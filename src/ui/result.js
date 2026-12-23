import { A350 } from "../data/a350.js";
import { vapp } from "../sim/performance.js";
import { DEG, KT } from "../sim/units.js";
import { CRASH } from "./strings.js";

/** Plain summary of a finished flight: title, one tip, and the numbers behind it. */
export function summarise(s, events) {
  if (s.crashed) { const [title, tip] = CRASH[s.crashed]; return { ok: false, title, tip, rows: [] }; }
  const last = events.at(-1)?.type;
  if (s.mode === "takeoff") {
    if (last === "stopped") return { ok: true, title: "Đã dừng trong đường băng", tip: "Hủy cất cánh an toàn.", rows: [] };
    const lift = events.find((e) => e.type === "liftoff");
    return {
      ok: !s.tailStrike, title: s.tailStrike ? "Đuôi chạm đường băng" : "Cất cánh an toàn",
      tip: s.tailStrike ? "Nâng mũi chậm hơn và dừng ở khoảng 10° cho tới khi rời đất." : "Nâng mũi đều tay ngay khi nghe ROTATE.",
      rows: [["Tốc độ rời đất", `${Math.round(lift.ias / KT)} kt`], ["Góc mũi lúc rời đất", `${(lift.theta / DEG).toFixed(1)}°`], ["Quãng chạy", `${Math.round(lift.x)} m`]],
    };
  }
  if (last === "missed") return { ok: false, title: "Đã bay qua đường băng", tip: "Lần sau nhấn T để bay lại khi còn cao so với dốc 3°.", rows: [] };
  if (last === "climbed") return { ok: true, title: "Bay lại an toàn", tip: "Chưa ổn định thì bay lại là quyết định đúng.", rows: [] };
  const td = events.find((e) => e.type === "touchdown"), bounces = events.filter((e) => e.type === "bounce").length;
  const target = vapp(s.mass, s.headwind) / KT, kt = td.ias / KT;
  const issues = [
    [s.tailStrike, "Đuôi chạm đường băng. Giữ mũi dưới 8° và chạm đất sớm hơn."],
    [td.fpm > 360, "Chạm đất mạnh. Bắt đầu kéo mũi ở khoảng 30 ft và giữ đến khi chạm."],
    [td.x > 900, "Chạm đất xa. Giảm hết ga khi nghe RETARD và đừng kéo mũi quá nhiều."],
    [td.x < 150, "Chạm đất sát đầu đường băng. Giữ đúng dốc 3° tới 50 ft."],
    [Math.abs(td.y) > 8, "Lệch tim đường. Sửa hướng xong trước khi xuống 100 ft."],
    [bounces > 0, "Máy bay nảy lên. Giữ nguyên góc mũi sau khi chạm, đừng đẩy xuống."],
    [kt > target + 8, "Tốc độ còn cao. Giảm ga sớm hơn để về Vapp trước 500 ft."],
    [Math.abs(td.drift) > 5 * DEG, "Mũi còn lệch khi chạm. Dùng Q hoặc E xoay mũi thẳng đường băng lúc flare."],
  ];
  const issue = issues.find(([bad]) => bad);
  return {
    ok: !s.tailStrike && td.fpm <= 600,
    title: s.tailStrike ? "Đuôi chạm đường băng" : td.fpm > 600 ? "Hạ cánh cứng" : td.fpm > 360 ? "Hạ cánh hơi mạnh" : td.fpm > 180 ? "Hạ cánh tốt" : "Hạ cánh rất êm",
    tip: issue ? issue[1] : `Đúng điểm, đúng tốc độ. Thử lại khi tắt trợ giúp hoặc thêm gió.`,
    rows: [["Tốc độ xuống khi chạm", `${td.fpm} ft/phút`], ["Điểm chạm", `${Math.round(td.x)} m sau ngưỡng`], ["Lệch tim đường", `${Math.abs(td.y).toFixed(1)} m`], ["Tốc độ khi chạm", `${Math.round(kt)} kt (Vapp ${Math.round(target)})`]],
    aircraft: A350.name,
  };
}
