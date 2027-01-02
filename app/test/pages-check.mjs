// Checks the game the way a plain web host serves it: under a sub-path, without any special headers. Opens it as a new
// visitor in headless Chrome, begins a run, opens the packs, starts the first duel, and looks at pictures, mana symbols and sounds.
// Run: node test/pages-check.mjs     (builds the site version first, so it never looks at an old one)
//  or: node test/pages-check.mjs https://<name>.github.io/<repo>/     (the live site)
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const out = path.resolve("test/out"), root = path.join(out, "pages"), BASE = "/mtgrogue/", PORT = 8151, DBG = Number(process.env.RW_DBG ?? 9351); // another port lets two sites be checked at once
const SITE = process.argv[2] ?? `http://localhost:${PORT}${BASE}`;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
if (!process.argv[2]) execSync("npx vite build --base=/mtgrogue/ --outDir test/out/pages", { stdio: "ignore" });
const missing = [];
const server = process.argv[2] ? null : http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, SITE).pathname);
  const file = path.normalize(path.join(root, p.slice(BASE.length) || "index.html"));
  if (!p.startsWith(BASE) || !file.startsWith(root) || !fs.existsSync(file)) { missing.push(p); res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT);

const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const profile = fs.mkdtempSync(path.join(out, "profile-pages-")); // a new visitor every time
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], errors = [], failed = [];
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) problems.push(what); };
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0, bytes = 0;
  const pending = new Map();
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
    if (d.method === "Network.responseReceived" && d.params.response.status >= 400) failed.push(`${d.params.response.status} ${d.params.response.url}`);
    if (d.method === "Network.loadingFinished") bytes += d.params.encodedDataLength;
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (e) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (e, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await js(e)) return true; return false; };
  const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const shot = async (n) => fs.writeFileSync(path.join(out, `pages-${n}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
  await send("Page.navigate", { url: SITE });
  check(await until(`window.crossOriginIsolated && !!window.__rw`, 40000), `the game starts, isolated by the service worker (${secs()})`);
  check(/not approved\/endorsed by wizards/i.test(await js("document.body.innerText")), "the notice shows");
  await shot("title");
  check(await js(`Promise.all([document.fonts.load('700 20px "Rogue"', "A1"), document.fonts.load('16px "Alegreya Sans"')]).then((f) => f.every((x) => x.length))`), "the lettering is there");
  await click('[data-do="heroes"]');
  check(await until(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 120000), `the rules engine is ready (${secs()})`);
  check(await until(`[...document.querySelectorAll("#select img")].filter(i => i.complete && i.naturalWidth > 0).length >= 5`, 20000), "portraits and cards show");
  await shot("select");
  for (const [w, h] of [[1920, 950], [1500, 855], [1430, 864], [1387, 772], [1366, 650], [1280, 720], [800, 900], [390, 800]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    // every character's page, the tallest one counts
    const r = await js(`(async () => { let worst = null; for (const id of [...document.querySelectorAll(".slot")].map((s) => s.dataset.id)) { document.querySelector('.slot[data-id="' + id + '"]').click(); await new Promise((r) => setTimeout(r, 40)); const one = (() => { const b = document.querySelector('[data-do="begin"]').getBoundingClientRect(), i = document.querySelector(".hero-info"); return { bottom: Math.round(b.bottom), edge: innerHeight, wide: i.scrollWidth - i.clientWidth, page: document.querySelector("#select").scrollWidth - document.querySelector("#select").clientWidth, id }; })(); if (!worst || one.bottom > worst.bottom || one.wide > 0 || one.page > 0) worst = one; } return worst; })()`);
    check(r.wide <= 0 && r.page <= 0 && (w < 1000 || r.bottom <= r.edge), `select fits ${w}x${h} ${JSON.stringify(r)}`);
    // and the panel has the same size and layout for all of them
    const sizes = await js(`(async () => { const all = {}; for (const id of [...document.querySelectorAll(".slot")].map((s) => s.dataset.id)) { document.querySelector('.slot[data-id="' + id + '"]').click(); await new Promise((r) => setTimeout(r, 40)); const k = [".hero", ".blurb", ".facts", ".relic-card", ".sig-cards", ".sig-card", '[data-do="begin"]'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => Math.round(x)).join(","); }).join(" "); (all[k] ??= []).push(id); } return all; })()`);
    check(Object.keys(sizes).length === 1, `one panel size for every character ${w}x${h} ${JSON.stringify(sizes)}`);
    await shot(`select-${w}`);
  }
  await send("Emulation.clearDeviceMetricsOverride"); await sleep(250);
  for (const id of (process.env.RW_HEROES ?? "").split(",").filter(Boolean)) { await click('.slot[data-id="' + id + '"]'); await until('[...document.querySelectorAll("#select img")].every(i => i.complete)', 8000); await sleep(300); await shot("hero-" + id); }
  await click('.slot[data-id="' + (process.env.RW_HERO ?? "ajani") + '"]');
  for (const [w, h] of [[1500, 950], [1366, 650], [390, 800]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await click('[data-do="begin"]'); await until(`[...document.querySelectorAll(".first-plane img")].every((i) => i.complete && i.naturalWidth > 0)`, 10000);
    const fp = await js(`(() => { const o = [...document.querySelectorAll(".first-plane .boss-opt")].map((e) => e.getBoundingClientRect()), b = document.querySelector('[data-do="backToSelect"]').getBoundingClientRect(); return { n: o.length, wide: document.querySelector("#select").scrollWidth - innerWidth, back: Math.round(b.bottom) }; })()`);
    check(fp.n === 2 && fp.wide <= 0 && (w < 600 || fp.back <= h - 29), `${w}x${h}: the first plane is asked for after the character ${JSON.stringify(fp)}`);
    if (process.env.RW_SHOT) { const { writeFileSync } = await import("node:fs"); writeFileSync(`test/out/first-plane-${w}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); }
    await click('[data-do="backToSelect"]'); check(await js(`!!document.querySelector('[data-do="begin"]')`), "Back leads to the characters");
  }
  await send("Emulation.clearDeviceMetricsOverride");
  await click('[data-do="begin"]'); await click('[data-do="startPlane"]');
  for (let i = 0; i < 5; i++) { await until(`!!document.querySelector('.booster[data-run="openPack"]')`, 8000); await click('.booster[data-run="openPack"]'); await sleep(200); await click('[data-run="skipPack"]'); await sleep(200); await click('[data-run="ackPack"]'); }
  check(await until(`!!document.querySelector('[data-run="ackDeck"]')`, 5000), "five packs opened");
  await click('[data-run="deck"]'); await sleep(1500);
  check(await js(`(() => { const m = [...document.querySelectorAll("img.ms")]; return m.length > 0 && m.every(i => i.complete && i.naturalWidth > 0); })()`), "mana symbols show");
  await shot("deck");
  await click('[data-db="done"]'); await sleep(500);
  await until(`!!document.querySelector(".spot.now")`, 5000); await click(".spot.now"); await sleep(300);
  await click('[data-run="fight"]');
  check(await until(`!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1`, 60000), `the first duel starts (${secs()})`);
  await until(`[...document.querySelectorAll("#hand img")].length >= 7 && [...document.querySelectorAll("#hand img")].every(i => i.complete && i.naturalWidth > 0)`, 15000);
  check(await js(`[...document.querySelectorAll("#hand img")].filter(i => i.naturalWidth > 0).length >= 7`), "the opening hand has its pictures");
  check(await js(`(async () => (await fetch(new URL("sounds/ambient-zendikar.mp3", location.href))).ok)()`), "sounds are there");
  await shot("duel");
  const saved = await js("localStorage.getItem('rw.run2')?.length");
  await send("Page.reload"); // a returning visitor
  check(await until(`window.crossOriginIsolated && !!window.__rw?.run()`, 40000) && saved > 100, "the run is still there after a reload");
  console.log("requests that failed:", [...new Set([...failed, ...missing])].join("\n  ") || "none", "| page errors:", [...new Set(errors)].slice(0, 5).join("\n  ") || "none");
  if (errors.length || missing.length) problems.push("errors");
  console.log(problems.length ? `${problems.length} PROBLEMS` : `site OK (${SITE})`);
  ws.close();
} finally { chrome.kill(); server?.close(); await sleep(800); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still locked: leave it */ } process.exit(problems.length ? 2 : 0); }
