import { useCallback, useEffect, useRef, useState } from "react";
import { createAudio } from "./audio.js";
import { challengeIn, encodeChallenge } from "./data/challenge.js";
import { createDaily, dayId } from "./data/daily.js";
import { createRung, ladderFlight, pointsNeeded, startRung } from "./data/ladder.js";
import { MISSIONS, createMission, helpFor } from "./data/missions.js";
import { freeWeather } from "./data/skies.js";
import { inPattern, joining } from "./sim/circuit.js";
import { LEAD, ghostOf, ghostOnFinal } from "./ghost.js";
import { createInputs } from "./input/inputs.js";
import { createClock } from "./loop.js";
import { experience, metrics, phaseOf } from "./metrics.js";
import { drawInstruments } from "./render/instruments.js";
import { keepOffline } from "./offline.js";
import { CHOICES } from "./render/quality.js";
import { prepareScenery } from "./render/scenery.js";
import { createWorld } from "./render/world.js";
import { createRadio } from "./radio.js";
import { createRecorder, duration, sample, touchAt, touchesOf } from "./replay.js";
import { loadReplay, saveReplay } from "./replay-store.js";
import { nextMission, recordFlight } from "./rules/career.js";
import { ASSIST_FACTOR, createJudge } from "./rules/judge.js";
import { createCircuitJudge } from "./rules/circuit-judge.js";
import { createTakeoffJudge } from "./rules/takeoff-judge.js";
import { nextAction, overdue } from "./sim/guidance.js";
import { createCircuit, createLanding, createTakeoff } from "./sim/state.js";
import { step } from "./sim/step.js";
import { DEG, FT, KT } from "./sim/units.js";
import { loadProgress, saveProgress } from "./storage.js";
import { A350 } from "./data/a350.js";
import { AIM_X, RUNWAYS } from "./data/runways.js";
import { KEY, PAD, TOUCH } from "./ui/keys.js";
import { LANGS, chooseLang } from "./ui/lang/index.js";
import { Controls } from "./ui/bits.jsx";
import Logbook from "./ui/Logbook.jsx";
import Menu, { conditionsOf } from "./ui/Menu.jsx";
import Moment from "./ui/Moment.jsx";
import Replay from "./ui/Replay.jsx";
import Result from "./ui/Result.jsx";
import Cruise from "./ui/Cruise.jsx";
import { RUNWAYS as STRIPS } from "./data/runways.js";
import { createTripJudge } from "./rules/trip-judge.js";
import Touch from "./ui/Touch.jsx";

const WINDS = { calm: {}, cross: { cross: 12 * KT, head: 6 * KT }, gust: { cross: 13 * KT, head: 9 * KT, gust: 9 * KT }, storm: { cross: 23 * KT, head: 12 * KT, gust: 10 * KT } };
const store = { getItem: (k) => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) };
const isPhone = () => matchMedia("(pointer: coarse)").matches;
const isUpright = () => isPhone() && matchMedia("(orientation: portrait)").matches;
const gamepads = () => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } };

const DARE = "#c=", dareIn = () => (location.hash.startsWith(DARE) ? challengeIn(location.hash) ?? "bad" : null);
/** What a menu choice means: a challenge stands for the flight inside it, and a hard flight limits the help. */
function plan(o, dare) {
  const f = o.mission === "challenge" ? { ...o, ...(dare.options ?? {}), mission: dare.mission } : o;
  return { ...f, help: helpFor(f.mission, o.help) };
}
/** Builds the aircraft state for the chosen flight; `approach` counts from 1 after each go-around. */
function create(o, { seed, day, first = true, level = 1, straight, there = false }, approach) {
  const assist = { autothrust: o.help !== "captain", autobrake: true, groundSteer: true, director: o.help === "student" };
  if (o.mission === "ladder") return createRung(level, approach, assist);
  if (o.mission === "daily") return createDaily(day, approach, assist, straight);
  if (o.mission) return createMission(MISSIONS.find((m) => m.id === o.mission), seed, approach, first, assist, straight, there);
  const common = { runway: o.runway, seed: seed + approach, wind: WINDS[o.wind], weather: freeWeather(o.time, o.sky, o.fall, o.bolts), assist, tower: "busy" };
  if (o.mode === "circuit" && approach === 1) return createCircuit(common);
  return o.mode === "takeoff" ? createTakeoff(common) : createLanding({ ...common, arrival: !straight && approach === 1 });
}
const reported = ({ cross, head }) => `WIND ${head || cross ? `${head >= 0 ? "HEAD" : "TAIL"} ${Math.round(Math.abs(head) / KT)}  ${cross > 0 ? "R" : "L"} ${Math.round(Math.abs(cross) / KT)}` : "CALM"}`;
/** An aircraft to look at behind the menu, in the airport and weather of the selected flight, always below the cloud, at the same time of day. */
function preview(o, dare, level) {
  const s = create(plan(o, dare), { seed: 1, day: dare?.day ?? dayId(Date.now()), level: dare?.level ?? level, straight: true }, 1);
  if (s.mode === "landing") { s.h = Math.min(260, s.weather.cloudBase * 0.6); s.x = AIM_X - s.h / Math.tan(3 * DEG); s.gear = 1; s.from = { x: s.x, h: s.h }; }
  return s;
}
function drift(s, dt) {
  s.t += dt; if (!s.from) return;
  s.x += s.vx * dt; s.h += s.vz * dt; if (s.h < s.from.h * 0.4) { s.x = s.from.x; s.h = s.from.h; }
}
const systems = (s) => ({ flaps: A350.flapNames[s.flaps], gear: s.gear > 0.99 ? "DOWN" : s.gear < 0.01 ? "UP" : "···", spoiler: s.spoiler > 0.05 ? "EXT" : s.spoilerArmed ? "ARM" : "OFF", reverse: s.reverse, wind: reported(s.wind) });

/** The weather of the destination in a few words. */
const skyWords = (w, L) => [L.times[w.night ? "night" : w.time ?? "day"], w.snow ? L.falls.snow : w.rain ? L.falls.rain : L.skies.clear, w.thunder && L.bolts.thunder].filter(Boolean).map((t, i) => (i ? t.toLowerCase() : t)).join(", ");
const told = (text, n) => (typeof text === "function" ? text(n) : text);

export default function App() {
  const view = useRef(null), tip = useRef(null), panel = useRef(null), game = useRef({});
  const [progress, setProgress] = useState(() => loadProgress(store)), progressRef = useRef(progress);
  const commit = useCallback((p) => { progressRef.current = saveProgress(store, p); setProgress(progressRef.current); }, []);
  const [lang, setLangState] = useState(() => chooseLang(progress.settings.lang, navigator.languages)), L = LANGS[lang];
  const [options, setOptions] = useState(() => {
    const { help, invert, muted, ghost, voices, graphics, counts } = progress.settings;
    return { counts: counts !== false, graphics: CHOICES.includes(graphics) ? graphics : "auto", ghost: ghost !== false, voices: voices !== false, mission: dareIn() ? "challenge" : nextMission(progress.best).id, mode: "landing", runway: "HND34L", wind: "calm", sky: "clear", time: "day", fall: "none", bolts: "none", help: Object.hasOwn(ASSIST_FACTOR, help ?? "") ? help : "student", invert: invert === true, muted: muted === true };
  });
  const [phase, setPhase] = useState("menu"), [device, setDevice] = useState(() => (isPhone() ? "touch" : "keys")), [sys, setSys] = useState({});
  const [dare, setDare] = useState(dareIn), [radio, setRadio] = useState(null);
  const [action, setAction] = useState(null), [late, setLate] = useState(false), [callout, setCallout] = useState(null), [notice, setNotice] = useState(null), [result, setResult] = useState(null), [replay, setReplay] = useState(null), [bestTrack, setBestTrack] = useState(null), [trip, setTrip] = useState(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const deviceRef = useRef(device); deviceRef.current = device;
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const remember = (changes) => { const { help, invert, muted, ghost, voices, graphics, counts } = { ...options, ...changes }, tuned = graphics === "auto" ? game.current.world?.tuned() : undefined; commit({ ...progressRef.current, settings: { help, invert, muted, ghost, voices, graphics, counts, tuned, lang: changes.lang ?? lang } }); };
  const set = (changes) => { setOptions((o) => ({ ...o, ...changes })); if ("counts" in changes) metrics.allow(changes.counts); if (["help", "invert", "muted", "ghost", "voices", "graphics", "counts"].some((k) => k in changes)) { if (changes.graphics) game.current.world.setGraphics(changes.graphics); remember(changes); } };
  const setLang = (id) => { setLangState(id); remember({ lang: id }); };
  const mute = () => { set({ muted: !options.muted }); game.current.audio.setMuted(!options.muted); };

  /** Counts a flight that stops before its end; does nothing when none is in progress. */
  const leave = (how) => { const g = game.current; if (metrics.flying()) metrics.end(how, { phase: phaseOf(g.s), seconds: Math.round((g.seconds + g.s.t) / 10) * 10 }); };
  const start = ({ level, ...changes } = {}) => {
    const g = game.current, chosen = { ...options, ...changes }, theirs = chosen.mission === "challenge" ? dare : null, o = plan(chosen, theirs), best = progressRef.current;
    if (theirs === "bad") return; leave("restart"); if (changes.mission !== undefined) setOptions(chosen);
    // A new run on the ladder begins at the last checkpoint; starting over in the middle of one goes back to it too
    const rung = theirs?.level ?? level ?? startRung(phase === "menu" || !g.level ? best.ladder ?? 0 : g.level - 1);
    Object.assign(g, { options: o, dare: theirs, level: rung, straight: theirs ? !theirs.turn : g.direct || undefined /* the mission decides */, seed: theirs?.seed ?? Math.floor(Math.random() * 1e6), day: theirs?.day ?? dayId(Date.now()), first: theirs ? theirs.first : !best.best[o.mission], approach: theirs?.approach ?? 1, there: false, seconds: 0, clock: createClock(), rec: createRecorder(), radio: createRadio(), touches: [], ghost: theirs?.ghost ?? null, replay: null });
    g.from = g.approach; g.s = create(o, g, g.approach); g.judge = (MISSIONS.find((m) => m.id === o.mission)?.mode === "trip" ? createTripJudge : g.s.circuit || o.mode === "circuit" ? createCircuitJudge : g.s.mode === "takeoff" ? createTakeoffJudge : createJudge)({ assistLevel: o.help }); g.world.load(g.s.runway); g.world.look(0, 0); if (tip.current) tip.current.hidden = true; const mine = g.s;
    metrics.begin({ mission: theirs ? "challenge" : o.mission ?? "free", help: o.help, mode: mine.circuit ? "circuit" : mine.mode, device: deviceRef.current, flown: experience(best.log.landings + best.log.takeoffs + best.log.failed) });
    if (!theirs && o.ghost && o.mission && o.mission !== "ladder") loadReplay(o.mission).then((t) => { if (t && g.s === mine && (mine.circuit ? t.head.circuit : !t.head.circuit && t.head.mode === mine.mode) && t.head.runway === mine.runway && (o.mission !== "daily" || t.meta.day === g.day)) g.ghost = JSON.stringify(t.head.route) === JSON.stringify(mine.route) ? ghostOf(t) : ghostOnFinal(t, (s) => !inPattern(s) && !joining(s)); });
    g.audio.setMuted(o.muted); g.audio.start();
    g.inputs.dispose(); g.inputs = createInputs(window, { invertPitch: o.invert, gamepads }); g.inputs.pad.poll(); g.inputs.releaseAll(); // whatever started the flight must not act in it
    document.activeElement?.blur?.();
    if (isPhone()) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); // not offered on every phone
    setResult(null); setReplay(null); setCallout(null); setNotice(null); setRadio(null); setPhase("flying");
    if (o.mission === "ladder") g.announce(`${L.ui.ladderRung(rung)}. ${conditionsOf(ladderFlight(rung), L)}`);
  };
  const finish = (s) => {
    const g = game.current, { mission } = g.options, judged = g.judge.result(s), id = g.dare ? null : mission; g.inputs.releaseAll();
    const need = pointsNeeded(g.level), passed = judged.ok && judged.raw >= need, ladder = mission === "ladder" && !g.dare ? { level: g.level, need, passed, next: passed ? g.level + 1 : startRung(g.level - 1) } : null;
    const track = g.rec.finish(s, { id, day: g.day, score: judged.score });
    const { progress: next, ...news } = recordFlight(progressRef.current, { id, day: g.day, at: Date.now(), mode: s.mode, runway: s.runway, seconds: g.seconds + s.t, goArounds: g.approach - g.from, level: passed ? g.level : 0 }, judged);
    metrics.end(judged.ok ? "done" : "failed", { stars: judged.stars, reason: judged.reason, seconds: Math.round((g.seconds + s.t) / 10) * 10 });
    commit(next); if (news.record) saveReplay(id, track);
    // The same flight as a link for somebody else, with this one as their ghost
    const link = judged.ok ? `${location.origin}${location.pathname}${DARE}${encodeChallenge({ mission, options: g.options, seed: g.seed, day: g.day, first: g.first, approach: g.approach, level: g.level, judged, track })}` : null;
    setRadio(null); setResult({ judged, mode: s.mode, track, ladder, link, id, versus: g.dare ? judged.score - g.dare.score : null, ...news, streak: id === "daily" && judged.ok ? next.daily.streak : 0 }); setPhase("result");
  };
  useEffect(() => { const t = setTimeout(() => keepOffline(game.current?.world?.ready()), 1500); return () => clearTimeout(t); }, []);
  const again = () => start(result?.ladder ? { level: result.ladder.next } : {});
  const watch = (track, from) => { const g = game.current; g.world.setTouches(touchesOf(track)); g.replay = { track, t: 0, playing: true, view: "chase", next: 0 }; g.world.load(track.head.runway); g.audio.setMuted(options.muted); setReplay({ track, from, view: "chase", playing: true }); setCallout(null); setPhase("replay"); };
  const tune = (changes) => { Object.assign(game.current.replay, changes); setReplay((r) => ({ ...r, ...changes })); if ("playing" in changes) game.current.audio[changes.playing ? "start" : "quiet"](); };
  const toggle = () => { const r = game.current.replay; if (!r.playing && r.t >= duration(r.track)) { r.t = 0; r.next = 0; } tune({ playing: !r.playing }); };
  const seek = (t) => { const r = game.current.replay; r.t = t; r.next = r.track.events.findIndex((e) => e.t > t); if (r.next < 0) r.next = r.track.events.length; };
  const closeReplay = () => { const { from } = replay, g = game.current; g.replay = null; g.world.look(0, 0); g.world.load(g.s.runway); setPhase(from); };
  // The moment of touchdown or lift-off, seen from beside the runway, again and again
  const instant = (track) => track.events.find((e) => e.type === (track.head.mode === "takeoff" ? "liftoff" : "touchdown"))?.t ?? null;
  const openMoment = () => {
    const g = game.current, { track } = result, t = instant(track), takeoff = track.head.mode === "takeoff", loop = [Math.max(0, t - (takeoff ? 3.5 : 5)), Math.min(duration(track), t + (takeoff ? 5.5 : 4))], s = sample(track, t);
    g.replay = { track, t: loop[0], playing: true, view: "moment", next: track.events.findIndex((e) => e.t > loop[0]), loop }; g.world.setTouches(touchesOf(track)); g.world.setMoment({ x: s.x, y: s.y }); g.world.load(track.head.runway); setPhase("moment");
  };
  const momentApi = useRef({
    photo(w, h, use) { const g = game.current, t = instant(g.replay.track); g.world.snap(sample(g.replay.track, t + 0.35), "moment", w, h, use); },
    sound: () => game.current.audio.stream(), film(tape) { const g = game.current; g.tape = tape; if (tape && g.replay) { g.replay.t = g.replay.loop[0]; g.replay.next = g.replay.track.events.findIndex((e) => e.t > g.replay.t); tape.start(); } },
  }).current;
  const closeMoment = () => { const g = game.current; g.tape = null; g.replay = null; g.world.load(g.s.runway); setPhase("result"); };
  const pause = () => { game.current.inputs.releaseAll(); if (phaseRef.current === "flying") setPhase("paused"); };
  const act = useRef({}); act.current = { leave, start, again, voices: options.voices, finish, mute, pause, toggle, closeReplay, closeMoment, tune };

  useEffect(() => {
    const { audio } = game.current;
    if (phase === "flying" || phase === "replay" || phase === "moment") { if (game.current.clock || phase !== "flying") audio.start(); return undefined; }
    const t = setTimeout(() => audio?.quiet(), phase === "result" ? 1200 : 0); return () => clearTimeout(t);
  }, [phase]);
  useEffect(() => { if (phase === "menu") leave("menu"); }, [phase]);
  useEffect(() => { metrics.allow(options.counts); metrics.visit(); const closed = () => act.current.leave("closed"); window.addEventListener("pagehide", closed); return () => window.removeEventListener("pagehide", closed); }, []);
  // Start the next visit with the picture this computer could keep up with.
  useEffect(() => { const { graphics, tuned } = progressRef.current.settings; if (phase !== "menu" && phase !== "flying" && (graphics ?? "auto") === "auto" && tuned !== game.current.world?.tuned()) remember({}); }, [phase]);
  // The best replay of the selected mission, if this browser still has it.
  useEffect(() => {
    setBestTrack(null); if (phase !== "menu" || !options.mission || options.mission === "challenge") return undefined;
    let wanted = true; loadReplay(options.mission).then((t) => { if (wanted && t && (options.mission !== "daily" || t.meta.day === dayId(Date.now()))) setBestTrack(t); });
    return () => { wanted = false; };
  }, [phase, options.mission]);

  useEffect(() => {
    const g = game.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches; prepareScenery(RUNWAYS[preview({ ...options, mission: dare === "bad" && options.mission === "challenge" ? null : options.mission }, dare === "bad" ? null : dare, startRung(progressRef.current.ladder ?? 0)).runway].airport); g.world = createWorld(view.current, { reducedMotion: still, graphics: progressRef.current.settings.graphics, tuned: progressRef.current.settings.tuned });
    g.audio = createAudio(); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(g.audio.prepare))); g.inputs = createInputs(window, { gamepads });
    const fit = () => g.world.resize(view.current.clientWidth, view.current.clientHeight);
    const ro = new ResizeObserver(fit); ro.observe(view.current); fit();
    let raf, last = performance.now(), shownAction = null, shownSys = "", padLook = false;
    const timers = {};
    const flash = (name, put, value, ms) => { clearTimeout(timers[name]); put(value); timers[name] = setTimeout(() => put(null), ms); };
    const using = (name) => { if (deviceRef.current !== name) setDevice(name); };
    g.announce = (text) => flash("note", setNotice, { calm: true, say: text }, 6500); g.touches = [];
    const feel = (e) => { g.audio.event(e); if (e.type === "callout") flash("call", setCallout, e.text, 1300); if (e.type === "touchdown" || e.type === "bounce") g.world.jolt(e.fpm / 500); if (e.type === "crash") g.world.jolt(1); };

    const gamepad = () => {
      const fresh = g.inputs.pad.poll(), p = phaseRef.current, a = act.current; if (!fresh || document.querySelector("dialog[open]")) return;
      if (g.inputs.pad.active()) using("pad");
      const go = fresh.has(0) || fresh.has(9);
      if (p === "flying" && fresh.has(9)) a.pause(); else if (p === "paused" && go) { g.inputs.pad.clear(); setPhase("flying"); }
      else if (p === "cruise" && go) { g.inputs.pad.clear(); setPhase("flying"); } else if (p === "menu" && fresh.has(9)) a.start(); else if (p === "result" && go) a.again(); else if (p === "replay" && fresh.has(1)) a.closeReplay(); else if (p === "replay" && go) a.toggle();
      const [x, y] = g.inputs.pad.look(); if ((x || y || padLook) && !drag) { padLook = Boolean(x || y); g.world.look(x * 1.3, y * -0.35); }
    };
    const fly = (dt) => {
      const s = g.s;
      for (let n = g.clock.steps(dt); n > 0 && !s.finished; n--) {
        const now = step(s, g.controls?.(s) ?? g.inputs.read());
        g.judge.observe(s, now); g.rec.observe(s, now);
        for (const e of now) { feel(e); if (e.type === "touchdown" || e.type === "bounce") g.touches.push(touchAt(s, e)); if (e.type === "order") flash("note", setNotice, { calm: e.order === "free", text: ["notice", { around: "orderAround", speed: "orderSpeed", free: "orderFree" }[e.order]], n: Math.round((s.order.speed ?? 0) / KT) }, 6000); if (e.type === "refused") flash("note", setNotice, { text: ["refused", e.reason] }, 2600); if (e.type === "overspeed") flash("note", setNotice, { text: ["notice", "overspeed"] }, 2600); }
        if (act.current.voices) for (const line of g.radio.observe(s, now)) { g.audio.radio(line); flash("radio", setRadio, line, 2200 + line.text.length * 55); }
      }
      g.audio.update(s); g.onLever?.(s.lever);
      if (s.finished && g.judge.depart && !g.there && !s.crashed && g.judge.depart(s)) {
        // The climb is done: jump to the other end of the flight
        const from = s.runway; g.there = true; g.seconds += s.t; g.s = create(g.options, g, g.approach); g.rec = createRecorder(); g.radio = createRadio(); g.touches = []; g.inputs.releaseAll(); g.world.load(g.s.runway);
        setCallout(null); setNotice(null); setRadio(null); setTrip({ from: STRIPS[from].airport, to: STRIPS[g.s.runway].airport, weather: g.s.weather }); setPhase("cruise");
      } else if (s.finished && s.goAround && !s.crashed) {
        const good = g.judge.nextApproach(); g.approach++; g.seconds += s.t; if (s.circuit) g.ghost = null;
        g.s = create(g.options, g, g.approach); g.rec = createRecorder(); g.radio = createRadio(); g.touches = []; g.inputs.releaseAll();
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
        if (r.loop && r.t >= r.loop[1]) { if (g.tape) { g.tape.end(); g.tape = null; } r.t = r.loop[0]; r.next = r.track.events.findIndex((e) => e.t > r.t); } else if (r.t >= end) act.current.tune({ playing: false });
      }
      const s = sample(r.track, r.t); if (r.playing) g.audio.update(s);
      g.onReplay?.(r.t, s); return s;
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1), p = phaseRef.current, busy = g.world.busy(); last = now;
      gamepad();
      if (p === "flying" && !g.s.finished && !isUpright() && !busy) fly(dt);
      const back = (p === "replay" || p === "moment") && g.replay, s = back ? playBack(busy ? 0 : dt) : g.s, hub = p === "menu" || p === "logbook", over = p === "cruise", from = back ? g.replay.view : hub || over ? "chase" : "cockpit";
      if (!s) return;
      if (hub && !still) { drift(s, dt); if (!drag && !touchedView) g.world.look(0.25 + Math.sin(now / 9000) * 0.45, 0); }
      const seen = back || hub || !g.ghost ? null : g.ghost.on ? g.ghost.on(g.s) : g.s.t + LEAD < g.ghost.end ? g.ghost.at(g.s.t + LEAD) : null; g.world.setGhost(seen); if (!back) g.world.setTouches(hub ? [] : g.touches);
      g.world.setDeck(deviceRef.current !== "touch"); g.world.render(s, p === "paused" ? 0 : dt, from, hub || over); g.tape?.frame(view.current);
      if (from === "cockpit" && deviceRef.current === "touch") drawInstruments(panel.current, s, deviceRef.current === "touch" && p === "flying");
    };
    raf = requestAnimationFrame(frame);
    // Drag on the windshield to look around; in the cockpit the head turns back when you let go.
    let drag = null, touchedView = false, turned = [0, 0];
    const glass = view.current, orbiting = () => g.replay?.view === "chase" || phaseRef.current === "menu";
    // Controls of the flight deck: a click presses them.
    const under = (e) => { if (phaseRef.current !== "flying" || e.pointerType === "touch") return null; const b = glass.getBoundingClientRect(); return g.world.pick((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
    const point = (e, name) => { const el = tip.current; if (!el) return; glass.classList.toggle("on-control", Boolean(name)); el.hidden = !name; if (name) { el.textContent = deckNames.current[name]; el.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - 240)}px, ${e.clientY - 40}px)`; } };
    const use = (name) => (name === "speedUp" || name === "speedDown" ? g.inputs.touch.press("speed", name === "speedUp" ? 1 : -1) : g.inputs.touch.press(name));
    const turn = (e) => { const name = under(e); if (name === "speedUp" || name === "speedDown") { e.preventDefault(); use(e.deltaY < 0 ? "speedUp" : "speedDown"); } };
    const press = (e) => { const name = under(e); if (name) { use(name); glass.setPointerCapture(e.pointerId); return; } touchedView = phaseRef.current === "menu"; turned = orbiting() ? g.world.looking() : [0, 0]; drag = [e.clientX, e.clientY]; glass.setPointerCapture(e.pointerId); };
    const move = (e) => { if (!drag) { point(e, under(e)); return; } g.world.look(turned[0] + (e.clientX - drag[0]) * -0.0042, turned[1] + (e.clientY - drag[1]) * 0.0025); };
    const release = () => { if (!drag) return; drag = null; if (!orbiting()) g.world.look(0, 0); }, away = (e) => point(e, null);
    glass.addEventListener("wheel", turn, { passive: false }); glass.addEventListener("pointerleave", away);
    glass.addEventListener("pointerdown", press); glass.addEventListener("pointermove", move); glass.addEventListener("pointerup", release); glass.addEventListener("pointercancel", release);
    const blur = () => act.current.pause(), hidden = () => document.hidden && blur();
    const touched = (e) => { if (e.pointerType === "touch") using("touch"); };
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const p = phaseRef.current, a = act.current; if (p === "flying") using("keys");
      if (e.code === "Escape" || e.code === "KeyP") { if (p === "flying") a.pause(); else if (p === "paused") setPhase("flying"); else if (p === "replay" && e.code === "Escape") a.closeReplay(); else if (p === "logbook" && e.code === "Escape") setPhase("menu"); else if (p === "moment" && e.code === "Escape") a.closeMoment(); }
      if (e.code === "KeyM" && !/^(SELECT|INPUT)$/.test(e.target.tagName ?? "")) a.mute();
      if (e.code === "Enter" && p === "cruise" && e.target.tagName !== "BUTTON") { e.preventDefault(); setPhase("flying"); }
      if (e.code === "Enter" && p === "result" && e.target.tagName !== "BUTTON") { e.preventDefault(); a.again(); }
    };
    const turnedPhone = () => { if (phaseRef.current === "flying") g.audio[isUpright() ? "quiet" : "start"](); }, upright = matchMedia("(orientation: portrait)");
    window.addEventListener("blur", blur); document.addEventListener("visibilitychange", hidden); window.addEventListener("keydown", onKey); window.addEventListener("pointerdown", touched, true); upright.addEventListener("change", turnedPhone);
    const called = () => { const d = dareIn(); setDare(d); setOptions((o) => (d ? { ...o, mission: "challenge" } : o.mission === "challenge" ? { ...o, mission: MISSIONS[0].id } : o)); if (d) { if (phaseRef.current !== "flying") setPhase("menu"); } }; window.addEventListener("hashchange", called);
    if (location.hash === "#test" || location.search === "?test") window.stormfinal = g;
    return () => { cancelAnimationFrame(raf); window.removeEventListener("hashchange", called); glass.removeEventListener("wheel", turn); glass.removeEventListener("pointerleave", away); ro.disconnect(); g.inputs.dispose(); g.world.dispose(); Object.values(timers).forEach(clearTimeout); window.removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", touched, true); upright.removeEventListener("change", turnedPhone); };
  }, []);

  // Behind the menu: the selected flight, seen from outside.
  const { mission, mode, runway, wind, sky, time, fall, bolts } = options;
  useEffect(() => {
    if (phase !== "menu" && phase !== "logbook") return;
    const g = game.current; g.s = preview({ mission: dare === "bad" && mission === "challenge" ? null : mission, mode, runway, wind, sky, time, fall, bolts, help: "captain" }, dare === "bad" ? null : dare, startRung(progressRef.current.ladder ?? 0)); g.world.load(g.s.runway);
  }, [phase, mission, mode, runway, wind, sky, time, fall, bolts, dare]);
  const deckNames = useRef(null); deckNames.current = L.ui.deck;
  const { ui } = L, flying = phase === "flying", touch = device === "touch" && (flying || phase === "paused");
  const level = game.current.options?.help, wanted = flying && action && (level === "student" || (level === "officer" && late)) ? action : null;
  const label = wanted && (device === "keys" ? KEY : device === "pad" ? PAD : {})[wanted];
  const touchInput = useCallback(() => game.current.inputs.touch, []);
  const nextUp = result?.judged.ok && result.id && !["daily", "ladder"].includes(result.id) ? nextMission(progress.best).id : null;
  const flown = game.current.options, flightTitle = !result ? "" : flown.mission === "daily" ? ui.dailyTitle : flown.mission === "ladder" ? `${ui.ladder}, ${ui.ladderRung(game.current.level)}` : flown.mission ? L.missions[flown.mission][0] : L.runways[flown.runway];
  return (
    <main className={`game phase-${phase}${touch ? " touching" : ""}${device === "touch" ? "" : " deck"}${phase === "replay" ? ` view-${replay.view}` : ""}`}>
      <div className="windshield">
        <canvas ref={view} aria-label={ui.outside} />
        <p className="loading" aria-hidden="true"><i />{ui.loading}</p>
        {flying && <div className="corner"><button aria-pressed={!options.muted} onClick={(e) => { mute(); e.currentTarget.blur(); }}>{options.muted ? ui.unmute : ui.mute}</button><button onClick={pause}>{ui.pause}</button></div>}
        <div className="messages" aria-live="polite">
          {(flying || phase === "replay") && callout && <p className="callout">{callout}</p>}
          {flying && notice && <p className={notice.calm ? "" : "notice"}>{notice.say ?? told(L[notice.text[0]][notice.text[1]], notice.n)}</p>}
          {!notice && wanted && <p className="hint">{label && <kbd>{label}</kbd>}{L.actions[wanted]}</p>}
        </div>
        {flying && radio && <p className="radio" aria-live="polite"><b>{radio.who === "tower" ? ui.tower : ui.copilot}</b>{radio.text}</p>}
      </div>
      <p className="tip" ref={tip} hidden />
      <div className="glareshield" />
      <canvas ref={panel} className="panel" aria-label={ui.panel} />
      {touch && flying && <p className="reported">{sys.wind}</p>}
      {touch && flying && <Touch L={L} api={touchInput} glow={wanted ? TOUCH[wanted] ?? [] : []} sys={sys} game={game} />}
      {flying && <p className="upright">{ui.rotate}</p>}

      {phase === "menu" && <Menu {...{ L, setLang, progress, options, set, bestTrack, dare }} start={() => start()} watch={(t) => watch(t, "menu")} openLogbook={() => setPhase("logbook")} />}
      {phase === "logbook" && <Logbook {...{ L, progress, commit }} close={() => setPhase("menu")} />}
      {phase === "cruise" && trip && <Cruise L={L} from={trip.from} to={trip.to} sky={skyWords(trip.weather, L)} done={() => setPhase((p) => (p === "cruise" ? "flying" : p))} />}
      {phase === "paused" && <section className="sheet"><h2>{ui.paused}</h2><button className="go" autoFocus onClick={() => setPhase("flying")}>{ui.resume}</button><div className="row"><button onClick={() => start()}>{ui.restart}</button><button onClick={() => setPhase("menu")}>{ui.menu}</button></div><details open={device !== "touch"}><summary>{ui.controls}</summary><Controls L={L} /></details></section>}
      {phase === "result" && result && <Result {...{ L, result }} flights={progress.log.landings + progress.log.takeoffs} help={game.current.options.help} title={flightTitle} again={again} moment={result.judged.ok && instant(result.track) !== null ? openMoment : null} next={nextUp && nextUp !== options.mission ? { id: nextUp, fly: () => start({ mission: nextUp }) } : null} watch={() => watch(result.track, "result")} toMenu={() => setPhase("menu")} />}
      {phase === "moment" && <Moment L={L} info={{ judged: result.judged, mode: result.mode, title: flightTitle }} api={momentApi} close={closeMoment} />}
      {phase === "replay" && <Replay {...{ L, toggle, seek, game }} track={replay.track} view={replay.view} playing={replay.playing} setView={(v) => tune({ view: v })} close={closeReplay} />}
    </main>
  );
}
