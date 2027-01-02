// Browser check of New Phyrexia's two oddities, on the built game: 1) a Phyrexian mana symbol the lands can't pay takes
// 2 life by itself, and the spell resolves; 2) poison counters show beside the life total and kill at ten.
// Screenshots: test/out/poison-*.png.   Run: npx vite build; node test/poison-check.mjs [maxSeconds=90]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const maxSeconds = Number(process.argv[2] ?? 90);
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8169, DBG = 9369;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-poison")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let exit = 1;
const problems = [], errors = [];
const bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `poison-${n}.png`), Buffer.from(r.result.data, "base64")); };
  const click = (sel) => evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const until = async (e, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await evalJs(e).catch(() => false)) return true; return false; };
  /** Change the saved run and load the page from it. */
  const load = async (change) => {
    await evalJs(`(() => { const r = window.__rw.run(); (${change})(r); localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`);
    if (!(await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`))) bad("the run didn't load");
  };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  await evalJs(`${process.env.RW_FRESH ? 'localStorage.removeItem("mtg.cardImages.v3");' : ""} localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); window.__old = 1; location.reload()`);
  await until("!window.__old && !!window.__rw");
  await until(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await click('[data-do="begin"]'); await click('[data-do="startPlane"]');
  await until("!!window.__rw.run()");
  const duel = async (deck) => {
    await load(`(r) => { delete r.map; r.queue = []; r.relics = []; r.result = null; r.life = 20; r.planeId = "phyrexia"; r.planeNo = 2; r.step = 0; r.trail = []; r.collection = ${JSON.stringify(deck)}; r.deck = r.collection; r.node = { kind: "fight", done: false, enemyId: "infectors" }; r.fight = { enemyId: "infectors", elite: false, lifeDelta: 0, cutCards: 0, reward: { gold: [1, 1] }, fromEvent: false }; }`);
    await until(`!!document.querySelector('[data-run="fight"]')`); await sleep(400);
    await click('[data-run="fight"]');
    if (!(await until("!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1", 60000))) bad("the duel didn't start");
  };
  const until2 = async (cond) => { while (Date.now() - t0 < maxSeconds * 1000) { if (await evalJs(cond).catch(() => false)) return true; const r = await evalJs(STEP); if (r?.state === "over") return evalJs(cond).catch(() => false); await sleep(60); } return false; };
  const mine = "window.__rw.duel.view.players.find(p => p.isHuman)";
  await duel([["Porcelain Legionnaire", 28], ["Island", 32]]);
  const cast = await until2(`window.__rw.duel.view.zones.some(z => z.zone === "battlefield" && z.ownerId === ${mine}.id && z.cards.some(c => c.identity?.name === "Porcelain Legionnaire"))`);
  await shot("paid");
  const life = await evalJs(mine + ".life");
  console.log("Porcelain Legionnaire cast with Islands:", cast, "| life", life);
  if (!cast) bad("a Phyrexian symbol couldn't be paid with life");
  if (life > 18) bad("no life was paid");
  await duel([["Island", 60]]);
  const shown = await until2(`!!document.querySelector(".plate.me .poison")`);
  console.log("poison badge:", shown, await evalJs(`document.querySelector(".plate.me .poison")?.textContent`), await evalJs(`JSON.stringify(${mine}.counters)`));
  await sleep(500); await shot("badge");
  if (!shown) bad("poison isn't shown");
  const lost = await until2("window.__rw.duel.view.gameOver");
  console.log("the duel ends by poison:", lost, "| life", await evalJs(mine + ".life"), await evalJs(`JSON.stringify(${mine}.counters)`));
  await shot("end");
  if (!lost) bad("the duel never ended");
  console.log("page errors:", [...new Set(errors)].slice(0, 5).join("\n  ") || "none");
  if (errors.length) bad("page errors");
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? problems.length + " PROBLEMS" : "poison and Phyrexian mana OK");
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
