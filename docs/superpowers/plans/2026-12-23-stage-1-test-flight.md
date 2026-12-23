# Stormfinal Stage 1 (Bay thử) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** A flyable approach and landing (plus a bare takeoff) with the real flight model, so the owner can judge the feel before scenery and content are built.

**Architecture:** `src/sim` is pure, deterministic JavaScript stepped at 1/120 s. `src/render` and `src/ui` only read its state. All raw input becomes one controls object; stick and lever smoothing happens inside the step, so frame rate cannot change the result.

**Tech Stack:** Vite, React 19, Three.js, node:test, Playwright (dev, system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-23-stormfinal-design.md` (sections 4, 5, 8, 9; stage 1 of section 10)

## Global Constraints

- No code, art or copy from the original "Cockpit Landing Game" file.
- Fixed step 1/120 s; SI inside, kt/ft/fpm on screen; real time 1:1.
- `src/sim` and `src/data` import neither DOM nor Three.js.
- Strict CSP in the build: no CDN, no Google Fonts, no inline style attributes in markup.
- UI copy in Vietnamese at this stage; standard cockpit terms stay English.
- Aircraft numbers carry a source label or "game value".
- Nothing is pushed or published.

## Review Focus

1. Window loses focus with a key held: the key must release and the sim pause.
2. A long frame (tab hidden, 5 s stall): sim must not jump ahead by seconds.
3. Landing off the runway, short of it, or gear up: ends as a crash/unsafe result, never a normal landing.
4. Extreme input (full back stick at idle): no NaN, angle-of-attack protection holds.
5. Restart immediately after touchdown: state is completely fresh.

## Frame of reference

`x` metres past the landing threshold, `y` metres right of centreline, `h` main-gear height in metres. `theta`, `phi`, `psi` in radians (nose up, right wing down, nose right of runway heading). Glide path 3 degrees, aim point `x = 291`.

### Task 1: Aircraft data and performance
**Files:** `package.json`, `src/data/a350.js`, `src/data/runways.js`, `src/sim/units.js`, `src/sim/performance.js`, `tests/performance.test.mjs`
**Produces:** `A350`, `RUNWAYS`, `stallSpeed(mass, flaps)`, `vls(mass, flaps)`, `vapp(mass, headwind=0)`, `takeoffSpeeds(mass, flaps) -> {v1,vr,v2}` (m/s).
- [x] Tests: Vapp at 236 t is 145-150 kt; Vapp = 1.23 Vs + 5 kt; stall speed scales with sqrt(mass); V1 <= VR <= V2.
- [x] Implement, pass, commit.

### Task 2: Flight dynamics, systems, ground, wind
**Files:** `src/sim/state.js`, `src/sim/step.js`, `src/sim/engines.js`, `src/sim/wind.js`, `tests/sim.test.mjs`, `tests/pilot.mjs`
**Produces:** `createLanding(opts)`, `createTakeoff(opts)`, `neutralControls()`, `step(state, controls) -> events[]` (mutates state by one fixed step). Controls: `{pitch, roll, rudder, throttle, brake, flapsUp, flapsDown, gear, spoiler, reverse, toga}`; the last six are one-shot booleans. Events: `{type:'callout'|'touchdown'|'bounce'|'liftoff'|'crash'|'stopped'|'climbed', ...}`.
- [x] Tests: every row of the spec's check table; NaN fuzz; crash cases of Review Focus 3; determinism by seed.
- [x] Implement, tune constants until the table passes, commit.

### Task 3: Input and loop
**Files:** `src/input/keyboard.js`, `src/loop.js`, `tests/input-loop.test.mjs`
**Produces:** `createKeyboard(target) -> {read(), releaseAll(), dispose()}`, `createClock() -> {steps(dtSeconds)}` capped at 0.1 s per frame.
- [x] Tests: one-shot keys fire once per press; releaseAll clears held keys; 5 s frame yields at most 12 steps; 30 fps and 60 fps give identical state.
- [x] Implement, pass, commit.

### Task 4: View, instruments, screens
**Files:** `src/render/world.js`, `src/render/instruments.js`, `src/App.jsx`, `src/main.jsx`, `src/ui/strings.js`, `src/styles.css`, `index.html`, `vite.config.mjs`
**Produces:** a playable page: setup, flight, pause, result with touchdown numbers, instant restart (Enter).
- [x] Implement. New scenery only: sky, water, airfield, runway markings, lights, PAPI, simple skyline.
- [x] Commit.

### Task 5: Browser check
**Files:** `scripts/smoke.mjs`, `README.md`
- [x] Build; fly a full landing in Chrome by driving keys from the page's exposed test hook; check pause on blur, restart, no console errors, desktop and small window screenshots.
- [x] Commit.
