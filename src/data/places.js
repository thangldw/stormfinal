/** Latitude and longitude of the airports. */
export const PLACES = { HND: [35.553, 139.781], HAN: [21.221, 105.807], DAD: [16.044, 108.199] };
/** Great-circle distance in kilometres. */
export function distance(a, b) {
  const [p, l, q, m] = [...PLACES[a], ...PLACES[b]].map((v) => (v * Math.PI) / 180), h = Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin((m - l) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
