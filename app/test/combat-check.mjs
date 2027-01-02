// Browser check of combat (user, 2026-12-29): coloured, numbered lines join blockers and attackers (while choosing, and after),
// unblocked attackers say so, the enemy's blocks stay in view, and combat always leads to your second main phase.
// Screenshots: test/out/combat-*.png.   Run: npx vite build; node test/combat-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8167, DBG = 9367;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-combat")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => fs.writeFileSync(path.join(out, `combat-${n}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Page.enable"); await send("Runtime.enable");
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await size(1900, 946);
  await js(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.removeItem("rw.speed"); window.__old = 1; location.reload()`);
  await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
  await js(`document.querySelector('[data-do="pick"][data-id="ajani"]').click(); document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  await until("!!window.__rw.run()");
  const load = async (change) => { await js(`(() => { const r = window.__rw.run(); (${change})(r); localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`); await until(`!window.__old && !!window.__rw?.run() && document.body.dataset.screen === "run"`); };

  const DECK = [["Mons's Goblin Raiders", 9], ["Savannah Lions", 5], ["Plains", 7], ["Mountain", 9]];
  await load(`(r) => { delete r.map; r.queue = []; r.step = 0; r.planeId = "zendikar"; r.relics = ["obzedat_ledger"]; r.life = r.maxLife = 90; r.deck = ${JSON.stringify(DECK)}; r.collection = ${JSON.stringify(DECK.slice(0, 3))}; r.node = { kind: "fight", done: false, enemyId: "ulamog" }; r.fight = { enemyId: "ulamog", elite: false, lifeDelta: 70, cutCards: 0, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; }`);
  // an enemy that will block: walls and bears. And a record of what the engine itself reports about blocks on my turn.
  await js(`(() => { const d = window.__rw.duel, start = d.start.bind(d), got = d.receiveState.bind(d); window.__sent = new Set();
    d.start = (mine, theirs, ...rest) => start(mine, { ...theirs, cards: [["Forest", 13], ["Wall of Wood", 6], ["Grizzly Bears", 11]].map(([name, count]) => ({ name, count, setCode: "LEA" })) }, ...rest);
    d.receiveState = (v) => { if (v.combatAssignments?.length && v.players.find((p) => p.id === v.activePlayerId)?.isHuman) window.__sent.add(v.turn); return got(v); }; })()`);
  await js(`document.querySelector('[data-run="fight"]').click()`);
  check(await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000), "the duel starts");
  await sleep(700); await js(`document.querySelector('[data-do="keep"]').click()`);

  // what the table shows about the blocks, compared with what the engine says
  const LOOK = `(() => {
    const d = window.__rw.duel, v = d.view, p = d.prompt; if (!v) return null;
    const board = document.querySelector("svg.arrows"), at = (id) => { const e = document.querySelector('.field .perm[data-card="' + id + '"] > .card'); return e && e.getBoundingClientRect(); };
    const blocks = p?.input.type === "chooseBlockers" ? [...window.__rw.ui.blocks].map(([b, a]) => ({ blockerId: b, attackerId: a })) : v.combatAssignments ?? [];
    const o = board?.getBoundingClientRect();
    const lines = [...document.querySelectorAll(".arrows .combat path.pl:not(.under)")].map((e) => { const n = e.getAttribute("d").match(/-?[\\d.]+/g).map(Number); return [n[0] + o.left, n[1] + o.top, n[6] + o.left, n[7] + o.top]; });
    const near = (x, y, r) => r && x > r.left - 6 && x < r.right + 6 && y > r.top - 8 && y < r.bottom + 8;
    const drawn = blocks.filter((b) => lines.some((l) => near(l[0], l[1], at(b.blockerId)) && near(l[2], l[3], at(b.attackerId)))).length;
    return { over: v.gameOver, turn: v.turn, step: v.step, my: v.activePlayerId === d.me.id, type: p?.input.type, blocks: blocks.length, lines: lines.length, drawn,
      discs: document.querySelectorAll(".arrows .combat .pn").length, open: document.querySelectorAll(".arrows .combat .open").length, rims: document.querySelectorAll(".perm.paired").length,
      attackers: v.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards).filter((c) => c.isAttacking).length,
      words: document.querySelector(".blocklist")?.innerText.replace(/\\n/g, " ") ?? "", end: !!document.querySelector('.promptbar [data-do="endTurn"]') };
  })()`;
  const upright = new Set();
  const seen = { mine: 0, theirs: 0, choosing: 0, open: 0, early: 0, declared: new Set(), attacked: new Set(), main2: new Set(), ended: new Set(), wrong: new Set(), endInCombat: 0 };
  let blockShownFrom = 0, longest = 0;
  for (const end = Date.now() + 100000; Date.now() < end; await sleep(60)) {
    const s = await js(LOOK);
    if (!s) continue;
    if (s.over) break;
    // attackers lie tapped (drawn wider than high) unless they have vigilance
    if (/^combatDeclare/.test(s.step)) for (const x of await js(`(() => { const d = window.__rw.duel; return [...document.querySelectorAll(".field .perm.attacking")].filter((e) => { const c = d.card(e.dataset.card), r = e.querySelector(".card").getBoundingClientRect(); return !c.keywords.some((k) => /vigilance/i.test(k)) && r.width < r.height && getComputedStyle(e).visibility !== "hidden" && !e.getAnimations().length; }).map((e) => d.card(e.dataset.card).identity.name + (d.card(e.dataset.card).tapped ? " (tapped)" : " (untapped)")); })()`)) upright.add(x);
    if (s.attackers && s.my && !seen.tap) { seen.tap = 1; await sleep(400); await shot("tapped"); }
    const fight = s.step === "combatDeclareBlockers";
    if (!seen.relic) { // a relic that triggers shows its picture and text on the stack
      const t = await js(`(() => { const f = document.querySelector(".stack-top .relic-face"), i = f?.querySelector("img"); return f && { name: f.innerText.trim(), pic: !!i && i.complete && i.naturalWidth > 0, who: document.querySelector(".stack-top .who").textContent, what: document.querySelector(".stack-top .what")?.textContent ?? "" }; })()`);
      if (t?.pic) { seen.relic = t; await shot("relic-stack"); }
    }
    if (fight && s.blocks) {
      if (s.lines !== s.blocks || s.drawn !== s.blocks) { await sleep(120); const again = await js(LOOK); if (again.step === s.step && again.blocks && again.drawn !== again.blocks) seen.wrong.add(`turn ${s.turn}: ${again.blocks} blocks, ${again.lines} lines, ${again.drawn} joined`); }
      else if (s.my) { if (!seen.mine++) await shot("they-block"); } else if (!seen.theirs++) await shot("you-block");
      if (s.my) { blockShownFrom ||= Date.now(); longest = Math.max(longest, Date.now() - blockShownFrom); }
    } else blockShownFrom = 0;
    if (!s.my && s.open && !seen.declared?.has(s.turn)) seen.early++;
    if (fight && s.open && !seen.open++) await shot("unblocked");
    if (s.my && /^combat/.test(s.step) && s.type === "chooseAction" && s.end) seen.endInCombat++;
    if (s.my && s.step === "main2" && s.type === "chooseAction") seen.main2.add(s.turn);
    if (seen.mine && seen.theirs && seen.choosing && seen.open && seen.main2.size >= 3 && longest > 1200) break;
    if (!s.type) continue;
    if (s.type === "chooseAttackers" && s.my) { await sleep(600); await js(`if (!window.__rw.ui.attackers.size) document.querySelector('[data-do="allAttack"]').click()`); await sleep(100); seen.attacked.add(s.turn); await js(`document.querySelector('[data-do="attack"]').click()`); continue; }
    if (s.type === "chooseBlockers" && seen.theirs) { seen.declared.add(s.turn); await js(`document.querySelector('[data-do="block"]').click()`); continue; } // from now on they are kept for attacking
    if (s.type === "chooseBlockers") {
      await js(`(() => { const i = window.__rw.duel.prompt.input, used = new Set(); for (const a of [...i.attackers, ...i.attackers]) { const b = a.validBlockerIds.find((x) => !used.has(x)); if (!b || used.size >= 3) continue; used.add(b); document.querySelector('[data-card="' + b + '"]').click(); document.querySelector('[data-card="' + a.attackerId + '"]').click(); } })()`);
      await sleep(150);
      const c = await js(LOOK);
      if (c.blocks) { if (c.drawn === c.blocks && c.words) { if (!seen.choosing++) { await shot("choosing"); console.log("        ", c.words); } } else seen.wrong.add(`choosing: ${JSON.stringify(c)}`); }
      seen.declared.add(s.turn); await js(`document.querySelector('[data-do="block"]').click()`); continue;
    }
    if (s.type === "chooseAction" && s.my && s.step === "main2") { await sleep(600); await js(`document.querySelector('.promptbar [data-do="endTurn"]')?.click()`); continue; }
    if (s.type === "chooseAction" && s.my && s.step === "main1") {
      const did = await js(`(() => { const d = window.__rw.duel, v = d.view; window.__n ??= {}; const x = [...document.querySelectorAll("#hand [data-card]")].filter((e) => e.querySelector(":scope > .card.playable")).map((e) => ({ e, c: d.card(e.dataset.card) })).filter((y) => y.c && (window.__n[v.turn + y.c.id] ?? 0) < 2).sort((a, b) => b.c.types.includes("Land") - a.c.types.includes("Land"))[0]; if (!x) return false; window.__n[v.turn + x.c.id] = (window.__n[v.turn + x.c.id] ?? 0) + 1; x.e.click(); return true; })()`);
      if (did) continue;
      await sleep(500); await js(`document.querySelector('.ph.go[data-v="combat"]')?.click()`); await sleep(200);
      if (await js(`window.__rw.duel.prompt?.input.type === "chooseAction" && window.__rw.duel.view.step === "main1"`)) await js(`document.querySelector('.promptbar .btn.primary')?.click()`);
      continue;
    }
    await js(STEP);
  }
  const skipped = [...seen.attacked].filter((t) => !seen.main2.has(t) && t !== Math.max(...seen.attacked));
  check(!!seen.relic && /triggers/.test(seen.relic.who) && seen.relic.what.length > 20, `a relic on the stack shows its picture and text ${JSON.stringify(seen.relic)}`);
  console.log("         the enemy blocked on turns", await js("[...window.__sent].join()"));
  check(seen.mine > 0, "when the enemy blocks, a line joins every blocker to its attacker");
  check(longest > 1200, `the enemy's blocks stay in view (${longest} ms)`);
  check(seen.choosing > 0, "the lines show while you choose your blockers");
  check(seen.theirs > 0, "and stay after you've confirmed them");
  check(seen.open > 0, "attackers nobody blocks are marked");
  check(!seen.early, "but not before you have chosen your blockers");
  check(!seen.wrong.size, `lines and blocks agree ${[...seen.wrong].join(" | ")}`);
  check(seen.main2.size >= 2 && !skipped.length, `after combat you're in the second main phase (turns ${[...seen.main2]}; attacked on ${[...seen.attacked]}; missed ${skipped})`);
  check(!upright.size, `attackers are turned sideways ${[...upright].join()}`);
  check(!seen.endInCombat, "no End turn button in the middle of combat");
  console.log(problems.length ? `${problems.length} PROBLEMS\n${problems.join("\n")}` : "combat OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
