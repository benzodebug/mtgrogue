// Browser check of the plane's shop on the built game (launcher), headless Chrome: a run is put after its second event,
// the shop opens before the boss and everything in it is used by clicking (card, relic, booster, remedy, selling,
// other cards, the deck screen, leaving), with gold, life and collection checked after each. Also: a run saved at the
// boss before shops existed stays at the boss, and a poor player sees what they can't pay.
// Screenshots: test/out/shop-*.png.   Run: npx vite build; node test/shop-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8149, DBG = 9349;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-shop")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let exit = 1;
const problems = [], errors = [];
const bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };
const check = (ok, s) => { if (ok) console.log("ok  ", s); else bad(s); };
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
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `shop-${n}.png`), Buffer.from(r.result.data, "base64")); };
  const click = async (sel) => { const ok = await evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`); await sleep(120); if (!ok) bad(`can't click ${sel}`); return ok; };
  const until = async (e, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await evalJs(e).catch(() => false)) return true; return false; };
  const load = async (change) => {
    await evalJs(`(() => { const r = window.__rw.run(); (${change})(r); localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`);
    if (!(await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`))) bad("the run didn't load");
  };
  const state = () => evalJs(`(() => { const r = window.__rw.run(), n = (l) => l.reduce((a, [, k]) => a + k, 0); return { step: r.step, kind: r.node.kind, head: r.queue[0]?.kind ?? null, gold: r.gold, life: r.life, coll: n(r.collection), deck: n(r.deck), relics: r.relics.length, fight: r.fight?.enemyId ?? null, shop: r.queue.find(x => x.kind === "shop") ?? null, trail: r.trail }; })()`);
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  await evalJs(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.zoom", "auto"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await click('[data-do="pick"][data-id="chandra"]');
  await click('[data-do="begin"]'); await click('[data-do="startPlane"]');
  await until("!!window.__rw.run()");

  const toShop = (gold) => `(r) => { delete r.map; r.queue = []; r.fight = null; r.result = null; r.step = 3; r.life = 9; r.gold = ${gold}; r.trail = ["A", "B", "C", "D"]; r.node = { kind: "event", done: true, eventId: "old_church" }; }`;
  await load(toShop(400));
  const PICS = `(() => { const p = [...document.querySelectorAll(".shop-room img")]; return p.length >= 9 && p.every(i => i.complete && i.naturalWidth > 0); })()`; // keeper, 6 cards, 2 boosters
  await until(PICS, 12000);
  let s = await state();
  check(s.step === 4 && s.kind === "shop" && s.head === "shop", `the shop comes after the second event (step ${s.step}, ${s.kind})`);
  const look = await evalJs(`(() => { const q = (x) => [...document.querySelectorAll(x)]; return { path: q(".pn-k").map(e => e.textContent).join(" > "), cards: q(".shop-item").map(e => e.innerText.replace(/\\s+/g, " ")), wares: q(".ware").map(e => e.innerText.replace(/\\s+/g, " ")), broken: q(".shop-room img").filter(i => !i.naturalWidth).length, bottom: Math.round(document.querySelector(".shop-room").getBoundingClientRect().bottom), wide: document.querySelector(".ppath").scrollWidth - document.querySelector(".ppath").clientWidth }; })()`);
  console.log("  path:", look.path); for (const l of [...look.cards, ...look.wares]) console.log("  ·", l);
  check(await evalJs(PICS), "all nine pictures are there and loaded");
  check(look.bottom <= 950, `the whole shop is on the screen (ends at ${look.bottom}px)`);
  check(look.wide <= 0, "the longer path fits");
  await shot("open");

  // the large picture: on hover, big, inside the window; with "Hold Ctrl" only while it's held
  const move = async (x, y, modifiers = 0) => { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers }); await sleep(260); };
  const zoomed = () => evalJs(`(() => { const z = document.querySelector(".cardzoom"); if (!z || z.hidden) return null; const f = z.querySelector(".cz-face"), b = z.getBoundingClientRect(); return { name: z.querySelector(".cz-cap").textContent, w: Math.round(f.getBoundingClientRect().width), inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; })()`);
  const spot = (sel, n) => evalJs(`(() => { const b = document.querySelectorAll('${sel}')[${n}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
  for (const [w, h] of [[1500, 950], [1366, 650]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    for (const n of [0, 3, 5]) { await move(...await spot(".shop-item .rw-face", n)); const z = await zoomed(); check(z && z.inside && z.w >= Math.min(480, h * .6) && z.name.startsWith(s.shop.cards[n].name), `${w}x${h}: pointing at card ${n + 1} shows it large ${JSON.stringify(z)}`); if (n === 0) await shot("zoom-" + w); }
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
  await move(5, 500); check(!(await zoomed()), "it goes away with the mouse");
  await evalJs(`(() => { const z = document.querySelector("#zoom"); z.value = "ctrl"; z.dispatchEvent(new Event("change")); })()`);
  await move(...await spot(".shop-item .rw-face", 1)); check(!(await zoomed()), "Hold Ctrl: nothing on hover alone");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Control", code: "ControlLeft", modifiers: 2 }); await sleep(150); check(!!(await zoomed()), "Hold Ctrl: shown while it's held");
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Control", code: "ControlLeft" }); await sleep(150); check(!(await zoomed()), "Hold Ctrl: gone when it's let go");
  await evalJs(`(() => { const z = document.querySelector("#zoom"); z.value = "auto"; z.dispatchEvent(new Event("change")); })()`); await move(5, 500);

  let b = s;
  await click('[data-run="buy"]'); s = await state();
  check(s.gold === b.gold - b.shop.cards[0].price && s.coll === b.coll + 1 && s.shop.cards[0].sold, `bought ${b.shop.cards[0].name} for ${b.shop.cards[0].price}`);
  b = s; await click('[data-run="buyRelic"]'); s = await state();
  check(s.gold === b.gold - b.shop.relics[0].price && s.relics === b.relics + 1, `bought the relic ${b.shop.relics[0].id} for ${b.shop.relics[0].price}`);
  b = s; await click('[data-run="buyHeal"]'); s = await state();
  check(s.gold === b.gold - 25 && s.life === 17, "the remedy heals 8 for 25");
  b = s; await click('[data-run="reroll"]'); s = await state();
  check(s.gold === b.gold - 10 && s.shop.full.reroll === 20 && !s.shop.cards.some((c) => c.sold || b.shop.cards.some((x) => x.name === c.name)), "six other cards for 10, the next time 20");
check(s.shop.relics.length === 3 && !s.shop.relics.some((x) => x.sold || b.shop.relics.some((y) => y.id === x.id)), "and three other relics: " + s.shop.relics.map((x) => x.id));
  await until(PICS, 8000); await shot("used");
  b = s; await click('[data-run="buyPack"]'); s = await state();
  check(s.head === "pack" && s.coll === b.coll + 5 && s.gold === b.gold - 30, "a booster opens on its own screen");
  await shot("pack");
  await click('[data-run="openPack"]'); await click('[data-run="ackPack"]'); s = await state();
  check(s.head === "shop", "and then it's back to the shop");
  b = s; await click('[data-run="sellCards"]'); await sleep(500); await shot("sell");
  await click('.pick-card'); await click('.pick-card:not(.on)'); await click('[data-run="pickDone"]'); s = await state();
  check(s.head === "shop" && s.gold === b.gold + 16 && s.coll === b.coll - 2 && s.deck === b.deck && s.shop.full.sell.left === 1, "sold two spare cards for 16, the deck unchanged");
  await click('[data-run="sellCards"]'); await click('[data-run="pickSkip"]'); s = await state();
  check(s.head === "shop" && s.shop.full.sell.left === 1, "changing your mind about selling costs nothing");
  await click('.run-buttons [data-run="deck"]'); await sleep(300);
  check(await evalJs(`document.body.dataset.screen`) !== "run", "the deck screen opens from the shop");
  await click('[data-db="done"]'); await sleep(300); s = await state();
  check(await evalJs(`document.body.dataset.screen === "run" && !!document.querySelector(".shop-room")`), "and leads back to it");
  b = s; await load("(r) => {}"); s = await state();
  check(JSON.stringify(s) === JSON.stringify(b), "closing the game in the shop keeps it as it was");
  await click('[data-run="leaveShop"]'); await sleep(300); s = await state();
  check(s.step === 5 && s.kind === "boss" && !!s.fight, `then the boss (${s.fight})`);
  await shot("boss");

  await load(toShop(12)); await sleep(800); await shot("poor");
  check((await evalJs(`document.querySelectorAll(".shop-item button:not([disabled])").length`)) === (await evalJs(`window.__rw.run().queue[0].cards.filter(c => c.price <= 12).length`)), "with 12 gold only what costs 12 or less can be bought");
  // a run from before the shop: at the boss, which was step 4 then
  await load(`(r) => { delete r.map; r.queue = []; r.step = 4; r.trail = ["A", "B", "C", "D"]; r.node = { kind: "boss", done: false, enemyId: "griselbrand" }; r.fight = { enemyId: ${JSON.stringify(b.fight ?? s.fight)}, elite: false, lifeDelta: 0, cutCards: 0, reward: { gold: [80, 100] }, fromEvent: false }; r.fight.enemyId = r.node.enemyId = ${JSON.stringify(s.fight)}; }`);
  const boss = s.fight; s = await state();
  check(s.step === 5 && s.kind === "boss" && s.fight === boss && s.head === null, "a run saved at the boss before shops existed is still at the boss");

  console.log("page errors:", errors.length ? [...new Set(errors)].slice(0, 10).join("\n") : "none");
  if (errors.length) bad("page errors");
  console.log(problems.length ? `${problems.length} PROBLEMS` : "shop OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
