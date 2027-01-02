// Browser check: a choice among cards in sight (discard, sacrifice, return a permanent) is made by clicking them where they
// lie, without a window, and made final with a Confirm button that names it (user, 2026-12-30). One small deck per kind of choice, all at once, each its own ports.
// Screenshots: test/out/pick-*.png.   Run: npx vite build; node test/pick-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CASES = {
  discard: { deck: [["Faithless Looting", 12], ["Raging Goblin", 4], ["Lightning Bolt", 2], ["Mountain", 12]], place: "hand", want: /Faithless Looting/, to: "graveyard" },
  bounce: { deck: [["Emancipation Angel", 12], ["Savannah Lions", 4], ["Plains", 14]], place: "battlefield", want: /Emancipation Angel/, to: "hand" },
  sacrifice: { deck: [["Accursed Centaur", 8], ["Altar's Reap", 6], ["Carrion Feeder", 4], ["Swamp", 12]], place: "battlefield", want: /Centaur|Reap|Feeder/, to: "graveyard" },
  splinters: { deck: [["Bone Splinters", 12], ["Walking Corpse", 8], ["Swamp", 10]], want: /Bone Splinters/, two: true },
  onetarget: { deck: [["Electrolyze", 14], ["Island", 8], ["Mountain", 8]], want: /Electrolyze/, face: true },
  twotargets: { deck: [["Electrolyze", 10], ["Raging Goblin", 8], ["Mountain", 7], ["Island", 5]], want: /Electrolyze/, pair: true },
};
if (!process.argv[2]) {
  const runs = Object.keys(CASES).map((k) => new Promise((done) => { const c = spawn(process.execPath, ["test/pick-check.mjs", k]); let t = ""; c.stdout.on("data", (d) => t += d); c.stderr.on("data", (d) => t += d); c.on("close", (code) => { console.log("== " + k + "\n" + t.trim()); done(code); }); }));
  const codes = await Promise.all(runs);
  console.log(codes.every((c) => c === 0) ? "clicking in place OK" : "PROBLEMS");
  process.exit(codes.every((c) => c === 0) ? 0 : 2);
}
const name = process.argv[2], CASE = CASES[name], N = Object.keys(CASES).indexOf(name);
const maxSeconds = 90;
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8181 + N, DBG = 9381 + N;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-pick-" + name)}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `pick-${name}-${n}.png`), Buffer.from(r.result.data, "base64")); };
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
    await load(`(r) => { delete r.map; r.queue = []; r.relics = []; r.result = null; r.life = r.maxLife = 90; r.planeId = "innistrad"; r.step = 0; r.trail = []; r.collection = ${JSON.stringify(deck)}; r.deck = r.collection; r.node = { kind: "fight", done: false, enemyId: "gisa" }; r.fight = { enemyId: "gisa", elite: false, lifeDelta: 0, cutCards: 0, reward: { gold: [1, 1] }, fromEvent: false }; }`);
    await until(`!!document.querySelector('[data-run="fight"]')`); await sleep(400);
    await click('[data-run="fight"]');
    if (!(await until("!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1", 60000))) bad("the duel didn't start");
  };
  const until2 = async (cond) => { while (Date.now() - t0 < maxSeconds * 1000) { if (await evalJs(cond).catch(() => false)) return true; const r = await evalJs(STEP); if (r?.state === "over") return evalJs(cond).catch(() => false); await sleep(60); } return false; };
  const mine = "window.__rw.duel.view.players.find(p => p.isHuman)";
  await duel(CASE.deck);
  const PROMPT = `(() => { const d = window.__rw.duel, p = d.prompt; if (!p || !["chooseCards", "chooseBoardTargets"].includes(p.input.type)) return null; const i = p.input, m = document.querySelector("#modal");
    return { type: i.type, id: p.promptId, min: i.min ?? i.minTargets, max: i.max ?? i.maxTargets, title: i.presentation.title, text: i.presentation.description ?? i.presentation.text, src: p.sourceCard?.identity.name, window: !m.hidden && !m.querySelector(".box.shown"),
      bar: document.querySelector(".promptbar").innerText.replace(/\\s+/g, " "), offered: (i.cards ?? []).length, lit: document.querySelectorAll("#hand .card.selectable, .field [data-card].selectable, .field [data-card].target-ok").length }; })()`;
  /** A real mouse click on the nth lit card. */
  const press = async (n = 0) => {
    const at = await evalJs(`(() => { const e = [...document.querySelectorAll("#hand .card.selectable, .field .selectable > .card, .field .target-ok > .card")][${n}]; if (!e) return null; const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, innerHeight - b.top - 8); const top = document.elementFromPoint(x, y)?.closest("[data-card]"); return { x, y, id: top?.dataset.card ?? null }; })()`);
    if (!at) return null;
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
    return at.id;
  };
  // a card that changes zones gets a new id, so they're counted by name
  const count = (n) => evalJs(`window.__rw.duel.zone(${mine}.id, "${CASE.to}")?.cards.filter((c) => c.identity?.name === ${JSON.stringify(n)}).length ?? 0`);
  const other = {};
  const seen = new Set(); let done = 0;
  while (done < 2 && Date.now() - t0 < maxSeconds * 1000) {
    const q = await evalJs(PROMPT);
    if (q && !CASE.want.test(q.src ?? "")) other[`${q.type} ${q.title} from ${q.src}`] = 1;
    if (q && (CASE.want.test(q.src ?? "") || (name === "discard" && /discard/i.test(q.title + q.text))) && !seen.has(q.id)) {
      seen.add(q.id);
      await sleep(550);
      const now = await evalJs(PROMPT);
      if (!now || now.id !== q.id) continue; // answered by itself (nothing to choose)
      console.log(JSON.stringify(now));
      if (now.window) { await shot("window"); bad("a window opened for " + now.title + ": " + (await evalJs(`document.querySelector("#modal").innerText.slice(0, 200)`))); };
      if (now.type === "chooseCards" && now.lit !== now.offered) bad(`${now.lit} cards lit, ${now.offered} offered`);
      await shot("ask" + done);
      if (CASE.two) { // destroy one, sacrifice another: each says what it is for, and nothing happens before Confirm
        const ask = (sel) => evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e && e.textContent.trim(); })()`), idOf = () => evalJs("window.__rw.duel.prompt?.promptId");
        const pick = (sel) => evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e?.click(); return e ? window.__rw.duel.card(e.dataset.card).identity.name : null; })()`);
        if (!(await evalJs('!!document.querySelector(".field .target-ok.ask-bad")'))) { await click('[data-do="cancelTargets"]'); await sleep(500); continue; } // no enemy creature yet
        if (!/destroy/i.test(now.bar) || !/sacrifice/i.test(now.bar)) bad("the first question isn't clear: " + now.bar);
        if (!(await evalJs('document.querySelector(\'[data-do="targets"]\').disabled'))) bad("Confirm is open before anything is chosen");
        const victim = await pick(".field .target-ok.ask-bad"); await sleep(700);
        if ((await idOf()) !== q.id) bad("the click alone decided");
        console.log("button:", await ask('.promptbar [data-do="targets"]'), "| on the card:", await evalJs('document.querySelector(".field [data-aim]")?.dataset.aim'));
        if ((await ask('.promptbar [data-do="targets"]')) !== "Destroy " + victim) bad("the button doesn't name the victim");
        await shot("destroy" + done); await click('.promptbar [data-do="targets"]');
        await until(`window.__rw.duel.prompt && window.__rw.duel.prompt.promptId !== ${JSON.stringify(q.id)}`, 8000);
        const second = await evalJs(PROMPT); console.log(JSON.stringify(second));
        if (!second || !/give up/i.test(second.bar) || !second.bar.includes(victim)) bad("the second question isn't clear");
        else {
          seen.add(second.id); const mineToo = await pick(".field .target-ok.ask-pay"); await sleep(300); await shot("sacrifice" + done);
          console.log("button:", await ask('.promptbar [data-do="targets"]'), "| on the cards:", await evalJs('[...document.querySelectorAll(".field [data-aim]")].map((e) => e.dataset.aim).join()'));
          if ((await ask('.promptbar [data-do="targets"]')) !== "Sacrifice " + mineToo) bad("the button doesn't name the sacrifice");
          await click('.promptbar [data-do="targets"]'); if (!(await until(`window.__rw.duel.prompt?.promptId !== ${JSON.stringify(second.id)}`, 8000))) bad("the sacrifice wasn't taken");
        }
        done++; continue;
      }
      if (CASE.pair) { // a creature and the enemy: both must be hit
        const creature = await evalJs('(() => { const e = document.querySelector(".field .target-ok[data-card]"); e?.click(); return e?.dataset.card ?? null; })()');
        if (!creature) { await click('[data-do="cancelTargets"]'); await sleep(500); continue; }
        const life = "window.__rw.duel.view.players.find((p) => !p.isHuman).life", was = await evalJs(life);
        await evalJs('document.querySelector(".seat.them .plate.target-ok").click()'); await sleep(200); await shot("chosen" + done);
        await evalJs("window.__most = 0; clearInterval(window.__t); window.__t = setInterval(() => { for (const s of window.__rw.duel.view?.stack ?? []) if (s.identity.name === 'Electrolyze') window.__most = Math.max(window.__most, s.targets.length); }, 5)");
        await click('[data-do="targets"]'); await sleep(900);
        const after = await evalJs(PROMPT); if (after) bad("asked for targets again: " + after.bar);
        if (!(await until2(life + " <= " + (was - 1) + " || window.__rw.duel.view.gameOver"))) bad("the enemy wasn't hit");
        const now2 = await evalJs(life), targets = await evalJs("window.__most");
        console.log("two targets: life", was, "->", now2, "| targets on the stack:", targets); if (targets !== 2) bad("only " + targets + " targets on the stack");
        if (await evalJs('document.querySelectorAll(".field [data-aim]").length')) bad("a card stays lit");
        done++; continue;
      }
      if (CASE.face) { // "one or two targets", only the enemy chosen: cast at once, all the damage there
        const life = "window.__rw.duel.view.players.find((p) => !p.isHuman).life", was = await evalJs(life);
        await evalJs('document.querySelector(".seat.them .plate.target-ok").click()'); await sleep(200); await shot("chosen" + done);
        await click('[data-do="targets"]'); await sleep(900);
        const after = await evalJs(PROMPT);
        if (after) bad("asked for targets again: " + after.bar);
        const hit = await until2(life + " <= " + (was - 2) + " || window.__rw.duel.view.gameOver");
        console.log("one target: life", was, "->", await evalJs(life)); if (!hit) bad("the damage didn't arrive");
        done++; continue;
      }
      const names = await evalJs(`[...new Set(window.__rw.duel.view.zones.flatMap((z) => z.cards.map((c) => c.identity?.name)))]`), before = {};
      for (const n of names.filter(Boolean)) before[n] = await count(n);
      const ids = [], moved = {};
      for (let k = 0; k < Math.max(1, now.min); k++) { const nm = await evalJs(`(() => { const e = [...document.querySelectorAll("#hand .hc:has(> .card.selectable), .field [data-card].selectable, .field [data-card].target-ok")][0]; return window.__rw.duel.card(e?.dataset.card)?.identity.name; })()`); moved[nm] = (moved[nm] ?? 0) + 1; ids.push(await press(0)); await sleep(200); }
      { await shot("chosen" + done); if ((await evalJs("window.__rw.duel.prompt?.promptId")) !== q.id) bad("the click alone decided"); if (now.type === "chooseCards" && (await evalJs("window.__rw.ui.picks.size")) !== now.min) bad("the clicked cards weren't chosen"); await click('[data-do="cards"], [data-do="targets"]'); }
      if (!(await until(`window.__rw.duel.prompt?.promptId !== ${JSON.stringify(q.id)}`, 8000))) bad("the choice wasn't taken");
      await until("!!window.__rw.duel.prompt", 8000); await sleep(200);
      console.log("clicked", JSON.stringify(moved));
      for (const [n, k] of Object.entries(moved)) if (!/ Token$/.test(n) && !(await until(`(window.__rw.duel.zone(${mine}.id, "${CASE.to}")?.cards.filter((c) => c.identity?.name === ${JSON.stringify(n)}).length ?? 0) >= ${before[n] + k}`, 5000))) bad(`${n} isn't in the ${CASE.to}`);
      done++;
      continue;
    }
    if ((await evalJs(`(() => { const q = ${PROMPT}; return q && ${CASE.want}.test(q.src ?? "") && !${JSON.stringify([...seen])}.includes(q.id) ? { state: "mine" } : (${STEP.trim().replace(/;$/, "")}); })()`))?.state === "over") break;
    await sleep(80);
  }
  console.log("other questions:", Object.keys(other).join(" | ") || "none");
  if (!done) { console.log("why:", await evalJs(`JSON.stringify({ turn: window.__rw.duel.view.turn, over: window.__rw.duel.view.gameOver, me: ${mine}.counters, life: ${mine}.life, prompt: window.__rw.duel.prompt?.input.type, field: window.__rw.duel.zone(${mine}.id, "battlefield").cards.map((c) => c.identity.name), hand: window.__rw.duel.zone(${mine}.id, "hand").cards.map((c) => c.identity.name) })`)); await shot("never"); bad("the choice never came up"); }
  console.log("page errors:", [...new Set(errors)].slice(0, 5).join("\n  ") || "none");
  if (errors.length) bad("page errors");
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? problems.length + " PROBLEMS" : name + " OK");
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
