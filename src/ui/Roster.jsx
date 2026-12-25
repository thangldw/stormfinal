import { dailyFlight, dayId } from "../data/daily.js";
import { startRung } from "../data/ladder.js";
import { MISSIONS } from "../data/missions.js";
import { RUNWAYS } from "../data/runways.js";
import { CIRCUITS, DESTINATION, RANK_STARS, TRIPS, WEATHER, isOpen, streakOn, totalStars } from "../rules/career.js";
import { Stars } from "./bits.jsx";

const GROUPS = [0, 1, TRIPS, WEATHER, CIRCUITS, DESTINATION, 2, 3, 4, 5], picture = (id) => `${import.meta.env.BASE_URL}missions/${id}.webp`;
const light = (w) => (w.night ? "night" : w.time ?? (w.rain ? "rain" : "day"));

/** The mission picture closest to today's flight: the same airport, and the same light if there is one. */
function likeDaily(day) {
  const d = dailyFlight(day), here = MISSIONS.filter((m) => m.runway === d.runway), sky = { nightRain: "night", snowNight: "night", storm: "rain", snow: "day", sunshower: "day" }[d.sky] ?? d.sky;
  return (here.find((m) => m.mode === d.mode && light(m.weather) === sky) ?? here.find((m) => light(m.weather) === sky) ?? here.find((m) => m.mode === d.mode) ?? here[0]).id;
}

const Lock = () => <svg className="lock" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="2.5" y="7" width="11" height="7.5" rx="1.8" fill="currentColor" /></svg>;

/** The left side of the menu: flights as pictures, and what the next group still needs. */
export default function Roster({ L, best, id, set, dare, today, now, progress, listRef }) {
  const { ui } = L, day = dayId(now), left = 86400000 - (now % 86400000), streak = streakOn(progress.daily, day), have = totalStars(best);
  const flight = (key, title, about, shot, { stars = null, kind = "" } = {}) => (
    <button key={key} className={`flight ${kind}`} data-mission={key ?? "free"} aria-pressed={id === key} onClick={() => set({ mission: key })}>
      <img src={picture(shot)} alt="" width="480" height="160" decoding="async" draggable="false" />
      <span className="name">{title}</span><span className="about">{about}</span>{stars !== null && <Stars n={stars} L={L} />}
    </button>);
  return (
    <nav className="missions" ref={listRef} aria-label={ui.missions}>
      <div className="special">
        {dare && flight("challenge", ui.challenge, "", "crosswind", { kind: "wide" })}
        {flight("daily", ui.dailyTitle, streak > 0 ? ui.streak(streak) : ui.timeLeft(ui.hours(Math.floor(left / 3600000), Math.floor((left % 3600000) / 60000))), likeDaily(day), { stars: today?.stars ?? 0, kind: "wide" })}
        {flight("ladder", ui.ladder, ui.ladderRung(startRung(progress.ladder ?? 0)), "typhoon", { kind: "half" })}
        {flight(null, ui.free, ui.freeAbout, "visual", { kind: "half" })}
      </div>
      {GROUPS.map((g) => {
        const group = MISSIONS.slice(g * 3, g * 3 + 3), need = g >= DESTINATION ? 4 : RANK_STARS[g], open = group.some((m) => isOpen(best, m)), won = group.reduce((n, m) => n + (best[m.id]?.stars ?? 0), 0);
        return (
          <section key={g} aria-labelledby={`group-${g}`} className={open ? "group" : "group locked"}>
            <h2 id={`group-${g}`}>{!open && <Lock />}{g === TRIPS ? ui.trips : g === WEATHER ? ui.weatherGroup : g === CIRCUITS ? ui.circuits : g === DESTINATION ? ui.destination : L.ranks[g]}<small>{open ? `${won}/9` : `${Math.min(have, need)}/${need}`} <i aria-hidden="true">★</i></small></h2>
            {open ? group.map((m) => (isOpen(best, m)
              ? flight(m.id, L.missions[m.id][0], m.mode === "trip" ? `${L.places[RUNWAYS[m.runway].airport]} → ${L.places[RUNWAYS[m.arrival.runway].airport]}` : `${L.modes[m.mode]}, ${L.runways[m.runway]}`, m.id, { stars: best[m.id]?.stars ?? 0 })
              : <div key={m.id} className="flight shut"><img src={picture(m.id)} alt="" /><span className="name">{L.missions[m.id][0]}</span><span className="about">{ui.locked(need)}</span></div>))
              : <><svg className="bar-to" width="100%" height="6" aria-hidden="true"><rect width={`${(100 * Math.min(have, need)) / need}%`} height="6" /></svg>
                <ul>{group.map((m) => <li key={m.id}><img src={picture(m.id)} alt="" loading="lazy" /><span>{L.missions[m.id][0]}</span></li>)}</ul><p>{ui.locked(need)}</p></>}
          </section>);
      })}
    </nav>);
}
