import * as THREE from "three";

// Long jobs done a little at a time, so that no picture has to wait for them.

/** Waits for the next picture, or a moment when none are drawn (a hidden tab). */
const nextPicture = () => new Promise((done) => { let over = false; const go = () => { if (!over) { over = true; done(); } }; if (typeof requestAnimationFrame === "function") requestAnimationFrame(go); setTimeout(go, 120); });

/**
 * Runs a generator, stopping at its yields once `budget()` milliseconds of the current picture are spent; `yield "wait"` always stops, and a yielded promise is awaited.
 * Returns false if `wanted()` turned false on the way.
 */
export async function gradually(steps, { budget = () => 4, wanted = () => true, pause = nextPicture, clock = () => performance.now() } = {}) {
  await pause(); let since = clock();
  for (;;) {
    if (!wanted()) { steps.return?.(); return false; }
    const { done, value } = steps.next(); if (done) return true;
    if (typeof value?.then === "function") { await value; since = clock(); continue; }
    if (value === "wait" || clock() - since >= budget()) { await pause(); since = clock(); }
  }
}

/** Rows to send at a time: about half a million pixels, 2 ms on a fast computer. */
export const stripsOf = (width, height, pixels = 524288) => { const rows = Math.max(1, Math.floor(pixels / width)), out = []; for (let y = 0; y < height; y += rows) out.push([y, Math.min(rows, height - y)]); return out; };

/** Sends a photo to the graphics card in strips. A whole 4096 x 4096 one would hold the picture for a tenth of a second. */
export function* upload(renderer, texture) {
  const image = texture.image, { width, height } = image, source = new THREE.Texture(image); source.flipY = false;
  texture.source.dataReady = false; texture.needsUpdate = true; renderer.initTexture(texture); texture.generateMipmaps = false; yield; // room for it, still empty
  const strips = stripsOf(width, height), from = new THREE.Box2(), to = new THREE.Vector2();
  for (const [i, [y, rows]] of strips.entries()) {
    from.min.set(0, y); from.max.set(width, y + rows); texture.generateMipmaps = i === strips.length - 1;
    renderer.copyTextureToTexture(source, texture, from, to.set(0, y)); yield;
  }
  image.close?.();
}
