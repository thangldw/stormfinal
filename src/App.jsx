import { useCallback, useEffect, useRef, useState } from "react";
import { createAudio } from "./audio.js";
import { createDaily, dayId } from "./data/daily.js";
import { MISSIONS, createMission } from "./data/missions.js";
import { createInputs } from "./input/inputs.js";
import { createClock } from "./loop.js";
import { drawInstruments } from "./render/instruments.js";
import { keepOffline } from "./offline.js";
import { createWorld } from "./render/world.js";
import { createRecorder, duration, sample } from "./replay.js";
import { loadReplay, saveReplay } from "./replay-store.js";
import { nextMission, recordFlight } from "./rules/career.js";
import { ASSIST_FACTOR, createJudge } from "./rules/judge.js";
import { createTakeoffJudge } from "./rules/takeoff-judge.js";
import { nextAction, overdue } from "./sim/guidance.js";
import { createLanding, createTakeoff } from "./sim/state.js";
import { step } from "./sim/step.js";
import { DEG, FT, KT } from "./sim/units.js";
import { loadProgress, saveProgress } from "./storage.js";
import { A350 } from "./data/a350.js";
import { AIM_X } from "./data/runways.js";
import { KEY, PAD, TOUCH } from "./ui/keys.js";
import { LANGS, chooseLang } from "./ui/lang/index.js";
import { Controls } from "./ui/bits.jsx";
import Logbook from "./ui/Logbook.jsx";
import Menu from "./ui/Menu.jsx";
import Replay from "./ui/Replay.jsx";
import Result from "./ui/Result.jsx";
import Touch from "./ui/Touch.jsx";

const WINDS = { calm: {}, cross: { cross: 12 * KT, head: 6 * KT }, gust: { cross: 13 * KT, head: 9 * KT, gust: 9 * KT } };
const SKIES = { clear: {}, rain: { cloudBase: 1100 * FT, visibility: 5200, wet: true, rain: 0.8 }, low: { cloudBase: 330 * FT, visibility: 2600, wet: true, rain: 0.1 }, night: { night: true, visibility: 18000 } };
const store = { getItem: (k) => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) };
const isPhone = () => matchMedia("(pointer: coarse)").matches;
const isUpright = () => isPhone() && matchMedia("(orientation: portrait)").matches;
const gamepads = () => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } };

/** Builds the aircraft state for the chosen flight; `approach` counts from 1 after each go-around. */
function create(o, { seed, day, first = true }, approach) {
  const assist = { autothrust: o.help !== "captain", autobrake: true, groundSteer: true, director: o.help === "student" };
  if (o.mission === "daily") return createDaily(day, approach, assist);
  if (o.mission) return createMission(MISSIONS.find((m) => m.id === o.mission), seed, approach, first, assist);
  const common = { runway: o.runway, seed: seed + approach, wind: WINDS[o.wind], weather: SKIES[o.sky], assist };
  return o.mode === "takeoff" ? createTakeoff(common) : createLanding(common);
}
const reported = ({ cross, head }) => `WIND ${head || cross ? `${head >= 0 ? "HEAD" : "TAIL"} ${Math.round(Math.abs(head) / KT)}  ${cross > 0 ? "R" : "L"} ${Math.round(Math.abs(cross) / KT)}` : "CALM"}`;
/** An aircraft to look at behind the menu, in the airport and weather of the selected flight, always below the cloud. */
function preview(o) {
  const s = create(o, { seed: 1, day: dayId(Date.now()) }, 1);
  if (s.mode === "landing") { s.h = Math.min(260, s.weather.cloudBase * 0.6); s.x = AIM_X - s.h / Math.tan(3 * DEG); s.gear = 1; s.from = { x: s.x, h: s.h }; }
  return s;
}
function drift(s, dt) {
  s.t += dt; if (!s.from) return;
  s.x += s.vx * dt; s.h += s.vz * dt; if (s.h < s.from.h * 0.4) { s.x = s.from.x; s.h = s.from.h; }
}
const systems = (s) => ({ flaps: A350.flapNames[s.flaps], gear: s.gear > 0.99 ? "DOWN" : s.gear < 0.01 ? "UP" : "···", spoiler: s.spoiler > 0.05 ? "EXT" : s.spoilerArmed ? "ARM" : "OFF", reverse: s.reverse, wind: reported(s.wind) });

export default function App() {
  const view = useRef(null), panel = useRef(null), game = useRef({});
  const [progress, setProgress] = useState(() => loadProgress(store)), progressRef = useRef(progress);
  const commit = useCallback((p) => { progressRef.current = saveProgress(store, p); setProgress(progressRef.current); }, []);
  const [lang, setLangState] = useState(() => chooseLang(progress.settings.lang, navigator.languages)), L = LANGS[lang];
  const [options, setOptions] = useState(() => {
    const { help, invert, muted } = progress.settings;
    return { mission: nextMission(progress.best).id, mode: "landing", runway: "HND34L", wind: "calm", sky: "clear", help: Object.hasOwn(ASSIST_FACTOR, help ?? "") ? help : "student", invert: invert === true, muted: muted === true };
  });
  const [phase, setPhase] = useState("menu"), [device, setDevice] = useState(() => (isPhone() ? "touch" : "keys")), [sys, setSys] = useState({});
  const [action, setAction] = useState(null), [late, setLate] = useState(false), [callout, setCallout] = useState(null), [notice, setNotice] = useState(null), [result, setResult] = useState(null), [replay, setReplay] = useState(null), [bestTrack, setBestTrack] = useState(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const deviceRef = useRef(device); deviceRef.current = device;
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const remember = (changes) => { const { help, invert, muted } = { ...options, ...changes }; commit({ ...progressRef.current, settings: { help, invert, muted, lang: changes.lang ?? lang } }); };
  const set = (changes) => { setOptions((o) => ({ ...o, ...changes })); if ("help" in changes || "invert" in changes || "muted" in changes) remember(changes); };
  const setLang = (id) => { setLangState(id); remember({ lang: id }); };
  const mute = () => { set({ muted: !options.muted }); game.current.audio.setMuted(!options.muted); };

  const start = (changes = {}) => {
    const g = game.current, o = { ...options, ...changes };
    if (changes.mission !== undefined) setOptions(o);
    Object.assign(g, { options: o, seed: Math.floor(Math.random() * 1e6), day: dayId(Date.now()), first: !progressRef.current.best[o.mission], approach: 1, seconds: 0, clock: createClock(), rec: createRecorder(), replay: null });
    g.s = create(o, g, 1); g.judge = (g.s.mode === "takeoff" ? createTakeoffJudge : createJudge)({ assistLevel: o.help }); g.world.load(g.s.runway); g.world.look(0, 0);
    g.audio.setMuted(o.muted); g.audio.start();
    g.inputs.dispose(); g.inputs = createInputs(window, { invertPitch: o.invert, gamepads }); g.inputs.pad.poll(); g.inputs.releaseAll(); // whatever started the flight must not act in it
    document.activeElement?.blur?.();
    if (isPhone()) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); // not offered on every phone
    setResult(null); setReplay(null); setCallout(null); setNotice(null); setPhase("flying");
  };
  const finish = (s) => {
    const g = game.current, { mission: id } = g.options, judged = g.judge.result(s); g.inputs.releaseAll();
    const track = g.rec.finish(s, { id, day: g.day, score: judged.score });
    const { progress: next, ...news } = recordFlight(progressRef.current, { id, day: g.day, at: Date.now(), mode: s.mode, runway: s.runway, seconds: g.seconds + s.t, goArounds: g.approach - 1 }, judged);
    commit(next); if (news.record) saveReplay(id, track);
    setResult({ judged, mode: s.mode, track, ...news, streak: id === "daily" && judged.ok ? next.daily.streak : 0 }); setPhase("result");
  };
  useEffect(() => { const t = setTimeout(() => keepOffline(game.current?.world?.ready()), 1500); return () => clearTimeout(t); }, []);
  const watch = (track, from) => { const g = game.current; g.replay = { track, t: 0, playing: true, view: "chase", next: 0 }; g.world.load(track.head.runway); g.audio.setMuted(options.muted); setReplay({ track, from, view: "chase", playing: true }); setCallout(null); setPhase("replay"); };
  const tune = (changes) => { Object.assign(game.current.replay, changes); setReplay((r) => ({ ...r, ...changes })); if ("playing" in changes) game.current.audio[changes.playing ? "start" : "quiet"](); };
  const toggle = () => { const r = game.current.replay; if (!r.playing && r.t >= duration(r.track)) { r.t = 0; r.next = 0; } tune({ playing: !r.playing }); };
  const seek = (t) => { const r = game.current.replay; r.t = t; r.next = r.track.events.findIndex((e) => e.t > t); if (r.next < 0) r.next = r.track.events.length; };
  const closeReplay = () => { const { from } = replay, g = game.current; g.replay = null; g.world.look(0, 0); g.world.load(g.s.runway); setPhase(from); };
  const pause = () => { game.current.inputs.releaseAll(); if (phaseRef.current === "flying") setPhase("paused"); };
  const act = useRef({}); act.current = { start, finish, mute, pause, toggle, closeReplay, tune };

  useEffect(() => {
    const { audio } = game.current;
    if (phase === "flying" || phase === "replay") { if (game.current.clock || phase === "replay") audio.start(); return undefined; }
    const t = setTimeout(() => audio?.quiet(), phase === "result" ? 1200 : 0); return () => clearTimeout(t);
  }, [phase]);
  // The best replay of the selected mission, if this browser still has it.
  useEffect(() => {
    setBestTrack(null); if (phase !== "menu" || !options.mission) return undefined;
    let wanted = true; loadReplay(options.mission).then((t) => { if (wanted && t && (options.mission !== "daily" || t.meta.day === dayId(Date.now()))) setBestTrack(t); });
    return () => { wanted = false; };
  }, [phase, options.mission]);

  useEffect(() => {
    const g = game.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches; g.world = createWorld(view.current, { reducedMotion: still });
    g.audio = createAudio(); g.inputs = createInputs(window, { gamepads });
    const fit = () => g.world.resize(view.current.clientWidth, view.current.clientHeight);
    const ro = new ResizeObserver(fit); ro.observe(view.current); fit();
    let raf, last = performance.now(), shownAction = null, shownSys = "", padLook = false;
    const timers = {};
    const flash = (name, put, value, ms) => { clearTimeout(timers[name]); put(value); timers[name] = setTimeout(() => put(null), ms); };
    const using = (name) => { if (deviceRef.current !== name) setDevice(name); };
    const feel = (e) => { g.audio.event(e); if (e.type === "callout") flash("call", setCallout, e.text, 1300); if (e.type === "touchdown" || e.type === "bounce") g.world.jolt(e.fpm / 500); if (e.type === "crash") g.world.jolt(1); };

    const gamepad = () => {
      const fresh = g.inputs.pad.poll(), p = phaseRef.current, a = act.current; if (!fresh) return;
      if (g.inputs.pad.active()) using("pad");
      const go = fresh.has(0) || fresh.has(9);
      if (p === "flying" && fresh.has(9)) a.pause(); else if (p === "paused" && go) { g.inputs.pad.clear(); setPhase("flying"); }
      else if ((p === "menu" && fresh.has(9)) || (p === "result" && go)) a.start(); else if (p === "replay" && fresh.has(1)) a.closeReplay(); else if (p === "replay" && go) a.toggle();
      const [x, y] = g.inputs.pad.look(); if ((x || y || padLook) && !drag) { padLook = Boolean(x || y); g.world.look(x * 1.3, y * -0.35); }
    };
    const fly = (dt) => {
      const s = g.s;
      for (let n = g.clock.steps(dt); n > 0 && !s.finished; n--) {
        const now = step(s, g.controls?.(s) ?? g.inputs.read());
        g.judge.observe(s, now); g.rec.observe(s, now);
        for (const e of now) { feel(e); if (e.type === "refused") flash("note", setNotice, { text: ["refused", e.reason] }, 2600); if (e.type === "overspeed") flash("note", setNotice, { text: ["notice", "overspeed"] }, 2600); }
      }
      g.audio.update(s); g.onLever?.(s.lever);
      if (s.finished && s.goAround && !s.crashed) {
        const good = g.judge.nextApproach(); g.approach++; g.seconds += s.t;
        g.s = create(g.options, g, g.approach); g.rec = createRecorder(); g.inputs.releaseAll();
        flash("note", setNotice, { calm: true, text: ["notice", good ? "goodGoAround" : "goAround"] }, 4500);
      } else if (s.finished) act.current.finish(s);
      const a = nextAction(g.s), isLate = Boolean(a && overdue(g.s, a)), key = `${a}${isLate}`;
      if (key !== shownAction) { shownAction = key; setAction(a); setLate(isLate); }
      const now = systems(g.s), id = JSON.stringify(now); if (id !== shownSys) { shownSys = id; setSys(now); }
    };
    const playBack = (dt) => {
      const r = g.replay, end = duration(r.track);
      if (r.playing) {
        r.t = Math.min(r.t + dt, end);
        for (; r.next < r.track.events.length && r.track.events[r.next].t <= r.t; r.next++) feel(r.track.events[r.next]);
        if (r.t >= end) act.current.tune({ playing: false });
      }
      const s = sample(r.track, r.t); if (r.playing) g.audio.update(s);
      g.onReplay?.(r.t, s); return s;
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1), p = phaseRef.current; last = now;
      gamepad();
      if (p === "flying" && !g.s.finished && !isUpright()) fly(dt);
      const back = p === "replay" && g.replay, s = back ? playBack(dt) : g.s, hub = p === "menu" || p === "logbook", from = back ? g.replay.view : hub ? "chase" : "cockpit";
      if (!s) return;
      if (hub && !still) { drift(s, dt); if (!drag && !touchedView) g.world.look(0.25 + Math.sin(now / 9000) * 0.45, 0); }
      g.world.setDeck(deviceRef.current !== "touch"); g.world.render(s, p === "paused" ? 0 : dt, from);
      if (from === "cockpit" && deviceRef.current === "touch") drawInstruments(panel.current, s, deviceRef.current === "touch" && p === "flying");
    };
    raf = requestAnimationFrame(frame);
    // Drag on the windshield to look around; in the cockpit the head turns back when you let go.
    let drag = null, touchedView = false, turned = [0, 0];
    const glass = view.current, orbiting = () => g.replay?.view === "chase" || phaseRef.current === "menu";
    const press = (e) => { touchedView = phaseRef.current === "menu"; turned = orbiting() ? g.world.looking() : [0, 0]; drag = [e.clientX, e.clientY]; glass.setPointerCapture(e.pointerId); };
    const move = (e) => { if (drag) g.world.look(turned[0] + (e.clientX - drag[0]) * -0.0042, turned[1] + (e.clientY - drag[1]) * 0.0025); };
    const release = () => { if (!drag) return; drag = null; if (!orbiting()) g.world.look(0, 0); };
    glass.addEventListener("pointerdown", press); glass.addEventListener("pointermove", move); glass.addEventListener("pointerup", release); glass.addEventListener("pointercancel", release);
    const blur = () => act.current.pause(), hidden = () => document.hidden && blur();
    const touched = (e) => { if (e.pointerType === "touch") using("touch"); };
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const p = phaseRef.current, a = act.current; if (p === "flying") using("keys");
      if (e.code === "Escape" || e.code === "KeyP") { if (p === "flying") a.pause(); else if (p === "paused") setPhase("flying"); else if (p === "replay" && e.code === "Escape") a.closeReplay(); else if (p === "logbook" && e.code === "Escape") setPhase("menu"); }
      if (e.code === "KeyM" && !/^(SELECT|INPUT)$/.test(e.target.tagName ?? "")) a.mute();
      if (e.code === "Enter" && p === "result" && e.target.tagName !== "BUTTON") { e.preventDefault(); a.start(); }
    };
    const turnedPhone = () => { if (phaseRef.current === "flying") g.audio[isUpright() ? "quiet" : "start"](); }, upright = matchMedia("(orientation: portrait)");
    window.addEventListener("blur", blur); document.addEventListener("visibilitychange", hidden); window.addEventListener("keydown", onKey); window.addEventListener("pointerdown", touched, true); upright.addEventListener("change", turnedPhone);
    if (location.hash === "#test") window.stormfinal = g;
    return () => { cancelAnimationFrame(raf); ro.disconnect(); g.inputs.dispose(); g.world.dispose(); Object.values(timers).forEach(clearTimeout); window.removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", touched, true); upright.removeEventListener("change", turnedPhone); };
  }, []);

  // Behind the menu: the selected flight, seen from outside.
  const { mission, mode, runway, wind, sky } = options;
  useEffect(() => {
    if (phase !== "menu" && phase !== "logbook") return;
    const g = game.current; g.s = preview({ mission, mode, runway, wind, sky, help: "captain" }); g.world.load(g.s.runway);
  }, [phase, mission, mode, runway, wind, sky]);
  const { ui } = L, flying = phase === "flying", touch = device === "touch" && (flying || phase === "paused");
  const wanted = flying && action && (options.help === "student" || (options.help === "officer" && late)) ? action : null;
  const label = wanted && (device === "keys" ? KEY : device === "pad" ? PAD : {})[wanted];
  const touchInput = useCallback(() => game.current.inputs.touch, []);
  const nextUp = result?.judged.ok && result.mode && options.mission && options.mission !== "daily" ? nextMission(progress.best).id : null;
  return (
    <main className={`game phase-${phase}${touch ? " touching" : ""}${device === "touch" ? "" : " deck"}${phase === "replay" ? ` view-${replay.view}` : ""}`}>
      <div className="windshield">
        <canvas ref={view} aria-label={ui.outside} />
        {flying && <div className="corner"><button aria-pressed={!options.muted} onClick={(e) => { mute(); e.currentTarget.blur(); }}>{options.muted ? ui.unmute : ui.mute}</button><button onClick={pause}>{ui.pause}</button></div>}
        <div className="messages" aria-live="polite">
          {(flying || phase === "replay") && callout && <p className="callout">{callout}</p>}
          {flying && notice && <p className={notice.calm ? "" : "notice"}>{L[notice.text[0]][notice.text[1]]}</p>}
          {!notice && wanted && <p className="hint">{label && <kbd>{label}</kbd>}{L.actions[wanted]}</p>}
        </div>
      </div>
      <div className="glareshield" />
      <canvas ref={panel} className="panel" aria-label={ui.panel} />
      {touch && flying && <p className="reported">{sys.wind}</p>}
      {touch && flying && <Touch L={L} api={touchInput} glow={wanted ? TOUCH[wanted] ?? [] : []} sys={sys} game={game} />}
      {flying && <p className="upright">{ui.rotate}</p>}

      {phase === "menu" && <Menu {...{ L, setLang, progress, options, set, bestTrack }} start={() => start()} watch={(t) => watch(t, "menu")} openLogbook={() => setPhase("logbook")} />}
      {phase === "logbook" && <Logbook {...{ L, progress, commit }} close={() => setPhase("menu")} />}
      {phase === "paused" && <section className="sheet"><h2>{ui.paused}</h2><button className="go" autoFocus onClick={() => setPhase("flying")}>{ui.resume}</button><div className="row"><button onClick={() => start()}>{ui.restart}</button><button onClick={() => setPhase("menu")}>{ui.menu}</button></div><details open={device !== "touch"}><summary>{ui.controls}</summary><Controls L={L} /></details></section>}
      {phase === "result" && result && <Result {...{ L, result }} help={game.current.options.help} again={() => start()} next={nextUp && nextUp !== options.mission ? { id: nextUp, fly: () => start({ mission: nextUp }) } : null} watch={() => watch(result.track, "result")} toMenu={() => setPhase("menu")} />}
      {phase === "replay" && <Replay {...{ L, toggle, seek, game }} track={replay.track} view={replay.view} playing={replay.playing} setView={(v) => tune({ view: v })} close={closeReplay} />}
    </main>
  );
}
