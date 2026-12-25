// Takes the pictures of the mission list from the game itself. Usage: node scripts/mission-shots.mjs <url of a preview> <folder for PNG files>
// Then: python scripts/scenery/shots.py <folder> public/missions
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { MISSIONS } from "../src/data/missions.js";
const [, , url, folder, only] = process.argv;
// Side the camera looks from, how far up, height of the aircraft and place along the runway
const VIEW = { first: [0.35, 0.02, 70], departure: [-0.75, -0.02, 34, 2300], heavy: [0.9, 0.12, 55], crosswind: [-0.45, 0.1, 60], night: [0.3, 0.2, 60], "rain-departure": [0.8, -0.04, 26, 2300], minimums: [0.2, 0.0, 48], storm: [-0.8, 0.04, 45], early: [-0.35, 0.0, 30, 2200], "heavy-departure": [0.6, 0.05, 28, 2100], windshear: [-0.6, 0.06, 80], "single-engine": [0.55, 0.12, 50], sunset: [-0.3, 0.0, 60], visual: [0.7, 0.05, 90], fog: [-0.2, 0.02, 32], typhoon: [0.95, 0.02, 50], "one-engine-storm": [-0.95, 0.02, 55], stormfinal: [0.15, 0.08, 45], danang: [0.4, 0.05, 80], "danang-bay": [-0.6, -0.02, 40, 2500], "danang-night": [-0.35, 0.2, 60],
  snow: [0.55, 0.08, 45], "snow-departure": [-0.6, 0.02, 28, 2100], thunder: [-0.5, 0.06, 55], "trip-danang": [0.7, 0.03, 60, 2700], "trip-tokyo": [-0.8, 0.02, 40, 2400], "trip-hanoi": [0.4, 0.06, 45, 2400],
  // Circuits also give the place beside the runway, heading and bank
  "circuit-haneda": [0.75, 0.16, 440, 1500, 3300, 2.6, 0.42], "circuit-danang": [-0.9, 0.1, 420, 4300, -2600, -2.0, -0.42], "circuit-storm": [0.5, 0.1, 420, -2500, 4300, 3.14, 0.12] };
const best = Object.fromEntries(MISSIONS.map((m) => [m.id, { score: 900, stars: 3 }]));
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] }), context = await browser.newContext({ viewport: { width: 1320, height: 800 }, locale: "en-US", reducedMotion: "reduce", serviceWorkers: "block" }), page = await context.newPage();
await page.addInitScript((v) => localStorage.setItem("stormfinal-progress", v), JSON.stringify({ version: 1, best, settings: { graphics: "high" } }));
await page.goto(url); await page.waitForFunction(() => window.stormfinal?.world); await page.evaluate(() => window.stormfinal.world.ready());
for (const m of MISSIONS.toSorted((a, b) => a.runway.localeCompare(b.runway))) {
  if (only && !only.split(",").includes(m.id)) continue;
  await page.locator(`[data-mission="${m.id}"]`).click(); await page.evaluate(() => window.stormfinal.world.ready());
  await page.evaluate(([[yaw, tilt, h, x, y = 0, psi = 0, phi = 0], takeoff, round]) => { const { s, world } = window.stormfinal; s.h = h; s.x = takeoff ? x : 291 - h / 0.0524; s.theta = takeoff ? 0.2 : 0.06; if (takeoff) { s.onGround = false; s.gear = 1; s.vx = 85; } if (round) Object.assign(s, { y, psi, phi, gear: 0, theta: 0.06 }); s.t = 20; world.look(yaw, tilt); }, [VIEW[m.id], m.mode !== "landing", m.mode === "circuit"]);
  await page.waitForTimeout(900);
  const data = await page.evaluate(() => { const { s, world } = window.stormfinal; let out; world.snap(s, "chase", 1320, 440, (c) => { out = c.toDataURL("image/png"); }); return out; });
  writeFileSync(`${folder}/${m.id}.png`, Buffer.from(data.split(",")[1], "base64"));
}
await browser.close();
