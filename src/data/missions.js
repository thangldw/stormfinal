import { FT, KT } from "../sim/units.js";

// Order and content follow section 7 of the design; ids are stable because best scores are stored under them.
export const MISSIONS = [
  { id: "first", number: 1, title: "Chuyến đầu tiên", brief: "Haneda 34L, trời đẹp, lặng gió. Giữ dốc 3° và kéo mũi ở 30 ft.", runway: "HND34L", mass: 210000, wind: {}, weather: {} },
  { id: "crosswind", number: 4, title: "Gió ngang", brief: "Haneda 34L, gió ngang 12 kt từ bên trái. Mũi lệch vào gió, xoay thẳng lúc flare.", runway: "HND34L", mass: 215000, wind: { cross: -12 * KT, head: 6 * KT, gust: 1.5 * KT }, weather: {} },
  { id: "minimums", number: 7, title: "Minimum", brief: "Haneda 34L, mây rất thấp. Tới 200 ft mà chưa thấy đèn đường băng thì nhấn T bay lại.", runway: "HND34L", mass: 215000, wind: { cross: 4 * KT, head: 4 * KT, gust: 1 * KT }, weather: { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.15 }, hidden: { cloudBase: 110 * FT, visibility: 550 } },
  { id: "storm", number: 8, title: "Gió giật, đường ướt", brief: "Haneda 34L, mưa lớn, gió giật tới 25 kt. Giữ tốc độ, chạm đất dứt khoát.", runway: "HND34L", mass: 220000, wind: { cross: 12 * KT, head: 11 * KT, gust: 8 * KT }, weather: { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 1 } },
];

/** Options for createLanding. The runway may stay hidden on the first two tries, never on the third. */
export function missionFlight(mission, seed, approach = 1) {
  const roll = ((Math.imul(seed + approach * 7919, 2654435761) >>> 0) % 1000) / 1000;
  const hide = mission.hidden && approach < 3 && roll < 0.45;
  return { runway: mission.runway, mass: mission.mass, seed: seed + approach * 101, wind: { ...mission.wind }, weather: { ...mission.weather, ...(hide ? mission.hidden : {}) } };
}
