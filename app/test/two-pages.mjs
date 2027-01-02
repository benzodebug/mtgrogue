// Two windows of one browser for the checks of playing with a friend (coop-check.mjs, cooprun-page.mjs): the server, the browser,
// a meeting point in memory (RW_ONLINE=direct or =relay), and what a player does on the screens of a run.
// RW_SLOT=<n>: several checks at once, each with its own ports and browser profile.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** What the duel bot does on a page (from browser-duel.mjs). */
export function duelStep() {
  return fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1]
    .replace("v.turn % 4 === 0", "v.turn % 7 > 5") // the teams take turns: every fourth turn would always be the same team's
    .replace("if (!p) return", "if (!p && d.myTurn && window.__rw.duel.passed) { window.__waits = (window.__waits ?? 0) + 1; }\n  if (!p) return");
}

/** One click of a player on the way through a run, up to the duel: the lobby, the first plane, packs, rewards, events, shops, forks.
 *  Where both have to agree it follows the partner's choice. */
export const RUN_STEP = `(() => {
  const W = window.__rw, s = document.body.dataset.screen, all = (x) => [...document.querySelectorAll(x)].filter((e) => !e.disabled && e.getClientRects().length);
  const click = (...xs) => { for (const x of xs) { const e = all(x); if (e.length) { e[Math.floor(Math.random() * e.length)].click(); return x; } } return null; };
  if (s === "select") {
    if (document.querySelector(".first-plane")) return document.querySelector(".boss-opt.mine") && !(W.coop.role === "guest" && document.querySelector(".boss-opt.theirs:not(.mine)")) ? "waits for the plane" : click(".boss-opt.theirs", ".boss-opt");
    return W.coop?.friend && !W.coop.me.ready ? click('[data-do="coopReady"]') : "waits in the lobby";
  }
  if (s !== "run") return s;
  const r = W.run(), h = r.queue[0], run = (d) => '#runscreen [data-run="' + d + '"]';
  if (r.result) return "over";
  if (h) switch (h.kind) {
    case "startPack": case "pack": return click(run("ackPack"), run("skipPack"), run("openPack"));
    case "deck": return click(run("fillDeck"), run("ackDeck"));
    case "text": return click(run("ack"));
    case "game": return click(run("gameDone"), run("gameMove")) ?? "watches";
    case "relic": return click(run("ackRelic"));
    case "reward": return document.querySelector(".reward-card.on") ? click(run("take")) : click(run("pick"), run("skip"));
    case "pickCollection": return document.querySelector(".pick-card.on") ? click(run("pickDone")) : click(run("pick"), run("pickSkip"));
    case "shop": return Math.random() < 0.5 && click(run("buyRelic"), run("buyHeal"), run("buy")) || click(run("leaveShop"));
    case "planeSelect": return r.co.vote && !(r.co.seat && document.querySelector(".boss-opt.theirs:not(.mine)")) ? "waits for the plane" : click(".boss-opt.theirs", ".boss-opt");
  }
  if (r.fight) return click(run("fillDeck")) || (r.co.vote === "fight" ? "waits to fight" : click(run("fight")));
  if (r.node.kind === "choice" && !r.node.done) { const v = W.coop.mate?.co?.seq === r.co.seq && W.coop.mate.co.vote; if (r.co.vote && !(r.co.seat && v && v !== r.co.vote)) return "waits at the fork"; return click(v === "elite" ? run("route") + '[data-elite="1"]' : v ? run("route") + '[data-elite="0"]' : run("route")); }
  if (r.node.kind === "event" && !r.node.done) return click(run("choose"));
  return "waits";
})()`;

export async function twoPages(tag) {
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome/Edge found");
const N = Number(process.env.RW_SLOT ?? 0); // several checks at once: each its own ports and browser profile
const PORT = 8171 + N, DBG = 9371 + N, TAG = N ? N + "-" : "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-" + tag + N)}`,
  "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const ONLINE = process.env.RW_ONLINE, ROOMS = 8191 + N;
if (ONLINE && !process.env.RW_URL) {
  const { handle } = await import("../api/room.js"), boxes = new Map();
  const store = async (cs) => cs.map(([c, k, ...a]) => { const l = boxes.get(k) ?? []; if (c === "RPUSH") { l.push(...a); boxes.set(k, l); return l.length; } if (c === "LPOP") { const x = l.splice(0, Number(a[0])); return x.length ? x : null; } return 1; });
  (await import("node:http")).createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", async () => { const [s, a] = await handle(b, store); r.writeHead(s, { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "Content-Type": "application/json" }); r.end(JSON.stringify(a)); }); }).listen(ROOMS);
}
const problems = [];
const bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };

async function page(name, url, width, height) {
  const t = await (await fetch(`http://127.0.0.1:${DBG}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map(), errors = [], log = [];
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.consoleAPICalled") log.push(d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(name + ": " + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result?.result?.value;
  };
  const self = {
    name, errors, log, ev,
    async go(u) { await send("Page.navigate", { url: u }); await sleep(1500); },
    async size(w, h) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); },
    async shot(n) { const r = await Promise.race([send("Page.captureScreenshot", { format: "png" }), sleep(8000)]); if (r) fs.writeFileSync(path.join(out, `${tag}-${TAG}${n}-${name}.png`), Buffer.from(r.result.data, "base64")); },
    click: (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`),
    id: t.id, text: (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, " ").trim() ?? null`),
    async until(expr, what, seconds = 60) { for (let i = 0; i < seconds * 5; i++) { if (await ev(expr)) return true; await sleep(200); } bad(`${name}: ${what}`); return false; },
  };
  await send("Page.enable"); await send("Runtime.enable");
  await self.size(width, height);
  // both windows in sight, unless RW_HIDDEN=1 leaves the host's behind the friend's, as on one screen
  if (!process.env.RW_HIDDEN) await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  // past the title, and every question the game asks is answered with yes
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { sessionStorage.setItem("rw.straight", "1"); } catch {} setInterval(() => { const d = document.querySelector("#dialog"); if (d && !d.hidden) d.querySelector('[data-answer="yes"]')?.click(); }, 80);` });
  await self.go(url);
  return self;
}
  // RW_URL=https://... checks a published site instead (its playtest option is off by default)
  const url = process.env.RW_URL ?? `http://localhost:${PORT}/`;
  /** How the host's page is set up before a table opens. */
  const OPEN_SETUP = `localStorage.removeItem("rw.run2"); localStorage.removeItem("rw.coop.host"); localStorage.removeItem("rw.coop.guest"); ${ONLINE ? `localStorage.removeItem("rw.link"); localStorage.setItem("rw.line", "${ONLINE}"); ${process.env.RW_URL ? "" : `localStorage.setItem("rw.rooms", "http://localhost:${ROOMS}/");`}` : `localStorage.setItem("rw.link", "window");`} location.reload()`;
  const ready = async () => { for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${DBG}/json/version`); await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } } };
  return { page, bad, problems, sleep, secs, t0, ready, url, ONLINE, N, OPEN_SETUP, shutdown: () => { chrome.kill(); server.kill(); } };
}
