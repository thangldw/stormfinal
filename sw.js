// Keeps the game playable without a network. The build fills in the two lists and their versions.
const SHELL = ["./","./assets/b612-mono-latin-400-normal-BDgzQEaT.woff2","./assets/be-vietnam-pro-latin-400-normal-PpnXBOrz.woff2","./assets/be-vietnam-pro-latin-600-normal-BZDkUTrt.woff2","./assets/be-vietnam-pro-latin-800-normal-BpHZASpI.woff2","./assets/be-vietnam-pro-vietnamese-400-normal-CRcqvyg1.woff2","./assets/be-vietnam-pro-vietnamese-600-normal-nyU-ZL2p.woff2","./assets/be-vietnam-pro-vietnamese-800-normal-D4LFh2W4.woff2","./assets/index-5W2rsVYV.css","./assets/index-DvPmCLg8.js","./assets/photo-worker-DgrtFSc0.js","./assets/three-DfSgkTWu.js","./favicon.svg","./icon-192.png","./icon-512.png","./icon-maskable.png","./manifest.webmanifest","./missions/circuit-danang.webp","./missions/circuit-haneda.webp","./missions/circuit-storm.webp","./missions/crosswind.webp","./missions/danang-bay.webp","./missions/danang-night.webp","./missions/danang.webp","./missions/departure.webp","./missions/early.webp","./missions/first.webp","./missions/fog.webp","./missions/heavy-departure.webp","./missions/heavy.webp","./missions/minimums.webp","./missions/night.webp","./missions/one-engine-storm.webp","./missions/rain-departure.webp","./missions/single-engine.webp","./missions/snow-departure.webp","./missions/snow.webp","./missions/storm.webp","./missions/stormfinal.webp","./missions/sunset.webp","./missions/thunder.webp","./missions/trip-danang.webp","./missions/trip-hanoi.webp","./missions/trip-tokyo.webp","./missions/typhoon.webp","./missions/visual.webp","./missions/windshear.webp","./support/kofi.png","./support/vietqr.jpg"], SCENERY = ["./scenery/DAD/buildings.bin","./scenery/DAD/far.bin","./scenery/DAD/ground.bin","./scenery/DAD/map0-quick.webp","./scenery/DAD/map0.webp","./scenery/DAD/map1-quick.webp","./scenery/DAD/map1.webp","./scenery/DAD/map2-quick.webp","./scenery/DAD/map2.webp","./scenery/DAD/shapes.json","./scenery/DAD/trees.bin","./scenery/DAD/wet0-quick.webp","./scenery/DAD/wet0.webp","./scenery/DAD/wet1-quick.webp","./scenery/DAD/wet1.webp","./scenery/DAD/wet2-quick.webp","./scenery/DAD/wet2.webp","./scenery/HAN/buildings.bin","./scenery/HAN/far.bin","./scenery/HAN/ground.bin","./scenery/HAN/map0-quick.webp","./scenery/HAN/map0.webp","./scenery/HAN/map1-quick.webp","./scenery/HAN/map1.webp","./scenery/HAN/map2-quick.webp","./scenery/HAN/map2.webp","./scenery/HAN/shapes.json","./scenery/HAN/trees.bin","./scenery/HAN/wet0-quick.webp","./scenery/HAN/wet0.webp","./scenery/HAN/wet1-quick.webp","./scenery/HAN/wet1.webp","./scenery/HAN/wet2-quick.webp","./scenery/HAN/wet2.webp","./scenery/HND/buildings.bin","./scenery/HND/far.bin","./scenery/HND/ground.bin","./scenery/HND/map0-quick.webp","./scenery/HND/map0.webp","./scenery/HND/map1-quick.webp","./scenery/HND/map1.webp","./scenery/HND/map2-quick.webp","./scenery/HND/map2.webp","./scenery/HND/near.json","./scenery/HND/near.webp","./scenery/HND/shapes.json","./scenery/HND/wet0-quick.webp","./scenery/HND/wet0.webp","./scenery/HND/wet1-quick.webp","./scenery/HND/wet1.webp","./scenery/HND/wet2-quick.webp","./scenery/HND/wet2.webp"], SHELL_CACHE = "stormfinal-shell-fe51f53cd717", SCENERY_CACHE = "stormfinal-scenery-39de58e42611";
const known = new Set(SCENERY.map((p) => new URL(p, self.registration.scope).href)), home = self.registration.scope;

self.addEventListener("install", (e) => e.waitUntil((async () => {
  await (await caches.open(SHELL_CACHE)).addAll(SHELL.map((p) => new Request(p, { cache: "reload" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // Other games share this origin, so only this game's old caches may go.
  for (const name of await caches.keys()) if (name.startsWith("stormfinal-") && name !== SHELL_CACHE && name !== SCENERY_CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

async function scenery(request) {
  const cache = await caches.open(SCENERY_CACHE), hit = await cache.match(request.url); if (hit) return hit;
  const answer = await fetch(request.url, { cache: "no-cache" }); // the names stay the same between releases, so ask whether the file changed
  if (answer.status === 200) await cache.put(request.url, answer.clone()).catch(() => {}); // a full disk must not stop the game
  return answer;
}

async function page(request) {
  const saved = () => caches.open(SHELL_CACHE).then((c) => c.match("./")), late = new Promise((done) => setTimeout(done, 4000)).then(saved);
  const fresh = fetch(request).then((r) => (r.ok ? r : Promise.reject(new Error(String(r.status))))).catch(async (error) => (await saved()) ?? Promise.reject(error));
  return (await Promise.race([fresh, late])) ?? fresh;
}

self.addEventListener("fetch", (e) => {
  const { request } = e, url = request.url.split(/[?#]/)[0];
  if (request.method !== "GET" || !url.startsWith(home)) return;
  if (request.mode === "navigate") { if (url === home || url === `${home}index.html`) e.respondWith(page(request)); return; }
  if (known.has(url)) e.respondWith(scenery(request));
  else e.respondWith(caches.open(SHELL_CACHE).then((c) => c.match(url)).then((hit) => hit ?? fetch(request)));
});

// Sent by the page once the first airport is on screen: save both airports, one file at a time.
self.addEventListener("message", (e) => {
  if (e.data !== "save-scenery") return;
  e.waitUntil((async () => { let ok = true; for (const url of known) ok = await scenery(new Request(url)).then((r) => r.ok, () => false) && ok; e.source?.postMessage(ok ? "scenery-saved" : "scenery-incomplete"); })());
});
