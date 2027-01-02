// Browser check of token pictures and of the events of every plane, on the built game (launcher), headless Chrome.
//  1) every event is opened from a saved run: title, picture and choices show, nothing is off the screen; a staged
//     event is walked to its last stage, an event booster is opened;
//  2) a duel with a deck full of token makers is played by the duel bot until tokens are out: each must have a picture
//     that loaded, in the board and in the big preview;
//  3) a creature that must attack (Juggernaut) is chosen as an attacker from the start, and leaving it out is explained.
// RW_FRESH=1 forgets the card pictures looked up so far (as on a new computer).
// Screenshots: test/out/te-*.png.   Run: npx vite build; node test/token-event-check.mjs [maxSeconds=100]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const maxSeconds = Number(process.argv[2] ?? 100);
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const SLOT = Number(process.env.RW_SLOT ?? 0), [PART, PARTS] = (process.env.RW_PART ?? "1/1").split("/").map(Number); // RW_PART=2/4: only the second quarter of the events; RW_SLOT: several at once
const PORT = 8147 + SLOT * 100, DBG = 9347 + SLOT * 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const EVENTS = [], PLANE_OF = {};
for (const f of fs.readdirSync("src/planes")) {
  const src = fs.readFileSync("src/planes/" + f, "utf8"), plane = src.match(/^const P = "(\w+)"/m)?.[1];
  for (const m of src.matchAll(/id: "(\w+)", planeId: P, category/g)) { EVENTS.push(m[1]); PLANE_OF[m[1]] = plane; }
}
for (const plane of ["lorwyn", "tarkir", "amonkhet"]) { // written with craft-kit.ts: event("id", "category", …, and the cursed ones as lists
  const src = fs.readFileSync(`src/planes/${plane}-events.ts`, "utf8");
  for (const m of [...src.matchAll(/^  event\("(\w+)", "\w+", \[/gm), ...src.matchAll(/^    \["(\w+)", "[^"]*", "[^"]*",$/gm)]) { EVENTS.push(m[1]); PLANE_OF[m[1]] = plane; }
}
for (const m of fs.readFileSync("src/planes/cursed-events.ts", "utf8").matchAll(/event\("(\w+)", "(\w+)"/g)) { EVENTS.push(m[2]); PLANE_OF[m[2]] = m[1]; }

const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-te" + (SLOT || ""))}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `te-${n}.png`), Buffer.from(r.result.data, "base64")); };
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
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await click('[data-do="pick"][data-id="liliana"]');
  await click('[data-do="begin"]'); await click('[data-do="startPlane"]');
  await until("!!window.__rw.run()");

  // ---- 1. events ----
  const atEvent = (ev) => `(r) => { delete r.map; r.queue = []; r.fight = null; r.result = null; r.step = 1; r.planeId = ${JSON.stringify(PLANE_OF[ev])}; r.life = 18; r.gold = 100; r.curses = []; r.node = { kind: "event", done: false, eventId: ${JSON.stringify(ev)} }; }`;
  const look = () => evalJs(`(() => { const img = document.querySelector(".ev-art img"), cs = [...document.querySelectorAll(".choice")]; return { title: document.querySelector(".ev-info h2")?.textContent, art: !!img && img.complete && img.naturalWidth > 0, choices: cs.map(c => c.querySelector("b").textContent), low: Math.round(Math.max(...cs.map(c => c.getBoundingClientRect().bottom))) }; })()`);
  for (const ev of process.env.RW_ONLY === "attack" ? [] : EVENTS.filter((_, i) => i % PARTS === PART - 1)) {
    await load(atEvent(ev));
    await until(`(() => { const i = document.querySelector(".ev-art img"); return i && i.complete && i.naturalWidth > 0; })()`, 6000);
    const s = await look();
    console.log(`  ${ev.padEnd(20)} ${s.title}: ${s.choices.join(" | ")}`);
    if (!s.title || !s.art) bad(`${ev}: ${s.title ? "no picture" : "didn't open"}`);
    if (s.low > 950) bad(`${ev}: the choices end at ${s.low}px, below the screen`);
    for (const [w, h] of [[1900, 946], [1500, 855], [1280, 720], [1366, 650]]) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(60);
      const { low } = await look(); if (low > h) bad(`${ev}: the choices end at ${low}px at ${w}x${h}`);
      if (h === 720 && ["masquerade", "last_camp"].includes(ev)) await shot(`event-${ev}-720`);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    if (["sealed_crypt", "masquerade", "devils_dice", "floating_ruin", "brood_nest", "zulaport_race", "nursery_attic", "last_camp"].includes(ev)) await shot(`event-${ev}`);
  }
  // the crypt, all the way down
  await load(atEvent("sealed_crypt"));
  const titles = [];
  for (const c of ["descend", "deeper", "open"]) {
    titles.push((await look()).title);
    if (!(await click(`.choice[data-id="${c}"]`))) bad(`crypt: ${c} can't be chosen`);
    await sleep(150); await click('[data-run="ack"]'); await sleep(150);
    if (c !== "descend") { if (!(await click('.reward-card[data-run="pick"]'))) bad(`crypt: no cards after ${c}`); await click('[data-run="take"]'); await sleep(150); }
  }
  const end = await evalJs(`(() => { const r = window.__rw.run(); return { step: r.step, life: r.life, gold: r.gold, trail: r.trail[1] }; })()`);
  console.log("crypt stages:", titles.join(" > "), JSON.stringify(end));
  if (end.step !== 2 || end.life !== 10 || end.gold !== 120 || end.trail !== "The Sealed Crypt" || new Set(titles).size !== 3) bad("the crypt's stages went wrong");
  // a booster from an event
  await load(atEvent("peddlers_crates"));
  await click('.choice[data-id="sealed"]'); await sleep(150); await click('[data-run="ack"]'); await sleep(1200);
  await shot("event-booster");
  console.log("event booster:", await evalJs(`document.querySelector(".pack-panel")?.innerText.replace(/\\s+/g, " ")`));
  await click('.booster[data-run="openPack"]'); await sleep(300);
  if ((await evalJs(`document.querySelectorAll(".pack-card").length`)) !== 7) bad("the event's booster didn't open with 7 cards");

  duels: { if (process.env.RW_ONLY === "events") break duels;
  // ---- 2. tokens ----
  const DECK = `[["Swamp", 6], ["Plains", 12], ["Moan of the Unhallowed", 4], ["Midnight Haunting", 4], ["Gather the Townsfolk", 4], ["Icatian Town", 2]]`;
  await load(`(r) => { delete r.map; r.queue = []; r.result = null; r.step = 0; r.planeId = "innistrad"; r.life = r.maxLife = 90; r.curses = []; r.deck = ${DECK}; r.collection = ${DECK}.slice(2); r.node = { kind: "fight", done: false, enemyId: "gisa" }; r.fight = { enemyId: "gisa", elite: false, lifeDelta: 0, cutCards: 3, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; }`);
  await click('[data-run="fight"]');
  await until(`!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1`, 40000);
  const TOKENS = `[...document.querySelectorAll(".field .perm[data-card]")].map(e => ({ e, c: window.__rw.duel.card(e.dataset.card) })).filter(x => x.c?.identity.isToken).map(({ e, c }) => { const i = e.querySelector(".card img"); return { id: c.id, name: c.identity.name, src: i?.getAttribute("src") ?? null, ok: !!i && i.complete && i.naturalWidth > 0 }; })`;
  let toks = [], bySize = 0;
  for (const end = Date.now() + maxSeconds * 1000; Date.now() < end;) {
    await sleep(60);
    const r = await evalJs(STEP);
    if (r.state === "over") break;
    const now = await evalJs(TOKENS);
    if (now.length > bySize) { bySize = now.length; await until(`${TOKENS}.every(t => t.ok)`, 5000); toks = await evalJs(TOKENS); await evalJs(`document.querySelector('[data-card="${toks[0]?.id}"]')?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))`); await sleep(400); await shot("tokens"); for (const t of toks) if (!t.ok) bad(`${t.name} has no picture`); }
    if (bySize >= 4 && new Set(toks.map((t) => t.src)).size >= 2) break;
  }
  console.log("tokens on the board:", toks.map((t) => `${t.name} ${t.ok ? "ok" : "MISSING"} ${t.src?.split("/").pop().slice(0, 12)}`).join(" | ") || "none");
  if (!toks.length) bad("no token was ever on the board");
  // a token that was never printed: rename one on the table and redraw
  if (toks.length) {
    // (renamed again at every look: the engine may send a fresh view; the art is looked up the first time)
    await until(`(() => {
      const rw = window.__rw, c = rw.duel.view.zones.flatMap(z => z.zone === "battlefield" ? z.cards : []).find(c => c.identity?.isToken);
      if (!c) return false;
      c.identity.name = "Tetravite Token"; c.basePower = c.baseToughness = 1; c.color = ""; c.types = ["Artifact", "Creature"]; c.text = "Flying";
      rw.duel.events.onChange();
      const i = document.querySelector(".token-face img"); return !!i && i.complete && i.naturalWidth > 0;
    })()`, 8000);
    const tf = await evalJs(`document.querySelector(".token-face")?.innerText ?? null`);
    console.log("unprinted token:", tf);
    if (!tf) bad("a token without a printed card has no face");
    await shot("token-face");
  }
  // ---- 3. a creature that must attack ----
  const JUG = `[["Swamp", 18], ["Juggernaut", 12]]`;
  await load(`(r) => { delete r.map; r.queue = []; r.result = null; r.step = 0; r.planeId = "innistrad"; r.life = r.maxLife = 90; r.curses = []; r.deck = ${JUG}; r.collection = ${JUG}.slice(1); r.node = { kind: "fight", done: false, enemyId: "gisa" }; r.fight = { enemyId: "gisa", elite: false, lifeDelta: 60, cutCards: 3, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; }`);
  await click('[data-run="fight"]');
  await until(`!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1`, 40000);
  const mustAttack = `(() => { const d = window.__rw.duel, i = d.prompt?.input; return i?.type === "chooseAttackers" && i.attackers.some(a => d.card(a.attackerId)?.identity?.name === "Juggernaut"); })()`;
  // here the bot plays every turn and never blocks: it used to throw its only Juggernaut in front of an attacker, turn after turn
  const KEEP = STEP.trim().replace(/;$/, "").replace("v.turn % 4 === 0", "false").replace("a && !rw.ui.blocks.size", "false");
  if (KEEP.includes("v.turn % 4 === 0") || KEEP.includes("a && !rw.ui.blocks.size")) bad("the bot of browser-duel.mjs changed: this part has to follow");
  let met = false;
  for (const end = Date.now() + 45000; Date.now() < end && !met; await sleep(60)) { if (await evalJs(mustAttack)) { met = true; break; } const r = await evalJs(`${mustAttack} ? { state: "met" } : (${KEEP})`); met = r.state === "met"; if (r.state === "over") { console.log("over:", JSON.stringify(r), await evalJs("document.body.dataset.screen + window.__rw.duel.view?.turn")); break; } }
  if (!met) bad("Juggernaut never got to attack");
  else {
    const chosen = `[...window.__rw.ui.attackers].map(id => window.__rw.duel.card(id)?.identity?.name).join()`;
    await until(`/attack with 1/i.test(document.querySelector('[data-do="attack"]')?.textContent ?? "")`, 5000); await sleep(600);
    const before = await evalJs(chosen);
    await evalJs(`window.__rw.ui.attackers.clear()`);
    if (!(await click('[data-do="attack"]'))) bad("no attack button"); // stay home: Forge refuses
    const seen = []; // what the engine asked, and what the player was told, right after
    for (const end = Date.now() + 2500; Date.now() < end; await sleep(50)) { const x = await evalJs(`(window.__rw.duel.prompt?.input?.type ?? "-") + " | " + (window.__rw.duel.prompt?.input?.presentation?.title ?? "") + " | turn " + window.__rw.duel.view.turn + " " + window.__rw.duel.view.step + " | " + (document.querySelector("#toast.show")?.textContent ?? "")`); if (x !== seen.at(-1)) seen.push(x); }
    console.log("after staying home:\n   " + seen.join("\n   "));
    const again = await until(`${mustAttack} && window.__rw.ui.attackers.size > 0`, 8000);
    const said = await evalJs(`document.body.innerText.match(/[^\\n]*must attack if able[^\\n]*/)?.[0] ?? null`);
    console.log("must attack: chosen from the start:", before, "| after leaving it out:", again ? await evalJs(chosen) : "-", "|", said);
    await shot("must-attack");
    if (!/Juggernaut/.test(before) || !again || !said) bad("a creature that must attack isn't explained");
    await click('[data-do="attack"]');
    if (!(await until(`!(${mustAttack})`, 8000))) bad("the forced attack didn't go through");
  }
  }
  console.log("page errors:", errors.length ? [...new Set(errors)].slice(0, 10).join("\n") : "none");
  if (errors.length) bad("page errors");
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s, ${EVENTS.length} events: ${problems.length ? problems.length + " PROBLEMS" : "all OK"}`);
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
