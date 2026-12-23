import { useEffect, useRef, useState } from "react";
import { dailyFlight, dayId } from "../data/daily.js";
import { MISSIONS } from "../data/missions.js";
import { RANK_STARS, isOpen, rankOf, streakOn, totalStars } from "../rules/career.js";
import { ASSIST_FACTOR } from "../rules/judge.js";
import { LANGS } from "./lang/index.js";
import { Choice, Controls, Stars, number } from "./bits.jsx";

// Credits these data sets ask for. Full list and links in NOTICE.
const SOURCES = ["Contains modified Copernicus Sentinel data 2024, 2025", "Aerial photos of Haneda: 国土地理院 (GSI Japan), 全国最新写真（シームレス）, edited", "© OpenStreetMap contributors, ODbL", "Buildings: Overture Maps Foundation, with OpenStreetMap, Microsoft and Google data, ODbL", "Heights: Terrain Tiles (SRTM, GMTED2010 courtesy of USGS; ETOPO1 courtesy of NOAA)", "Runways: OurAirports"];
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
  const [now, setNow] = useState(() => Date.now()), list = useRef(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, []);
  useEffect(() => { list.current.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" }); }, []);
  const { ui } = L, { best } = progress, id = options.mission, today = progress.daily?.day === dayId(now) ? progress.daily : null;
  const row = (key, title, r) => <button key={key} aria-pressed={id === key} onClick={() => set({ mission: key })}><span>{title}</span>{r && <Stars n={r.stars} L={L} />}</button>;
  const mine = id === "daily" ? today : best[id];
  return (
    <section className="hub">
      <header>
        <h1>Stormfinal</h1><Rank best={best} L={L} />
        <button onClick={openLogbook}>{ui.logbook}</button>
        <select aria-label={ui.language} value={L.code} onChange={(e) => setLang(e.target.value)}>{entries(LANGS).map(([key, l]) => <option key={key} value={key}>{l.name}</option>)}</select>
      </header>
      <nav className="missions" ref={list} aria-label={ui.missions}>
        {row("daily", ui.dailyTitle, today ?? { stars: 0 })}{row(null, ui.free)}
        {[0, 1, 2, 3].map((g) => { const group = MISSIONS.slice(g * 3, g * 3 + 3), locked = group.some((m) => !isOpen(best, m)); return (
          <div key={g} role="group" aria-labelledby={`group-${g}`}>
            <h2 id={`group-${g}`}>{L.ranks[g]}{locked && <small>{ui.locked(RANK_STARS[g])}</small>}</h2>
            {group.map((m) => (isOpen(best, m) ? row(m.id, L.missions[m.id][0], best[m.id] ?? { stars: 0 }) : <button key={m.id} disabled><span>{L.missions[m.id][0]}</span></button>))}
          </div>); })}
      </nav>
      <div className="card">
        <div className="scroll">
          <h2>{id === "daily" ? ui.dailyTitle : id ? L.missions[id][0] : ui.free}</h2>
          {mine && <p className="mine"><Stars n={mine.stars} L={L} /><b>{mine.score}</b>{bestTrack && <button onClick={() => watch(bestTrack)}>{ui.watchBest}</button>}</p>}
          {id === "daily" ? <Daily progress={progress} L={L} now={now} /> : id ? <p className="brief">{L.missions[id][1]}</p> : <div className="free">
            <Choice label={ui.flight} options={entries(L.modes)} value={options.mode} onChange={(mode) => set({ mode })} />
            <Choice label={ui.runway} options={entries(L.runways)} value={options.runway} onChange={(runway) => set({ runway })} />
            <Choice label={ui.wind} options={entries(L.winds)} value={options.wind} onChange={(wind) => set({ wind })} />
            <Choice label={ui.weather} options={["clear", "rain", "low", "night"].map((k) => [k, L.skies[k]])} value={options.sky} onChange={(sky) => set({ sky })} />
          </div>}
          <Choice label={ui.helpLevel} options={entries(L.help).map(([k, [name]]) => [k, name])} value={options.help} onChange={(help) => set({ help })} />
          <p className="note">{L.help[options.help][1]} {ui.factor(number(L, ASSIST_FACTOR[options.help]))}</p>
          <details><summary>{ui.controls}</summary><label className="check"><input type="checkbox" checked={options.invert} onChange={(e) => set({ invert: e.target.checked })} />{ui.invert}</label><Controls L={L} /></details>
          {!progress.saved && <p className="note">{ui.noSave}</p>}
          <p className="fine">{ui.fine}</p>
          <details className="fine"><summary>{ui.sources}</summary><p>{ui.sourcesNote}</p><ul>{SOURCES.map((t) => <li key={t} lang="en">{t}</li>)}</ul></details>
        </div>
        <button className="go" onClick={() => start()}>{ui.start}</button>
      </div>
    </section>
  );
}
