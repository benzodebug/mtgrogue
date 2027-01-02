// Real-browser check of the duel test: starts the Vite dev server, opens the page in headless Chrome over the
// DevTools protocol, and plays a whole duel by clicking the UI's own buttons and cards (Forge's AI plays the other
// seat). Logs boot time, AI turn times, errors, and saves screenshots. Pattern copied from ManaSpire/test/browser.mjs.
// Run: node test/browser-duel.mjs [maxSeconds] [outDir]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const maxSeconds = Number(process.argv[2] ?? 300);
const out = process.argv[3] || path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome/Edge found");
// RW_LAUNCHER=1 tests the built game through launcher/serve.mjs (what Roguewalker.bat runs) instead of the dev server.
const LAUNCHER = process.env.RW_LAUNCHER === "1";
const PORT = LAUNCHER ? 8141 : 8130, DBG = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);

const server = LAUNCHER
  ? spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } })
  : spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile")}`,
  "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });

// Runs inside the page every tick: answers the current prompt by clicking what a player would click.
const STEP = `(() => {
  const rw = window.__rw; if (!rw) return { state: "no-handle" };
  const d = rw.duel, v = d.view, p = d.prompt;
  const click = (sel) => { const el = document.querySelector(sel); if (el) { el.click(); return true; } return false; };
  if (v && v.gameOver) return { state: "over", turn: v.turn, winner: d.playerName(v.winnerId), lives: v.players.map(x => x.name + " " + x.life) };
  if (!p) return { state: "waiting" };
  const t = p.input.type;
  let did = "";
  switch (t) {
    case "mulligan": did = click('[data-do="keep"]') && "keep"; break;
    case "chooseAction": {
      // every 4th turn, try the turn-skipping buttons instead of playing
      if (v.turn % 4 === 0) {
        const skip = document.querySelector('[data-do="endTurn"], [data-do="toMyTurn"]');
        if (skip) { const label = skip.textContent.trim(); skip.click(); did = "button " + label; break; }
      }
      // the glow class sits on the [data-card] element on the battlefield, on its inner .card in the hand
      const cards = [...document.querySelectorAll("[data-card]")].filter(el => el.matches(".playable") || el.querySelector(":scope > .card.playable"));
      // play a land first, then any spell; otherwise pass
      const land = cards.find(el => d.card(el.dataset.card)?.types.includes("Land"));
      const pick = land || cards.find(el => !d.card(el.dataset.card)?.types.includes("Land"));
      // (a card that was tried twice this turn is skipped: it may be unpayable, e.g. a Fireball with a big X)
      const tk = v.turn + ":" + pick?.dataset.card;
      if (pick && (window.__tried ??= new Map()).get(tk) !== 2 && !window.__triedPrompt?.has(p.promptId + tk)) {
        window.__tried.set(tk, (window.__tried.get(tk) ?? 0) + 1);
        (window.__triedPrompt ??= new Set()).add(p.promptId + tk);
        pick.click(); const menu = document.querySelector(".menu button"); if (menu) menu.click();
        did = "play " + d.card(pick.dataset.card)?.identity.name;
      } else {
        // the bar's main button: Go to combat / End turn / Continue / Let it resolve
        const b = document.querySelector(".promptbar .btn.primary");
        did = b ? (b.click(), "button " + b.textContent.trim()) : "";
      }
      break;
    }
    // with the Auto-pay toggle on (the default) the page pays by itself; only click when it's off
    // (when auto-pay gives up, e.g. a Fireball with too big an X, cancel like a player would)
    case "payManaCost":
      if (rw.ui.payTries >= 3) { did = click('[data-do="cancelPay"]') && "cancel pay"; break; }
      did = (p.input.canConfirmFromPool || document.querySelector("#autoPay").checked ? "(auto)" : click('[data-do="autopay"]') && "autopay"); break;
    case "chooseAttackers": click('[data-do="allAttack"]'); did = click('[data-do="attack"]') && "attack all"; break;
    case "chooseBlockers": {
      // block the first attacker with the first available blocker, if any
      const i = p.input;
      const a = i.attackers.find(x => x.validBlockerIds.length);
      if (a && !rw.ui.blocks.size) {
        document.querySelector('[data-card="' + a.validBlockerIds[0] + '"]')?.click();
        document.querySelector('[data-card="' + a.attackerId + '"]')?.click();
      }
      did = click('[data-do="block"]') && "block " + rw.ui.blocks.size; break;
    }
    case "chooseBoardTargets": {
      const tgt = document.querySelector(".target-ok[data-card], .target-ok[data-stack], .plate.target-ok");
      if (tgt) { tgt.click(); did = tgt.matches("[data-stack]") ? "target a spell" : "target"; if (tgt.matches("[data-stack]")) window.__spellTargets = (window.__spellTargets ?? 0) + 1; }
      if (true) did = (click('[data-do="targets"]:not([disabled])') || click('[data-do="cancelTargets"]')) && "targets done";
      break;
    }
    case "chooseCombatDamageAssignment": did = click('[data-do="assign"]:not([disabled])') && "split"; break; // (not the first button: that is a −)
    case "chooseBoolean": did = click('[data-do="bool"][data-v="1"]') && "yes"; break;
    case "chooseFromSelection": if (click('[data-do="pickOption"]')) { did = "option"; break; } document.querySelector('#modal input[name="sel"]')?.click(); did = click('[data-do="selection"]') && "select"; break;
    // scry: send the first card to the bottom, keep the rest
    case "scry": {
      if (!window.__scryShot) { window.__scryShot = 1; return { state: "prompt", type: t, did: "scry-shot", turn: v?.turn, step: v?.step }; }
      document.querySelector("#modal [data-scryid]")?.click();
      window.__scryChoice = [...document.querySelectorAll("#modal [data-scryid]")].map(e => (e.querySelector("img")?.alt || "?") + ":" + e.querySelector(".where").textContent).join(", ");
      did = click('[data-do="scry"]') && "scry " + window.__scryChoice; break;
    }
    case "chooseCards": {
      // cards on the table or in the hand are clicked there (they answer after 0.45 s), others in the window
      if (document.querySelector("#modal").hidden) {
        const need = Math.max(p.input.min, p.input.max === 1 ? 1 : 0), left = [...document.querySelectorAll("#hand .hc:has(> .card.selectable), .field [data-card].selectable")];
        if (rw.ui.picks.size < need && left.length) { left[0].click(); did = "card in place"; } else did = click('[data-do="cards"]') && "cards";
        break;
      }
      const n = p.input.min; [...document.querySelectorAll("#modal [data-pickid]")].slice(0, n).forEach(e => e.click()); did = click('[data-do="cards"]') && "cards"; break; }
    default: { const b = document.querySelector("#modal .btn.primary, #modal .btn, .promptbar .btn.primary, .promptbar .btn"); if (b) { b.click(); did = "modal " + t; } }
  }
  return { state: "prompt", type: t, did, turn: v?.turn, step: v?.step };
})()`;

let exit = 1;
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result?.result?.value;
  };
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(out, name), Buffer.from(r.result.data, "base64"));
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  const navAt = Date.now();
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  console.log(`[${secs()}s] page opened; crossOriginIsolated =`, await (async () => { await sleep(800); return evalJs("crossOriginIsolated"); })());

  // A run left in the test profile would open the run screen: start from character select
  if (await evalJs(`!!localStorage.getItem("rw.run2")`)) { await evalJs(`localStorage.removeItem("rw.run2"); location.reload()`); await sleep(1500); }
  // Character select: wait until the engine is ready (Begin button text), screenshot, pick Ajani, begin.
  for (let i = 0; i < 120; i++) {
    if (await evalJs(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`)) break;
    await sleep(250);
  }
  await sleep(1500); // portraits
  await shot("0-select.png");
  console.log(`[${secs()}s] select screen:`, await evalJs(`[...document.querySelectorAll(".slot")].map(s => s.querySelector(".nm").textContent + (s.disabled ? " (locked)" : "")).join(", ")`));
  // RW_CHAR=jace|liliana|chandra|nissa picks that character (default: the preselected one)
  if (process.env.RW_CHAR) {
    await evalJs(`document.querySelector('[data-do="pick"][data-id="${process.env.RW_CHAR}"]').click()`);
    await sleep(600);
    await shot("0-select-picked.png");
    console.log("picked:", await evalJs(`document.querySelector(".hero h2, .hero .nm, .hero")?.textContent.trim().slice(0, 80)`));
  }
  // RW_EDITDECK=1: open the deck screen, swap some cards, try the limits, suggest lands, Done; the duel then
  // checks that the library holds the edited deck.
  let editedSize = null;
  if (process.env.RW_EDITDECK === "1") {
    await evalJs(`localStorage.clear()`);
    await evalJs(`document.querySelector('[data-do="editDeck"]').click()`);
    await sleep(1500);
    await shot("0-deck.png");
    const deckState = `(() => ({ count: document.querySelector(".db-count b")?.textContent, rows: document.querySelectorAll(".db-row").length, pool: document.querySelectorAll(".db-card").length, spent: document.querySelectorAll(".db-card.spent").length, toast: document.querySelector("#toast")?.textContent }))()`;
    console.log("deck screen opened:", JSON.stringify(await evalJs(deckState)));
    // take out every copy of the first creature in the list, add every card that still has copies, then fill lands
    const steps = await evalJs(`(() => {
      const log = [];
      const first = document.querySelector(".db-row");
      const name = first?.dataset.name;
      for (let i = 0; i < 4; i++) document.querySelector('.db-row[data-name="' + CSS.escape(name) + '"] [data-remove]')?.click();
      log.push("took out " + name + " -> " + document.querySelector(".db-count b").textContent);
      const addable = [...document.querySelectorAll(".db-card:not(.spent)")].map(e => e.dataset.add);
      for (const n of addable.slice(0, 6)) document.querySelector('.db-card[data-add="' + CSS.escape(n) + '"]')?.click();
      log.push("added " + addable.slice(0, 6).join(", ") + " -> " + document.querySelector(".db-count b").textContent);
      // a spent card refuses another copy with a toast
      const spent = document.querySelector(".db-card.spent");
      if (spent) { spent.click(); log.push("clicked spent " + spent.dataset.add + ": toast " + JSON.stringify(document.querySelector("#toast").textContent)); }
      // right-click takes one out
      const has = document.querySelector(".db-card.has");
      if (has) { has.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })); log.push("right-clicked " + has.dataset.add + " -> " + document.querySelector(".db-count b").textContent); }
      // empty the lands, Done must refuse; then Suggest lands
      // (each click redraws the screen, so look the button up again every time)
      for (const nm of ["Plains", "Island", "Swamp", "Mountain", "Forest"]) for (let i = 0; i < 30; i++) document.querySelector('.db-basic[data-name="' + nm + '"] [data-remove]:not([disabled])')?.click();
      log.push("no basics -> " + document.querySelector(".db-count b").textContent);
      document.querySelector('[data-db="done"]').click();
      log.push("Done with too few: still on deck screen = " + (document.body.dataset.screen === "deck") + ", toast " + JSON.stringify(document.querySelector("#toast").textContent));
      document.querySelector('[data-db="lands"]').click();
      log.push("suggest lands -> " + document.querySelector(".db-count b").textContent + " (" + [...document.querySelectorAll(".db-basic b")].map(b => b.textContent).join("/") + ")");
      return log;
    })()`);
    for (const s of steps) console.log("  " + s);
    await sleep(400);
    await shot("0-deck-edited.png");
    editedSize = Number(await evalJs(`document.querySelector(".db-count b").textContent`));
    await evalJs(`document.querySelector('[data-db="done"]').click()`);
    await sleep(500);
    console.log("after Done: screen", await evalJs("document.body.dataset.screen"), "| select shows", await evalJs(`document.querySelector(".facts div:nth-child(3)")?.textContent.replace(/\\s+/g, " ").trim()`));
    await shot("0-select-edited.png");
  }
  // Begin run -> the run screen (the act's three fights, the first opponent) -> Fight
  await evalJs(`localStorage.removeItem("rw.run")`);
  await evalJs(`document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  // Begin opens the run screen: go on into its first fight
  await sleep(800);
  await evalJs("for (let i = 0; i < 12; i++) for (const a of [\"openPack\", \"skipPack\", \"ackPack\", \"ackDeck\"]) document.querySelector(`[data-run=\"${a}\"]`)?.click();"); // the starting packs, and the suggested deck
  await evalJs(`document.querySelector('[data-run="ack"]')?.click(); document.querySelector(".spot.now")?.click()`); // the map: its first spot is a fight
  await sleep(500);
  await evalJs(`document.querySelector('[data-run="fight"]')?.click()`);
  await sleep(900);
  await shot("0-run.png");
  console.log("run screen:", await evalJs(`document.body.dataset.screen + " | " + [...document.querySelectorAll(".node")].map(n => n.className.replace("node ", "") + ": " + n.querySelector("b").textContent + " (" + n.querySelector("small").textContent + ")").join(" · ") + " | next: " + (document.querySelector(".encounter h2")?.textContent ?? "-") + " | life " + document.querySelector(".run-life")?.textContent`));

  // Wait for the first prompt (engine boot + game start).
  let firstPromptMs = null;
  for (let i = 0; i < 240 && firstPromptMs == null; i++) {
    await sleep(250);
    if (await evalJs("!!window.__rw?.duel?.prompt")) firstPromptMs = Date.now() - navAt;
  }
  const timings = await evalJs("JSON.stringify(window.__rw?.duel?.timings ?? null)");
  console.log(`[${secs()}s] first prompt ${firstPromptMs} ms after navigation; duel timings ${timings}`);
  await shot("1-mulligan.png");
  if (editedSize != null) console.log("edited deck in the duel: hand + library =", await evalJs(`(() => { const d = window.__rw.duel; return (d.zone(d.me.id, "hand")?.count ?? 0) + (d.zone(d.me.id, "library")?.count ?? 0); })()`), "| deck screen said", editedSize);
  console.log("shown during mulligan:", await evalJs(`[...document.querySelectorAll(".plate .life")].map(e => e.textContent).join(" / ")`));
  console.log("engine at mulligan:", await evalJs(`(() => { const d = window.__rw.duel; return d.view.players.map(p => p.name + " " + p.life + " life, relics [" + d.relicCards(p.id).map(c => c.identity.name).join(", ") + "]").join(" | "); })()`));
  if (process.env.RW_SPEED) await evalJs(`(() => { const s = document.querySelector("#speed"); s.value = ${JSON.stringify(process.env.RW_SPEED)}; s.dispatchEvent(new Event("change")); })()`);
  // Record each AI spell shown in the stack zone, and whether the main regions ever move (they shouldn't).
  await evalJs(`(() => {
    window.__spots = []; window.__moved = new Set(); let last = "";
    const sig = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map(Math.round).join(",") : ""; };
    const regions = [".centerline", ".actionzone", ".stackzone", ".field.mine", ".field.them", ".hand", ".seat.me", ".seat.them"];
    const base = Object.fromEntries(regions.map(s => [s, sig(s)]));
    setInterval(() => {
      const top = document.querySelector(".stack-top.theirs");
      const cur = top ? top.querySelector(".who")?.textContent + " " + (top.querySelector("img")?.alt ?? "") + " " + (top.querySelector(".tgt")?.textContent ?? "") : "";
      if (cur && cur !== last) window.__spots.push(cur.trim());
      last = cur;
      if (!document.body.dataset.shaking) for (const s of regions) if (sig(s) && sig(s) !== base[s]) window.__moved.add(s + " " + base[s] + " -> " + sig(s));
    }, 100);
  })()`);
  // Count the animations that show up in the #fx layer (fx.ts), by kind
  await evalJs(`(() => {
    window.__fx = {};
    const kind = (e) => e.classList.contains("fx-svg") ? (e.querySelector("path") ? "bolt" : "beam") : e.classList.contains("fx-swing") ? "swing" : e.classList.contains("fx-ghost") ? "ghost (dies/leaves/shatter)" : e.classList.contains("fx-orb") ? "orb" : e.classList.contains("fx-rise") ? "rise" : e.classList.contains("fx-dmg") ? "damage number" : e.classList.contains("fx-burst") ? "burst" : null;
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) { const k = n.nodeType === 1 && kind(n); if (k) window.__fx[k] = (window.__fx[k] ?? 0) + 1; } }).observe(document.querySelector("#fx"), { childList: true });
  })()`);
  const fxShots = new Set();
  let spotShots = 0, aimShot = false;
  const buttons = new Set();

  let lastTurn = -1, shots = 0, lastSig = "", stuck = 0, result = null;
  const counts = {};
  while (Date.now() - t0 < maxSeconds * 1000) {
    await sleep(120);
    if (spotShots < 3 && await evalJs(`!!document.querySelector(".stack-top.theirs")`)) await shot(`spot-${++spotShots}.png`);
    if (!aimShot && await evalJs(`!!document.querySelector(".arrows path[marker-end]")`)) { aimShot = true; await shot("spot-arrow.png"); }
    for (const [k, sel] of [["bolt", ".fx-svg path"], ["beam", ".fx-svg line"], ["swing", ".fx-swing"], ["dies", ".fx-ghost:not(.fx-swing)"], ["orb", ".fx-orb"]]) {
      if (!fxShots.has(k) && await evalJs(`!!document.querySelector("#fx ${sel}")`)) { fxShots.add(k); await sleep(k === "bolt" ? 60 : 180); await shot(`fx-${k}.png`); }
    }
    const r = await evalJs(STEP);
    if (r.state === "over") { result = r; break; }
    if (r.did?.startsWith?.("button ")) buttons.add(r.did.slice(7) + (r.turn != null ? "" : ""));
    if (r.did === "scry-shot") { await sleep(500); await shot("1b-scry.png"); continue; }
    if (r.did?.startsWith?.("scry ")) console.log("scry:", r.did.slice(5));
    if (r.state === "prompt") {
      counts[r.type] = (counts[r.type] ?? 0) + 1;
      const sig = `${r.type}|${r.turn}|${r.step}|${r.did}`;
      stuck = sig === lastSig ? stuck + 1 : 0; lastSig = sig;
      if (stuck === 50) { console.log("STUCK on", sig); await shot("stuck.png"); break; }
      if (r.turn !== lastTurn) {
        if (lastTurn < 1 && r.turn >= 1) console.log("start of turn 1: engine", await evalJs(`window.__rw.duel.view.players.map(p => p.name + " " + p.life).join(" vs ")`), "| shown", await evalJs(`[...document.querySelectorAll(".plate .life")].map(e => e.textContent).join(" / ")`), "| my battlefield", await evalJs(`(() => { const d = window.__rw.duel; return (d.zone(d.me.id, "battlefield")?.cards ?? []).map(c => c.identity?.name).join(", "); })()`));
        lastTurn = r.turn;
        const lives = await evalJs("window.__rw.duel.view.players.map(p => p.name + ' ' + p.life).join(' vs ')");
        console.log(`[${secs()}s] turn ${r.turn}: ${lives}`);
        if (r.turn >= 3 && shots < 3 && r.turn % 3 === 0) await shot(`2-turn${r.turn}.png`), shots++;
      }
    }
  }
  await sleep(600);
  await shot("3-end.png");
  const t = await evalJs("JSON.stringify(window.__rw.duel.timings)");
  const logLines = await evalJs("[...document.querySelectorAll('#log li')].map(li => li.textContent)");
  console.log("prompt counts:", JSON.stringify(counts), "| spells targeted on the stack:", await evalJs("window.__spellTargets ?? 0"));
  console.log("buttons used:", [...buttons].join(" | "));
  const spots = await evalJs("window.__spots");
  console.log(`AI spells shown on the stack: ${spots.length}:`, [...new Set(spots)].slice(0, 12).join(" | "));
  console.log("animations seen:", JSON.stringify(await evalJs("window.__fx")), "| screenshots:", [...fxShots].join(", ") || "none");
  const moved = await evalJs("[...window.__moved]");
  console.log("regions that moved:", moved.length ? "\n  " + moved.slice(0, 10).join("\n  ") : "none");
  console.log("duel timings:", t);
  // RW_LOGGREP=<regex>: every log line that matches (e.g. "Firebreathing")
  if (process.env.RW_LOGGREP) { const re = new RegExp(process.env.RW_LOGGREP, "i"); console.log(`log lines matching /${process.env.RW_LOGGREP}/:`, JSON.stringify(logLines.filter((l) => re.test(l)))); }
  console.log(`first 8 log lines:\n  ` + logLines.slice(0, 8).join("\n  "));
  console.log(`log has ${logLines.length} lines; last 12:\n  ` + logLines.slice(-12).join("\n  "));
  const mine = await evalJs("(() => { const d = window.__rw.duel; return [...new Set(d.view.zones.filter(z => z.ownerId === d.me.id && (z.zone === 'battlefield' || z.zone === 'graveyard')).flatMap(z => z.cards.map(c => c.identity?.name)))]; })()");
  console.log("our cards that reached battlefield/graveyard:", mine.join(", ") || "NONE");
  console.log("page errors:", errors.length ? "\n  " + [...new Set(errors)].slice(0, 15).join("\n  ") : "none");
  if (result) {
    console.log(`[${secs()}s] GAME OVER turn ${result.turn}; winner ${result.winner}; ${result.lives.join(" vs ")}`);
    await sleep(700); // Victory / Defeat is called out first
    await shot("3a-called-out.png");
    await sleep(2500);
    await shot("3b-over-modal.png");
    const over = await evalJs(`document.querySelector(".promptbar .result") && document.querySelector(".promptbar").innerText.replace(/\\s+/g, " ").trim()`);
    console.log("result in the action box:", over);
    // Continue goes back to the run (what happens there is browser-plane.mjs's job)
    await evalJs(`document.querySelector('.promptbar [data-do="toRun"]')?.click()`);
    await sleep(900);
    const back = await evalJs("document.body.dataset.screen");
    console.log("after Continue: screen", back);
    exit = over && back === "run" && !errors.length && !moved.length ? 0 : 3;
  } else console.log("NO RESULT (timeout or stuck)");
  ws.close();
} finally {
  chrome.kill();
  server.kill();
  process.exit(exit);
}
