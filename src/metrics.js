// Anonymous counts: how many visits, which flights start and how they end, and clicks on the support links.
// They go to the Umami project of the author's site. No cookies, no ids, no third-party script; nothing is sent
// when the player switched it off, the browser asks not to be tracked, or the game runs anywhere but its own page.
const SITE = "thangldw.github.io", ENDPOINT = "https://gateway.umami.is/api/send", WEBSITE = "5edb5825-85d4-4685-8b8c-2b8c32361d6c", PAGE = "/stormfinal/";
const FIELDS = ["mission", "help", "device", "flown", "mode", "how", "reason", "stars", "phase", "seconds", "source", "channel"];

/** Keeps only the known short fields, so nothing else can leave the page by accident. */
export const cleaned = (data = {}) => Object.fromEntries([["project", "stormfinal"], ...FIELDS.filter((k) => /^[\w+-]{1,24}$/.test(String(data[k] ?? ""))).map((k) => [k, String(data[k])])]);

/** Where in the flight somebody stopped. */
export function phaseOf(s) {
  if (s.mode === "takeoff") return s.onGround ? "roll" : "climb";
  if (s.onGround) return "rollout"; if (s.leg && s.leg !== "final") return s.leg;
  const ft = s.h / 0.3048; return ft > 1000 ? "above-1000" : ft > 200 ? "above-200" : "below-200";
}
export const experience = (flights) => (flights < 1 ? "0" : flights < 5 ? "1-4" : flights < 20 ? "5-19" : "20+");

export function createMetrics({ location, navigator, screen, document, send }) {
  let on = true, flight = null;
  const allowed = () => on && location.hostname === SITE && navigator.onLine !== false && !navigator.webdriver && navigator.doNotTrack !== "1" && !navigator.globalPrivacyControl;
  const origin = () => { try { return new URL(document.referrer).origin; } catch { return ""; } };
  // The address goes without its query and hash: a challenge link holds a whole flight.
  const post = (extra) => {
    if (!allowed()) return;
    try { Promise.resolve(send(ENDPOINT, { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "event", payload: { website: WEBSITE, hostname: SITE, url: PAGE, title: "Stormfinal", language: navigator.language, screen: `${screen.width}x${screen.height}`, ...extra } }) })).catch(() => {}); } catch { /* counting must never disturb a flight */ }
  };
  const track = (name, data) => post({ name, data: cleaned(data) });
  return {
    allow(yes) { on = yes; },
    visit() { post({ referrer: origin() }); },
    track,
    begin(about) { flight = about; track("flight_start", about); },
    /** Closes the flight in progress, if any: finished, failed, or left before the end. */
    end(how, more) { if (!flight) return; const about = flight; flight = null; track("flight_end", { ...about, how, ...more }); },
    flying: () => flight !== null,
  };
}
export const metrics = typeof window === "undefined" ? null : createMetrics({ location: window.location, navigator: window.navigator, screen: window.screen, document: window.document, send: (...a) => window.fetch(...a) });
