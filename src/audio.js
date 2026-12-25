import { thunderBetween } from "./sim/lightning.js";
import { clamp } from "./sim/units.js";

// Everything is synthesised; height calls use the browser's own English voice when it has one.
const SPOKEN = { 1000: "one thousand", 500: "five hundred", 100: "one hundred", 50: "fifty", 40: "forty", 30: "thirty", 20: "twenty", 10: "ten", MINIMUM: "minimum", RETARD: "retard", V1: "vee one", ROTATE: "rotate", SPOILERS: "spoilers", "REVERSE GREEN": "reverse green", "SEVENTY KNOTS": "seventy knots", "ONE HUNDRED": "one hundred", "POSITIVE CLIMB": "positive climb", WINDSHEAR: "windshear, windshear, windshear" };

/** Radio and crew speak one after the other; height calls go first. */
const WAIT = 7000;

export function createAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  let ctx = null, n = null, muted = false, voice = null, voices = [], lines = [], talking = null, tap = null, quietNow = true, lastTouch = 0, heard = 0;

  const pickVoice = () => { const all = window.speechSynthesis?.getVoices?.() ?? []; voice = all.find((v) => /en[-_](GB|US)/.test(v.lang) && v.localService) ?? all.find((v) => v.lang.startsWith("en")) ?? null;
    // Real voices only: macOS also lists singing and robot ones
    const good = all.filter((v) => /^en[-_]/.test(v.lang) && v.localService && /Samantha|Daniel|Karen|Moira|Rishi|Tessa|Alex|Microsoft|Google/i.test(v.name) && v !== voice); voices = [good[0] ?? voice, good.find((v) => v.lang !== good[0]?.lang) ?? good[1] ?? voice]; };
  function build() {
    const len = ctx.sampleRate * 3, buffer = ctx.createBuffer(1, len, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const out = ctx.createGain(); out.gain.value = 0;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 8;
    const meter = ctx.createAnalyser(); meter.fftSize = 2048;
    out.connect(limit).connect(meter).connect(ctx.destination);
    const noise = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(out); src.start(0, Math.random() * 2);
      return { f: f.frequency, g: g.gain };
    };
    const tone = (type, freq, cut) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cut;
      const g = ctx.createGain(); g.gain.value = 0; o.connect(f).connect(g).connect(out); o.start();
      return { f: o.frequency, g: g.gain };
    };
    n = { out, meter, buffer, roar: noise("lowpass", 260, 0.4), jet: noise("bandpass", 700, 0.7), wind: noise("bandpass", 1100, 0.35), rain: noise("highpass", 2600, 0.3), wheels: noise("lowpass", 85, 0.8), gear: noise("bandpass", 420, 0.6), fanL: tone("sawtooth", 70, 260), fanR: tone("sawtooth", 71, 260), whine: tone("sine", 1400, 6000), motor: tone("triangle", 210, 900), warn: tone("square", 0.01, 2200) };
  }
  const set = (p, v, t = 0.08) => p.setTargetAtTime(v, ctx.currentTime, t);

  function burst(freq, seconds, gain, type = "lowpass") {
    const s = ctx.createBufferSource(); s.buffer = n.buffer; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    s.connect(f).connect(g).connect(n.out); s.start(0, Math.random()); s.stop(ctx.currentTime + seconds);
  }
  /** Thunder: a crack when it is near, and a roll that swells and fades. */
  function thunder({ km }) {
    const near = clamp(1.2 - km / 8, 0.25, 1), t = ctx.currentTime; if (km < 3) burst(1500, 0.35, 0.5 * near, "bandpass");
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = n.buffer; s.loop = true; f.type = "lowpass"; f.frequency.setValueAtTime(90 + 170 * near, t); f.frequency.exponentialRampToValueAtTime(55, t + 4);
    g.gain.setValueAtTime(0.001, t); [[0.12, 1], [0.7, 0.45], [1.3, 0.8], [2.2, 0.35], [2.9, 0.5]].forEach(([at, v]) => g.gain.linearRampToValueAtTime(2.2 * near * v, t + at)); g.gain.exponentialRampToValueAtTime(0.001, t + 5.5);
    s.connect(f).connect(g).connect(n.out); s.start(t, Math.random()); s.stop(t + 5.6);
  }
  function chime(freqs, gap = 0.16) {
    freqs.forEach((q, i) => { const t = ctx.currentTime + i * gap, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); o.connect(g).connect(n.out); o.start(t); o.stop(t + 0.5); });
  }
  function say(text) {
    const synth = window.speechSynthesis; if (!synth || muted) return;
    if (!voice) pickVoice();
    if (!voice) return; // captions still show every call
    // A height call cuts a radio line only near the ground; higher up it waits its turn
    if (!talking || !/^(1000|500|ONE HUNDRED)$/.test(text)) { talking = null; synth.cancel(); }
    const u = new SpeechSynthesisUtterance(SPOKEN[text] ?? text.toLowerCase());
    u.voice = voice; u.lang = voice.lang; u.rate = /^\d\d$/.test(text) ? 1.5 : 1.2; u.pitch = 0.75; u.volume = 1; synth.speak(u);
  }
  /** Starts the next radio line when nobody is talking. */
  function converse() {
    const synth = window.speechSynthesis; if (!lines.length || !synth || synth.speaking || synth.pending) return;
    const line = lines.shift(); if (performance.now() - line.at > WAIT) return converse();
    if (!voice) pickVoice(); if (!voice) return; const tower = line.who === "tower", u = new SpeechSynthesisUtterance(line.say), me = { line };
    u.voice = voices[tower ? 0 : 1] ?? voice; u.lang = u.voice.lang; u.rate = tower ? 1.18 : 1.1; u.pitch = tower ? 1.05 : 0.95; u.volume = tower ? 0.8 : 0.9; u.onend = u.onerror = () => { if (talking === me) { talking = null; if (tower) click(); } };
    talking = me; if (tower) click(); synth.speak(u);
  }
  const click = () => { if (n && !muted) safely(() => burst(2400, 0.09, 0.22, "bandpass")); };
  const hush = () => { lines = []; talking = null; window.speechSynthesis?.cancel(); };
  const safely = (fn) => { try { fn(); } catch { /* sound is optional: never interrupt a flight */ } };

  const prepare = () => safely(() => { if (Context && !ctx) { ctx = new Context(); pickVoice(); } });
  return {
    /** Opening the sound device takes up to 0.15 s, so it happens while the game loads. It stays silent until start(). */
    prepare,
    /** Must run inside a click or key press, or the browser keeps the context silent. */
    start() { safely(() => { if (!Context) return; prepare(); if (!n) build(); ctx.resume(); quietNow = false; set(n.out.gain, muted ? 0 : 0.8, 0.3); }); },
    update(s) {
      if (!n || quietNow) return; if (!muted) safely(converse);
      if (s.weather.thunder && !muted && s.t > heard && s.t - heard < 1) for (const one of thunderBetween(heard, s.t)) safely(() => thunder(one)); heard = s.t;
      safely(() => {
        const [a, b] = s.engines.map((e) => e.n1 / 100), power = (a ** 2 + b ** 2) / 2, rev = s.reversePos, q = clamp(s.ias / 90, 0, 1.6) ** 2;
        set(n.roar.g, 0.16 + power * 0.5 + rev * power * 0.8); set(n.roar.f, 170 + power * 420 + rev * 260);
        set(n.jet.g, 0.03 + power * 0.16 + rev * 0.12); set(n.jet.f, 420 + power * 900);
        set(n.fanL.g, 0.014 + a ** 2 * 0.05); set(n.fanL.f, 36 + a * 92); set(n.fanR.g, 0.014 + b ** 2 * 0.05); set(n.fanR.f, 36.7 + b * 92.6);
        set(n.whine.g, 0.004 + 0.007 * power); set(n.whine.f, 700 + ((a + b) / 2) * 1900);
        set(n.wind.g, q * (0.07 + s.gear * 0.045 + s.flapPos * 0.011 + s.spoiler * 0.06) * (1 + s.wind.gx * 0.05) + 0.0011 * Math.min(Math.hypot(s.wind.x, s.wind.y), 25)); set(n.wind.f, 700 + q * 420);
        set(n.rain.g, (s.weather.rain + s.weather.snow * 0.16) * (0.05 + q * 0.09)); // snow only hisses
        set(n.wheels.g, s.onGround ? clamp(s.gs / 75, 0, 1) * 1.1 : 0, 0.03); set(n.wheels.f, 45 + s.gs * 0.9);
        const gearMoving = s.gear > 0.001 && s.gear < 0.999; set(n.gear.g, gearMoving ? 0.16 : 0); set(n.motor.g, Math.abs(s.flapPos - s.flaps) > 0.01 ? 0.028 : 0);
        set(n.warn.g, s.overspeed ? 0.05 * (Math.sin(s.t * 34) > 0 ? 1 : 0) : 0, 0.005); set(n.warn.f, 880, 0.005);
      });
    },
    event(e) {
      if (!n || muted) return;
      safely(() => {
        if (e.type === "callout" && e.text !== "ENGINE FAIL") say(e.text);
        if (e.type === "touchdown" || e.type === "bounce") { if (ctx.currentTime - lastTouch < 0.15) return; lastTouch = ctx.currentTime; const k = clamp(e.fpm / 450, 0.18, 1.3); burst(95, 0.55, 2.4 * k); burst(1900, 0.24, 0.35 + 0.3 * k, "bandpass"); }
        if (e.type === "crash") { burst(140, 1.6, 3); burst(900, 0.9, 1); }
        if (e.type === "refused") chime([520]);
        if (e.type === "windshear") chime([740, 740], 0.3);
        if (e.type === "engine-failure" || e.type === "tail-strike") chime([990, 990, 990], 0.22);
      });
    },
    /** Queues a line of the tower or the other pilot. */
    radio(line) { if (n && !muted) lines.push({ ...line, at: performance.now() }); },
    /** The sound as a stream, for recording a clip. Spoken words are not part of it. */
    stream() { if (!n) return null; tap ??= ctx.createMediaStreamDestination(); n.meter.connect(tap); return tap.stream; },
    setMuted(b) { muted = b; if (b) hush(); if (n && !quietNow) safely(() => set(n.out.gain, b ? 0 : 0.8)); },
    quiet() { quietNow = true; hush(); if (n) safely(() => set(n.out.gain, 0, 0.12)); },
    /** Loudness and peak of the last moment, for checks. */
    level() { if (!n) return { rms: 0, peak: 0 }; const d = new Float32Array(2048); n.meter.getFloatTimeDomainData(d); let sum = 0, peak = 0; for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); } return { rms: Math.sqrt(sum / d.length), peak }; },
  };
}
