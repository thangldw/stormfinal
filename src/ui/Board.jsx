import { useEffect, useState } from "react";
import { board } from "../board.js";

/** Today's best players. With `judged` there is a score to send, and it goes out only when the button is pressed. */
export default function Board({ L, day, help, judged = null }) {
  const { ui } = L, [list, setList] = useState(null), [name, setName] = useState(() => board.name()), [state, setState] = useState("idle"), [known, setKnown] = useState(() => board.known());
  useEffect(() => { let here = true; board.day(day).then((v) => here && setList((old) => old ?? v), () => here && setState((s) => (s === "idle" ? "away" : s))); return () => { here = false; }; }, [day]);
  const submit = async (e) => { e.preventDefault(); setState("sending"); try { setList(await board.submit(day, help, judged, name.trim())); setKnown(true); setState("sent"); } catch (error) { setState(error.status === 400 ? "refused" : "away"); } };
  const forget = async () => { try { await board.forget(); setKnown(false); setName(""); setState("idle"); setList(await board.day(day)); } catch { setState("away"); } };
  return (
    <section className="board">
      <h3>{ui.board}</h3>
      {list && (list.top.length ? <ol>{list.top.slice(0, 10).map((r, i) => <li key={i} className={r.me ? "me" : ""}><i>{i + 1}</i><span>{r.name}</span><small>{L.help[r.help]?.[0]}</small><b>{r.score}</b></li>)}</ol> : <p className="note">{ui.boardEmpty}</p>)}
      {list?.mine && <p className="note"><strong>{ui.boardRank(list.mine.rank, list.players)}</strong></p>}
      {judged && state !== "sent" && <form onSubmit={submit}><input value={name} maxLength={16} minLength={2} required placeholder={ui.boardName} aria-label={ui.boardName} autoComplete="nickname" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /><button disabled={state === "sending"}>{ui.boardSend}</button></form>}
      {state === "refused" && <p className="note" role="status">{ui.boardRefused}</p>}{state === "away" && <p className="note" role="status">{ui.boardAway}</p>}
      {judged && state !== "sent" && <p className="fine">{ui.boardNote}</p>}
      {known && <button className="plain" onClick={forget}>{ui.boardForget}</button>}
    </section>);
}
