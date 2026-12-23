import { useCallback, useEffect, useRef, useState } from "react";
import { createAudio } from "./audio.js";
import { MISSIONS, missionFlight } from "./data/missions.js";
import { createKeyboard } from "./input/keyboard.js";
import { createClock } from "./loop.js";
import { drawInstruments } from "./render/instruments.js";
import { createWorld } from "./render/world.js";
import { ASSIST_FACTOR, createJudge } from "./rules/judge.js";
import { nextAction, overdue } from "./sim/guidance.js";
import { createLanding, createTakeoff } from "./sim/state.js";
import { step } from "./sim/step.js";
import { FT, KT } from "./sim/units.js";
import { loadProgress, saveBest, saveProgress } from "./storage.js";
import { landingSummary, takeoffSummary } from "./ui/result.js";
import { ACTIONS, REFUSED } from "./ui/strings.js";

const MODES = [["landing", "Hạ cánh"], ["takeoff", "Cất cánh"]];
const RUNWAY_OPTIONS = [["HND34L", "Haneda 34L"], ["HAN11R", "Nội Bài 11R"]];
const WINDS = [["calm", "Lặng gió", {}], ["cross", "Gió ngang 12 kt", { cross: 12 * KT, head: 6 * KT }], ["gust", "Gió giật 15–25 kt", { cross: 13 * KT, head: 9 * KT, gust: 9 * KT }]];
const SKIES = [["clear", "Trời đẹp", {}], ["rain", "Mưa", { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 0.8 }], ["low", "Mây thấp", { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.1 }]];
const HELP = [["student", "Học viên", "Tự giữ tốc độ, vạch dẫn đường và nhắc từng bước."], ["officer", "Cơ phó", "Tự giữ tốc độ, chỉ nhắc khi trễ."], ["captain", "Cơ trưởng", "Tự chỉnh ga, không nhắc. Đủ điểm để đạt 3 sao."]];
const pick = (list, id) => list.find(([k]) => k === id)[2];
const store = { getItem: (k) => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) };

/** Builds the aircraft state for the chosen flight; `approach` counts from 1 after each go-around. */
function create(o, seed, approach) {
  const assist = { autothrust: o.help !== "captain", autobrake: true, groundSteer: true, director: o.help === "student" };
  if (o.mission) return createLanding({ ...missionFlight(MISSIONS.find((m) => m.id === o.mission), seed, approach), assist });
  const common = { runway: o.runway, seed: seed + approach, wind: pick(WINDS, o.wind), weather: pick(SKIES, o.sky), assist: { ...assist, autobrake: o.mode === "landing" } };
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
  const view = useRef(null), panel = useRef(null), frameRef = useRef(null), game = useRef({});
  const [progress, setProgress] = useState(() => loadProgress(store));
  const [options, setOptions] = useState(() => {
    const { help, invert, muted } = progress.settings;
    return { mission: "first", mode: "landing", runway: "HND34L", wind: "calm", sky: "clear", help: help in ASSIST_FACTOR ? help : "student", invert: invert === true, muted: muted === true };
  });
  const [phase, setPhase] = useState("menu");
  const [action, setAction] = useState(null), [late, setLate] = useState(false), [callout, setCallout] = useState(null), [notice, setNotice] = useState(null), [result, setResult] = useState(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;

  const start = useCallback((o = options) => {
    const g = game.current;
    g.options = o; g.seed = Math.floor(Math.random() * 1e6); g.approach = 1; g.judge = createJudge({ assistLevel: o.help });
    g.s = create(o, g.seed, 1); g.events = []; g.clock = createClock(); g.world.load(g.s.runway);
    g.audio.setMuted(o.muted); g.audio.start();
    g.keys?.dispose(); g.keys = createKeyboard(window, { invertPitch: o.invert });
    document.activeElement?.blur?.();
    setResult(null); setCallout(null); setNotice(null); setPhase("flying");
  }, [options]);
  const startRef = useRef(start); startRef.current = start;
  const remember = (o) => setProgress((p) => saveProgress(store, { ...p, settings: { help: o.help, invert: o.invert, muted: o.muted } }));
  const mute = () => { const o = { ...options, muted: !options.muted }; setOptions(o); remember(o); game.current.audio.setMuted(o.muted); };
  const muteRef = useRef(mute); muteRef.current = mute;
  const finish = (s) => {
    const g = game.current; g.keys.releaseAll();
    if (s.mode === "takeoff") setResult(takeoffSummary(s, g.events));
    else {
      const judged = g.judge.result(s), { mission } = g.options, old = mission && progress.best[mission];
      setResult({ ...landingSummary(judged), judged: true, record: Boolean(mission && judged.ok && (!old || judged.score > old.score)) });
      if (mission && judged.ok) setProgress((p) => saveBest(store, p, mission, judged));
    }
    setPhase("result");
  };
  const finishRef = useRef(finish); finishRef.current = finish;
  useEffect(() => { if (phase !== "flying") { const t = setTimeout(() => game.current.audio?.quiet(), phase === "result" ? 1200 : 0); return () => clearTimeout(t); } if (game.current.clock) game.current.audio.start(); }, [phase]);

  useEffect(() => {
    const g = game.current;
    g.world = createWorld(view.current, { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
    g.audio = createAudio();
    g.s = create({ mission: "first", help: "student" }, 1, 1); g.world.load("HND34L");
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
          const now = step(s, g.controls?.(s) ?? g.keys.read());
          g.judge.observe(s, now);
          for (const e of now) {
            g.events.push(e); g.audio.event(e);
            if (e.type === "callout") flash("call", setCallout, e.text, 1300);
            if (e.type === "refused") flash("note", setNotice, { text: REFUSED[e.reason] }, 2600);
            if (e.type === "overspeed") flash("note", setNotice, { text: "OVERSPEED: giảm tốc độ" }, 2600);
            if (e.type === "touchdown" || e.type === "bounce") g.world.jolt(e.fpm / 500);
            if (e.type === "crash") g.world.jolt(1);
          }
        }
        g.audio.update(s);
        if (s.finished && s.goAround && !s.crashed) {
          const good = g.judge.nextApproach(); g.approach++;
          g.s = create(g.options, g.seed, g.approach); g.keys.releaseAll();
          flash("note", setNotice, { calm: true, text: good ? "Bay lại đúng lúc, giữ trọn điểm ổn định. Bắt đầu lần tiếp cận mới." : "Bắt đầu lần tiếp cận mới." }, 4500);
        } else if (s.finished) finishRef.current(s);
        const a = nextAction(g.s), isLate = Boolean(a && overdue(g.s, a)), key = `${a}${isLate}`;
        if (key !== shownAction) { shownAction = key; setAction(a); setLate(isLate); }
      }
      g.world.render(g.s, phaseRef.current === "paused" ? 0 : dt);
      frameRef.current.style.transform = `translateX(${(g.world.headYaw() * -70).toFixed(2)}%)`;
      drawInstruments(panel.current, g.s);
    };
    raf = requestAnimationFrame(frame);
    // Drag on the windshield to look around; let go and the head turns back.
    let drag = null;
    const glass = view.current;
    const press = (e) => { drag = [e.clientX, e.clientY]; glass.setPointerCapture(e.pointerId); };
    const move = (e) => drag && g.world.look((e.clientX - drag[0]) * -0.0042, (e.clientY - drag[1]) * 0.0025);
    const release = () => { drag = null; g.world.look(0, 0); };
    glass.addEventListener("pointerdown", press); glass.addEventListener("pointermove", move); glass.addEventListener("pointerup", release); glass.addEventListener("pointercancel", release);
    const pause = () => { g.keys?.releaseAll(); if (phaseRef.current === "flying") setPhase("paused"); };
    const hidden = () => document.hidden && pause();
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      const p = phaseRef.current;
      if (e.code === "Escape" || e.code === "KeyP") { if (p === "flying") pause(); else if (p === "paused") setPhase("flying"); }
      if (e.code === "KeyM") muteRef.current();
      if (e.code === "Enter" && p === "result") { e.preventDefault(); startRef.current(); }
    };
    window.addEventListener("blur", pause); document.addEventListener("visibilitychange", hidden); window.addEventListener("keydown", onKey);
    if (location.hash === "#test") window.stormfinal = g;
    return () => { cancelAnimationFrame(raf); ro.disconnect(); g.keys?.dispose(); g.world.dispose(); Object.values(timers).forEach(clearTimeout); window.removeEventListener("blur", pause); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("keydown", onKey); };
  }, []);

  const set = (key) => (value) => setOptions((o) => ({ ...o, [key]: value }));
  const wanted = action && (options.help === "student" || (options.help === "officer" && late));
  const hint = phase === "flying" && wanted && ACTIONS[action];
  const mission = MISSIONS.find((m) => m.id === options.mission);
  return (
    <main className={`game phase-${phase}`}>
      <div className="windshield">
        <canvas ref={view} aria-label="Cảnh ngoài buồng lái" />
        <div className="frame" ref={frameRef}><div className="post left" /><div className="post right" /></div>
        {phase === "flying" && <div className="corner"><button aria-pressed={!options.muted} onClick={(e) => { mute(); e.currentTarget.blur(); }}>{options.muted ? "Bật tiếng" : "Tắt tiếng"}</button><button onClick={() => { game.current.keys?.releaseAll(); setPhase("paused"); }}>Tạm dừng</button></div>}
        <div className="messages" aria-live="polite">
          {phase === "flying" && callout && <p className="callout">{callout}</p>}
          {phase === "flying" && notice && <p className={notice.calm ? "" : "notice"}>{notice.text}</p>}
          {!notice && hint && <p className="hint">{hint[0] && <kbd>{hint[0]}</kbd>}{hint[1]}</p>}
        </div>
      </div>
      <div className="glareshield" />
      <canvas ref={panel} className="panel" aria-label="Đồng hồ buồng lái" />

      {phase === "menu" && (
        <section className="sheet menu">
          <h1>Stormfinal</h1>
          <p className="lead">Tự tay đưa chiếc A350-1000 xuống đường băng.</p>
          <div className="missions" role="group" aria-label="Nhiệm vụ">
            {MISSIONS.map((m) => { const b = progress.best[m.id]; return (
              <button key={m.id} aria-pressed={options.mission === m.id} onClick={() => set("mission")(m.id)}><span>{m.title}</span><Stars n={b?.stars ?? 0} />{b && <small>{b.score}</small>}</button>); })}
            <button aria-pressed={!options.mission} onClick={() => set("mission")(null)}><span>Bay tự do</span></button>
          </div>
          {mission ? <p className="brief">{mission.brief}</p> : <div className="free">
            <Choice label="Chuyến bay" options={MODES} value={options.mode} onChange={set("mode")} />
            <Choice label="Đường băng" options={RUNWAY_OPTIONS} value={options.runway} onChange={set("runway")} />
            <Choice label="Gió" options={WINDS} value={options.wind} onChange={set("wind")} />
            <Choice label="Thời tiết" options={SKIES} value={options.sky} onChange={set("sky")} />
          </div>}
          <Choice label="Cách lái" options={HELP} value={options.help} onChange={(v) => { set("help")(v); remember({ ...options, help: v }); }} />
          <p className="note">{pick(HELP, options.help)} Điểm nhân {String(ASSIST_FACTOR[options.help]).replace(".", ",")}.</p>
          <label className="check"><input type="checkbox" checked={options.invert} onChange={(e) => { set("invert")(e.target.checked); remember({ ...options, invert: e.target.checked }); }} />Đảo cần lái (↓ nâng mũi)</label>
          <button className="go" onClick={() => start()}>Bắt đầu bay</button>
          {!progress.saved && <p className="note">Trình duyệt đang chặn lưu trữ nên điểm sẽ mất khi đóng trang.</p>}
          <details><summary>Phím điều khiển</summary><Keys /></details>
          <p className="fine">Bản bay thử. Game giải trí, không dùng để huấn luyện bay và không liên kết với Airbus.</p>
        </section>
      )}
      {phase === "paused" && <section className="sheet"><h2>Đang tạm dừng</h2><Keys /><button className="go" autoFocus onClick={() => setPhase("flying")}>Bay tiếp</button><div className="row"><button onClick={() => start()}>Bay lại từ đầu</button><button onClick={() => setPhase("menu")}>Về menu</button></div></section>}
      {phase === "result" && result && (
        <section className={`sheet result ${result.ok ? "ok" : "bad"}`}>
          {result.judged && <div className="total"><strong>{result.score}</strong><Stars n={result.stars} />{result.record && <em>Kỷ lục mới</em>}</div>}
          <h2>{result.title}</h2><p className="lead">{result.tip}</p>
          {result.bars.length > 0 && <ul className="bars">{result.bars.map((b) => <li key={b.key}><span>{b.name}</span><span>{b.detail}</span><meter min="0" max={b.max} low={b.max * 0.5} high={b.max * 0.8} optimum={b.max} value={b.points} /><b>{b.points}</b></li>)}</ul>}
          {result.judged && result.ok && result.raw !== result.score && <p className="note">Điểm gốc {result.raw}, nhân {String(ASSIST_FACTOR[options.help]).replace(".", ",")} vì có trợ giúp.</p>}
          {result.rows?.length > 0 && <dl>{result.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          <button className="go" onClick={() => start()}>Bay lại <kbd>Enter</kbd></button>
          <div className="row"><button onClick={() => setPhase("menu")}>Đổi chuyến bay</button></div>
        </section>
      )}
    </main>
  );
}

function Stars({ n }) {
  return <span className="stars" role="img" aria-label={`${n} trên 3 sao`}>{[1, 2, 3].map((i) => <span key={i} className={i <= n ? "on" : ""}>★</span>)}</span>;
}

function Keys() {
  const rows = [["↑ ↓", "Nâng / hạ mũi"], ["← →", "Nghiêng trái / phải"], ["Q E", "Rudder"], ["W S", "Tăng / giảm ga"], ["F V", "Flaps ra / vào"], ["G", "Càng"], ["B", "Đặt spoiler"], ["R", "Reverse"], ["Space", "Phanh"], ["T", "Bay lại (TOGA)"], ["M", "Bật / tắt tiếng"], ["Chuột", "Kéo để nhìn quanh"], ["Esc", "Tạm dừng"]];
  return <ul className="keys">{rows.map(([k, v]) => <li key={k}><kbd>{k}</kbd>{v}</li>)}</ul>;
}
