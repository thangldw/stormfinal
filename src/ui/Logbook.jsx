import { useState } from "react";
import { exportProgress, importProgress } from "../storage.js";
import { Stars, number } from "./bits.jsx";

export default function Logbook({ L, progress, commit, close }) {
  const [message, setMessage] = useState(""), { ui } = L, { log } = progress, hours = L.ui.hours(Math.floor(log.seconds / 3600), Math.floor((log.seconds % 3600) / 60));
  const rows = [[ui.flights, number(L, log.flights)], [ui.time, hours], [ui.landings, number(L, log.landings)], [ui.takeoffs, number(L, log.takeoffs)], [ui.goArounds, number(L, log.goArounds)], [ui.failed, number(L, log.failed)],
    [ui.average, log.landings ? `${Math.round(log.fpmSum / log.landings)} ${L.perMinute}` : "–"], [ui.softest, log.softest === null ? "–" : `${log.softest} ${L.perMinute}`], [ui.longest, ui.days(progress.daily?.longest ?? 0)]];
  const title = (e) => (e.id === "daily" ? ui.dailyTitle : e.id === "ladder" ? ui.ladder : e.id ? L.missions[e.id][0] : `${L.modes[e.mode]} ${L.runways[e.runway]}`);
  const save = () => { const a = document.createElement("a"), url = URL.createObjectURL(new Blob([exportProgress(progress)], { type: "application/json" })); a.href = url; a.download = "stormfinal-progress.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const load = async (e) => { const input = e.target, file = input.files[0]; if (!file) return; const merged = file.size < 1e6 ? importProgress(progress, await file.text().catch(() => "")) : null; input.value = ""; if (merged) commit(merged); setMessage(merged ? ui.imported : ui.badFile); };
  return (
    <section className="sheet logbook">
      <h2>{ui.logbook}</h2>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h3>{ui.recent}</h3>
      {log.recent.length === 0 ? <p className="note">{ui.none}</p> : <ul className="recent">{log.recent.map((e, i) => <li key={`${e.at}-${i}`}><span>{title(e)}</span><time dateTime={new Date(e.at).toISOString()}>{new Date(e.at).toLocaleDateString(L.code, { day: "numeric", month: "numeric" })}</time>{e.ok ? <><b>{e.score}</b><Stars n={e.stars} L={L} /></> : <i>{ui.notOk}</i>}</li>)}</ul>}
      <div className="row"><button onClick={save}>{ui.export}</button><label className="file"><input type="file" accept=".json,application/json" onChange={load} />{ui.import}</label></div>
      <p className="note" role="status">{message || ui.backup}</p>
      <button className="go" autoFocus onClick={close}>{ui.close}</button>
    </section>
  );
}
