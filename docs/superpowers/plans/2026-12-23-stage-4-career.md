# Stormfinal Stage 4 (Dễ nghiện) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Ranks and unlocks, a daily challenge, replays, a logbook, touch and gamepad controls, Vietnamese, English and Japanese.

**Architecture:** `src/rules/career.js` and `src/data/daily.js` are pure. `src/replay.js` stores 20 samples a second and rebuilds a state the renderer and instruments already understand. `src/input/inputs.js` merges keyboard, touch and gamepad into the one controls object. All text lives in `src/ui/lang/`.

**Spec:** `docs/superpowers/specs/2026-12-23-stormfinal-design.md` sections 4, 7, 8.

## Rulings

- A mission group opens at its star count **or** when the whole previous group is complete: at the student level one star per mission is typical, so stars alone would lock beginners out.
- Replays store samples, not inputs: seeking is instant and old replays survive changes to the flight model.
- Importing a progress file merges, keeping the better result, so it can never erase progress.

## Review Focus

1. Damaged, foreign or edited progress files; blocked storage or IndexedDB.
2. Day change at UTC midnight during a flight; streak across a missed day; clock set back.
3. Go-around: the replay holds only the last approach.
4. A press that starts a flight must not also act in the flight (gamepad A, Enter).
5. Phone in portrait; two fingers at once; finger leaving the button.
6. Text missing in one language.

- [x] Task 1: career, daily, storage, replay, inputs (pure, tested)
- [x] Task 2: languages
- [x] Task 3: aircraft model, outside and tower cameras, adaptive resolution
- [x] Task 4: menu, result, logbook, replay and touch screens, browser check
