// Fetches and unpacks photos away from the game, so that both can go on at the same time.
self.onmessage = async ({ data: url }) => {
  try {
    const answer = await fetch(url); if (!answer.ok) throw new Error(`${answer.status} ${url}`);
    const image = await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none" }); self.postMessage({ url, image }, [image]);
  } catch (error) { self.postMessage({ url, error: String(error) }); }
};
