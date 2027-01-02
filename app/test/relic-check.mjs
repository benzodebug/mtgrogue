// Browser check of the relics on the duel plate (built game, launcher, headless Chrome): with 1, 6, 8 and 13 relics, at
// three window sizes, every medallion must be inside its seat and the board, and none may touch another, the name or the
// piles. Also that a duel opens with the extra card and nothing in play.
// Screenshots: test/out/relics-*.png.   Run: npx vite build; node test/relic-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { INNISTRAD } from "../src/planes/innistrad.ts";
import { RELICS } from "../src/relics.ts";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8159, DBG = 9359;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = [...new Set([...INNISTRAD.relicPool, ...INNISTRAD.rewards.eliteRelics, ...Object.values(RELICS)].map((r) => r.id))];

const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-relic")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const until = async (e, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await evalJs(e).catch(() => false)) return true; return false; };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const load = async (change) => {
    await evalJs(`(() => { const r = window.__rw.run(); (${change})(r); localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`);
    if (!(await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`))) check(false, "the run loads");
  };
  await send("Page.enable"); await send("Runtime.enable");
  await size(1500, 950);
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  await evalJs(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await evalJs(`document.querySelector('[data-do="pick"][data-id="liliana"]').click(); document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  await until("!!window.__rw.run()");
  const packs = `(() => { for (let i = 0; i < 40 && window.__rw.run().queue.length; i++) for (const s of ['[data-run="openPack"]', '[data-run="ackPack"]', '[data-run="ackDeck"]']) document.querySelector(s)?.click(); })()`;
  await evalJs(packs); await load("(r) => {}"); await evalJs(packs);

  const MEASURE = `(() => {
    const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const hit = (a, b) => a.l < b.r - .5 && b.l < a.r - .5 && a.t < b.b - .5 && b.t < a.b - .5;
    const board = R(document.querySelector(".board"));
    return [...document.querySelectorAll(".seat")].map((seat) => {
      const s = R(seat), dots = [...seat.querySelectorAll(".relic")].map(R), rest = [".pname", ".piles", ".life"].map((q) => R(seat.querySelector(q))), plate = R(seat.querySelector(".plate"));
      const wrong = [];
      dots.forEach((d, i) => {
        if (d.l < s.l || d.r > s.r || d.l < board.l || d.r > board.r) wrong.push("medallion " + i + " sticks out sideways");
        if (d.t < s.t || d.b > s.b) wrong.push("medallion " + i + " is above or below its seat");
        dots.slice(i + 1).forEach((e) => { if (hit(d, e)) wrong.push("medallions overlap"); });
        rest.forEach((e) => { if (hit(d, e)) wrong.push("medallion on the name, life or piles"); });
      });
      return { side: seat.className, n: dots.length, wrong: [...new Set(wrong)], spare: Math.round((s.b - s.t) - (plate.b - plate.t)) };
    });
  })()`;
  for (const n of [1, 6, 8, 13]) {
    const set = ids.slice(0, n);
    await size(1500, 950);
    await load(`(r) => { r.queue = []; r.result = null; r.step = 0; const e = r.map.rows[0][0].enemyId; r.node = { kind: "fight", done: false, enemyId: e }; r.fight = { enemyId: e, elite: false, lifeDelta: 0, cutCards: 0, reward: { gold: [18, 26], pack: "normal", curated: "normal" }, fromEvent: false }; r.curses = []; r.relics = ${JSON.stringify(set)}; }`);
    await evalJs(`document.querySelector('[data-run="fight"]').click()`);
    if (!(await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000))) { check(false, `${n} relics: the duel starts`); continue; }
    const hand = await evalJs(`window.__rw.duel.zone(window.__rw.duel.me.id, "hand")?.count`);
    for (const [w, h] of [[1920, 1080], [1500, 950], [1366, 768], [1280, 720]]) {
      await size(w, h); await sleep(250);
      check(await until(`(() => { const r = [...document.querySelectorAll(".relic")]; return r.length > 0 && r.every((e) => { const i = e.querySelector("img"); if (!i || !i.complete || !i.naturalWidth) return false; const a = i.getBoundingClientRect(), b = e.getBoundingClientRect(); return Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1 && Math.abs(a.top - b.top) < 1; }); })()`, 10000), `${n} relics, ${w}x${h}: every medallion shows its picture`);
      for (const p of await evalJs(MEASURE)) check(!p.wrong.length, `${n} relics, ${w}x${h}, ${p.side}: ${p.n} medallions ${p.wrong.join("; ")} (room to spare ${p.spare}px)`);
      const r = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(out, `relics-${n}-${w}.png`), Buffer.from(r.result.data, "base64"));
    }
    if (n === 1) {
      await evalJs(`document.querySelector('[data-do="keep"]').click()`);
      await until("window.__rw.duel.lifeIsSet(window.__rw.duel.me.id) && window.__rw.duel.view.turn > 0", 20000); await sleep(500);
      const s = await evalJs(`(() => { const d = window.__rw.duel, z = (n) => d.zone(d.me.id, n); return { hand: z("hand").count, lib: z("library").count, board: (z("battlefield")?.cards ?? []).map((c) => c.identity.name), turn: d.view.turn, mine: d.view.activePlayerId === d.me.id, log: document.querySelector("#log").innerText.slice(0, 500) }; })()`);
      console.log("after keeping", hand, JSON.stringify(s));
      check(s.board.length === 0 && s.hand >= hand + 1, "the duel opens with an extra card and no free land");
    }
  }
  // the large picture beside the board, then the reveal of an elite's and a boss's relic
  await size(1500, 950);
  const shoot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `relics-${name}.png`), Buffer.from(r.result.data, "base64")); };
  await evalJs(`(() => { const e = document.querySelector(".relic"); for (const t of ["pointerover", "mouseover", "pointermove", "mousemove"]) e.dispatchEvent(new MouseEvent(t, { bubbles: true })); })()`);
  check(await until(`(() => { const i = document.querySelector("#preview .medal img"); return !!i && i.complete && i.naturalWidth > 0; })()`, 8000), "pointing at a relic shows its picture large");
  await sleep(200); await shoot("preview");
  const point = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const at = (sel, n = 0) => evalJs(`(() => { const b = document.querySelectorAll('${sel}')[${n}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
  const seen = () => evalJs(`(() => { const p = document.querySelector("#preview"), a = p.getBoundingClientRect(), on = getComputedStyle(p).visibility === "visible"; const hit = (q) => [...document.querySelectorAll(q)].some((e) => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }); return { on, inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight, button: hit(".promptbar"), board: Math.round(document.querySelector("#board").getBoundingClientRect().width), log: !!document.querySelector("#log")?.offsetHeight }; })()`);
  for (const [w, h] of [[1920, 1080], [1500, 950], [1366, 650], [1280, 720]]) {
    await size(w, h); await point(w / 2, h * .32); await sleep(500);
    const idle = await seen(); check(!idle.on && !idle.log && idle.board > w - 40, `${w}x${h}: no log, no picture while pointing at nothing, the board is as wide as the window ${JSON.stringify(idle)}`);
    for (const [sel, n] of [["#hand .hc", 0], ["#hand .hc", 6], [".relic", 0]]) {
      const [x, y] = await at(sel, n); await point(x, y); await sleep(450);
      const s = await seen(); check(s.on && s.inside && !s.button, `${w}x${h}: pointing at ${sel} ${n} shows the picture, off the buttons ${JSON.stringify(s)}`);
      const under = await evalJs(`(() => { const p = document.querySelector("#preview").getBoundingClientRect(); return ${x} > p.left && ${x} < p.right && ${y} > p.top && ${y} < p.bottom; })()`); check(!under, `${w}x${h}: the picture isn't over ${sel} ${n}`);
      if (n === 6) await shoot(`hover-${w}`);
    }
    await point(w / 2, h * .32); await sleep(300); check(!(await seen()).on, `${w}x${h}: the picture goes away again`);
  }
  await size(1500, 950);
  for (const [tier, rid, from] of [["elite", INNISTRAD.rewards.eliteRelics[0].id, INNISTRAD.elites?.[0]?.id ?? ""], ["boss", Object.values(INNISTRAD.rewards.bossRelics)[0][0].id, INNISTRAD.bosses[0].id]]) {
    await load(`(r) => { r.result = null; r.relics = r.relics.slice(0, 6); r.queue = [{ kind: "relic", id: "${rid}", tier: "${tier}", from: "${from}" }]; }`);
    for (const [w, h] of [[1500, 950], [1366, 650]]) {
      await size(w, h);
      check(await until(`(() => { const i = document.querySelector(".rr-medal img"); return !!i && i.complete && i.naturalWidth > 0; })()`, 10000), `${tier} relic, ${w}x${h}: the reveal shows its picture`);
      await sleep(300);
      const b = await evalJs(`Math.round(document.querySelector('[data-run="ackRelic"]').getBoundingClientRect().bottom)`);
      check(b <= h, `${tier} relic, ${w}x${h}: Continue is in sight (${b})`);
      await shoot(`reveal-${tier}-${w}`);
    }
  }
  console.log(problems.length ? `${problems.length} PROBLEMS` : "relics OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
