let worker, waiting = new Map(); // url -> [{ done, fail }]
const early = new Map(); // photos asked for before anybody could use them

async function here(url) { const answer = await fetch(url); if (!answer.ok) throw new Error(`${answer.status} ${url}`); return createImageBitmap(await answer.blob(), { colorSpaceConversion: "none" }); }

function start() {
  if (worker !== undefined) return;
  try {
    worker = new Worker(new URL("./photo-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { url, image, error } }) => { const next = waiting.get(url)?.shift(); if (!next) image?.close(); else if (error) next.fail(new Error(error)); else next.done(image); };
    // A browser that cannot run it does the work on the page instead
    worker.onerror = () => { worker = null; const all = waiting; waiting = new Map(); for (const [url, list] of all) for (const { done, fail } of list) here(url).then(done, fail); };
  } catch { worker = null; }
}
function get(url) {
  start(); if (!worker) return here(url);
  return new Promise((done, fail) => { if (!waiting.has(url)) waiting.set(url, []); waiting.get(url).push({ done, fail }); worker.postMessage(url); });
}

/** Asks for photos ahead of time. Each is handed out once. */
export function askEarly(urls) { for (const url of urls) if (!early.has(url)) { const p = get(url); p.catch(() => {}); early.set(url, p); } }
/** The unpacked photo at an address. */
export function photo(url) { const p = early.get(url); early.delete(url); return p ?? get(url); }
