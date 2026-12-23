/** Registers the service worker, then has it save the scenery of both airports unless the user is saving data. */
export async function keepOffline(ready) {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  try {
    await navigator.serviceWorker.register("./sw.js"); const { active } = await navigator.serviceWorker.ready; await ready;
    if (!navigator.connection?.saveData) active.postMessage("save-scenery");
  } catch (error) { console.warn("Offline play is not available", error); }
}
