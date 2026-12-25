// The daily leaderboard. Nothing is sent until the player presses the button; the id is a random number kept in this browser.
// An empty address hides the leaderboard. A new address also has to go into the content policy of the page.
const HOME = "thangldw.github.io", LIVE = "https://stormfinal-board.bizroll-game.workers.dev"; // copies on other addresses have none; for a trial, build with VITE_BOARD
export const BOARD = import.meta.env?.VITE_BOARD ?? (globalThis.location?.hostname === HOME ? LIVE : "");
const KEY = "stormfinal-board";

export function createBoard({ base, store, send, random }) {
  const read = () => { try { const v = JSON.parse(store.getItem(KEY)); return /^[0-9a-f]{32}$/.test(v?.id ?? "") ? { id: v.id, name: typeof v.name === "string" ? v.name.slice(0, 16) : "" } : null; } catch { return null; } };
  const write = (v) => { try { store.setItem(KEY, JSON.stringify(v)); } catch { /* storage is blocked: the name is asked again */ } };
  const call = async (path, body) => { const r = await send(`${base}${path}`, { credentials: "omit", referrerPolicy: "no-referrer", ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }); if (!r.ok) throw Object.assign(new Error("board"), { status: r.status }); return r.json(); };
  return {
    on: Boolean(base), name: () => read()?.name ?? "", known: () => read() !== null,
    day: (day) => call(`/v1/day?day=${day}`),
    async submit(day, help, judged, name) {
      const id = read()?.id ?? [...random(new Uint8Array(16))].map((v) => v.toString(16).padStart(2, "0")).join(""), { parts, fine = 0, touchdown: t, speedError } = judged;
      const out = await call("/v1/score", { id, name, day, help, parts, fine, ...(t && { touchdown: { fpm: t.fpm, x: t.x, y: t.y }, speedError }) }); write({ id, name }); return out;
    },
    /** Takes every score of this browser off the server. */
    async forget() { const me = read(); if (me) await call("/v1/forget", { id: me.id }); try { store.setItem(KEY, "null"); } catch { /* nothing was kept */ } },
  };
}
export const board = typeof window === "undefined" ? null : createBoard({ base: BOARD, store: { getItem: (k) => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) }, send: (...a) => window.fetch(...a), random: (a) => window.crypto.getRandomValues(a) });
