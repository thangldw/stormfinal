import { FT } from "../sim/units.js";

// Free flight: four layers that can be combined in any way. Time of day sets the light; sky, precipitation and thunder add up here, wind is chosen apart.
export const TIMES = { day: {}, dawn: { visibility: 24000, time: "dawn" }, dusk: { visibility: 26000, time: "dusk" }, night: { visibility: 18000, night: true } };
export const SKIES = { clear: {}, clouds: { base: 2200, sight: 16000 }, low: { base: 330, sight: 2600, rain: 0.1 }, fog: { base: 240, sight: 1300 } };
/** `base`: the cloud comes down to this height, in feet, unless the sun is out. `sunny`: how far you see when it is. */
export const FALLS = { none: {}, rain: { rain: 0.8, base: 1100, sight: 5200, sunny: 12000 }, downpour: { rain: 1, base: 1000, sight: 4500, sunny: 8000 }, snow: { snow: 0.6, base: 1200, sight: 4500, sunny: 10000 }, blizzard: { snow: 1, base: 700, sight: 1800, sunny: 4000 } };
export const BOLTS = ["none", "thunder"];

/** Whole skies at one press; each names every layer, so nothing is left over from the last choice. */
export const PRESETS = {
  sunshower: { wind: "calm", time: "day", sky: "clear", fall: "rain", bolts: "none" },
  stormyNight: { wind: "storm", time: "night", sky: "clouds", fall: "downpour", bolts: "thunder" },
  whiteout: { wind: "storm", time: "day", sky: "clouds", fall: "blizzard", bolts: "none" }
};
const LAYERS = { wind: ["calm", "cross", "gust", "storm"], time: Object.keys(TIMES), sky: Object.keys(SKIES), fall: Object.keys(FALLS), bolts: BOLTS };
export const randomSky = (random = Math.random) => Object.fromEntries(Object.entries(LAYERS).map(([k, all]) => [k, all[Math.floor(random() * all.length)]]));
/** The preset these options add up to, or null. */
export const presetOf = (options) => Object.keys(PRESETS).find((id) => Object.entries(PRESETS[id]).every(([k, v]) => options[k] === v)) ?? null;

export function freeWeather(time = "day", sky = "clear", fall = "none", bolts = "none") {
  const thunder = bolts === "thunder", above = SKIES[sky], drops = FALLS[fall], sunny = sky === "clear" && !thunder, w = { ...TIMES[time] };
  const bases = [above.base, sunny ? null : drops.base, thunder && 3000].filter(Boolean), sights = [w.visibility, above.sight, sunny ? drops.sunny : drops.sight, thunder && 14000].filter(Boolean);
  if (bases.length) w.cloudBase = Math.min(...bases) * FT;
  if (sights.length) w.visibility = Math.min(...sights);
  const rain = drops.snow ? 0 : Math.max(above.rain ?? 0, drops.rain ?? 0); if (rain) w.rain = rain;
  if (drops.snow) w.snow = drops.snow; if (rain || drops.snow) w.wet = true; if (thunder) w.thunder = true;
  return w;
}
