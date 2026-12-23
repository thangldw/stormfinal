import en from "./en.js";
import ja from "./ja.js";
import vi from "./vi.js";

export const LANGS = { vi, en, ja };
/** Saved choice first, then the first browser language this game speaks, then English. */
export function chooseLang(saved, preferred = []) {
  if (Object.hasOwn(LANGS, saved ?? "")) return saved;
  return preferred.map((p) => String(p).slice(0, 2).toLowerCase()).find((p) => Object.hasOwn(LANGS, p)) ?? "en";
}
