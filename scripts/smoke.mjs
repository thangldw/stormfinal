// Flies the built game in Chrome. Needs `npm run build` first. Screenshots go to work/.
import assert from "node:assert/strict";
import { mkdirSync, statSync } from "node:fs";
import { chromium } from "playwright-core";
import { preview } from "vite";

mkdirSync("work", { recursive: true });
const only = process.argv.slice(2), port = Number(process.env.PORT) || (only.length ? 4182 : 4181); // `npm run smoke -- phone languages` runs just those
const server = await preview({ preview: { port, strictPort: true }, logLevel: "error" });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
// Enough stars to open every mission, without touching the ones flown here for the first time.
const seeded = { version: 1, best: Object.fromEntries(["departure", "heavy", "crosswind", "night", "rain-departure"].map((id) => [id, { score: 900, stars: 3 }])) };
const open = async (viewport, { saved = seeded, init, ...context } = {}) => {
  const c = await browser.newContext({ viewport, locale: "vi-VN", ...context }); if (saved) await c.addInitScript((v) => { if (!localStorage.getItem("stormfinal-progress")) localStorage.setItem("stormfinal-progress", v); }, JSON.stringify(saved)); if (init) await c.addInitScript(init);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => (m.type() === "error" || m.text().startsWith("Scenery")) && errors.push(m.text()));
  await p.goto(`http://localhost:${port}/#test`); await p.waitForFunction(() => window.stormfinal?.world); await p.evaluate(() => { window.stormfinal.direct = true; return window.stormfinal.world.ready(); }); await p.waitForTimeout(600); // landings here start lined up
  return p;
};
// A flight is held until its airport is in place.
const arrived = (p) => p.waitForFunction(() => !window.stormfinal.world.busy(), null, { timeout: 15000 });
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
// The menu must fit the window: nothing cut off sideways, list and card apart, start button visible.
const fits = async (p) => { const v = await p.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), l = b(".hub .missions"), c = b(".card"), g = b(".card .go"); return { apart: l.right <= c.left || l.bottom <= c.top, inside: [l, c, g, b(".hub header select")].every((r) => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height > 20), wide: document.documentElement.scrollWidth <= innerWidth }; }); assert.ok(v.apart && v.inside && v.wide, JSON.stringify(v)); };
const landing = async () => {
  const p = await open({ width: 1440, height: 860 }); await p.screenshot({ path: "work/menu.png" }); await fits(p);
  await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p); await p.waitForTimeout(700); await p.screenshot({ path: "work/start.png" });
  await p.evaluate(() => { const s = window.stormfinal.s; const k = (s.h - 165) / Math.tan(0.05236); s.x += k; s.h = 165; }); // join at 540 ft to keep the check short
  const sound = p.evaluate(async () => { let rms = 0, peak = 0; for (let i = 0; i < 60; i++) { const l = window.stormfinal.audio.level(); rms = Math.max(rms, l.rms); peak = Math.max(peak, l.peak); await new Promise((r) => setTimeout(r, 200)); } return { rms, peak }; });
  await fly(p, { mid: 130, short: 45, flare: 9 }); const level = await sound; console.log("sound:", JSON.stringify(level)); assert.ok(level.rms > 0.01 && level.peak < 1, "audible, no clipping");
  await p.waitForSelector(".result"); await p.screenshot({ path: "work/result.png" });
  console.log("landing:", (await p.locator(".result").innerText()).replace(/\n+/g, " | ")); assert.ok(await p.locator(".result.ok").count(), "safe landing");
  assert.equal(await p.locator(".bars li").count(), 6); assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem("stormfinal-progress")).best.first.score > 0), "best saved");
  await p.getByRole("button", { name: "Xem lại", exact: true }).click(); await p.waitForSelector(".replay"); const seek = (back) => p.evaluate((back) => { const i = document.querySelector(".graph input"); i.value = i.max - back; i.dispatchEvent(new Event("input", { bubbles: true })); }, back);
  const down = await p.evaluate(() => window.stormfinal.replay.track.events.find((e) => e.type === "touchdown").t); const end = await p.evaluate(() => Number(document.querySelector(".graph input").max));
  await seek(end - down + 5); await p.waitForTimeout(500); await p.screenshot({ path: "work/replay-chase.png" }); await p.getByRole("button", { name: "Đài chỉ huy" }).click(); await seek(end - down + 1); await p.waitForTimeout(600); await p.screenshot({ path: "work/replay-tower.png" });
  await p.getByRole("button", { name: "Buồng lái" }).click(); await seek(2); await p.waitForFunction(() => !window.stormfinal.replay.playing); await p.screenshot({ path: "work/replay-cockpit.png" }); await p.getByRole("button", { name: "Đóng" }).click(); assert.ok(await p.locator(".result").count()); console.log("replay ok");
  const t0 = Date.now(); await p.keyboard.press("Enter"); await p.waitForFunction(() => window.stormfinal.s.t > 0 && window.stormfinal.s.t < 2 && !window.stormfinal.s.touched); console.log("restart ms:", Date.now() - t0); assert.ok(Date.now() - t0 < 2000);
  await p.keyboard.down("ArrowUp"); await p.waitForTimeout(200); await p.evaluate(() => window.dispatchEvent(new Event("blur"))); await p.waitForTimeout(200);
  const t1 = await p.evaluate(() => window.stormfinal.s.t); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.stormfinal.s.t), t1, "paused on blur");
  await p.getByRole("button", { name: "Bay tiếp" }).click(); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => window.stormfinal.s.stick.pitch) < 0.05, "key released on blur");
  const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1500 ? requestAnimationFrame(f) : r(n / 1.5); }; f(); })); console.log("fps:", Math.round(fps));
};
const start = async (p, name) => { await p.getByRole("button", { name }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `work/hub-${String(name).replace(/\W+/g, "")}.png` }); await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p); await p.waitForTimeout(400); };
// Free takeoff at Nội Bài: full power, rotate, gear up, climb thrust, then the scored result.
const takeoff = async () => {
  const p = await open({ width: 1440, height: 860 });
  await p.getByRole("button", { name: "Bay tự do" }).click(); await p.getByText("Cất cánh", { exact: true }).click(); await p.getByText("Nội Bài 11R", { exact: true }).click(); await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p);
  await p.waitForTimeout(400); await p.screenshot({ path: "work/takeoff.png" }); await p.keyboard.down("w"); await p.waitForTimeout(3000); await p.evaluate(() => { window.stormfinal.s.vx = 50; });
  await p.waitForFunction(() => window.stormfinal.s.ias > window.stormfinal.s.speeds.vr, null, { timeout: 60000 }); await p.keyboard.up("w"); await p.keyboard.down("ArrowUp");
  await p.waitForFunction(() => window.stormfinal.s.theta > 0.17 || window.stormfinal.s.finished, null, { timeout: 20000 }); await p.keyboard.up("ArrowUp"); await p.waitForFunction(() => window.stormfinal.s.h > 10, null, { timeout: 20000 }); await p.keyboard.press("g"); await p.screenshot({ path: "work/climb.png" }); await p.evaluate(() => { window.stormfinal.s.h = 200; });
  await p.waitForFunction(() => window.stormfinal.s.turning, null, { timeout: 40000 }); await p.keyboard.down("s"); await p.waitForTimeout(500); await p.keyboard.up("s");
  // The departure turn at Nội Bài is to the right: bank, then roll out on the new heading
  await p.keyboard.down("ArrowRight"); await p.waitForFunction(() => window.stormfinal.s.phi > 0.35, null, { timeout: 20000 }); await p.keyboard.up("ArrowRight");
  await p.waitForFunction(() => window.stormfinal.s.psi > window.stormfinal.s.turnTo - 0.17, null, { timeout: 40000 }); await p.keyboard.down("ArrowLeft"); await p.waitForFunction(() => window.stormfinal.s.phi < 0.02, null, { timeout: 20000 }); await p.keyboard.up("ArrowLeft");
  await p.evaluate(() => { window.stormfinal.s.h = 480; });
  await p.waitForSelector(".result", { timeout: 40000 }); await p.screenshot({ path: "work/takeoff-result.png" }); console.log("takeoff:", (await p.locator(".result").innerText()).replace(/\n+/g, " | ")); assert.ok(await p.locator(".result.ok").count()); assert.equal(await p.locator(".bars li").count(), 5);
};
// Mission 9: the engine fails before V1; the prompt says to stop, and stopping is scored and saved.
const reject = async () => {
  const p = await open({ width: 1280, height: 760 }); await start(p, /Chuyến sớm/); await p.keyboard.down("w");
  await p.evaluate(() => { window.stormfinal.s.vx = 45; }); // skip the slow part of the roll
  const steer = setInterval(async () => { try { const a = await p.evaluate(() => window.stormfinal.s.y + window.stormfinal.s.vy * 2.5); await p.keyboard[a > 1.5 ? "down" : "up"]("ArrowLeft"); await p.keyboard[a < -1.5 ? "down" : "up"]("ArrowRight"); } catch { /* page closed */ } }, 80);
  await p.waitForFunction(() => window.stormfinal.s.failedBeforeV1, null, { timeout: 60000 }); await p.waitForTimeout(250); assert.match(await p.locator(".hint").innerText(), /hủy cất cánh/); await p.screenshot({ path: "work/engine-fail.png" });
  await p.keyboard.up("w"); await p.keyboard.down("s"); await p.keyboard.down("Space"); await p.waitForFunction(() => window.stormfinal.s.lever < 0.05); await p.keyboard.press("r");
  await p.waitForSelector(".result", { timeout: 40000 }); clearInterval(steer); await p.screenshot({ path: "work/reject-result.png" }); console.log("reject:", (await p.locator(".result").innerText()).replace(/\n+/g, " | "));
  assert.match(await p.locator(".result").innerText(), /Đã dừng/); assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem("stormfinal-progress")).best.early.score > 0));
};
const night = async () => {
  const p = await open({ width: 1280, height: 760 });
  const join = (h) => p.evaluate((h) => { const s = window.stormfinal.s; s.h = h; s.x = 291 - h / 0.0524; }, h);
  await start(p, /về đêm/); await join(300); await p.waitForTimeout(600); await p.screenshot({ path: "work/night-far.png" }); await join(60); await p.waitForTimeout(600); await p.screenshot({ path: "work/night-near.png" });
  await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Về menu" }).click(); await start(p, /^Một động cơ(?! trong)/); await join(180); await p.waitForTimeout(600); await p.screenshot({ path: "work/night-haneda.png" });
  await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Về menu" }).click(); await start(p, "Windshear"); await p.evaluate(() => { const s = window.stormfinal.s; s.x = s.shear.x - s.shear.radius; s.h = (291 - s.x) * 0.0524; });
  await p.waitForFunction(() => window.stormfinal.s.windshear, null, { timeout: 15000 }); await p.waitForTimeout(200); assert.match(await p.locator(".hint").innerText(), /WINDSHEAR/); await p.screenshot({ path: "work/windshear.png" }); await p.keyboard.press("t"); await p.waitForTimeout(300); assert.match(await p.locator(".hint").innerText(), /Giữ mũi cao/); console.log("windshear ok");
};
const small = async () => {
  const p = await open({ width: 900, height: 560 }); await p.getByRole("button", { name: /Gió giật, đường ướt/ }).click(); await p.locator("fieldset").getByText("Cơ trưởng", { exact: true }).click(); await p.screenshot({ path: "work/small-menu.png" }); await fits(p);
  await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = window.stormfinal.s; s.h = 80; s.x = 291 - 80 / 0.0524; }); await p.waitForTimeout(700); await p.screenshot({ path: "work/storm.png" });
};
const clouds = async () => {
  const p = await open({ width: 1280, height: 760 }); await p.getByRole("button", { name: /Minimum/ }).click(); await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p); await p.waitForTimeout(400); await p.screenshot({ path: "work/cloud.png" });
  await p.evaluate(() => { const s = window.stormfinal.s; Object.assign(s.weather, { cloudBase: 30, visibility: 550 }); s.h = 58; s.x = 291 - 58 / 0.0524; }); await p.waitForTimeout(400);
  assert.match(await p.locator(".hint").innerText(), /bay lại/); await p.screenshot({ path: "work/minimum.png" });
  // With the runway hidden the windshield must be blank: compare columns across the horizon, inside one pane.
  const spread = await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => { const src = document.querySelector(".windshield > canvas"); window.stormfinal.world.render(window.stormfinal.s, 0); const c = document.createElement("canvas"); c.width = 200; c.height = 100; const g = c.getContext("2d"); g.drawImage(src, src.width * 0.22, src.height * 0.2, src.width * 0.42, src.height * 0.17, 0, 0, 200, 100); const d = g.getImageData(0, 0, 200, 100).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } done(hi - lo); }))); console.log("cloud contrast:", spread); assert.ok(spread < 22, "nothing shows through cloud"); await p.keyboard.press("t"); await p.waitForTimeout(300);
  await p.evaluate(() => { window.stormfinal.s.h = 456; window.stormfinal.s.vz = 10; }); await p.waitForFunction(() => window.stormfinal.approach === 2); assert.match(await p.locator(".messages").innerText(), /đúng lúc/); console.log("go-around ok");
  await p.evaluate(() => { const s = window.stormfinal.s; Object.assign(s.weather, { cloudBase: 9000, visibility: 33000, rain: 0 }); s.h = 150; s.x = 291 - 150 / 0.0524; }); await p.mouse.move(500, 200); await p.mouse.down(); await p.mouse.move(760, 200, { steps: 4 }); await p.waitForTimeout(700); await p.screenshot({ path: "work/look.png" }); await p.mouse.up();
};
// A phone held sideways: two fingers at once, buttons, then upright.
const phone = async () => {
  const p = await open({ width: 844, height: 390 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), cdp = await p.context().newCDPSession(p); await p.screenshot({ path: "work/phone-menu.png" }); await fits(p);
  await p.getByRole("button", { name: "Bắt đầu bay" }).tap(); await arrived(p); await p.waitForSelector(".touch"); await p.waitForTimeout(500); assert.ok(await p.locator('.pads button.glow').first().isVisible(), "the wanted button lights up"); await p.screenshot({ path: "work/phone.png" });
  const middle = async (q) => { const b = await p.locator(q).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; }, stick = await middle(".stick"), lever = await middle(".lever");
  const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  await p.evaluate(() => { window.stormfinal.s.h = 25; window.stormfinal.s.x = 0; });
  await touch("touchStart", [stick.x, stick.y, 1]); await touch("touchMove", [stick.x + 40, stick.y - 30, 1]); await touch("touchStart", [stick.x + 40, stick.y - 30, 1], [lever.x, lever.b.y + lever.b.height - 4, 2]); await p.waitForTimeout(250);
  const v = await p.evaluate(() => { const { s } = window.stormfinal; return { roll: s.stick.roll, pitch: s.stick.pitch, lever: s.lever, auto: s.autothrust }; }); assert.ok(v.roll > 0.2 && v.pitch > 0.2 && v.lever === 0 && !v.auto, JSON.stringify(v));
  await touch("touchEnd"); await p.waitForTimeout(400); assert.ok(Math.abs(await p.evaluate(() => window.stormfinal.s.stick.roll)) < 0.05);
  await p.getByRole("button", { name: /^FLAPS \+/ }).tap(); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => window.stormfinal.s.flaps), 3);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); const t = await p.evaluate(() => window.stormfinal.s.t); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => window.stormfinal.s.t), t, "upright phone holds the flight"); assert.ok(await p.locator(".upright").isVisible()); await p.screenshot({ path: "work/phone-upright.png" }); await p.reload(); await p.waitForFunction(() => window.stormfinal?.world); await p.waitForTimeout(500); await p.screenshot({ path: "work/phone-menu-upright.png" }); await fits(p); console.log("phone ok");
};
// A new player: locked missions, language choice kept, daily flight, logbook, export and import, gamepad.
const career = async () => {
  const p = await open({ width: 1280, height: 860 }, { saved: null, locale: "en-GB", init: () => { window.pad = null; navigator.getGamepads = () => [window.pad]; window.press = (i, on = true) => { window.pad ??= { connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }; } });
  assert.equal(await p.locator(".missions .locked li").count(), 27); await p.getByRole("button", { name: /Today/ }).click(); await p.waitForTimeout(500); await p.screenshot({ path: "work/menu-en.png" });
  await p.getByLabel("Language").selectOption("ja"); await p.reload(); await p.waitForFunction(() => window.stormfinal?.world); assert.match(await p.locator(".hub").innerText(), /今日のチャレンジ/); assert.equal(await p.evaluate(() => document.documentElement.lang), "ja"); await p.screenshot({ path: "work/menu-ja.png" });
  await p.evaluate(() => window.press(9)); await p.waitForSelector(".phase-flying"); await arrived(p); await p.waitForTimeout(200); await p.evaluate(() => { window.press(9, false); window.press(3); window.pad.axes[0] = 1; }); await p.waitForTimeout(400);
  const v = await p.evaluate(() => [window.stormfinal.s.gearDown, window.stormfinal.s.stick.roll]); assert.ok(v[0] && v[1] > 0.3, "gamepad flies"); await p.evaluate(() => { window.pad = null; window.stormfinal.s.h = -2; window.stormfinal.s.x = -900; });
  await p.waitForSelector(".result.bad"); await p.screenshot({ path: "work/result-ja.png" }); await p.getByRole("button", { name: "別のフライトを選ぶ" }).click(); await p.getByRole("button", { name: "フライト記録" }).click();
  await p.locator('input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") }); await p.waitForFunction(() => /ではありません/.test(document.querySelector('[role="status"]').textContent));
  await p.locator('input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ game: "stormfinal", ...seeded })) }); await p.waitForFunction(() => /統合/.test(document.querySelector('[role="status"]').textContent)); await p.screenshot({ path: "work/logbook-ja.png" });
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "記録を書き出す" }).click()]); assert.equal(file.suggestedFilename(), "stormfinal-progress.json"); await p.getByRole("button", { name: "閉じる" }).click(); assert.equal(await p.locator(".missions .locked li").count(), 6); console.log("career ok");
};
// Saves everything on the first visit, then the server goes away and both airports still fly.
const offline = async () => {
  const own = await preview({ preview: { port: port + 40, strictPort: true }, logLevel: "error" }), c = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: "vi-VN" }), p = await c.newPage(), url = `http://localhost:${port + 40}/`;
  await p.addInitScript(() => { navigator.serviceWorker.addEventListener("message", (e) => { window.saved = e.data; }); caches.open("another-game"); });
  await p.goto(`${url}#test`); await p.waitForFunction(() => window.saved, null, { timeout: 30000 }); assert.equal(await p.evaluate(() => window.saved), "scenery-saved");
  const names = await p.evaluate(() => caches.keys()); assert.ok(names.includes("another-game"), "leaves other games' files alone"); assert.equal(names.length, 3);
  await own.close(); await assert.rejects(fetch(url), "the server is gone");
  await p.close(); const q = await c.newPage(); q.on("pageerror", (e) => errors.push(e.message)); q.on("console", (m) => m.text().startsWith("Scenery") && errors.push(m.text()));
  await q.goto(`${url}#test`); await q.waitForFunction(() => window.stormfinal?.world); await q.getByRole("button", { name: "Bay tự do" }).click();
  for (const name of [/Nội Bài/, /Đà Nẵng/, /Haneda/]) { await q.locator(".free").getByRole("button", { name }).or(q.locator(".free label").filter({ hasText: name })).first().click(); await q.evaluate(() => window.stormfinal.world.ready()); }
  await q.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(q); await q.waitForSelector(".phase-flying"); await q.waitForTimeout(500); await q.screenshot({ path: "work/offline.png" }); await c.close(); console.log("offline ok");
};
// The storm ladder, then a picture and a clip of the touchdown, then the same flight as a link for a friend.
const share = async () => {
  const p = await open({ width: 1440, height: 860 }); await start(p, "Leo bão"); assert.match(await p.locator(".messages").innerText(), /Nấc 1/); assert.equal(await p.evaluate(() => window.stormfinal.level), 1);
  await p.evaluate(() => { const s = window.stormfinal.s, k = (s.h - 165) / Math.tan(0.05236); s.x += k; s.h = 165; }); await fly(p, { ladder: 60 }); await p.waitForSelector(".result.ok"); await p.waitForTimeout(300); await p.screenshot({ path: "work/ladder-result.png" });
  const passed = await p.getByRole("button", { name: /Lên nấc 2/ }).count(); console.log("ladder:", (await p.locator(".result").innerText()).replace(/\n+/g, " | ").slice(0, 160)); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("stormfinal-progress")).ladder), passed);
  await p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; }); await p.getByRole("button", { name: "Thách đấu bạn bè" }).click(); await p.waitForFunction(() => window.copied); const link = (await p.evaluate(() => window.copied)).match(/http\S+/)[0]; console.log("link length:", link.length); assert.ok(link.length < 2600);
  await p.getByRole("button", { name: "Ảnh và clip" }).click(); await p.waitForSelector(".moment"); const image = p.getByRole("button", { name: "Tải ảnh" }); await image.waitFor(); const [jpg] = await Promise.all([p.waitForEvent("download"), image.click()]); await jpg.saveAs("work/moment.jpg"); await p.screenshot({ path: "work/moment.png" });
  await p.getByRole("button", { name: "Quay clip" }).click(); const done = p.getByRole("button", { name: "Tải clip" }); await done.waitFor({ timeout: 30000 }); const [clip] = await Promise.all([p.waitForEvent("download"), done.click()]); await clip.saveAs(`work/${clip.suggestedFilename()}`); const { size } = statSync(`work/${clip.suggestedFilename()}`); console.log("clip:", clip.suggestedFilename(), size); assert.ok(size > 200000);
  await p.getByRole("button", { name: "Đóng" }).click(); assert.ok(await p.locator(".result").count()); await p.close();
  const c = await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: "vi-VN" }), q = await c.newPage(); q.on("pageerror", (e) => errors.push(e.message)); await q.goto(link.replace("/#", "/?test#")); await q.waitForFunction(() => window.stormfinal?.world); await q.evaluate(() => window.stormfinal.world.ready()); await q.waitForTimeout(500); assert.match(await q.locator(".card").innerText(), /Có người vừa đạt/); await q.screenshot({ path: "work/challenge.png" });
  await q.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(q); await q.waitForTimeout(1200); assert.ok(await q.evaluate(() => window.stormfinal.ghost && window.stormfinal.dare.level === 1)); await q.screenshot({ path: "work/challenge-fly.png" });
  await q.evaluate(() => { window.stormfinal.s.h = -2; }); await q.waitForSelector(".result.bad"); assert.match(await q.locator(".result").innerText(), /Thua/); await q.goto(`http://localhost:${port}/#c=broken`); await q.reload(); await q.waitForSelector(".card"); assert.match(await q.locator(".card").innerText(), /bị hỏng/); assert.ok(await q.locator(".card .go").isDisabled()); await c.close(); console.log("share ok");
};
// The flight deck with a mouse: the speed knob and A/THR.
const deck = async () => {
  const p = await open({ width: 1440, height: 860 }); await start(p, "Bay tự do"); const state = (k) => p.evaluate((k) => window.stormfinal.s[k], k);
  const aim = async (act) => { const at = await p.evaluate((act) => { const w = window.stormfinal.world; let x = 0, y = 0, n = 0; for (let j = 0; j < 172; j++) for (let i = 0; i < 288; i++) if (w.pick((i + 0.5) / 288, (j + 0.5) / 172) === act) { x += i; y += j; n++; } return n && [(x / n + 0.5) * 5, (y / n + 0.5) * 5]; }, act); assert.ok(at, `${act} can be reached`); await p.mouse.move(...at); await p.waitForTimeout(80); return at; }, click = async (act) => { await aim(act); assert.ok(await p.locator(".tip").isVisible()); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); };
  await click("speedUp"); await click("speedUp"); await click("speedDown"); assert.ok(Math.abs(await state("speedOffset") - 0.5144) < 0.01, "one knot up"); assert.ok(await state("autothrust")); await click("athr"); assert.equal(await state("autothrust"), false); await p.screenshot({ path: "work/deck-ahead.png" });
  assert.equal(await p.getByRole("button", { name: /bệ điều khiển/ }).count(), 0); await p.mouse.move(720, 700); await p.mouse.move(700, 200); assert.ok(await p.locator(".tip").isHidden()); console.log("deck ok");
};
// A computer too slow for the full picture: the game simplifies it by itself, and the setting in the menu wins over that.
const graphics = async () => {
  const p = await open({ width: 1280, height: 800 }), level = () => p.evaluate(() => window.stormfinal.world.cost().level), pick = async (name) => { await p.locator(".card .scroll").getByText(name, { exact: true }).last().click(); await p.evaluate(() => window.stormfinal.world.ready()); await p.waitForTimeout(300); };
  await p.evaluate(() => { const w = window.stormfinal.world, r = w.render, cost = { high: 45, medium: 35, low: 1 }; w.render = (...a) => { const t = performance.now(); r.apply(w, a); while (performance.now() - t < cost[w.cost().level]); }; });
  await p.waitForFunction(() => window.stormfinal.world.cost().level === "low", null, { timeout: 20000 }); await p.getByText("Cách điều khiển", { exact: true }).first().click(); await p.screenshot({ path: "work/graphics.png" });
  await pick("Cao"); assert.equal(await level(), "high"); await pick("Nhẹ"); assert.equal(await level(), "low"); await p.reload(); await p.waitForFunction(() => window.stormfinal?.world?.cost().level === "low"); await p.evaluate(() => window.stormfinal.world.ready()); await p.waitForTimeout(500); await p.screenshot({ path: "work/graphics-low.png" }); console.log("graphics ok");
};
// Support: a button in the menu, one line after a good flight, once a day, and "don't remind me" is final.
const support = async () => {
  const flown = { ...seeded, log: { flights: 5, landings: 4, takeoffs: 1 }, settings: { help: "student" } }, p = await open({ width: 1280, height: 860 }, { saved: flown });
  await p.getByRole("button", { name: "Mời tôi ly cà phê" }).click(); await p.waitForTimeout(400); const box = p.locator("dialog.support"); assert.equal(await box.locator("img").evaluateAll((l) => l.filter((i) => i.naturalWidth > 100).length), 2); assert.match(await box.locator("a.give").nth(1).getAttribute("href"), /ko-fi\.com\/thangldw$/); await p.screenshot({ path: "work/support.png" });
  assert.equal(await box.locator("section:visible").count(), 1); assert.ok(await box.getByText("Lưu ảnh QR", { exact: true }).isVisible(), "a Vietnamese player sees the bank code first"); await box.getByRole("button", { name: "Quốc tế" }).click(); assert.ok(await box.getByText("Mở Ko-fi").isVisible()); assert.equal(await box.locator("section:visible").count(), 1); await p.screenshot({ path: "work/support-world.png" });
  await p.keyboard.press("Escape"); await box.waitFor({ state: "detached", timeout: 3000 }); assert.equal(await p.locator(".support-line").count(), 0);
  const land = async () => { await p.evaluate(() => { const g = window.stormfinal, s = g.s, k = (s.h - 165) / Math.tan(0.05236); s.x += k; s.h = 165; }); await fly(p); await p.waitForSelector(".result.ok"); await p.waitForTimeout(300); };
  await start(p, "Chuyến đầu tiên"); assert.equal(await p.locator(".support-open").count(), 0); await land(); console.log("support flight:", (await p.locator(".result .total").innerText()).replace(/\n+/g, " "), await p.locator(".result .stars, .result [aria-label]").first().getAttribute("aria-label")); const line = p.locator(".support-line"); assert.equal(await line.count(), 1); await line.scrollIntoViewIfNeeded(); await p.screenshot({ path: "work/support-line.png" });
  await line.getByRole("button", { name: "Mời cà phê" }).click(); await p.waitForTimeout(200); await p.locator("dialog.support h2").click(); await p.keyboard.press("Enter"); await p.waitForTimeout(200); assert.ok(await p.locator(".result").count(), "Enter in the dialog does not start a flight"); if (await box.count()) await p.keyboard.press("Escape"); await box.waitFor({ state: "detached", timeout: 3000 });
  await line.getByRole("button", { name: "Không nhắc lại" }).click(); assert.equal(await line.count(), 0); assert.equal(await p.evaluate(() => localStorage.getItem("thangldw-support:prompt-muted")), "1"); console.log("support ok");
};
// The real address, served from this build: what would be counted, caught before it leaves the browser.
const counts = async () => {
  const sent = [], site = "https://thangldw.github.io/stormfinal/", c = await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: "vi-VN", serviceWorkers: "block" });
  await c.route("**/*", async (r) => { const u = r.request().url(); if (u.startsWith("https://gateway.umami.is/")) { if (r.request().method() === "POST") sent.push(r.request().postDataJSON().payload); return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: {} }); } return u.startsWith(site) ? r.fulfill({ response: await r.fetch({ url: u.replace(site, `http://localhost:${port}/`) }) }) : r.abort(); });
  await c.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  const p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text())); await p.goto(`${site}?test`); await p.waitForFunction(() => window.stormfinal?.world); await p.evaluate(() => window.stormfinal.world.ready());
  const names = () => sent.map((e) => [e.name ?? "visit", e.data?.how ?? e.data?.channel ?? e.data?.source ?? e.data?.mission].filter(Boolean).join(" ")), until = async (n) => { for (let i = 0; i < 50 && sent.length < n; i++) await p.waitForTimeout(100); assert.equal(sent.length, n, names().join(", ")); };
  await until(1); await p.getByRole("button", { name: "Mời tôi ly cà phê" }).click(); await p.evaluate(() => { for (const a of document.querySelectorAll("dialog a")) { a.removeAttribute("href"); a.click(); } }); await p.keyboard.press("Escape"); await until(4);
  const go = async () => { await p.getByRole("button", { name: "Bắt đầu bay" }).click(); await arrived(p); await p.waitForTimeout(300); }; await go(); await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Về menu" }).click(); await until(6);
  await go(); await p.evaluate(() => { window.stormfinal.s.h = -2; window.stormfinal.s.x = -900; }); await p.waitForSelector(".result.bad"); await until(8); await p.getByRole("button", { name: "Bay lại" }).click(); await until(9);
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide"))); await until(10); console.log("counts:", names().join(", "));
  assert.deepEqual(names(), ["visit", "support_open menu", "support_click vn_qr_save", "support_click kofi", "flight_start first", "flight_end menu", "flight_start first", "flight_end failed", "flight_start first", "flight_end closed"]); assert.ok(["vector", "base", "above-1000"].includes(sent[5].data.phase), sent[5].data.phase); assert.ok(sent.every((e) => e.url === "/stormfinal/")); await c.close();
};
const all = { counts, support, graphics, share, deck, landing, takeoff, small, clouds, reject, night, phone, career, offline };
try { await Promise.all((only.length ? only : Object.keys(all)).map((k) => all[k]())); assert.deepEqual(errors, [], "no page errors"); console.log("smoke ok"); }
finally { await browser.close(); await server.close(); }
