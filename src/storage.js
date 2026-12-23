const KEY = "stormfinal-progress";
const empty = () => ({ version: 1, best: {}, settings: {}, saved: true });

export function loadProgress(store) {
  try {
    const data = JSON.parse(store.getItem(KEY));
    if (data?.version !== 1) return empty();
    const best = {};
    for (const [id, b] of Object.entries(data.best ?? {})) if (Number.isFinite(b?.score) && Number.isFinite(b?.stars)) best[id] = { score: b.score, stars: b.stars };
    return { ...empty(), best, settings: data.settings && typeof data.settings === "object" ? data.settings : {} };
  } catch { return empty(); }
}

export function saveProgress(store, progress) {
  const { version, best, settings } = progress;
  try { store.setItem(KEY, JSON.stringify({ version, best, settings })); return { ...progress, saved: true }; } catch { return { ...progress, saved: false }; }
}

export function saveBest(store, progress, id, { score, stars }) {
  const old = progress.best[id];
  if (old && old.score >= score) return progress;
  return saveProgress(store, { ...progress, best: { ...progress.best, [id]: { score, stars } } });
}
