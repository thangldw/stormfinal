import { AIM_X, RUNWAYS } from "../data/runways.js";
import { dice } from "./circuit.js";
import { managedSpeed } from "./performance.js";
import { DEG, FT, KT, clamp } from "./units.js";

// Other aircraft and what the tower asks because of them. Everything follows from the seed and the time, so a replay shows the same.
const GLIDE = Math.tan(3 * DEG), SPEED = 70, SLOW = 8, BRAKE = 2.2, STOPS_AT = AIM_X + 60 + (SPEED ** 2 - SLOW ** 2) / (2 * BRAKE);
/** Order: "around" when the runway stays blocked, "speed" to keep up until four miles out. */
export const FOUR_MILES = -7400;

/** Seconds until this landing crosses the threshold, near enough to space the traffic. */
function timeToRunway(s) {
  const p = [[s.x, s.y], ...(s.route ? [s.route.vector, s.route.base].filter(Boolean).map((q) => [q.x, q.y]) : []), [0, 0]]; let way = 0;
  for (let i = 1; i < p.length; i++) way += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return way / Math.max(s.tas - s.wind.head * 1.2 - 3, 40);
}

/** Adds the other aircraft to a flight, and for `busy` ones sometimes an order from the tower. */
export function addTraffic(s, seed, busy) {
  const r = dice(seed ^ 0x2f6e2b1), roll = r();
  if (s.mode === "takeoff") { s.traffic = { away: -50 - 25 * r(), waits: true }; return s; }
  const order = !busy || !s.route ? null : roll < 0.22 ? "around" : roll < 0.45 ? "speed" : null, due = timeToRunway(s);
  s.traffic = { lands: due - (order === "around" ? 78 : 125 + 25 * r()), stuck: order === "around", waits: true };
  if (order === "around") s.order = { type: order, below: (420 + 230 * r()) * FT, given: false };
  if (order === "speed") s.order = { type: order, speed: Math.floor((managedSpeed(s.mass, 2, s.headwind) / KT - 2) / 5) * 5 * KT, given: false, over: false, good: 0, time: 0 };
  return s;
}

/** Gives the order when its moment comes and watches whether it is followed. */
export function towerOrders(s, dt, events) {
  const o = s.order; if (!o || s.goAround || s.onGround || s.leg === "vector" || s.leg === "base") return;
  if (!o.given) {
    if (o.type === "around" ? s.h > o.below : s.x > FOUR_MILES - 1200 || Math.abs(s.y) > 900) return;
    o.given = true; o.at = s.t; events.push({ type: "order", order: o.type }); return;
  }
  if (o.type !== "speed" || o.over) return;
  if (s.t - o.at > 5) { o.time += dt; if (s.ias > o.speed - 7 * KT) o.good += dt; }
  if (s.x > FOUR_MILES) { o.over = true; events.push({ type: "order", order: "free" }); }
}
/** The tower has sent this approach around. */
export const sentAround = (s) => s.order?.type === "around" && s.order.given;
/** The tower wants the speed kept up now, so the last flaps have to wait. */
export const keepingSpeed = (s) => s.order?.type === "speed" && s.order.given && !s.order.over;
/** Share of the time the asked speed was kept, or null without such an order. */
export const speedKept = (s) => (s.order?.type === "speed" && s.order.time > 3 ? s.order.good / s.order.time : null);

/** Where the other aircraft are at time `t`: { x, y, h, heading, pitch }, at most three. */
export function trafficAt(plan, runway, t) {
  if (!plan) return [];
  const rw = RUNWAYS[runway], out = [], edge = rw.width / 2 + 75;
  if (plan.waits) out.push({ x: 25, y: edge, h: 0, heading: -90 * DEG, pitch: 0 });
  if (plan.lands !== undefined) {
    const u = t - plan.lands - (AIM_X + 60) / SPEED;
    if (u < 0) { const x = AIM_X + 60 + SPEED * u, h = Math.min((AIM_X + 60 - x) * GLIDE, 1500 * FT); if (x > -20000) out.push({ x, y: 0, h, heading: 0, pitch: h < 1500 * FT ? 0.03 : 0.05 }); } else {
      const slowing = (SPEED - SLOW) / BRAKE, k = Math.min(u, slowing); let x = AIM_X + 60 + SPEED * k - (BRAKE * k * k) / 2, y = 0, heading = 0;
      if (!plan.stuck && u > slowing) { const along = SLOW * (u - slowing), straight = 160, off = Math.min(along - straight, edge / Math.SQRT1_2); x += Math.min(along, straight); if (off > 0) { x += off * Math.SQRT1_2; y = off * Math.SQRT1_2; heading = clamp(off / 40, 0, 1) * 45 * DEG; } }
      out.push({ x, y, h: 0, heading, pitch: 0 });
    }
  }
  if (plan.away !== undefined) {
    const u = t - plan.away, rolls = 40, x = u < rolls ? 60 + u * u : 60 + rolls * rolls + 80 * (u - rolls), up = Math.max(u - rolls, 0); if (x < 16000) out.push({ x, y: 0, h: 11 * Math.max(up - 3, 0) + (up < 3 ? 1.8 * up * up : 16), heading: 0, pitch: up ? 0.2 : 0 });
  }
  return out;
}
export { STOPS_AT };
