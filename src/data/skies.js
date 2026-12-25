import { FT } from "../sim/units.js";

// Free flight: the time of day sets the light, the weather sets cloud, rain and how far you can see. Any pair can be flown.
export const TIMES = { day: {}, dawn: { time: "dawn", visibility: 24000 }, dusk: { time: "dusk", visibility: 26000 }, night: { night: true, visibility: 18000 } };
export const WEATHERS = { clear: {}, rain: { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 0.8 }, storm: { cloudBase: 1000 * FT, visibility: 4500, wet: true, rain: 1, thunder: true }, low: { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.1 } };
export const freeWeather = (time, sky) => ({ ...TIMES[time], ...WEATHERS[sky] });
