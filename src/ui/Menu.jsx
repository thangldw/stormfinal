import { useEffect, useState } from "react";
import { dailyFlight, dayId } from "../data/daily.js";
import { MISSIONS } from "../data/missions.js";
import { RANK_STARS, isOpen, rankOf, streakOn, totalStars } from "../rules/career.js";
import { ASSIST_FACTOR } from "../rules/judge.js";
import { LANGS } from "./lang/index.js";
import { Choice, Controls, Stars, number } from "./bits.jsx";

const entries = (o) => Object.entries(o);

function Rank({ best, L }) {
  const stars = totalStars(best), rank = rankOf(best), need = RANK_STARS[rank + 1];
  return <p className="rank"><strong>{L.ranks[rank]}</strong><meter min="0" max={need ?? 36} value={stars} aria-label={L.ui.starsOf(stars, 36)} /><span>{need ? L.ui.toNext(need - stars, L.ranks[rank + 1]) : L.ui.topRank}</span></p>;
}

function Daily({ progress, L, now }) {
  const day = dayId(now), d = dailyFlight(day), left = 86400000 - (now % 86400000), streak = streakOn(progress.daily, day);
  return <div className="brief"><p>{L.daily({ mode: L.modes[d.mode], runway: L.runways[d.runway], tonnes: d.mass / 1000, sky: L.skies[d.sky], cross: Math.abs(d.cross), gust: d.gust, oneEngine: d.engineOut !== null })}</p>
    <p className="note">{streak > 0 && <strong>{L.ui.streak(streak)}. </strong>}{L.ui.dailyNote(L.ui.hours(Math.floor(left / 3600000), Math.floor((left % 3600000) / 60000)))}</p></div>;
}

export default function Menu({ L, setLang, progress, options, set, start, openLogbook, bestTrack, watch }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, []);
  const { ui } = L, { best } = progress, today = progress.daily?.day === dayId(now) ? progress.daily : null;
  const row = (id, title, r) => <button key={id} aria-pressed={options.mission === id} onClick={() => set({ mission: id })}><span>{title}</span>{r && <Stars n={r.stars} L={L} />}{r?.score > 0 && <small>{r.score}</small>}</button>;
  return (
    <section className="sheet menu">
      <header><h1>Stormfinal</h1><select aria-label={ui.language} value={L.code} onChange={(e) => setLang(e.target.value)}>{entries(LANGS).map(([id, l]) => <option key={id} value={id}>{l.name}</option>)}</select></header>
      <p className="lead">{ui.tagline}</p>
      <Rank best={best} L={L} />
      <div className="missions" role="group" aria-label={ui.missions}>
        {MISSIONS.map((m) => { const title = L.missions[m.id][0], need = RANK_STARS[Math.floor((m.number - 1) / 3)];
          return isOpen(best, m) ? row(m.id, title, best[m.id] ?? { stars: 0 }) : <button key={m.id} disabled title={ui.locked(need)} aria-label={`${title}. ${ui.locked(need)}`}><span>{title}</span><em>{need} ★</em></button>; })}
        {row("daily", ui.dailyTitle, today ?? { stars: 0 })}{row(null, ui.free)}
      </div>
      {options.mission === "daily" ? <Daily progress={progress} L={L} now={now} /> : options.mission ? <p className="brief">{L.missions[options.mission][1]}</p> : <div className="free">
        <Choice label={ui.flight} options={entries(L.modes)} value={options.mode} onChange={(mode) => set({ mode })} />
        <Choice label={ui.runway} options={entries(L.runways)} value={options.runway} onChange={(runway) => set({ runway })} />
        <Choice label={ui.wind} options={entries(L.winds)} value={options.wind} onChange={(wind) => set({ wind })} />
        <Choice label={ui.weather} options={["clear", "rain", "low", "night"].map((k) => [k, L.skies[k]])} value={options.sky} onChange={(sky) => set({ sky })} />
      </div>}
      <Choice label={ui.helpLevel} options={entries(L.help).map(([k, [name]]) => [k, name])} value={options.help} onChange={(help) => set({ help })} />
      <p className="note">{L.help[options.help][1]} {ui.factor(number(L, ASSIST_FACTOR[options.help]))}</p>
      <label className="check"><input type="checkbox" checked={options.invert} onChange={(e) => set({ invert: e.target.checked })} />{ui.invert}</label>
      <button className="go" onClick={() => start()}>{ui.start}</button>
      <div className="row">{bestTrack && <button onClick={() => watch(bestTrack)}>{ui.watchBest}</button>}<button onClick={openLogbook}>{ui.logbook}</button></div>
      {!progress.saved && <p className="note">{ui.noSave}</p>}
      <details><summary>{ui.controls}</summary><Controls L={L} /></details>
      <p className="fine">{ui.fine}</p>
    </section>
  );
}
