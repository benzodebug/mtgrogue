// Real-browser check of playing with a friend (src/coop.ts): two windows of one browser. The host opens a table, the
// friend opens the link, both get ready, and the duel bot plays both sides to the end. Checked along the way: four seats,
// one life and one turn per team on both pages (both are asked at the same time, a pass can be taken back),
// each page shows its own hand only, attacks on the second enemy, layout; afterwards
// both play again, and the friend leaves in the middle.
// RW_ONLINE=direct or =relay: the same over the internet's way (src/online.ts, api/room.js with a store in memory), and in the first
// duel the line is cut, the friend reloads the page, and a stranger opens the link. RW_URL=<site> uses that site's own meeting point.
// Screenshots go to test/out/coop-*.png.
// Run: npx vite build; node test/coop-check.mjs [maxSeconds=420]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const maxSeconds = Number(process.argv[2] ?? 420);
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome/Edge found");
const N = Number(process.env.RW_SLOT ?? 0); // several checks at once: each its own ports and browser profile
const PORT = 8171 + N, DBG = 9371 + N, TAG = N ? N + "-" : "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1]
  .replace("v.turn % 4 === 0", "v.turn % 7 > 5") // the teams take turns: every fourth turn would always be the same team's
  .replace("if (!p) return", "if (!p && d.myTurn && window.__rw.duel.passed) { window.__waits = (window.__waits ?? 0) + 1; }\n  if (!p) return");

const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-coop" + N)}`,
  "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const ONLINE = process.env.RW_ONLINE, ROOMS = 8191 + N;
if (ONLINE && !process.env.RW_URL) {
  const { handle } = await import("../api/room.js"), boxes = new Map();
  const store = async (cs) => cs.map(([c, k, ...a]) => { const l = boxes.get(k) ?? []; if (c === "RPUSH") { l.push(...a); boxes.set(k, l); return l.length; } if (c === "LPOP") { const x = l.splice(0, Number(a[0])); return x.length ? x : null; } return 1; });
  (await import("node:http")).createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", async () => { const [s, a] = await handle(b, store); r.writeHead(s, { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "Content-Type": "application/json" }); r.end(JSON.stringify(a)); }); }).listen(ROOMS);
}
const problems = [];
const bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };

async function openPage(name, url, width, height) {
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
    if (d.method === "Page.javascriptDialogOpening") void send("Page.handleJavaScriptDialog", { accept: true });
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(name + ": " + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result?.result?.value;
  };
  const page = {
    name, errors, log, ev,
    async go(u) { await send("Page.navigate", { url: u }); await sleep(1500); },
    async size(w, h) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); },
    async shot(n) { const r = await Promise.race([send("Page.captureScreenshot", { format: "png" }), sleep(8000)]); if (r) fs.writeFileSync(path.join(out, `coop-${TAG}${n}-${name}.png`), Buffer.from(r.result.data, "base64")); },
    click: (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`),
    text: (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, " ").trim() ?? null`),
    async until(expr, what, seconds = 60) { for (let i = 0; i < seconds * 5; i++) { if (await ev(expr)) return true; await sleep(200); } bad(`${name}: ${what}`); return false; },
  };
  await send("Page.enable"); await send("Runtime.enable");
  await page.size(width, height);
  // both windows in sight, unless RW_HIDDEN=1 leaves the host's behind the friend's, as on one screen
  if (!process.env.RW_HIDDEN) await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await page.go(url);
  return page;
}
const VIEW = `(() => { const d = window.__rw.duel, v = d.view; return v && { turn: v.turn, over: v.gameOver, won: d.won, players: v.players.map((p) => ({ name: p.name, life: p.life, me: p.isHuman, friend: d.isFriend(p.id) })), prompt: d.prompt?.input.type ?? null }; })()`;
/** What the engine is waiting for: each seat's signal (0 idle, 1 message ready, 2 answer ready, 3 message taken) and whether an answer is due. */
const SEATS = `JSON.stringify([...(window.__rw.duel.engine?.seats ?? [])].map(([k, x]) => [k, x.signal[0], x.awaitingResponse, x.cancelled, new TextDecoder().decode(x.data.slice(0, 160))]))`;
/** Processor seconds used by the browser so far: tells a slow engine from a stuck one. */
const cpu = async () => { const { execFileSync } = await import("node:child_process"); return execFileSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ? { $_.CommandLine -match 'profile-coop${N}' } | % { [math]::Round(($_.KernelModeTime+$_.UserModeTime)/1e7,1) }`]).toString().trim().split(/\s+/).join(" "); };
async function whyStuck(host, friend) { for (const p of [host, friend]) console.log(p.name, "\n  " + (await p.ev("window.__trace.slice(-22)")).join("\n  "), "\n", p.log.slice(-8).join("\n")); const a = await cpu(); await sleep(3000); console.log("cpu before/after 3 s:", a, "|", await cpu(), "\nseats:", await host.ev(SEATS)); }
/** Keeps the last messages and answers of a page, for when it gets stuck. */
const RECORD = `(() => { const d = window.__rw.duel, log = window.__trace = []; const put = (...a) => { log.push(Math.round(performance.now()) + " " + a.join(" ")); if (log.length > 60) log.shift(); };
  const m = d.coopMessage; d.coopMessage = function (x) { const at = x.state?.gameView.zones.flatMap((z) => z.cards).filter((c) => c.isAttacking); if (at?.length) { const k = x.state.gameView.turn + " " + at.map((c) => c.id + ">" + c.attackTargetId).join(); if (!(window.__seen ??= []).includes(k)) window.__seen.push(k); } put("in", x.kind, x.prompt?.promptId ?? "", x.prompt?.input.type ?? x.state?.gameView.step ?? JSON.stringify(x.error), "queue", d.queue.length, "timer", !!d.timer, "prompt", d.prompt?.promptId); try { return m.call(d, x); } catch (e) { put("THROWN", e.stack); throw e; } finally { put("  after: queue", d.queue.length, "prompt", d.prompt?.promptId); } };
  const r = d.respond; d.respond = function (a) { if (a.type === "chooseAttackers") (window.__orders ??= []).push({ id: d.prompt.promptId, chosen: [...window.__rw.ui.attackers], turn: d.view.turn, able: d.prompt.input.attackers.map((x) => x.attackerId + ":" + x.validTargetIds), targets: d.prompt.input.attackTargets.map((t) => t.kind + ":" + t.id), sent: a.output.assignments.map((x) => x.attackerId + ">" + x.targetId) }); put("answer", d.prompt?.promptId, a.type, JSON.stringify(a.output).slice(0, 80)); return r.call(d, a); };
  const e = d.events.onError; d.events.onError = (t) => { put("ERROR", t); return e(t); }; })()`;
/** Things of the board that stick out of the window or out of their own place. */
const LAYOUT = `(() => {
  const r = (e) => e.getBoundingClientRect(), out = [], W = innerWidth, H = innerHeight;
  for (const e of document.querySelectorAll(".plate, .field .row .card, .hand .card, .promptbar .btn, .half-name")) { const b = r(e); if (b.width && (b.left < -2 || b.right > W + 2 || b.top < -2 || (b.bottom > H + 2 && !e.closest(".hand")))) out.push((e.className + "").slice(0, 40) + " leaves the window"); }
  for (const s of document.querySelectorAll(".seat")) { const b = r(s); for (const p of s.querySelectorAll(".plate")) { const q = r(p); if (q.top < b.top - 3 || q.bottom > b.bottom + 3) out.push("a plate is taller than its place by " + Math.round(Math.max(b.top - q.top, q.bottom - b.bottom))); } const ps = [...s.querySelectorAll(".plate")].map(r); if (ps[1] && ps[1].top < ps[0].bottom - 1) out.push("two plates overlap by " + Math.round(ps[0].bottom - ps[1].top)); }
  for (const h of document.querySelectorAll(".field .half")) { const b = r(h); for (const c of h.querySelectorAll(".row .card")) { const q = r(c); if (q.left < b.left - 12 || q.right > b.right + 12) { out.push("a card leaves its half by " + Math.round(Math.max(b.left - q.left, q.right - b.right))); break; } } }
  const z = document.querySelector(".stackzone"), b = r(document.querySelector(".board"));
  for (const c of z?.querySelectorAll(".card, .rw-face") ?? []) if (!document.body.dataset.shaking && !c.getAnimations({ subtree: true }).length && r(c).height && r(c).top < b.top - 1) out.push("the card on the stack is cut off at the top by " + Math.round(b.top - r(c).top));
  return [...new Set(out)];
})()`;

let exit = 1;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${DBG}/json/version`); await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  // RW_URL=https://... checks a published site instead (its playtest option is off by default)
  const url = process.env.RW_URL ?? `http://localhost:${PORT}/`;
  const host = await openPage("host", url, 1500, 950);
  await host.ev(`localStorage.removeItem("rw.run2"); ${ONLINE ? `localStorage.removeItem("rw.link"); localStorage.setItem("rw.line", "${ONLINE}"); ${process.env.RW_URL ? "" : `localStorage.setItem("rw.rooms", "http://localhost:${ROOMS}/");`}` : `localStorage.setItem("rw.link", "window");`} location.reload()`);
  await sleep(process.env.RW_URL ? 5000 : 1500);
  await host.until(`!!document.querySelector('[data-do="coopHost"]')`, "no Play with a friend button");
  await host.click('[data-do="coopHost"]');
  const link = await host.ev(`document.querySelector(".invite input")?.value`);
  console.log(`[${secs()}s] invite: ${link}`);
  await host.shot("1-invite");
  const guest = await openPage("friend", link, 1280, 720);
  const both = [host, guest], each = (f) => Promise.all(both.map(f));
  await each((p) => p.until(`/Your friend is here/.test(document.querySelector(".lobby")?.innerText ?? "")`, "the lobby doesn't see the other page", 20));
  console.log(`[${secs()}s] both are in the lobby`);
  await each((p) => p.ev(RECORD));
  await each((p) => p.ev(`window.__rw.duel.speed = ${Number(process.env.RW_SPEED ?? 1)}`));
  await guest.click('[data-do="pick"][data-id="liliana"]');
  await sleep(500);
  console.log("host's lobby:", await host.text(".lobby"));
  await host.click('[data-do="coopReady"]');
  await sleep(400);
  console.log(`[${secs()}s] host ready`);
  await each((p) => p.shot("2-lobby"));
  console.log(`[${secs()}s] pictures taken`);

  // the team's first main phase: both are asked at the same moment; one passes, sees "Not yet", takes it back, and is asked again
  let sharedTurn = false;
  const shared = async () => {
    const look = () => each((p) => p.ev(`(() => { const d = window.__rw.duel; return { mine: d.myTurn, turn: d.view?.turn, step: d.view?.step, type: d.prompt?.input.type, stack: d.view?.stack.length, active: document.querySelectorAll(".plate.me.active").length }; })()`));
    const asked = (x) => x.mine && x.step === "main1" && x.type === "chooseAction" && !x.stack;
    let q = await look();
    // one page is asked already: the other one still shows what happened before (a person would need longer to decide)
    for (let i = 0; i < 25 && !sharedTurn && q.some(asked) && !q.every(asked); i++) { await sleep(200); q = await look(); }
    if (q[0].mine !== q[1].mine && q[0].turn === q[1].turn && q[0].turn > 0) return bad("the same turn is mine on one page only: " + JSON.stringify(q));
    if (sharedTurn || !q.every(asked)) return;
    sharedTurn = true;
    if (q.some((x) => x.active !== 2)) bad("on the team's turn both plates should be lit: " + JSON.stringify(q));
    await each((p) => p.shot("4-together"));
    console.log(`[${secs()}s] turn ${q[0].turn}: both are asked in the first main phase; banner: ${await host.text(".turnbanner")}`);
    await host.click('.promptbar [data-do="pass"]');
    await host.until(`!!document.querySelector('.promptbar [data-do="unpass"]')`, "no Not yet button after passing first", 6);
    await guest.until(`/is done and waits/.test(document.querySelector(".promptbar")?.innerText ?? "")`, "the friend isn't told that the host is done", 6);
    console.log("  host waits:", await host.text(".promptbar"), "| friend sees:", await guest.text(".promptbar"));
    await each((p) => p.shot("4-notyet"));
    if ((await guest.ev(VIEW)).prompt !== "chooseAction" || (await guest.ev("window.__rw.duel.view.step")) !== "main1") bad("one pass moved the team on");
    await host.click('.promptbar [data-do="unpass"]');
    await host.until(`window.__rw.duel.prompt?.input.type === "chooseAction"`, "Not yet doesn't bring the question back", 6);
    await guest.until(`!/is done and waits/.test(document.querySelector(".promptbar")?.innerText ?? "")`, "the note about the partner stays", 6);
  };
  const start = async () => {
    await guest.click('[data-do="coopReady"]');
    // opening hands are asked one player at a time: both see the table, one of them is asked
    const t = Date.now(), ok = await each((p) => p.until(`(window.__rw.duel.view?.players.length ?? 0) === 4`, "the table never appeared", 90));
    let asked = false;
    for (let i = 0; i < 100 && !asked; i++) { asked = (await each((p) => p.ev(`!!window.__rw.duel.prompt`))).some(Boolean); await sleep(200); }
    if (!asked) { await whyStuck(host, guest); bad("nobody was asked about the opening hand"); ok[0] = false; }
    console.log(`[${secs()}s] table ready after ${((Date.now() - t) / 1000).toFixed(1)}s`);
    if (!ok.every(Boolean)) for (const p of both) { await p.shot("nostart"); console.log(p.name, await p.ev("JSON.stringify({ screen: document.body.dataset.screen, toast: document.querySelector('#toast,.toast')?.textContent, engine: !!window.__rw.duel.engine, isolated: crossOriginIsolated, queue: window.__rw.duel.queue?.length })"), "\n  " + p.log.slice(-25).join("\n  ")); }
    return ok.every(Boolean);
  };
  if (await start()) {
    await sleep(1500);
    await each((p) => p.shot("3-start"));
    console.log("hidden windows:", await each((p) => p.ev("document.hidden")));
    if (ONLINE) {
      const line = () => each((p) => p.ev("window.__rw.coop?.line")), linked = `window.__rw.coop?.line === "${ONLINE}"`;
      console.log(`[${secs()}s] line: ${await line()}`);
      if ((await line()).some((l) => l !== ONLINE)) bad("the line isn't " + ONLINE);
      for (let i = 0; i < 25; i++) { await each((p) => p.ev(STEP)); await sleep(150); }
      if (ONLINE === "direct") {
        await host.ev("window.__rw.coop.link.cut()");
        await host.until(`!document.querySelector("#line").hidden`, "no note about the dropped line", 5);
        await host.shot("3-away");
        await each((p) => p.until(linked, "the line doesn't come back", 40));
        await host.until(`document.querySelector("#line").hidden`, "the note stays", 5);
        console.log(`[${secs()}s] the line was cut and is back`);
        for (let i = 0; i < 15; i++) { await each((p) => p.ev(STEP)); await sleep(150); }
      }
      const HAND = `JSON.stringify(window.__rw.duel.view?.zones.filter((z) => z.zone === "hand" && z.ownerId === window.__rw.duel.me?.id).flatMap((z) => z.cards.map((c) => c.identity?.name)).sort())`;
      const before = [await guest.ev(HAND), (await guest.ev(VIEW)).turn];
      await guest.ev("location.reload()"); await sleep(2500);
      if (await guest.until(`window.__rw?.duel.view?.players.length === 4 && ${linked}`, "the friend doesn't get back to the table after a reload", 60)) {
        console.log(`[${secs()}s] the friend reloaded and is back; turn ${before[1]} -> ${(await guest.ev(VIEW)).turn}, hand ${before[0]} -> ${await guest.ev(HAND)}`);
        await guest.ev(RECORD); await guest.ev(`window.__rw.duel.speed = ${Number(process.env.RW_SPEED ?? 1)}`);
        await guest.shot("3-back");
      }
      const third = await openPage("stranger", link, 1280, 720);
      await third.ev("sessionStorage.clear()");
      if (await third.until(`/already taken/.test(document.querySelector(".lobby")?.innerText ?? "")`, "a stranger isn't told that the table is taken", 25)) console.log("stranger:", await third.text(".lobby"));
      await third.go("about:blank");
      if ((await line()).some((l) => l !== ONLINE)) bad("the stranger disturbed the line: " + await line());
    }
    let over = false, focused = 0, stuck = 0, last = "", shots = new Set(), uneven = [0, 0];
    const stackSeen = new Set(), lifeSeen = new Set(), attacked = new Set();
    while (Date.now() - t0 < maxSeconds * 1000 && !over) {
      await shared();
      const res = await each(async (p, i) => {
        const v = await p.ev(VIEW);
        if (!v) return { state: "waiting" };
        const us = v.players.filter((x) => x.friend), them = v.players.filter((x) => !x.friend);
        if (us.length !== 2 || them.length !== 2) bad(`${p.name}: teams ${JSON.stringify(v.players)}`);
        if (us[0].life !== us[1].life || them[0].life !== them[1].life) uneven[i]++;
        if (v.turn > 0) lifeSeen.add(`${us[0].life}:${them[0].life}`);
        const key = `${p.name}${v.turn}`;
        if ([5, 9, 13, 17].includes(v.turn) && !shots.has(key)) {
          shots.add(key);
          await p.shot(`4-turn${String(v.turn).padStart(2, "0")}`);
          const l = await p.ev(LAYOUT);
          if (l.length) bad(`${p.name}, turn ${v.turn}: ${l.join("; ")}`);
        }
        if (!stackSeen.has(p.name) && await p.ev(`document.querySelectorAll(".stackzone .card").length > 0`)) { await sleep(900); const l = await p.ev(LAYOUT); if (await p.ev(`document.querySelectorAll(".stackzone .card").length > 0`)) { stackSeen.add(p.name); await p.shot("4-stack"); if (l.length) bad(`${p.name}, stack: ${l.join("; ")}`); } }
        // attack the second enemy every other time, the way a player would: click its portrait first
        if (v.prompt === "chooseAttackers") {
          const did = await p.ev(`(() => { const d = window.__rw.duel, u = window.__rw.ui, t = d.prompt.input.attackTargets.filter((x) => x.kind === "player"); if (t.length < 2 || (window.__asked ??= [], window.__asked.includes(d.prompt.promptId) || window.__asked.push(d.prompt.promptId), window.__asked.length % 2)) return null;
            document.querySelector('.plate[data-player="' + t[1].id + '"]')?.click(); return u.attackFocus === t[1].id; })()`);
          if (did === false) bad(`${p.name}: a click on the second enemy didn't aim the attack at it`);
          if (did) focused++;
        }
        for (const n of await p.ev(`window.__rw.duel.view.players.flatMap((q) => window.__rw.duel.isFriend(q.id) ? [] : [q.id]).filter((id) => JSON.stringify(window.__rw.duel.view).includes('"attackTargetId":"' + id + '"'))`)) attacked.add(n);
        // targets that aren't on the board (a graveyard) come as a gallery
        if (await p.ev(`(() => { const c = document.querySelector("#modal:not([hidden]) .tg-card"); if (!c) return false; c.click(); return true; })()`)) { await sleep(300); await p.click("#modal [data-do='targets']:not([disabled])"); return { state: "prompt", type: "gallery" }; }
        return p.ev(STEP);
      });
      over = res.every((r) => r.state === "over");
      // the engine's last word to each page counts as a move too: over the slow line both wait through a long enemy turn
      const heard = await each((p) => p.ev(`window.__trace?.filter((l) => / in (state|prompt) /.test(l)).at(-1) ?? ""`));
      const sig = res.map((r, i) => `${r.state}|${r.type}|${r.turn}|${r.step}|${r.did}|${heard[i]}`).join(" & ");
      stuck = sig === last ? stuck + 1 : 0; last = sig;
      if (stuck === 150) { await whyStuck(host, guest); bad("nobody moves: " + sig); await each((p) => p.shot("stuck")); break; }
      await sleep(120);
    }
    const ends = await each((p) => p.ev(VIEW));
    console.log(`[${secs()}s] turn ${ends[0]?.turn}, over ${ends.map((e) => e?.over)}, won ${ends.map((e) => e?.won)}; lives ${ends.map((e) => e?.players.map((x) => x.name + " " + x.life).join(", ")).join(" | ")}`);
    console.log(`lives seen (us:them): ${[...lifeSeen].join(" ")}; enemies attacked: ${[...attacked].join(", ")}; aimed at the second enemy ${focused} times; views with uneven team life: ${uneven}`);
    if (over && attacked.size === 1 && focused) bad("only one of the enemies was ever attacked");
    if (process.env.RW_ATTACKS) for (const p of both) console.log(p.name, JSON.stringify(await p.ev("({ orders: window.__orders?.slice(0, 8), seen: window.__seen?.slice(0, 14) })"), null, 1));
    if (!sharedTurn) bad("both were never asked together in a first main phase");
    if (!over) bad("the duel didn't end in time");
    else {
      if (uneven.some(Boolean)) bad("a team showed two different life totals");
      if (ends[0].won !== ends[1].won) bad("the pages don't agree who won");
      await each((p) => p.until(`!!document.querySelector('.promptbar [data-do="coopAgain"]')`, "no window after the duel", 15));
      await each((p) => p.shot("5-over"));
      console.log("windows:", await Promise.all(both.map((p) => p.text(".promptbar"))));
      // again, and the friend gives up for both
      await sleep(600); // new buttons ignore clicks for 0.45 s
      await each((p) => p.click('.promptbar [data-do="coopAgain"]'));
      await sleep(800);
      await host.click('[data-do="coopReady"]');
      await sleep(400);
      if (await start()) {
        for (let i = 0; i < 100; i++) {
          if (i === 40) await guest.click("#concedeBtn");
          const v = await each((p) => p.ev(VIEW));
          if (v.every((x) => x?.over)) break;
          await each((p) => p.ev(STEP));
          await sleep(150);
        }
        const v = await each((p) => p.ev(VIEW));
        console.log(`[${secs()}s] conceded: over ${v.map((x) => x?.over)}, won ${v.map((x) => x?.won)}, turn ${v[0]?.turn}`);
        if (!v.every((x) => x?.over && !x.won)) bad("giving up didn't end the duel for both");
        await each((p) => p.until(`!!document.querySelector('.promptbar [data-do="coopAgain"]')`, "no window after giving up", 15));
      }
      // once more, and the friend leaves
      await sleep(600); // new buttons ignore clicks for 0.45 s
      await each((p) => p.click('.promptbar [data-do="coopAgain"]'));
      await sleep(800);
      await host.click('[data-do="coopReady"]');
      await sleep(400);
      if (await start()) {
        await sleep(1000);
        console.log(`[${secs()}s] third duel started`);
        if (ONLINE) { // closing the page may be a reload: the duel waits; leaving by the menu ends it
          await guest.go("about:blank");
          await host.until(`!document.querySelector("#line").hidden`, "no note after the friend closed the page", 25);
          await guest.go(link);
          await guest.until(`window.__rw?.duel.view?.players.length === 4`, "the link doesn't lead back to the table", 60);
          await guest.click("#menuBtn");
        } else await guest.go("about:blank");
        if (await host.until(`/friend left/i.test(document.querySelector("#modal")?.innerText ?? "")`, "the host isn't told that the friend left", 10)) console.log("after the friend left:", await host.text("#modal"));
        await host.shot("6-left");
        await host.click('#modal [data-do="menu"]');
        await host.until(`document.body.dataset.screen === "select" && !document.querySelector(".lobby")`, "Main menu doesn't lead back to the select screen", 10);
        // an ordinary run still boots the ordinary engine
        await host.until(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, "Begin run stays unavailable after a duel with a friend", 60);
      }
    }
  }
  for (const p of both) if (p.errors.length) bad(`${p.name}'s page errors:\n  ` + [...new Set(p.errors)].slice(0, 10).join("\n  "));
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? `\n${problems.length} PROBLEMS` : "\ncoop OK");
} catch (e) { console.error(e); } finally {
  chrome.kill();
  server.kill();
  process.exit(exit);
}
