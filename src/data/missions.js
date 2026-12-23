import { createLanding, createTakeoff } from "../sim/state.js";
import { FT, KT } from "../sim/units.js";

// Order and content follow section 7 of the design; ids are stable because best scores are stored under them.
const RAIN = { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 1 };
const LOW = { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.15 };
const HND = "HND34L", HAN = "HAN11R";
export const MISSIONS = [
  { id: "first", number: 1, mode: "landing", title: "Chuyến đầu tiên", brief: "Hạ cánh Haneda 34L, trời đẹp, lặng gió. Giữ dốc 3° và kéo mũi ở 30 ft.", runway: HND, mass: 210000, wind: {}, weather: {} },
  { id: "departure", number: 2, mode: "takeoff", title: "Rời Haneda", brief: "Cất cánh Haneda 34L, trời đẹp. Đẩy hết ga, giữ tim đường, nâng mũi khi thấy ROTATE.", runway: HND, mass: 280000, wind: { head: 4 * KT }, weather: {} },
  { id: "heavy", number: 3, mode: "landing", title: "Nặng hết mức", brief: "Hạ cánh Nội Bài 11R ở 236 tấn, mức tối đa. Tốc độ cao hơn, máy bay ì hơn, đường băng hẹp hơn.", runway: HAN, mass: 236000, wind: { cross: 4 * KT, head: 3 * KT }, weather: {} },
  { id: "crosswind", number: 4, mode: "landing", title: "Gió ngang", brief: "Hạ cánh Haneda 34L, gió ngang 12 kt từ bên trái. Mũi lệch vào gió, xoay thẳng lúc flare.", runway: HND, mass: 215000, wind: { cross: -12 * KT, head: 6 * KT, gust: 1.5 * KT }, weather: {} },
  { id: "night", number: 5, mode: "landing", title: "Nội Bài về đêm", brief: "Hạ cánh Nội Bài 11R ban đêm. Khó đoán độ cao bằng mắt, hãy tin PAPI và giọng đọc độ cao.", runway: HAN, mass: 210000, wind: { cross: 5 * KT, head: 4 * KT, gust: 1 * KT }, weather: { night: true, visibility: 16000 } },
  { id: "rain-departure", number: 6, mode: "takeoff", title: "Cất cánh trong mưa", brief: "Cất cánh Nội Bài 11R, mưa và gió ngang 14 kt. Đường ướt, máy bay dễ trôi khỏi tim đường.", runway: HAN, mass: 285000, wind: { cross: 14 * KT, head: 5 * KT, gust: 4 * KT }, weather: RAIN },
  { id: "minimums", number: 7, mode: "landing", title: "Minimum", brief: "Hạ cánh Haneda 34L, mây rất thấp. Tới 200 ft mà chưa thấy đèn đường băng thì nhấn T bay lại.", runway: HND, mass: 215000, wind: { cross: 4 * KT, head: 4 * KT, gust: 1 * KT }, weather: LOW, hidden: { cloudBase: 110 * FT, visibility: 550 } },
  { id: "storm", number: 8, mode: "landing", title: "Gió giật, đường ướt", brief: "Hạ cánh Haneda 34L, mưa lớn, gió giật tới 25 kt. Giữ tốc độ, chạm đất dứt khoát.", runway: HND, mass: 220000, wind: { cross: 12 * KT, head: 11 * KT, gust: 8 * KT }, weather: RAIN },
  { id: "early", number: 9, mode: "takeoff", title: "Chuyến sớm", brief: "Cất cánh Nội Bài 11R. Theo dõi đồng hồ động cơ cho tới V1: trước V1 còn dừng được, sau V1 phải bay tiếp.", runway: HAN, mass: 275000, wind: { cross: 5 * KT, head: 3 * KT }, weather: { visibility: 12000 }, surprise: "before" },
  { id: "heavy-departure", number: 10, mode: "takeoff", title: "Đầy tải", brief: "Cất cánh Haneda 34L với tải nặng. Biên an toàn nhỏ hơn, nhớ rõ tốc độ V1 trước khi đẩy ga.", runway: HND, mass: 285000, wind: { cross: -5 * KT, head: 4 * KT }, weather: {}, surprise: "after" },
  { id: "windshear", number: 11, mode: "landing", title: "Windshear", brief: "Hạ cánh Nội Bài 11R dưới mây dông. Nghe WINDSHEAR thì nhấn T ngay, nâng mũi và chờ thoát ra.", runway: HAN, mass: 215000, wind: { cross: 5 * KT, head: 8 * KT, gust: 4 * KT }, weather: { cloudBase: 1700 * FT, visibility: 8000, wet: true, rain: 0.5 }, shear: true },
  { id: "single-engine", number: 12, mode: "landing", title: "Một động cơ", brief: "Hạ cánh Haneda 34L trong đêm mưa, động cơ trái đã tắt. Ga chỉ còn một nửa, chỉnh sớm và nhẹ tay.", runway: HND, mass: 215000, wind: { cross: 7 * KT, head: 6 * KT, gust: 3 * KT }, weather: { cloudBase: 900 * FT, visibility: 6500, wet: true, rain: 0.7, night: true }, engineOut: 0 },
];

/** Repeatable number in [0, 1) for a mission attempt. */
const chance = (seed, salt) => ((Math.imul((seed + salt * 7919) ^ ((seed + salt) >>> 3), 2654435761) >>> 0) % 1000) / 1000;

/** The scripted failure on the first flight; afterwards it may come early, late or not at all. */
function surprise(kind, seed, first) {
  const roll = chance(seed, 3), when = first ? kind : roll < 0.38 ? "before" : roll < 0.76 ? "after" : "none";
  if (when === "none") return null;
  const engine = chance(seed, 5) < 0.5 ? 0 : 1;
  return { engine, atV1Plus: when === "before" ? -(8 + 22 * chance(seed, 7)) * KT : (1 + 2 * chance(seed, 7)) * KT };
}

/** Options for the simulation. The runway may stay hidden on the first two tries, never on the third. */
export function missionFlight(mission, seed, approach = 1, first = true) {
  const hide = mission.hidden && approach < 3 && chance(seed, approach) < 0.45;
  const out = { runway: mission.runway, mass: mission.mass, seed: seed + approach * 101, wind: { ...mission.wind }, weather: { ...mission.weather, ...(hide ? mission.hidden : {}) } };
  if (mission.surprise) out.failure = surprise(mission.surprise, seed, first);
  if (mission.shear && approach === 1) out.shear = { x: -2300 + 900 * chance(seed, 11), radius: 620, outflow: 11, downdraft: 4 };
  if (mission.engineOut !== undefined) out.engineOut = mission.engineOut;
  return out;
}

export function createMission(mission, seed, approach, first, assist = {}) {
  const options = { ...missionFlight(mission, seed, approach, first), assist };
  return mission.mode === "takeoff" ? createTakeoff(options) : createLanding(options);
}
