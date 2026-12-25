import { useEffect, useRef, useState } from "react";
import { dailyFlight, dayId } from "../data/daily.js";
import { ladderFlight, pointsNeeded, startRung } from "../data/ladder.js";
import { MISSIONS, helpFor } from "../data/missions.js";
import { PRESETS, SKIES, presetOf, randomSky } from "../data/skies.js";
import { RANK_STARS, rankOf, streakOn, totalStars } from "../rules/career.js";
import { ASSIST_FACTOR } from "../rules/judge.js";
import { LANGS } from "./lang/index.js";
import { CHOICES } from "../render/quality.js";
import Roster from "./Roster.jsx";
import { SupportButton } from "./Support.jsx";
import { Choice, Controls, Stars, number } from "./bits.jsx";

// Credits these data sets ask for. Full list and links in NOTICE.
const SOURCES = ["Contains modified Copernicus Sentinel data 2024, 2025, 2026", "Aerial photos of Haneda: 国土地理院 (GSI Japan), 全国最新写真（シームレス）, edited", "© OpenStreetMap contributors, ODbL", "Buildings: Overture Maps Foundation, with OpenStreetMap, Microsoft and Google data, ODbL", "Heights: Terrain Tiles (SRTM, GMTED2010 courtesy of USGS; ETOPO1 courtesy of NOAA)", "Runways: OurAirports"];
const HOME = "https://thangldw.github.io/";
/** The same line that closes every page of the author's site; it stays in English there too. */
const Signature = ({ place }) => <p className={`signature ${place}`} lang="en"><span>Crafted with care, stay steadfast, stay free</span><span>© {new Date().getFullYear()} <a href={HOME}>Thang Luu</a></span></p>;
const entries = (o) => Object.entries(o), HELP = ["student", "officer", "captain"], ALL_STARS = MISSIONS.length * 3;

/** One line about the wind and sky of a rung of the storm ladder. */
export function conditionsOf({ cross, gust, weather: w, engineOut }, L) {
  const sky = [w.night ? "night" : w.time && w.time !== "day" ? w.time : null, w.rain ? "rain" : w.cloudBase && w.cloudBase < 150 ? "low" : null].filter(Boolean);
  return L.ui.conditions({ cross: Math.abs(cross), gust, sky: (sky.length ? sky : ["clear"]).map((k) => L.skies[k]).join(", "), oneEngine: engineOut !== null });
}

function Rank({ best, L }) {
  const stars = totalStars(best), rank = rankOf(best), need = RANK_STARS[rank + 1];
  return <p className="rank"><strong>{L.ranks[rank]}</strong><meter min="0" max={need ?? ALL_STARS} value={stars} aria-label={L.ui.starsOf(stars, ALL_STARS)} /><span>{need ? L.ui.toNext(need - stars, L.ranks[rank + 1]) : L.ui.topRank}</span></p>;
}

function Daily({ progress, L, now }) {
  const day = dayId(now), d = dailyFlight(day), left = 86400000 - (now % 86400000), streak = streakOn(progress.daily, day);
  return <div className="brief"><p>{L.daily({ mode: L.modes[d.mode], runway: L.runways[d.runway], tonnes: d.mass / 1000, sky: L.skies[d.sky], cross: Math.abs(d.cross), gust: d.gust, oneEngine: d.engineOut !== null })}</p>
    <p className="note">{streak > 0 && <strong>{L.ui.streak(streak)}. </strong>}{L.ui.dailyNote(L.ui.hours(Math.floor(left / 3600000), Math.floor((left % 3600000) / 60000)))}</p></div>;
}

export default function Menu({ L, setLang, progress, options, set, start, openLogbook, bestTrack, watch, dare }) {
  const [now, setNow] = useState(() => Date.now()), list = useRef(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, []);
  useEffect(() => { list.current.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" }); }, []);
  const { ui } = L, { best } = progress, id = options.mission, today = progress.daily?.day === dayId(now) ? progress.daily : null;
  const mine = id === "daily" ? today : best[id], rung = startRung(progress.ladder ?? 0), flown = id === "challenge" ? dare?.mission ?? null : id, help = helpFor(flown, options.help), broken = id === "challenge" && dare === "bad";
  const title = { daily: ui.dailyTitle, ladder: ui.ladder, challenge: ui.challenge }[id] ?? (id ? L.missions[id][0] : ui.free);
  return (
    <section className="hub">
      <header>
        <div className="brand"><h1>Stormfinal</h1><a href={HOME} aria-label={ui.home}><span aria-hidden="true">←</span> thangldw.github.io</a></div><Rank best={best} L={L} />
        <SupportButton L={L} /><button onClick={openLogbook}>{ui.logbook}</button>
        <select aria-label={ui.language} value={L.code} onChange={(e) => setLang(e.target.value)}>{entries(LANGS).map(([key, l]) => <option key={key} value={key}>{l.name}</option>)}</select>
      </header>
      <Roster {...{ L, best, id, set, dare, today, now, progress }} listRef={list} />
      <div className="card">
        <div className="scroll">
          <h2>{title}</h2>
          {mine && <p className="mine"><Stars n={mine.stars} L={L} /><b>{mine.score}</b>{bestTrack && <button onClick={() => watch(bestTrack)}>{ui.watchBest}</button>}</p>}
          {id === "daily" ? <Daily progress={progress} L={L} now={now} />
            : id === "ladder" ? <div className="brief"><p>{ui.ladderBrief}</p><p><strong>{ui.ladderNeed(rung, pointsNeeded(rung))}</strong> {conditionsOf(ladderFlight(rung), L)}</p>{progress.ladder > 0 && <p className="mine">{ui.ladderBest(progress.ladder)}{bestTrack && <button onClick={() => watch(bestTrack)}>{ui.watchBest}</button>}</p>}</div>
            : id === "challenge" ? (broken ? <p className="brief">{ui.challengeBad}</p> : <div className="brief"><p>{ui.challengeBrief(dare.score, dare.fpm)}</p><p className="note">{dare.mission === "daily" ? ui.dailyTitle : dare.mission === "ladder" ? `${ui.ladder}, ${ui.ladderRung(dare.level)}` : dare.mission ? L.missions[dare.mission][0] : [L.modes[dare.options.mode], L.runways[dare.options.runway], L.winds[dare.options.wind], L.skies[dare.options.time === "day" ? "clear" : dare.options.time], dare.options.sky !== "clear" && L.skies[dare.options.sky], dare.options.fall !== "none" && L.falls[dare.options.fall], dare.options.bolts !== "none" && L.bolts[dare.options.bolts]].filter(Boolean).join(", ")}</p></div>)
            : id ? <p className="brief">{L.missions[id][1]}</p> : <div className="free">
            <Choice label={ui.flight} options={entries(L.modes)} value={options.mode} onChange={(mode) => set({ mode })} />
            <Choice label={ui.runway} options={entries(L.runways)} value={options.runway} onChange={(runway) => set({ runway })} />
            <Choice label={ui.quick} options={entries(L.presets)} value={presetOf(options)} onChange={(id) => set(PRESETS[id] ?? randomSky())} />
            <Choice label={ui.wind} options={entries(L.winds)} value={options.wind} onChange={(wind) => set({ wind })} />
            <Choice label={ui.timeOfDay} options={entries(L.times)} value={options.time} onChange={(time) => set({ time })} />
            <Choice label={ui.weather} options={Object.keys(SKIES).map((k) => [k, L.skies[k]])} value={options.sky} onChange={(sky) => set({ sky })} />
            <Choice label={ui.fall} options={entries(L.falls)} value={options.fall} onChange={(fall) => set({ fall })} />
            <Choice label={ui.bolts} options={entries(L.bolts)} value={options.bolts} onChange={(bolts) => set({ bolts })} />
          </div>}
          <Choice label={ui.helpLevel} options={entries(L.help).map(([k, [name]]) => [k, name, helpFor(flown, k) !== k])} value={help} onChange={(help) => set({ help })} />
          <p className="note">{L.help[help][1]} {ui.factor(number(L, ASSIST_FACTOR[help]))}{helpFor(flown, HELP[0]) !== HELP[0] && ` ${ui.helpCapped}`}</p>
          {bestTrack && id !== "ladder" && <label className="check"><input type="checkbox" checked={options.ghost} onChange={(e) => set({ ghost: e.target.checked })} /><span>{ui.ghost}<small>{ui.ghostNote}</small></span></label>}
          <details><summary>{ui.controls}</summary><label className="check"><input type="checkbox" checked={options.invert} onChange={(e) => set({ invert: e.target.checked })} />{ui.invert}</label><label className="check"><input type="checkbox" checked={options.voices} onChange={(e) => set({ voices: e.target.checked })} />{ui.voices}</label><label className="check"><input type="checkbox" checked={options.counts} onChange={(e) => set({ counts: e.target.checked })} /><span>{ui.counts}<small>{ui.countsNote}</small></span></label><Choice label={ui.graphics} options={CHOICES.map((k) => [k, ui.graphicsLevels[k]])} value={options.graphics} onChange={(graphics) => set({ graphics })} /><p className="note">{ui.graphicsNote}</p><Controls L={L} /></details>
          {!progress.saved && <p className="note">{ui.noSave}</p>}
          <p className="fine">{ui.fine}</p>
          <details className="fine"><summary>{ui.sources}</summary><p>{ui.sourcesNote}</p><ul>{SOURCES.map((t) => <li key={t} lang="en">{t}</li>)}</ul></details>
          <Signature place="inside-card" />
        </div>
        <button className="go" disabled={broken} onClick={() => start()}>{ui.start}</button>
      </div>
      <Signature place="on-view" />
    </section>
  );
}
