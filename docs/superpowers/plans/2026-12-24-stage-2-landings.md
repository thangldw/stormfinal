# Stormfinal Stage 2 (Hạ cánh hoàn chỉnh) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Landings that are scored, heard and worth repeating: Haneda, missions 1, 4, 7 and 8.

**Architecture:** `src/sim` gains weather (what the pilot can see) and stability checks. `src/rules/judge.js` watches the state and events and produces the score; it never changes the flight. `src/audio.js` and `src/render` stay read-only consumers.

**Tech Stack:** unchanged.

**Spec:** `docs/superpowers/specs/2026-12-23-stormfinal-design.md` sections 4, 6, 7, 8.

## Global Constraints

Same as stage 1. Scores, thresholds and multipliers are copied from spec section 7. No audio files, no new runtime dependencies.

## Review Focus

1. Storage blocked or corrupt: the game still plays and says progress is not saved.
2. Browser has no speech voice or blocks audio: flight works, captions remain.
3. Go-around, then landing: score carries over once, not twice.
4. Landing without ever seeing the runway: fails even when the touchdown is soft.
5. Restart mid go-around: no carried-over credit.

### Task 1: Weather and stability in the sim
`src/sim/weather.js`: `WEATHER`, `runwayInSight(s)`, `visibilityAt(s, eyeHeight)`. `src/sim/stability.js`: `stability(s) -> {config, speed, sink, glide, loc}` booleans. `MINIMUM` callout at 200 ft; `goAround` prompt.
- [x] Tests, implementation.
### Task 2: Scoring and missions
`src/data/missions.js`: `MISSIONS`. `src/rules/judge.js`: `createJudge({assistLevel}) -> {observe(s, events), nextApproach(), result(s)}`. `src/storage.js`: `loadProgress(store)`, `saveBest(store, progress, id, result)`.
- [x] Tests: every threshold of the score table, stars, go-around credit, storage failure; the test pilot completes all four missions.
### Task 3: Sound
`src/audio.js`: `createAudio() -> {start(), update(s), event(e), setMuted(b), quiet(), level()}`.
- [x] Browser check that sound is produced and does not clip.
### Task 4: Haneda, weather visuals, look around
### Task 5: Mission menu, result with breakdown, browser check
