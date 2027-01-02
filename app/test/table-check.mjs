// Browser check of the duel table's manners (user, 2026-12-29): no window ever covers or dims the board, a +1/+1 counter
// reads "+1/+1" and asks nothing, Combat / Main 2 / End are reached by clicking the phase names, artifacts and enchantments
// lie beside the lands and not among the creatures, and an event fills the screen.
// Screenshots: test/out/table-*.png.   Run: npx vite build; node test/table-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8163, DBG = 9363;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-table")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => fs.writeFileSync(path.join(out, `table-${n}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Page.enable"); await send("Runtime.enable");
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await size(1900, 946);
  await js(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await js(`document.querySelector('[data-do="pick"][data-id="ajani"]').click(); document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  await until("!!window.__rw.run()");
  const load = async (change) => { await js(`(() => { const r = window.__rw.run(); (${change})(r); localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`); await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`); };

  // ---- the event screen ----
  for (const [w, h] of [[1900, 946], [1500, 855], [1280, 720]]) {
    await size(w, h);
    await load(`(r) => { delete r.map; r.queue = []; r.fight = null; r.step = 1; r.planeId = "innistrad"; r.life = 18; r.node = { kind: "event", done: false, eventId: "sealed_crypt" }; }`);
    await until(`(() => { const i = document.querySelector(".ev-art img"); return i && i.complete && i.naturalWidth > 0; })()`, 8000);
    const e = await js(`(() => { const b = document.querySelector(".event").getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), low: Math.round(Math.max(...[...document.querySelectorAll(".choice")].map((c) => c.getBoundingClientRect().bottom))) }; })()`);
    check(e.w * e.h > w * h * .5 && e.bottom <= h && e.low <= e.bottom, `the event fills ${w}x${h}: ${JSON.stringify(e)} = ${Math.round(100 * e.w * e.h / w / h)}% of the window`);
    await shot(`event-${w}`);
  }
  await js(`document.querySelector('.choice[data-id="descend"]').click()`); await sleep(300); await size(1900, 946); await sleep(200); await shot("event-text");
  check(await js(`!!document.querySelector('.event [data-run="ack"]')`), "what comes of the event keeps the same big frame");

  // ---- the duel ----
  const DECK = [["Ajani's Pridemate", 6], ["Bonesplitter", 5], ["Intangible Virtue", 4], ["Sakura-Tribe Elder", 1], ["Plains", 14]];
  await load(`(r) => { delete r.map; r.queue = []; r.step = 0; r.planeId = "innistrad"; r.life = r.maxLife = 90; r.deck = ${JSON.stringify(DECK)}; r.collection = ${JSON.stringify(DECK.slice(0, 4))}; r.node = { kind: "fight", done: false, enemyId: "gisa" }; r.fight = { enemyId: "gisa", elite: false, lifeDelta: 60, cutCards: 3, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; }`);
  await js(`document.querySelector('[data-run="fight"]').click()`);
  check(await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000), "the duel starts");
  await sleep(1200);
  check(await js(`document.querySelector("#modal").hidden && !!document.querySelector('.promptbar [data-do="keep"]')`), "the opening hand is asked about in the action box, no window");
  await shot("mulligan"); await sleep(500);
  await js(`document.querySelector('[data-do="keep"]').click()`);
  const seen = {}, windows = new Set(); let curtain = false, combat = false, main2 = 0, counter = "", mixed = "";
  for (const end = Date.now() + 90000; Date.now() < end; await sleep(70)) {
    const s = await js(`(() => {
      const d = window.__rw.duel, v = d.view, p = d.prompt, m = document.querySelector("#modal"), css = getComputedStyle(m);
      if (!v) return null;
      const inRow = (sel) => [...document.querySelectorAll(".half.mine " + sel + " .perm")].map((e) => d.card(e.dataset.card)?.identity.name);
      return { over: v.gameOver, turn: v.turn, step: v.step, my: v.activePlayerId === d.me.id, type: p?.input.type, title: p?.input.presentation?.title, shown: (p?.input.cards ?? []).map((c) => c.identity?.name).join() + " from " + (p?.sourceCard?.identity?.name ?? "-") + " " + JSON.stringify(p?.input.presentation ?? null), open: !m.hidden, text: m.hidden ? "" : m.innerText.slice(0, 80), dim: css.backgroundColor !== "rgba(0, 0, 0, 0)" || (css.backdropFilter && css.backdropFilter !== "none") || css.pointerEvents !== "none",
        front: inRow(".creatures"), back: inRow(".others"), badges: [...document.querySelectorAll(".badge.counters")].map((e) => e.textContent), go: [...document.querySelectorAll(".ph.go")].map((e) => e.textContent), log: /P1P1/.test(document.querySelector("#log").textContent) };
    })()`);
    if (!s) continue;
    if (s.over) break;
    if (s.dim) curtain = true;
    if (s.open) windows.add(`turn ${s.turn} ${s.step} ${s.type}: ${s.text} [${s.shown}]`);
    if (s.badges.length) counter = s.badges[0];
    if (s.log) mixed = "the log says P1P1";
    if (s.front.some((n) => /Bonesplitter|Virtue/.test(n ?? "")) || s.back.some((n) => /Pridemate/.test(n ?? ""))) mixed = `front ${s.front} back ${s.back}`;
    if ((s.back.includes("Bonesplitter") || s.back.includes("Intangible Virtue")) && s.front.length && counter && !seen.shot) { seen.shot = 1; await sleep(300); await shot("board"); }
    if (!s.type) continue;
    if (s.type === "chooseAttackers" && s.my) {
      if (seen.clickedCombat === s.turn) combat = true;
      if (combat && !seen.fromAttack) { seen.fromAttack = s.turn; await js(`document.querySelector('.ph.go[data-v="main2"]')?.click()`); continue; }
      await js(`document.querySelector('[data-do="attack"]')?.click()`); continue;
    }
    if (s.type === "chooseBlockers") { await js(`document.querySelector('[data-do="block"]')?.click()`); continue; } // the creatures are needed for the attack
    if (s.type === "chooseAction" && s.my) {
      if (s.step === "main2" && (seen.fromAttack === s.turn || seen.fromMain === s.turn)) { main2 |= seen.fromAttack === s.turn ? 1 : 2; if (main2 === 3 && seen.shot) break; await sleep(500); await js(`document.querySelector('.ph.go[data-v="endTurn"]')?.click()`); continue; }
      if (s.step === "main1") {
        const did = await js(`(() => {
          const d = window.__rw.duel, v = d.view, hand = new Set((d.zone(d.me.id, "hand")?.cards ?? []).map((c) => c.id));
          const cards = [...document.querySelectorAll("#hand [data-card]")].filter((el) => el.querySelector(":scope > .card.playable")).map((el) => ({ el, c: d.card(el.dataset.card) })).filter((x) => x.c);
          window.__n ??= {}; const once = (x) => (window.__n[v.turn + x.c.id] = (window.__n[v.turn + x.c.id] ?? 0) + 1) <= 2;
          const back = [...document.querySelectorAll(".half.mine .others .perm")].map((e) => d.card(e.dataset.card)?.identity.name);
          const x = cards.find((y) => y.c.types.includes("Land")) ?? cards.find((y) => !y.c.types.includes("Creature") && !back.includes(y.c.identity.name)) ?? cards.find((y) => y.c.types.includes("Creature"));
          if (x && once(x)) { x.el.click(); return x.c.identity.name; } return ""; })()`);
        if (did) continue;
        if (s.front.length && !combat) { seen.clickedCombat = s.turn; await js(`document.querySelector('.ph.go[data-v="combat"]')?.click()`); continue; }
        if (combat && main2 === 1 && s.turn !== seen.fromAttack) { seen.fromMain = s.turn; await js(`document.querySelector('.ph.go[data-v="main2"]')?.click()`); continue; }
        await sleep(480); await js(`document.querySelector('.promptbar [data-do="endTurn"]')?.click()`); continue;
      }
    }
    await js(STEP);
  }
  check(combat, "clicking Combat opens the attack");
  check(main2 & 1, "clicking Main 2 while choosing attackers goes there without attacking");
  check(main2 & 2, "clicking Main 2 in the first main phase goes there");
  check(!curtain, "nothing ever dims or blocks the table");
  check(/\+1\/\+1/.test(counter), `counters read "${counter}"`);
  check(!mixed && !!seen.shot, `artifacts and enchantments lie beside the lands ${mixed}`);
  check(![...windows].some((w) => !/ cleanup chooseCards: Discard/.test(w) && /P1P1|Pridemate/.test(w)), `windows that opened: ${[...windows].join(" | ") || "none"}`);
  if (!seen.shot) await shot("board");
  // crowded rows of lands (creatures choose their own size and lines: board-check.mjs): rows filled up with copies of the cards that are there, all tapped and attacking
  for (const [w, h] of [[1900, 946], [1500, 855], [1280, 720]]) {
    await size(w, h); await sleep(300);
    const wide = await js(`(() => {
      const bad = [], sizes = [], field = document.querySelector(".field.mine"), f = field.getBoundingClientRect();
      const top = () => Math.round(document.querySelector(".half.mine .row.lands").getBoundingClientRect().top + document.querySelector(".half.mine .row.lands").getBoundingClientRect().height / 2), was = top();
      for (const kind of ["lands"]) for (const n of [7, 8, 10, 12, 16]) {
        const row = document.querySelector(".half.mine .row." + kind), one = row.querySelector(".perm") ?? document.querySelector(".field.mine .perm");
        if (!one) return JSON.stringify({ bad: ["no card to copy"] });
        const copy = one.cloneNode(true); copy.classList.add("tapped"); copy.classList.toggle("attacking", kind === "creatures"); copy.style.transition = "none";
        row.replaceChildren(...Array.from({ length: n }, () => copy.cloneNode(true))); row.style.setProperty("--n", n); row.style.setProperty("--x", n * (Number(copy.style.getPropertyValue("--peek")) || 0) * (Number(copy.style.getPropertyValue("--att")) || 0)); row.classList.toggle("crowd", n > 7);
        const r = [...row.querySelectorAll(".perm > .card")].map((e) => e.getBoundingClientRect()), left = Math.min(...r.map((x) => x.left)), right = Math.max(...r.map((x) => x.right));
        sizes.push(kind[0] + n + ":" + Math.round(r[0].height));
        if (left < f.left - 14 || right > f.right + 14) bad.push(kind + " " + n + ": " + Math.round(left - f.left) + " to " + Math.round(right - f.right));
        if (Math.abs(top() - was) > 1) bad.push(kind + " " + n + ": the rows moved " + (top() - was));
      }
      return JSON.stringify({ bad, sizes, field: Math.round(f.width) });
    })()`);
    check(JSON.parse(wide).bad.length === 0, `a crowded table fits ${w}x${h}: ${wide}`);
    await shot(`crowd-${w}`);
  }
  console.log(problems.length ? `${problems.length} PROBLEMS\n${problems.join("\n")}` : "table OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
