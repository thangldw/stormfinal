import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";

// GitHub Pages cannot send headers, so the policy ships as a meta tag in the build.
const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://gateway.umami.is https://stormfinal-board.bizroll-game.workers.dev; object-src 'none'; base-uri 'self'; form-action 'self'";

/** Writes sw.js with the list of files to keep and a version made from their contents. */
const serviceWorker = { name: "service-worker", apply: "build", closeBundle() {
  for (const f of ["LICENSE", "NOTICE"]) copyFileSync(f, `dist/${f}`);
  const files = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/^dist\//, "")).sort();
  const scenery = files.filter((f) => f.startsWith("scenery/")), shell = files.filter((f) => !f.startsWith("scenery/") && !/(\.woff|LICENSE|NOTICE|sw\.js|social\.jpg)$/.test(f));
  const version = (list, extra = "") => { const h = createHash("sha256").update(extra); for (const f of list) h.update(f).update(readFileSync(`dist/${f}`)); return h.digest("hex").slice(0, 12); };
  const code = readFileSync("src/sw.js", "utf8"), fill = { __SHELL__: JSON.stringify(["./", ...shell.filter((f) => f !== "index.html").map((f) => `./${f}`)]), __SCENERY__: JSON.stringify(scenery.map((f) => `./${f}`)), __SHELL_VERSION__: version(shell, code), __SCENERY_VERSION__: version(scenery) };
  writeFileSync("dist/sw.js", code.replace(/__[A-Z_]+?__/g, (k) => fill[k] ?? k));
} };
export default defineConfig({
  base: "./",
  build: { rollupOptions: { output: { manualChunks: (id) => (id.includes("/node_modules/three/") ? "three" : undefined) } }, chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
  plugins: [react(), serviceWorker, { name: "csp", apply: "build", transformIndexHtml: { order: "post", handler: (h) => h.replace('<meta charset="utf-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`) } }],
});
