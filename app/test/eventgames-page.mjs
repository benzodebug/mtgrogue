// The games of events in the browser: each of the eleven is opened in a run and played to its end with clicks, in two window sizes; nothing may
// lie outside the window, pictures load, and the run goes on afterwards. RW_SLOT: several at once; RW_PART=1/3: only a part of them.
// Screenshots: test/out/gm-*.png.   Run: npx vite build; node test/eventgames-page.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const SLOT = Number(process.env.RW_SLOT ?? 0), [PART, PARTS] = (process.env.RW_PART ?? "1/1").split("/").map(Number), PORT = 8261 + SLOT, DBG = 9461 + SLOT, out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const GAMES = [["innistrad", "who_howled"], ["innistrad", "plot_numbers"], ["innistrad", "memory_of_the_dead"], ["innistrad", "three_coffins"], ["theros", "erebos_scales"], ["theros", "sphinx_exam"], ["lorwyn", "snail_derby"], ["zendikar", "sky_steps"], ["zendikar", "hedron_lock"], ["ixalan", "captains_estate"], ["tarkir", "drinking_bout"]].filter((_, i) => i % PARTS === PART - 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), problems = [], errors = [], bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", "--remote-debugging-port=" + DBG, "--user-data-dir=" + path.join(out, "profile-gm" + SLOT), "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
try {
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch("http://127.0.0.1:" + DBG + "/json/list")).json()).find((t) => t.type === "page"); await fetch("http://localhost:" + PORT); } catch { target = undefined; } }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const wait = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const until = async (e, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await js(e).catch(() => false)) return true; return false; };
  const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, "gm-" + n + ".png"), Buffer.from(r.result.data, "base64")); };
  await send("Page.enable"); await send("Runtime.enable"); await size(1500, 950);
  await send("Page.navigate", { url: "http://localhost:" + PORT + "/?straight" });
  await until("!!window.__rw"); await js('localStorage.removeItem("rw.run2"); window.__old = 1; location.reload()');
  await until('!window.__old && (() => { const b = document.querySelector(\'[data-do="begin"]\'); return !!b && !/loading/i.test(b.textContent); })()', 40000);
  await js('document.querySelector(\'[data-do="pick"][data-id="ajani"]\').click(); document.querySelector(\'[data-do="begin"]\').click()'); await sleep(200); await js('document.querySelector(\'[data-do="startPlane"]\').click()');
  await until("!!window.__rw.run()");
  const outside = (w, h) => js('[...document.querySelectorAll(".game h2, .game header p, .game button, .gm-main > aside, .gm-card")].map((e) => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, b]) => b.width && (b.left < -1 || b.top < -1 || b.right > ' + w + ' + 1 || b.bottom > ' + h + ' + 1)).map(([c, b]) => c + " " + Math.round(b.left) + "," + Math.round(b.top) + "-" + Math.round(b.right) + "," + Math.round(b.bottom)).slice(0, 3).join("; ")');
  for (const [plane, ev] of GAMES) {
    await js('(() => { const r = window.__rw.run(); delete r.map; r.queue = []; r.fight = null; r.result = null; r.step = 1; r.life = 20; r.gold = 100; r.curses = []; r.planeId = "' + plane + '"; r.node = { kind: "event", done: false, eventId: "' + ev + '" }; localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()');
    if (!(await until('!window.__old && !!document.querySelector(".choice")'))) { bad(ev + " didn't open"); continue; }
    if (!(await js('(() => { const b = document.querySelector(".choice"); if (b.disabled) return false; b.click(); return true; })()'))) { bad(ev + ": can't be chosen"); continue; }
    if (!(await until('!!document.querySelector(".game")', 3000))) { bad(ev + ": no game"); continue; }
    await until('[...document.querySelectorAll(".game img")].every((i) => i.complete && i.naturalWidth)', 8000);
    const g = await js("window.__rw.run().queue[0].game.g");
    let half = false, moves = 0;
    for (const end = Date.now() + 40000; Date.now() < end && !(await js('!!document.querySelector(".game.ended")')); moves++) {
      // the clever ones are helped along, so that there is something to see
      await js('(() => { const G = window.__rw.run().queue[0].game, all = [...document.querySelectorAll(\'[data-run="gameMove"]:not([disabled])\')], by = (m) => all.find((b) => b.dataset.move === String(m)); const b = { steps: () => G.phase === "walk" ? by(G.way[G.at]) : all[0], cups: () => G.phase === "guess" ? by(G.end) : all[0], lock: () => by(G.past.length < 2 ? "WUBRG"[(G.past.length + G.now.length) % 5] : G.code[G.now.length]), liar: () => by(G.guilty), ladder: () => all[Math.floor(Math.random() * 2)], dig: () => all[Math.floor(Math.random() * (all.length - 1))], scales: () => by("draw"), auction: () => by("5") && G.bid < 25 && by("5") || by("next") || by("pass") }[G.g]?.() ?? all[Math.floor(Math.random() * all.length)]; b?.click(); })()');
      await sleep(g === "race" ? 250 : 90);
      if (!half && (moves === 3 || g === "liar" || (g === "scales" && moves === 2) || (g === "cups" && moves === 2))) { half = true; await sleep(500); for (const [w, h] of [[1900, 946], [1280, 720], [1500, 950]]) { await size(w, h); await sleep(120); const o = await outside(w, h); if (o) bad(ev + " at " + w + "x" + h + ": " + o); } await shot(g); }
      if (g === "cups" && (await js('window.__rw.run().queue[0].game?.phase')) === "watch") await sleep(700);
    }
    if (!(await js('!!document.querySelector(".game.ended")'))) { bad(ev + ": never ended"); continue; }
    if (g === "scales") { // a deck full of cheap cards: sixteen of them in the bowl
      await js('(() => { const d = document.querySelector(".gm-drawn"); while (d.children.length < 16) d.prepend(d.firstElementChild.cloneNode(true)); })()');
      for (const [w, h] of [[1280, 720], [1500, 950]]) { await size(w, h); await sleep(400); const o = await outside(w, h), r = await js('(() => { const a = document.querySelector(".gm-drawn").lastElementChild.getBoundingClientRect(), b = document.querySelector(".gm-main > aside").getBoundingClientRect(), f = document.querySelector(".gm-drawn").firstElementChild.getBoundingClientRect(); return a.right <= b.left + 1 && f.left > 0; })()'); if (o || !r) bad(ev + " with sixteen cards at " + w + "x" + h + ": " + (o || "over the prizes")); }
      await shot("scales-many");
    }
    await sleep(450); await shot(g + "-end"); const o = await outside(1500, 950); if (o) bad(ev + " at its end: " + o);
    console.log("  " + g.padEnd(8) + moves + " moves: " + (await js('document.querySelector(".game header p").textContent')));
    await js('document.querySelector(\'[data-run="gameDone"]\').click()'); await sleep(150);
    if (await js('!!document.querySelector(".game")')) bad(ev + ": still there after Continue");
  }
  if (errors.length) bad("page errors: " + [...new Set(errors)].slice(0, 3).join(" | "));
} catch (e) { bad(String(e.stack ?? e)); } finally { chrome.kill(); server.kill(); }
console.log(problems.length ? problems.length + " PROBLEMS" : "all good");
process.exit(problems.length ? 1 : 0);
