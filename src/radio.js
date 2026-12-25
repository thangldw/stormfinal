import { RUNWAYS } from "./data/runways.js";
import { FT, KT, DEG } from "./sim/units.js";
import { courseOf, inPattern, joining, sideOf, toTurn } from "./sim/circuit.js";
import { compass, wantedHeading } from "./sim/guidance.js";
import { runwayInSight } from "./sim/weather.js";
import { stability } from "./sim/stability.js";

// What the tower and the other pilot say. Works out the lines only; audio.js speaks them and the screen shows them.
export const CALLSIGN = "Stormfinal one two";
const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "niner"], SIDES = { L: "left", R: "right", C: "center" };
const digits = (n, width = 1) => String(n).padStart(width, "0").split("").map((d) => DIGITS[d]).join(" ");

/** Reported wind: where it comes from, and its strength in knots. */
export function windReport(s) {
  const { cross, head, gust } = s.wind, speed = Math.round(Math.hypot(cross, head) / KT), from = (((Math.round((RUNWAYS[s.runway].headingMag + Math.atan2(cross, head) / DEG) / 10) * 10 - 1 + 360) % 360) + 1);
  return speed < 2 ? { text: "wind calm", say: "wind calm" } : { text: `wind ${String(from).padStart(3, "0")}° at ${speed}${gust > 2 * KT ? `, gusting ${Math.round(speed + gust / KT)}` : ""}`, say: `wind ${digits(from, 3)} at ${speed}${gust > 2 * KT ? `, gusting ${Math.round(speed + gust / KT)}` : ""}` };
}

export function createRadio() {
  const done = new Set(); let was = null;
  return {
    /** Lines that start at this moment, as { who: "tower" | "copilot", text, say }. */
    observe(s, events = []) {
      const out = [], rw = RUNWAYS[s.runway], once = (key, who, text, say = text) => { if (!done.has(key)) { done.add(key); out.push({ who, text, say }); } };
      const strip = `runway ${digits(rw.number, 2)} ${SIDES[rw.side] ?? ""}`.trim(), short = `runway ${rw.number}${rw.side}`, w = windReport(s), feet = s.h / FT;
      const cleared = (what) => { once(`clear${what}`, "tower", `Stormfinal 12, ${rw.name} Tower, ${w.text}, ${short}, cleared ${what}`, `${CALLSIGN}, tower, ${w.say}, ${strip}, cleared ${what}`); };
      if (s.mode === "landing" && !s.goAround) {
        const round = inPattern(s), way = sideOf(s) > 0 ? "right" : "left";
        if (s.arrival && (round || joining(s))) {
          const to = compass(s, wantedHeading(s)), turn = sideOf(s) > 0 ? "right" : "left", aid = s.ilsOut ? "visual approach" : "ILS approach";
          const first = s.route.vector ? "vector" : "base", change = first === "vector" && s.leg === "base" && (courseOf(s) > courseOf(s, "vector") ? "right" : "left");
          if (change) once("again", "tower", `Stormfinal 12, turn ${change} heading ${String(to).padStart(3, "0")}, intercept final ${short}`, `${CALLSIGN}, turn ${change}, heading ${digits(to, 3)}, intercept final, ${strip}`);
          if (s.leg === first && s.t > 1) once("vector", "tower", `Stormfinal 12, continue heading ${String(to).padStart(3, "0")}, 1,500 feet, expect ${aid} ${short}`, `${CALLSIGN}, continue heading ${digits(to, 3)}, one thousand five hundred feet, expect ${aid}, ${strip}`);
          if (!round) once("intercept", "tower", `Stormfinal 12, turn ${turn} heading ${String(to).padStart(3, "0")}, join final ${short}`, `${CALLSIGN}, turn ${turn}, heading ${digits(to, 3)}, join final, ${strip}`);
        } else if (round) {
          if (s.leg === "crosswind") once("join", "tower", `Stormfinal 12, make ${way} traffic ${short}, maintain 1,500 feet`, `${CALLSIGN}, make ${way} traffic, ${strip}, maintain one thousand five hundred feet`);
          if (s.leg === "downwind" && s.x < 2000 && Math.abs(toTurn(s)) < 0.2) once("downwind", "copilot", `${way === "right" ? "Right" : "Left"} downwind ${short}, Stormfinal 12`, `${way} downwind, ${strip}, ${CALLSIGN}`);
          if (s.leg === "base") cleared("to land");
        } else if (s.leg ? s.leg === "final" : s.t > 2) cleared("to land");
        if (!round && s.t > 9 && done.has("clearto land")) once("readland", "copilot", `Cleared to land ${short}, Stormfinal 12`, `cleared to land, ${strip}, ${CALLSIGN}`);
        if (was && !s.onGround) {
          if (s.gearDown && !was.gearDown) once("geardown", "copilot", "Gear down"); if (s.gear > 0.99 && was.gear <= 0.99) once("green", "copilot", "Three greens");
          if (s.flaps > was.flaps) once(`flaps${s.flaps}`, "copilot", s.flaps === 4 ? "Flaps full" : `Flaps ${s.flaps}`);
          if (s.gear > 0.99 && s.flaps === 4 && s.spoilerArmed && feet > 550) once("list", "copilot", "Landing checklist complete");
          if (!round && feet < 900 && feet > 230 && runwayInSight(s)) once("sight", "copilot", "Runway in sight");
          if (was.h / FT > 520 && feet <= 520) { const bad = Object.values(stability(s)).filter((v) => !v).length; once("gate", "copilot", bad ? "Not stable" : "Stable"); }
        }
        if (s.traffic?.lands !== undefined && s.t > 11 && s.t < s.traffic.lands && !joining(s)) once("ahead", "tower", "Stormfinal 12, number two, traffic ahead on final", `${CALLSIGN}, number two, traffic ahead on final`);
        if (s.onGround && s.gs < 32 && s.gs > 8) once("off", "tower", "Stormfinal 12, welcome. Vacate right, contact Ground one two one decimal seven", `${CALLSIGN}, welcome. Vacate right, contact ground, one two one decimal seven`);
      }
      if (s.mode === "takeoff") {
        if (s.t > 0.8) cleared("for takeoff"); if (s.gs > 8) once("set", "copilot", "Thrust set");
        const failed = s.engines.some((e) => e.failed); if (!s.onGround && s.vz > 2 && feet > 60) once("up", "copilot", failed ? "Positive climb, engine out" : "Positive climb");
        if (!s.gearDown && was?.gearDown) once("gear", "copilot", "Gear up"); if (!failed && s.turning) { const to = compass(s, wantedHeading(s)), way = s.turnTo > 0 ? "right" : "left"; once("turn", "tower", `Stormfinal 12, turn ${way} heading ${String(to).padStart(3, "0")}`, `${CALLSIGN}, turn ${way}, heading ${digits(to, 3)}`); }
        if (!s.leg && !s.onGround && feet > (failed ? 700 : 1250)) once("away", "tower", failed ? "Stormfinal 12, we see you. Emergency services standing by" : "Stormfinal 12, contact Departure. Good flight", failed ? `${CALLSIGN}, emergency services standing by` : `${CALLSIGN}, contact departure. Good flight`);
        if (s.onGround && was && s.gs < 25 && was.gs >= 25) once("stop", "tower", "Stormfinal 12, roger, hold position. Assistance on the way", `${CALLSIGN}, roger, hold position. Assistance is on the way`);
      }
      for (const e of events) if (e.type === "order") {
        const kt = s.order.speed ? Math.round(s.order.speed / KT) : 0;
        if (e.order === "around") once("sent", "tower", `Stormfinal 12, go around, I say again, go around. Aircraft on ${short}`, `${CALLSIGN}, go around, I say again, go around. Aircraft on the runway`);
        if (e.order === "speed") once("keep", "tower", `Stormfinal 12, maintain ${kt} knots or more until 4 miles, traffic behind you`, `${CALLSIGN}, maintain ${digits(kt)} knots or more until four miles, traffic behind you`);
        if (e.order === "free") once("free", "tower", "Stormfinal 12, speed is yours, thank you", `${CALLSIGN}, speed is yours, thank you`);
      }
      if (events.some((e) => e.type === "go-around")) { once("around", "copilot", "Going around, flaps"); once("missed", "tower", "Stormfinal 12, fly runway heading, climb 3,000 feet", `${CALLSIGN}, fly runway heading, climb three thousand feet`); }
      was = { gearDown: s.gearDown, gear: s.gear, flaps: s.flaps, h: s.h, gs: s.gs }; return out;
    },
  };
}
