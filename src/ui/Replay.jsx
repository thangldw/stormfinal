import { useEffect, useMemo, useRef } from "react";
import { duration, profile } from "../replay.js";
import { FPM, FT } from "../sim/units.js";

const line = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** Graph and controls. Time runs outside React: `game.onReplay` moves the cursor every frame. */
export default function Replay({ L, track, view, playing, setView, toggle, seek, close, game }) {
  const { ui } = L, end = duration(track), range = useRef(null), cursor = useRef(null), read = useRef(null);
  const graph = useMemo(() => {
    const p = profile(track), top = Math.max(...p.map((q) => q.h), 30), most = Math.max(...p.map((q) => Math.abs(q.vz)), 6), x = (t) => (t / end) * 1000;
    return { height: line(p.map((q) => [x(q.t), 96 - (q.h / top) * 92])), sink: line(p.map((q) => [x(q.t), 50 - (q.vz / most) * 44])), marks: track.events.filter((e) => ["touchdown", "bounce", "liftoff", "engine-failure", "windshear", "crash"].includes(e.type)).map((e) => x(e.t)) };
  }, [track, end]);
  useEffect(() => {
    game.current.onReplay = (t, s) => { const k = t / end; range.current.value = t; cursor.current.style.left = `${k * 100}%`; read.current.textContent = `${Math.max(0, Math.round(s.h / FT))} ft   ${Math.round(s.vz / FPM)} ${L.perMinute}`; };
    return () => { game.current.onReplay = null; };
  }, [end, game, L]);
  return (
    <section className="replay" aria-label={ui.watch}>
      <div className="bar">
        <button className="play" onClick={toggle}>{playing ? ui.pause : ui.play}</button>
        <div className="views" role="group" aria-label={ui.view}>{Object.entries(ui.views).map(([id, name]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}</div>
        <output ref={read} /><button onClick={close}>{ui.close}</button>
      </div>
      <div className="graph">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">{graph.marks.map((x, i) => <path key={i} className="mark" d={`M${x} 0V100`} />)}<path className="zero" d="M0 50H1000" /><path className="sink" d={graph.sink} /><path className="height" d={graph.height} /></svg>
        <i ref={cursor} /><input ref={range} type="range" min="0" max={end} step="0.05" defaultValue="0" aria-label={ui.position} onInput={(e) => seek(Number(e.target.value))} />
      </div>
      <p className="legend"><span className="height">{ui.height}</span><span className="sink">{ui.sink}</span><small>{view === "tower" ? "" : ui.dragLook}</small></p>
    </section>
  );
}
