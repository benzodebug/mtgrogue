// Roguewalker launcher: serves the built game (dist/) on localhost and opens it in the default browser.
// The page must be cross-origin isolated (Forge needs SharedArrayBuffer), so every response carries COOP/COEP,
// and Scryfall card images go through the same-origin /scryimg proxy (same as vite.config.ts).
// Run: node launcher/serve.mjs [port]   (Roguewalker.bat does this for you)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const port = Number(process.argv[2] ?? 8140);
const url = `http://localhost:${port}/`;

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".rkyv": "application/octet-stream", ".mp3": "audio/mpeg", ".woff2": "font/woff2",
};
const ISOLATION = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp", "Cross-Origin-Resource-Policy": "same-origin" };

const openBrowser = () => process.env.RW_NO_OPEN || exec(`start "" "${url}"`); // tests set RW_NO_OPEN

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, url);
    if (u.pathname.startsWith("/scryimg/")) {
      const up = await fetch("https://cards.scryfall.io" + u.pathname.slice("/scryimg".length) + u.search, {
        headers: { "User-Agent": "Roguewalker/0.0.1 (fan project)", Accept: "image/*" },
      });
      res.writeHead(up.status, { ...ISOLATION, "Content-Type": up.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "public, max-age=604800" });
      return res.end(Buffer.from(await up.arrayBuffer()));
    }
    let file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    if (u.pathname === "/" || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
    const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    const cache = file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache";
    res.writeHead(200, { ...ISOLATION, "Content-Type": type, "Cache-Control": cache, "Content-Length": fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(502, ISOLATION);
    res.end(String(e));
  }
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    // Probably already running from an earlier launch: just open it.
    console.log(`Port ${port} is busy (Roguewalker is probably already running). Opening ${url}`);
    openBrowser();
    setTimeout(() => process.exit(0), 1500);
  } else throw e;
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Roguewalker is running at ${url}`);
  console.log("Keep this window open while you play. Close it to quit.");
  openBrowser();
});
