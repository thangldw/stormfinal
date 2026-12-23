import { useCallback, useEffect, useRef, useState } from "react";
import { createKeyboard } from "./input/keyboard.js";
import { createClock } from "./loop.js";
import { drawInstruments } from "./render/instruments.js";
import { createWorld } from "./render/world.js";
import { nextAction } from "./sim/guidance.js";
import { createLanding, createTakeoff } from "./sim/state.js";
import { step } from "./sim/step.js";
import { KT } from "./sim/units.js";
import { summarise } from "./ui/result.js";
import { ACTIONS, REFUSED } from "./ui/strings.js";

const MODES = [["landing", "Hạ cánh"], ["takeoff", "Cất cánh"]];
const RUNWAY_OPTIONS = [["HND34L", "Haneda 34L"], ["HAN11R", "Nội Bài 11R"]];
const WINDS = [["calm", "Lặng gió", {}], ["cross", "Gió ngang 12 kt", { cross: 12 * KT, head: 6 * KT }], ["gust", "Gió giật 15–25 kt", { cross: 13 * KT, head: 9 * KT, gust: 9 * KT }]];
const HELP = [["assist", "Có trợ giúp"], ["manual", "Tự lái"]];

function create(o) {
  const helped = o.help === "assist";
  const common = { runway: o.runway, seed: Math.floor(Math.random() * 1e9), wind: WINDS.find(([id]) => id === o.wind)[2], assist: { autothrust: helped, autobrake: helped && o.mode === "landing", groundSteer: true, director: helped } };
  return o.mode === "takeoff" ? createTakeoff(common) : createLanding(common);
}

function Choice({ label, options, value, onChange }) {
  return (
    <fieldset className="choice"><legend>{label}</legend>
      <div>{options.map(([id, name]) => <label key={id} className={value === id ? "on" : ""}><input type="radio" name={label} checked={value === id} onChange={() => onChange(id)} />{name}</label>)}</div>
    </fieldset>
  );
}

export default function App() {
  const view = useRef(null), panel = useRef(null), game = useRef({});
  const [options, setOptions] = useState({ mode: "landing", runway: "HND34L", wind: "calm", help: "assist", invert: false });
  const [phase, setPhase] = useState("menu");
  const [action, setAction] = useState(null), [callout, setCallout] = useState(null), [notice, setNotice] = useState(null), [result, setResult] = useState(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;

  const start = useCallback((o = options) => {
    const g = game.current;
    g.s = create(o); g.events = []; g.clock = createClock(); g.world.load(o.runway);
    g.keys?.dispose(); g.keys = createKeyboard(window, { invertPitch: o.invert });
    document.activeElement?.blur?.();
    setResult(null); setCallout(null); setNotice(null); setPhase("flying");
  }, [options]);
  const startRef = useRef(start); startRef.current = start;

  useEffect(() => {
    const g = game.current;
    g.world = createWorld(view.current, { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
    g.s = create({ mode: "landing", runway: "HND34L", wind: "calm", help: "assist" }); g.world.load("HND34L");
    const fit = () => g.world.resize(view.current.clientWidth, view.current.clientHeight);
    const ro = new ResizeObserver(fit); ro.observe(view.current); fit();
    let raf, last = performance.now(), shownAction = null;
    const timers = {};
    const flash = (name, set, value, ms) => { clearTimeout(timers[name]); set(value); timers[name] = setTimeout(() => set(null), ms); };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1); last = now;
      const s = g.s;
      if (phaseRef.current === "flying" && !s.finished) {
        for (let n = g.clock.steps(dt); n > 0 && !s.finished; n--) {
          for (const e of step(s, g.controls?.(s) ?? g.keys.read())) {
            g.events.push(e);
            if (e.type === "callout") flash("call", setCallout, e.text, 1300);
            if (e.type === "refused") flash("note", setNotice, REFUSED[e.reason], 2600);
            if (e.type === "overspeed") flash("note", setNotice, "OVERSPEED: giảm tốc độ", 2600);
            if (e.type === "touchdown" || e.type === "bounce") g.world.jolt(e.fpm / 500);
            if (e.type === "crash") g.world.jolt(1);
          }
        }
        if (s.finished) { setResult(summarise(s, g.events)); setPhase("result"); g.keys.releaseAll(); }
        const a = nextAction(s); if (a !== shownAction) { shownAction = a; setAction(a); }
      }
      g.world.render(s, phaseRef.current === "paused" ? 0 : dt);
      drawInstruments(panel.current, s);
    };
    raf = requestAnimationFrame(frame);
    const pause = () => { g.keys?.releaseAll(); if (phaseRef.current === "flying") setPhase("paused"); };
    const hidden = () => document.hidden && pause();
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      const p = phaseRef.current;
      if (e.code === "Escape" || e.code === "KeyP") { if (p === "flying") pause(); else if (p === "paused") setPhase("flying"); }
      if (e.code === "Enter" && p === "result") { e.preventDefault(); startRef.current(); }
    };
    window.addEventListener("blur", pause); document.addEventListener("visibilitychange", hidden); window.addEventListener("keydown", onKey);
    if (location.hash === "#test") window.stormfinal = g;
    return () => { cancelAnimationFrame(raf); ro.disconnect(); g.keys?.dispose(); g.world.dispose(); Object.values(timers).forEach(clearTimeout); window.removeEventListener("blur", pause); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("keydown", onKey); };
  }, []);

  const set = (key) => (value) => setOptions((o) => ({ ...o, [key]: value }));
  const helped = options.help === "assist", hint = phase === "flying" && helped && action && ACTIONS[action];
  return (
    <main className={`game phase-${phase}`}>
      <div className="windshield">
        <canvas ref={view} aria-label="Cảnh ngoài buồng lái" />
        <div className="post left" /><div className="post right" />
        {phase === "flying" && <button className="pause" onClick={() => { game.current.keys?.releaseAll(); setPhase("paused"); }}>Tạm dừng</button>}
        <div className="messages" aria-live="polite">
          {phase === "flying" && callout && <p className="callout">{callout}</p>}
          {phase === "flying" && notice && <p className="notice">{notice}</p>}
          {!notice && hint && <p className="hint">{hint[0] && <kbd>{hint[0]}</kbd>}{hint[1]}</p>}
        </div>
      </div>
      <div className="glareshield" />
      <canvas ref={panel} className="panel" aria-label="Đồng hồ buồng lái" />

      {phase === "menu" && (
        <section className="sheet menu">
          <h1>Stormfinal</h1>
          <p className="lead">Tự tay đưa chiếc A350-1000 xuống đường băng.</p>
          <Choice label="Chuyến bay" options={MODES} value={options.mode} onChange={set("mode")} />
          <Choice label="Đường băng" options={RUNWAY_OPTIONS} value={options.runway} onChange={set("runway")} />
          <Choice label="Gió" options={WINDS} value={options.wind} onChange={set("wind")} />
          <Choice label="Cách lái" options={HELP} value={options.help} onChange={set("help")} />
          <label className="check"><input type="checkbox" checked={options.invert} onChange={(e) => set("invert")(e.target.checked)} />Đảo cần lái (↓ nâng mũi)</label>
          <button className="go" onClick={() => start()}>Bắt đầu bay</button>
          <details><summary>Phím điều khiển</summary><Keys /></details>
          <p className="fine">Bản bay thử. Game giải trí, không dùng để huấn luyện bay và không liên kết với Airbus.</p>
        </section>
      )}
      {phase === "paused" && <section className="sheet"><h2>Đang tạm dừng</h2><Keys /><button className="go" autoFocus onClick={() => setPhase("flying")}>Bay tiếp</button><div className="row"><button onClick={() => start()}>Bay lại từ đầu</button><button onClick={() => setPhase("menu")}>Về menu</button></div></section>}
      {phase === "result" && result && (
        <section className={`sheet result ${result.ok ? "ok" : "bad"}`}>
          <h2>{result.title}</h2><p className="lead">{result.tip}</p>
          {result.rows.length > 0 && <dl>{result.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          <button className="go" onClick={() => start()}>Bay lại <kbd>Enter</kbd></button>
          <div className="row"><button onClick={() => setPhase("menu")}>Đổi chuyến bay</button></div>
        </section>
      )}
    </main>
  );
}

function Keys() {
  const rows = [["↑ ↓", "Nâng / hạ mũi"], ["← →", "Nghiêng trái / phải"], ["Q E", "Rudder"], ["W S", "Tăng / giảm ga"], ["F V", "Flaps ra / vào"], ["G", "Càng"], ["B", "Đặt spoiler"], ["R", "Reverse"], ["Space", "Phanh"], ["T", "Bay lại (TOGA)"], ["Esc", "Tạm dừng"]];
  return <ul className="keys">{rows.map(([k, v]) => <li key={k}><kbd>{k}</kbd>{v}</li>)}</ul>;
}
