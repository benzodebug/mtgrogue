// Browser check of auto-pay (user, 2026-12-30: "Auto pay keeps picking dual lands for single color spells"): duals are played
// first, only white spells are cast, and no dual may be tapped while a Plains is free.
// Run: npx vite build; node test/autopay-page.mjs [auto|button|forge]
//   auto: the setting is on; button: it is off and the button is clicked; forge: the engine's own choice, for comparison
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] ?? "auto", slot = ["auto", "button", "forge"].indexOf(mode);
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8210 + slot, DBG = 9410 + slot;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-autopay-" + mode)}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let exit = 1;
const problems = [];
const check = (ok, s) => { console.log(ok ? "ok      " : "PROBLEM ", s); if (!ok) problems.push(s); };
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } if (d.method === "Runtime.exceptionThrown") problems.push(String(d.params.exceptionDetails?.exception?.description).slice(0, 300)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const until = async (e, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await js(e).catch(() => false)) return true; return false; };
  await send("Page.enable"); await send("Runtime.enable");
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  await js(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "${process.env.RW_SPEED ?? 0}"); localStorage.setItem("rw.autoPay", "${mode === "auto" ? 1 : 0}"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await js(`document.querySelector('[data-do="pick"][data-id="ajani"]').click(); document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  await until("!!window.__rw.run()");
  const DECK = [["Tundra", 8], ["Plains", 8], ["Savannah Lions", 14], ["White Knight", 4]];
  await js(`(() => { const r = window.__rw.run(); r.queue = []; r.step = 0; r.planeId = "zendikar"; r.relics = []; r.life = r.maxLife = 90; r.deck = ${JSON.stringify(DECK)}; r.collection = ${JSON.stringify(DECK)}; r.node = { kind: "fight", done: false, enemyId: "ulamog" }; r.fight = { enemyId: "ulamog", elite: false, lifeDelta: 70, cutCards: 0, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`);
  await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`);
  await js(`(() => { const d = window.__rw.duel, start = d.start.bind(d); d.start = (mine, theirs, ...rest) => start(mine, { ...theirs, cards: [{ name: "Forest", count: 40, setCode: "LEA" }] }, ...rest); })()`);
  // how long each payment takes, from the first question for mana to the first that isn't
  await js(`(() => { const d = window.__rw.duel; let was = null, from = 0; window.__pay = []; setInterval(() => { const t = d.prompt?.input.type; if (t === "payManaCost") { if (!was) { was = 1; from = performance.now(); } } else if (t && was) { was = null; window.__pay.push(Math.round(performance.now() - from)); } }, 5); })()`);
  await js(`document.querySelector('[data-run="fight"]').click()`);
  check(await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000), "the duel starts");
  await sleep(700); await js(`document.querySelector('[data-do="keep"]').click()`);

  const LOOK = `(() => { const d = window.__rw.duel, v = d.view, p = d.prompt; if (!v) return null;
    const L = (d.zone(d.me.id, "battlefield")?.cards ?? []).filter((c) => c.types?.includes("Land"));
    return { over: v.gameOver, turn: v.turn, step: v.step, my: v.activePlayerId === d.me.id, type: p?.input.type, pool: p?.input.canConfirmFromPool, lands: L.filter((c) => !c.tapped).map((c) => c.identity.name) }; })()`;
  const seen = { spells: 0, choice: 0, wrong: [] };
  let paying = null;
  for (const end = Date.now() + 75000; Date.now() < end && seen.choice < 6; await sleep(60)) {
    const s = await js(LOOK);
    if (!s || !s.type) continue;
    if (s.over) break;
    if (s.type === "payManaCost") {
      if (mode === "button" && !s.pool) await js(`document.querySelector('[data-do="autopay"]')?.click()`);
      if (mode === "forge" && !s.pool) await js(`(() => { const d = window.__rw.duel; if (d.prompt?.input.type === "payManaCost" && !d.prompt.input.canConfirmFromPool) d.respond({ type: "payManaCost", output: { type: "pay", auto: true } }); })()`);
      continue;
    }
    if (s.type === "chooseAction" && paying) {
      const used = [...paying.lands]; for (const n of s.lands) used.splice(used.indexOf(n), 1);
      if (used.length) {
        seen.spells++;
        if (paying.lands.includes("Plains") && paying.lands.includes("Tundra")) seen.choice++;
        if (used.includes("Tundra") && s.lands.includes("Plains")) seen.wrong.push(`${paying.name}: tapped ${used.join(", ")}, left ${s.lands.join(", ")}`);
      }
      paying = null;
    }
    if (s.type === "chooseAction" && s.my && s.step === "main1") {
      const did = await js(`(() => { const d = window.__rw.duel, v = d.view; window.__n ??= {}; const rank = (c) => c.identity.name === "Tundra" ? 0 : c.types.includes("Land") ? 1 : 2;
        const x = [...document.querySelectorAll("#hand [data-card]")].filter((e) => e.querySelector(":scope > .card.playable")).map((e) => ({ e, c: d.card(e.dataset.card) })).filter((y) => y.c && !window.__n[v.turn + y.c.id]).sort((a, b) => rank(a.c) - rank(b.c))[0];
        if (!x) return null; window.__n[v.turn + x.c.id] = 1; x.e.click(); return x.c.types.includes("Land") ? "land" : x.c.identity.name; })()`);
      if (did && did !== "land") paying = { name: did, lands: s.lands };
      if (did) { await sleep(150); continue; }
    }
    if (s.type === "chooseAttackers") { await js(`document.querySelector('[data-do="attack"]')?.click()`); continue; }
    if (s.type === "chooseBlockers") { await js(`document.querySelector('[data-do="block"]')?.click()`); continue; }
    if (s.type === "chooseCards") { await js(`(() => { const e = document.querySelector("#hand .hc:has(> .card.selectable)"); if (e && !window.__rw.ui.picks.size) e.click(); document.querySelector('[data-do="cards"]')?.click(); })()`); continue; }
    await js(`(document.querySelector('.promptbar [data-do="endTurn"]') ?? document.querySelector(".promptbar .btn.primary") ?? document.querySelector("#modal .btn.primary"))?.click()`);
  }
  fs.writeFileSync(path.join(out, `autopay-${mode}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  console.log("         payments took (ms)", await js("window.__pay.join()"));
  check(seen.choice >= 3, `${seen.spells} spells paid, ${seen.choice} with both a dual and a Plains free`);
  check(!seen.wrong.length, `no dual tapped while a Plains was free ${seen.wrong.join(" | ")}`);
  console.log(problems.length ? `${problems.length} PROBLEMS\n${problems.join("\n")}` : `autopay page (${mode}) OK`);
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
