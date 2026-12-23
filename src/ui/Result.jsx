import { ASSIST_FACTOR } from "../rules/judge.js";
import { Stars, number } from "./bits.jsx";
import { landingSummary, takeoffSummary } from "./result.js";

export default function Result({ L, result, help, again, next, watch, toMenu }) {
  const { ui } = L, r = (result.mode === "takeoff" ? takeoffSummary : landingSummary)(result.judged, L);
  return (
    <section className={`sheet result ${r.ok ? "ok" : "bad"}`}>
      <div className="total"><strong>{r.score}</strong><Stars n={r.stars} L={L} />{result.record && <em>{ui.record}</em>}</div>
      <h2>{r.title}</h2><p className="lead">{r.tip}</p>
      {(result.rankUp !== null || result.opened.length > 0) && <p className="news">{result.rankUp !== null && <strong>{ui.rankUp(L.ranks[result.rankUp])}</strong>}{result.opened.length > 0 && <span>{ui.opened(result.opened.length)}</span>}</p>}
      {result.streak > 0 && <p className="news"><strong>{ui.streak(result.streak)}</strong></p>}
      {r.bars.length > 0 && <ul className="bars">{r.bars.map((b) => <li key={b.key}><span>{b.name}</span><span>{b.detail}</span><meter min="0" max={b.max} low={b.max * 0.5} high={b.max * 0.8} optimum={b.max} value={b.points} /><b>{b.points}</b></li>)}</ul>}
      {r.ok && r.raw !== r.score && <p className="note">{ui.raw(r.raw, number(L, ASSIST_FACTOR[help]))}</p>}
      <button className="go" onClick={again}>{ui.again} <kbd>Enter</kbd></button>
      {next && <div className="row"><button onClick={() => next.fly()}>{ui.next(L.missions[next.id][0])}</button></div>}
      <div className="row"><button onClick={watch}>{ui.watch}</button><button onClick={toMenu}>{ui.change}</button></div>
    </section>
  );
}
