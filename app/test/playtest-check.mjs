// Browser check of the playtest buttons on the built game (launcher), headless Chrome: "Heal to full" on the run screen, at
// the opening hand, on my turn and during the AI's turn; "Win duel" with the reward after it and the next duel starting;
// and everything gone (and healing not offered as a play) when the option is off.
// Screenshots: test/out/playtest-*.png.   Run: npx vite build; node test/playtest-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8153, DBG = 9353;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];

const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-pt")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `playtest-${n}.png`), Buffer.from(r.result.data, "base64")); };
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
  await evalJs(`localStorage.removeItem("rw.playtest"); localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await click('[data-do="pick"][data-id="liliana"]');
  await click('[data-do="begin"]'); await click('[data-do="startPlane"]');
  await until("!!window.__rw.run()");

  const check = (ok, s) => { if (ok) console.log("ok  ", s); else bad(s); };
  const seen = (sel) => evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`);
  const st = () => evalJs(`(() => { const d = window.__rw.duel, v = d.view; if (!v) return null; return { life: d.me.life, set: d.lifeIsSet(d.me.id), over: v.gameOver, turn: v.turn, step: v.step, mine: v.activePlayerId === d.me.id, stack: v.stack.length, prompt: d.prompt?.input.type ?? null, hand: d.zone(d.me.id, "hand")?.count, seatPlay: d.prompt?.input.type === "chooseAction" && d.prompt.input.actions.some(a => a.type === "activateAbility" && d.zone(d.me.id, "command")?.cards.some(c => c.id === a.cardId && /Seat of/.test(c.identity.name))) }; })()`);
  const log = () => evalJs('document.querySelector("#log").innerText');
  const toFight = `(r) => { r.queue = []; r.result = null; r.life = 9; r.step = 0; r.map.at = [0]; const e = r.map.rows[0][0].enemyId; r.node = { kind: "fight", done: false, enemyId: e }; r.fight = { enemyId: e, elite: false, lifeDelta: 0, cutCards: 0, reward: { gold: [18, 26], pack: "normal", curated: "normal" }, fromEvent: false }; }`;
  const go = async () => { await click('[data-run="fight"]'); const ok = await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000); await sleep(600); return ok; }; // new buttons ignore clicks for 0.45 s
  /** Let the duel bot play until the expression holds. */
  const playUntil = async (e, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) { if (await evalJs(e).catch(() => false)) return true; await evalJs(STEP).catch(() => {}); } return false; };

  // a run at its first fight: open the packs, take the suggested deck
  await evalJs(`(() => { for (let i = 0; i < 40 && !window.__rw.run().fight; i++) for (const s of ['[data-run="openPack"]', '[data-run="ackPack"]', '[data-run="ackDeck"]']) document.querySelector(s)?.click(); })()`);
  await load("(r) => {}");
  await evalJs(`(() => { for (let i = 0; i < 40 && window.__rw.run().queue.length; i++) for (const s of ['[data-run="openPack"]', '[data-run="ackPack"]', '[data-run="ackDeck"]']) document.querySelector(s)?.click(); })()`);
  await load(toFight);
  check(await seen("#healBtn") && !(await seen("#winBtn")), "the run screen has the heal button on this computer");
  await shot("run");
  // with and without them, measured in one go: a font or picture arriving in between would look like the buttons' doing
  const [on, off] = await evalJs('(() => { const h = document.documentElement, top = () => Math.round(document.querySelector(".run-body").getBoundingClientRect().top); const a = top(); h.dataset.playtest = "off"; const b = top(); h.dataset.playtest = "on"; return [a, b]; })()');
  check(on === off, `the buttons don't move the run screen (${on}, without them ${off})`);
  await click("#healBtn");
  check((await evalJs("window.__rw.run().life")) === 20, "between duels: life 9 > 20");

  await load(toFight);
  if (!(await go())) bad("no duel: " + JSON.stringify(await evalJs("({ s: document.body.dataset.screen, f: !!window.__rw.run().fight, q: window.__rw.run().queue[0]?.kind, t: document.querySelector('#toast').textContent })")));
  check(await seen("#winBtn") && await seen("#healBtn"), "both buttons show in a duel");
  await click("#healBtn"); await click('[data-do="keep"]');
  await until("window.__rw.duel.lifeIsSet(window.__rw.duel.me.id) && window.__rw.duel.me.life === 20", 20000);
  let s = await st();
  check(s.life === 20 && !s.seatPlay, `asked for at the opening hand: healed when the game began (${s.life}, turn ${s.turn})`);
  await shot("duel");

  // on my own turn, in the middle of it
  await load(toFight); await go(); await click('[data-do="keep"]');
  const MAIN = '(() => { const d = window.__rw.duel; return d.prompt?.input.type === "chooseAction" && d.view.activePlayerId === d.me.id && d.view.step === "main1" && !d.view.stack.length && d.lifeIsSet(d.me.id); })()';
  await until(MAIN, 40000);
  const b = await st();
  check(!b.seatPlay && b.life < 20, `healing isn't offered as a play (life ${b.life})`);
  await click("#healBtn");
  await until("window.__rw.duel.me.life === 20", 8000); await until(MAIN, 5000);
  s = await st();
  check(s.life === 20 && s.turn === b.turn && s.step === b.step && s.hand === b.hand && s.prompt === "chooseAction", `healed on my turn: ${b.life} > ${s.life}, same turn, step and hand`);
  check(!/Seat of/.test(await log()), "the log doesn't show the hidden card behind it");
  await click("#healBtn"); await sleep(300);
  check(/already at full/.test(await evalJs('document.querySelector("#toast").textContent')), "a second click says life is full");

  // during the AI's turn
  await load(toFight); await go(); await click('[data-do="keep"]');
  const THEIRS = "(() => { const d = window.__rw.duel; return d.lifeIsSet(d.me.id) && d.view.turn > 0 && d.view.activePlayerId !== d.me.id; })()";
  check(await playUntil(THEIRS, 45000), "the AI's turn comes");
  const h = await st();
  await click("#healBtn");
  check(h.life < 20 && !h.mine && await playUntil("window.__rw.duel.me.life >= 20", 20000), `clicked on the AI's turn (life ${h.life}, turn ${h.turn}): healed to ${(await st()).life} by turn ${(await st()).turn}`);

  // winning
  await until("!!window.__rw.duel.view && !window.__rw.duel.view.gameOver", 3000);
  const life = (await st()).life;
  await click("#winBtn");
  check(await until('/Victory/.test(document.querySelector(".promptbar").innerText)', 6000), "Win duel: the victory is told in the action box");
  await shot("won"); await sleep(600);
  await click('.promptbar [data-do="toRun"]'); await sleep(300);
  s = await evalJs("(() => { const r = window.__rw.run(); return { screen: document.body.dataset.screen, q: r.queue.map(x => x.kind), life: r.life, fights: r.stats.fights, fight: !!r.fight, result: r.result ?? null }; })()");
  check(s.screen === "run" && s.fights === 1 && s.q[0] === "pack" && s.life === Math.min(20, life + 6) && !s.result, `the rewards follow, with life ${life} healed by 6 (${JSON.stringify(s)})`);

  // the next duel, with the option off
  await evalJs('document.querySelector("#playtestOn").click()');
  check(!(await seen("#healBtn")), "option off: gone from the run screen");
  await evalJs(`(() => { for (let i = 0; i < 60 && (!window.__rw.run().fight || window.__rw.run().queue.length); i++) { for (const s of ['[data-run="openPack"]', '[data-run="ackPack"]', '[data-run="skip"]', '[data-run="ack"]', '[data-run="route"]', '[data-run="spot"]', '[data-run="pickSkip"]', '[data-run="ackRelic"]']) document.querySelector(s)?.click(); const c = [...document.querySelectorAll('[data-run="choose"]:not([disabled])')].pop(); c?.click(); } })()`);
  const where = () => evalJs(`JSON.stringify((() => { const r = window.__rw.run(), d = window.__rw.duel; return { screen: document.body.dataset.screen, step: r.step, node: r.node, queue: r.queue.map(x => x.kind), fight: r.fight?.enemyId ?? null, prompt: d.prompt?.input.type ?? null, engine: !!d.engine, over: d.view?.gameOver ?? null, toast: document.querySelector("#toast").textContent, offers: [...document.querySelectorAll("#runscreen [data-run]")].map(e => e.dataset.run + (e.disabled ? "(off)" : "")).join(" ") }; })())`);
  const before = await where(), started = await go();
  check(started, "the next duel starts after a duel won this way");
  if (!started) console.log("  before:", before, "\n  after: ", await where());
  check(!(await seen("#winBtn")) && !(await seen("#healBtn")), "option off: gone from the duel");

  console.log("page errors:", errors.length ? [...new Set(errors)].slice(0, 10).join("\n") : "none");
  if (errors.length) bad("page errors");
  console.log(problems.length ? `${problems.length} PROBLEMS` : "playtest OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
