import { validTrack } from "./replay.js";

// Best replays live in IndexedDB. Every failure means "no replay": the game never depends on it.
const open = () => new Promise((done, fail) => {
  const r = indexedDB.open("stormfinal", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("replays");
  r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); r.onblocked = () => fail(new Error("blocked"));
});
async function use(mode, fn) {
  const db = await open();
  try { return await new Promise((done, fail) => { const tx = db.transaction("replays", mode), q = fn(tx.objectStore("replays")); tx.oncomplete = () => done(q.result); tx.onerror = tx.onabort = () => fail(tx.error); }); } finally { db.close(); }
}
export const saveReplay = (id, track) => use("readwrite", (s) => s.put(track, id)).then(() => true, () => false);
export const loadReplay = (id) => use("readonly", (s) => s.get(id)).then((t) => (validTrack(t) ? t : null), () => null);
