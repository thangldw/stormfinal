import { useMemo, useState } from "react";
import { ASSIST_FACTOR } from "../rules/judge.js";
import { SupportLine } from "./Support.jsx";
import { Stars, number } from "./bits.jsx";
import { board } from "../board.js";
import Board from "./Board.jsx";
import Debrief from "./Debrief.jsx";
import { debrief } from "../rules/debrief.js";
import { landingSummary, takeoffSummary } from "./result.js";

export default function Result({ L, result, help, again, next, watch, moment, toMenu, flights }) {
  const [sent, setSent] = useState(null);
  const { ui } = L, r = (result.mode === "takeoff" ? takeoffSummary : landingSummary)(result.judged, L);
  const look = useMemo(() => (result.mode === "landing" ? debrief(result.track) : null), [result]);
  const { ladder, versus, link } = result, send = async () => {
    const text = ui.challengeText(r.score);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "Stormfinal", text, url: link }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${text} ${link}`); setSent("copied"); } catch { setSent("link"); }
  };
  return (
    <section className={`sheet result ${r.ok ? "ok" : "bad"}`}>
      <div className="total"><strong>{r.score}</strong><Stars n={r.stars} L={L} />{result.record && <em>{ui.record}</em>}</div>
      <h2>{r.title}</h2><p className="lead">{r.tip}</p>
      {versus !== null && <p className="news"><strong>{versus > 0 ? ui.challengeWon(versus) : versus < 0 ? ui.challengeLost(-versus) : ui.challengeTie}</strong></p>}
      {ladder && r.ok && !ladder.passed && <p className="news"><span>{ui.ladderShort(ladder.need)}</span></p>}
      {(result.rankUp !== null || result.opened.length > 0) && <p className="news">{result.rankUp !== null && <strong>{ui.rankUp(L.ranks[result.rankUp])}</strong>}{result.opened.length > 0 && <span>{ui.opened(result.opened.length)}</span>}</p>}
      {result.streak > 0 && <p className="news"><strong>{ui.streak(result.streak)}</strong></p>}
      {r.bars.length > 0 && <ul className="bars">{r.bars.map((b) => <li key={b.key}><span>{b.name}</span><span>{b.detail}</span><meter min="0" max={b.max} low={b.max * 0.5} high={b.max * 0.8} optimum={b.max} value={b.points} /><b>{b.points}</b></li>)}</ul>}
      {result.judged.kept !== undefined && <p className="note">{ui.kept(Math.round(result.judged.kept * 100))}</p>}
      {look && <Debrief L={L} look={look} />}
      {r.ok && r.raw !== r.score && <p className="note">{ui.raw(r.raw, number(L, ASSIST_FACTOR[help]))}</p>}
      <button className="go" onClick={again}>{ladder ? (ladder.passed ? ui.ladderNext(ladder.next) : ui.ladderBack(ladder.next)) : ui.again} <kbd>Enter</kbd></button>
      {next && <div className="row"><button onClick={() => next.fly()}>{ui.next(L.missions[next.id][0])}</button></div>}
      {board.on && result.id === "daily" && r.ok && <Board L={L} day={result.day} help={help} judged={result.judged} />}
      {link && <div className="row"><button onClick={send}>{ui.challengeSend}</button>{moment && <button onClick={moment}>{ui.moment}</button>}</div>}
      {sent && <p className="note sent" role="status">{sent === "copied" ? ui.challengeCopied : <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label={ui.challengeSend} />}</p>}
      <div className="row"><button onClick={watch}>{ui.watch}</button><button onClick={toMenu}>{ui.change}</button></div>
      <SupportLine L={L} flight={{ ok: r.ok, raw: r.raw, flights }} />
    </section>
  );
}
