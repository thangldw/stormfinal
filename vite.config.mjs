import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages cannot send headers, so the policy ships as a meta tag in the build.
const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
export default defineConfig({
  base: "./",
  build: { rollupOptions: { output: { manualChunks: (id) => (id.includes("/node_modules/three/") ? "three" : undefined) } }, chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
  plugins: [react(), { name: "csp", apply: "build", transformIndexHtml: { order: "post", handler: (h) => h.replace('<meta charset="utf-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`) } }],
});
