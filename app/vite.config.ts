import { defineConfig } from "vite";
import { forgeWasm } from "@manabrew/forge-wasm/vite";

// Forge (WASM) needs a cross-origin isolated page (SharedArrayBuffer), so every response carries COOP/COEP.
// Under COEP require-corp, Scryfall's card images can't load cross-origin, so they go through /scryimg (same origin).
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [forgeWasm()],
  server: {
    port: 8130,
    watch: { ignored: ["**/test/out/**"] }, // the test browsers' locked files would crash the watcher
    headers: isolation,
    proxy: {
      "/scryimg": {
        target: "https://cards.scryfall.io",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/scryimg/, ""),
        headers: { "User-Agent": "Roguewalker/0.0.1 (fan project)" },
      },
    },
  },
  preview: { port: 8131, headers: isolation },
  build: { target: "es2022" },
});
