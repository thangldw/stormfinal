// Flies the built game in Chrome. Needs `npm run build` first. Screenshots go to work/.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { preview } from "vite";

mkdirSync("work", { recursive: true });
const server = await preview({ preview: { port: 4181, strictPort: true }, logLevel: "error" });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const open = async (viewport) => {
  const p = await (await browser.newContext({ viewport })).newPage();
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto("http://localhost:4181/#test"); await p.waitForFunction(() => window.stormfinal?.world); await p.waitForTimeout(600);
  return p;
};
// Follows the flight director with real key presses, like a player with the assists on.
const fly = async (p, shots = {}) => {
  const held = new Set();
  const want = async (key, on) => { if (on && !held.has(key)) { held.add(key); await p.keyboard.down(key); } if (!on && held.has(key)) { held.delete(key); await p.keyboard.up(key); } };
  const pressed = {}; let last = 0;
  for (;;) {
    const v = await p.evaluate(() => { const s = window.stormfinal.s; return { fin: s.finished, h: s.h, vz: s.vz, q: s.q, y: s.y, vy: s.vy, ground: s.onGround, hint: document.querySelector(".hint")?.textContent ?? "", fd: window.stormfinal.fd?.(s), t: s.t }; });
    if (v.fin || v.t > 250) break;
    for (const [name, alt] of Object.entries(shots)) if (!v.ground && v.h < alt) { delete shots[name]; await p.screenshot({ path: `work/${name}.png` }); }
    const now = Date.now();
    for (const [match, key] of [["Thả càng", "g"], ["Flaps", "f"], ["Đặt spoiler", "b"], ["reverse", "r"]]) if (v.hint.includes(match) && now - (pressed[key] ?? 0) > 700) { pressed[key] = now; await p.keyboard.press(key); }
    const flare = !v.ground && v.h < 10.5, ahead = v.y + v.vy * 2.5;
    const gs = (291 - (await p.evaluate(() => window.stormfinal.s.x))) * 0.0524 - v.h;
    const err = Math.max(-0.035, Math.min(0.035, gs * 0.0022)) - 0.0524 - Math.atan2(v.vz, 74);
    await want("s", flare || v.ground);
    await want("ArrowUp", flare ? v.vz < -1.4 && v.q < 0.02 : !v.ground && err * 24 - v.q * 6 > 0.3);
    await want("ArrowDown", !flare && !v.ground && err * 24 - v.q * 6 < -0.3);
    await want("ArrowLeft", v.ground && ahead > 1.5); await want("ArrowRight", v.ground && ahead < -1.5);
    last = now; await p.waitForTimeout(40);
  }
  for (const k of held) await p.keyboard.up(k);
  return last;
};
const landing = async () => {
  const p = await open({ width: 1440, height: 860 }); await p.screenshot({ path: "work/menu.png" });
  await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await p.waitForTimeout(700); await p.screenshot({ path: "work/start.png" });
  await p.evaluate(() => { const s = window.stormfinal.s; const k = (s.h - 165) / Math.tan(0.05236); s.x += k; s.h = 165; }); // join at 540 ft to keep the check short
  const sound = p.evaluate(async () => { let rms = 0, peak = 0; for (let i = 0; i < 60; i++) { const l = window.stormfinal.audio.level(); rms = Math.max(rms, l.rms); peak = Math.max(peak, l.peak); await new Promise((r) => setTimeout(r, 200)); } return { rms, peak }; });
  await fly(p, { mid: 130, short: 45, flare: 9 }); const level = await sound; console.log("sound:", JSON.stringify(level)); assert.ok(level.rms > 0.01 && level.peak < 1, "audible, no clipping");
  await p.waitForSelector(".result"); await p.screenshot({ path: "work/result.png" });
  console.log("landing:", (await p.locator(".result").innerText()).replace(/\n+/g, " | ")); assert.ok(await p.locator(".result.ok").count(), "safe landing");
  assert.equal(await p.locator(".bars li").count(), 6); assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem("stormfinal-progress")).best.first.score > 0), "best saved");
  const t0 = Date.now(); await p.keyboard.press("Enter"); await p.waitForFunction(() => window.stormfinal.s.t > 0 && window.stormfinal.s.t < 2 && !window.stormfinal.s.touched); console.log("restart ms:", Date.now() - t0); assert.ok(Date.now() - t0 < 2000);
  await p.keyboard.down("ArrowUp"); await p.waitForTimeout(200); await p.evaluate(() => window.dispatchEvent(new Event("blur"))); await p.waitForTimeout(200);
  const t1 = await p.evaluate(() => window.stormfinal.s.t); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.stormfinal.s.t), t1, "paused on blur");
  await p.getByRole("button", { name: "Bay tiếp" }).click(); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => window.stormfinal.s.stick.pitch) < 0.05, "key released on blur");
  const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1500 ? requestAnimationFrame(f) : r(n / 1.5); }; f(); })); console.log("fps:", Math.round(fps));
};
const takeoff = async () => {
  const p = await open({ width: 1440, height: 860 });
  await p.getByRole("button", { name: "Bay tự do" }).click(); await p.getByText("Cất cánh", { exact: true }).click(); await p.getByText("Nội Bài 11R").click(); await p.getByRole("button", { name: "Bắt đầu bay" }).click();
  await p.waitForTimeout(400); await p.screenshot({ path: "work/takeoff.png" }); await p.keyboard.down("w");
  await p.waitForFunction(() => window.stormfinal.s.ias > window.stormfinal.s.speeds.vr, null, { timeout: 60000 }); await p.keyboard.down("ArrowUp");
  await p.waitForFunction(() => window.stormfinal.s.theta > 0.17 || window.stormfinal.s.finished, null, { timeout: 20000 }); await p.keyboard.up("ArrowUp"); await p.waitForTimeout(3000); await p.screenshot({ path: "work/climb.png" });
  const v = await p.evaluate(() => ({ h: window.stormfinal.s.h, crashed: window.stormfinal.s.crashed })); console.log("takeoff:", JSON.stringify(v)); assert.ok(!v.crashed && v.h > 1);
};
const small = async () => {
  const p = await open({ width: 900, height: 560 }); await p.getByRole("button", { name: /Gió giật, đường ướt/ }).click(); await p.getByText("Cơ trưởng", { exact: true }).click(); await p.screenshot({ path: "work/small-menu.png" });
  await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = window.stormfinal.s; s.h = 80; s.x = 291 - 80 / 0.0524; }); await p.waitForTimeout(700); await p.screenshot({ path: "work/storm.png" });
};
const clouds = async () => {
  const p = await open({ width: 1280, height: 760 }); await p.getByRole("button", { name: /Minimum/ }).click(); await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await p.waitForTimeout(400); await p.screenshot({ path: "work/cloud.png" });
  await p.evaluate(() => { const s = window.stormfinal.s; Object.assign(s.weather, { cloudBase: 30, visibility: 550 }); s.h = 58; s.x = 291 - 58 / 0.0524; }); await p.waitForTimeout(400);
  assert.match(await p.locator(".hint").innerText(), /bay lại/); await p.screenshot({ path: "work/minimum.png" });
  // With the runway hidden the windshield must be blank: compare columns across the horizon.
  const spread = await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => { const src = document.querySelector(".windshield > canvas"); window.stormfinal.world.render(window.stormfinal.s, 0); const c = document.createElement("canvas"); c.width = 200; c.height = 100; const g = c.getContext("2d"); g.drawImage(src, src.width * 0.2, src.height * 0.35, src.width * 0.6, src.height * 0.3, 0, 0, 200, 100); const d = g.getImageData(0, 0, 200, 100).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } done(hi - lo); }))); console.log("cloud contrast:", spread); assert.ok(spread < 22, "nothing shows through cloud"); await p.keyboard.press("t"); await p.waitForTimeout(300);
  await p.evaluate(() => { window.stormfinal.s.h = 456; window.stormfinal.s.vz = 10; }); await p.waitForFunction(() => window.stormfinal.approach === 2); assert.match(await p.locator(".messages").innerText(), /đúng lúc/); console.log("go-around ok");
  await p.evaluate(() => { const s = window.stormfinal.s; Object.assign(s.weather, { cloudBase: 9000, visibility: 33000, rain: 0 }); s.h = 150; s.x = 291 - 150 / 0.0524; }); await p.mouse.move(500, 200); await p.mouse.down(); await p.mouse.move(760, 200, { steps: 4 }); await p.waitForTimeout(700); await p.screenshot({ path: "work/look.png" }); await p.mouse.up();
};
try { await Promise.all([landing(), takeoff(), small(), clouds()]); assert.deepEqual(errors, [], "no page errors"); console.log("smoke ok"); }
finally { await browser.close(); await server.close(); }
