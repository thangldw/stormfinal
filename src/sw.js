// Keeps the game playable without a network. The build fills in the two lists and their versions.
const SHELL = __SHELL__, SCENERY = __SCENERY__, SHELL_CACHE = "stormfinal-shell-__SHELL_VERSION__", SCENERY_CACHE = "stormfinal-scenery-__SCENERY_VERSION__";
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
