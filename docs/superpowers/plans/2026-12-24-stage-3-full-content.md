# Stormfinal Stage 3 (Đủ nội dung) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** All 12 missions: scored takeoffs, engine failure, rejected takeoff, windshear, single-engine and night landings, and a complete Nội Bài.

**Architecture:** Failures and windshear are part of the deterministic sim. `src/rules/takeoff-judge.js` has the same interface as the landing judge. Night is a weather property that the renderer reads.

**Tech Stack:** unchanged. **Spec:** `docs/superpowers/specs/2026-12-23-stormfinal-design.md` sections 4, 5, 6, 7.

## Global Constraints

Same as stage 2. Missions 9 and 10 must not reveal the failure in title or brief; the first flight has the scripted failure, replays vary between before V1, after V1 and none.

## Review Focus

1. Rejecting a takeoff with nothing wrong: safe, but loses the decision points.
2. Continuing after a failure before V1, or stopping after V1: safe outcomes still lose the decision points.
3. Ignoring a windshear warning and landing anyway: loses the stability points.
4. Single-engine go-around: still controllable.
5. Night with rain and cloud: runway lights visible at minimums.

- [x] Task 1: sim: failures, yaw compensation, windshear, single-engine start, rejected-takeoff autobrake
- [x] Task 2: takeoff judge, twelve missions, prompts and flight director for takeoff and go-around
- [x] Task 3: night, Nội Bài scenery
- [x] Task 4: menu for twelve missions, takeoff results, sound events, browser check
