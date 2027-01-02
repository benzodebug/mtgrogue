// Real-browser check of a whole run through its three planes (RW_VIA=theros,ixalan,phyrexia picks them; default the first of each act): the built game through the launcher (what Roguewalker.bat
// runs), headless Chrome over the DevTools protocol. Begins a run and clicks through every step the way a player
// would: the plane's map, spot by spot (elites where the roads lead there) -> boss -> boss reward -> the
// run's end. The first duel is played out by the duel bot (same as browser-duel.mjs); the others are started and
// checked (seating, life, relics in the command zone), then ended as a win through the test hook, to keep the
// test short. Also opens Collection & deck once and takes a card out (the collection must keep it).
// Screenshots go to test/out/plane-*.png.
// Run: npx vite build; node test/browser-plane.mjs [maxSeconds=600]   (RW_CHAR=liliana picks a character,
//      RW_FRESH=1 forgets the card pictures looked up so far, RW_PLAYALL=1 plays every duel out instead of only the first)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const maxSeconds = Number(process.argv[2] ?? 600);
const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome/Edge found");
const PORT = 8141, DBG = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);
// the duel bot's step, shared with browser-duel.mjs
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];

const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-plane")}`,
  "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });

let exit = 1;
const problems = [];
const bad = (s) => { problems.push(s); console.log("PROBLEM:", s); };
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
  let shotN = 0;
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(out, `plane-${String(++shotN).padStart(2, "0")}-${name}.png`), Buffer.from(r.result.data, "base64"));
  };
  const click = (sel) => evalJs(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const text = (sel) => evalJs(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, " ").trim() ?? null`);
  const runJs = (expr) => evalJs(`(() => { const r = window.__rw.run(); return ${expr}; })()`);

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await sleep(1000);
  // RW_MOTION=off|reduced|full plays the plane with that animation setting
  await evalJs(`localStorage.removeItem("rw.run2"); localStorage.removeItem("rw.run"); ${process.env.RW_FRESH ? `localStorage.removeItem("mtg.cardImages.v3");` : ""} ${process.env.RW_MOTION ? `localStorage.setItem("rw.motion", ${JSON.stringify(process.env.RW_MOTION)});` : `localStorage.removeItem("rw.motion");`} location.reload()`);
  await sleep(1500);
  for (let i = 0; i < 160; i++) {
    if (await evalJs(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`)) break;
    await sleep(250);
  }
  if (process.env.RW_CHAR) { await click(`[data-do="pick"][data-id="${process.env.RW_CHAR}"]`); await sleep(500); }
  const via = (process.env.RW_VIA ?? "").split(",").filter(Boolean);
  await sleep(1200);
  await shot("select");
  console.log(`[${secs()}s] select:`, await text(".hero"));
  await click('[data-do="begin"]');
  if ((await evalJs(`document.querySelectorAll('[data-do="startPlane"]').length`)) !== 2) bad("no choice of the first plane");
  const offered = await evalJs(`[...document.querySelectorAll('[data-do="startPlane"]')].map((e) => e.dataset.id)`);
  await click(`[data-do="startPlane"][data-id="${offered.includes(via[0]) ? via[0] : offered[0]}"]`);
  await sleep(1200);
  if (await evalJs(`document.body.dataset.screen`) !== "run") bad("Begin run didn't open the run screen");
  await shot("run-start");
  console.log(`[${secs()}s] run screen: ${await text(".plane-banner")} | path: ${await evalJs(`[...document.querySelectorAll(".pnode")].map(n => n.className.split(" ")[1] + ":" + n.querySelector(".pn-k").textContent + "(" + n.querySelector("small").textContent + ")").join(" · ")`)}`);

  // the starting boosters, one after another, then the suggested deck
  let packsOpened = 0;
  while (await runJs(`r.queue[0]?.kind === "startPack"`) && packsOpened < 9) {
    packsOpened++;
    await sleep(700);
    if (packsOpened % 2) await shot("startpack-sealed");
    if (!(await evalJs(`document.querySelector('.run-buttons [data-run="deck"]').disabled`))) bad("the deck screen is open before the packs are");
    await click('.booster[data-run="openPack"]');
    await sleep(4600);
    if (packsOpened % 2) await shot("startpack-open");
    const shown = await evalJs(`document.querySelectorAll(".pack-card").length`), want = await runJs(`r.queue[0].cards.length`);
    if (!(await evalJs(`(() => { const b = document.querySelector('[data-run="ackPack"]').getBoundingClientRect(); return b.bottom <= innerHeight; })()`))) bad("the Next pack button is off the screen");
    if (shown !== want) bad(`starting pack shows ${shown} of ${want} cards`);
    console.log(`    ${await text(".pack-panel .tag")}:`, await evalJs(`[...document.querySelectorAll(".pack-card .rw-face")].map(c => c.dataset.name).join(", ")`));
    await click('[data-run="ackPack"]');
  }
  if (packsOpened !== 5) bad(`${packsOpened} starting packs`);
  await sleep(700); await shot("first-deck");
  if (!/Build your deck/i.test(await text(".run-body h2") ?? "")) bad("no deck step after the packs");

  // Collection & deck: swap a spell for a basic land; the deck keeps its size, the collection keeps the spell
  const BASIC = `["Plains","Island","Swamp","Mountain","Forest"]`;
  const counts = `({ spells: r.deck.filter(([n]) => !${BASIC}.includes(n)).reduce((a, [, n]) => a + n, 0), deck: r.deck.reduce((a, [, n]) => a + n, 0), coll: r.collection.reduce((a, [, n]) => a + n, 0) })`;
  const before = await runJs(counts);
  await click('[data-run="deck"]');
  await sleep(900);
  await shot("deck");
  console.log("deck screen:", await text(".db-count"), "|", await text(".db-count.coll"));
  const removed = await evalJs(`(() => { const row = [...document.querySelectorAll(".db-row")].find(r => !${BASIC}.includes(r.dataset.name)); row?.querySelector("[data-remove]").click(); return row?.dataset.name; })()`);
  await sleep(200);
  await evalJs(`document.querySelector('.db-basic [data-add]')?.click()`);
  await sleep(200);
  await shot("deck-edited");
  console.log("deck screen after the swap:", await text(".db-count.coll"));
  await click('[data-db="done"]');
  await sleep(600);
  const after = await runJs(counts);
  console.log(`deck edit (took out ${removed}): spells ${before.spells} -> ${after.spells}, deck ${before.deck} -> ${after.deck}, collection ${before.coll} -> ${after.coll}, screen ${await evalJs("document.body.dataset.screen")}`);
  if (after.coll !== before.coll) bad("taking a card out of the deck changed the collection");
  if (after.spells !== before.spells - 1) bad("the spell didn't leave the deck");
  if (await evalJs("document.body.dataset.screen") !== "run") bad("Done didn't go back to the run screen");
  if (await runJs("r.queue.length")) bad("building the deck didn't finish the deck step");

  let duels = 0, guard = 0, gameMoves = 0, firstPlayed = false, scryDragged = false, galleries = 0;
  const playAll = process.env.RW_PLAYALL === "1";
  while (guard++ < 700 && Date.now() - t0 < maxSeconds * 1000) {
    const st = await runJs(`({ result: r.result, head: r.queue[0]?.kind ?? null, fight: r.fight && r.fight.enemyId, node: r.node.kind, done: r.node.done, step: r.step, life: r.life, gold: r.gold })`);
    if (st.result) break;
    if (st.head) {
      const title = await text(".run-body h2");
      if (st.head !== "game" || !gameMoves) await shot(`pending-${st.head}`);
      console.log(`[${secs()}s] step ${st.step} · ${st.head}: ${title} | life ${st.life}, gold ${st.gold}`);
      if (st.head === "text") { console.log("   ", (await text(".run-body .ev-text"))?.slice(0, 160)); await click('[data-run="ack"]'); }
      else if (st.head === "game") { // any move that's possible; the cups and the safe way are watched first
        if (!(await click('[data-run="gameDone"]'))) await evalJs(`(() => { const can = [...document.querySelectorAll('.game [data-run="gameMove"]:not([disabled]):not([aria-disabled])')]; can[Math.floor(Math.random() * can.length)]?.click(); })()`);
        if (++gameMoves > 400) { bad("the game never ends: " + title); break; }
        await sleep(250);
      }
      else if (st.head === "reward") {
        console.log("    offer:", await evalJs(`(document.querySelector(".panel-card.reward")?.className ?? "") + " :: " + [...document.querySelectorAll(".reward-card")].map(b => b.dataset.name + " [" + b.querySelector(".rw-meta").textContent + "]").join(" | ")`));
        if (await click('.reward-card[data-run="pick"]')) { await sleep(150); await click('[data-run="take"]'); } else await click('[data-run="skip"]');
      } else if (st.head === "pack") {
        // sealed first; open it, watch the reveal, then continue
        if (!(await evalJs(`!!document.querySelector(".booster")`))) bad("pack screen without a sealed booster");
        await click('.booster[data-run="openPack"]');
        await sleep(400); await shot("pack-opening");
        await sleep(2600); await shot("pack-open");
        const n = await evalJs(`document.querySelectorAll(".pack-card").length`);
        const want = await runJs(`r.queue[0].cards.length`);
        if (n !== want) bad(`pack shows ${n} of ${want} cards`);
        console.log("    pack:", await evalJs(`[...document.querySelectorAll(".pack-card")].map(c => c.querySelector(".rw-face").dataset.name + " (" + c.className.match(/r-(\\w)/)?.[1] + ")").join(", ")`));
        await click('[data-run="ackPack"]');
      } else if (st.head === "relic") {
        console.log("    relic:", await text(".relic-reveal .tag"), "·", await text(".relic-reveal h2"));
        await sleep(700); await shot(`relic-${await runJs("r.queue[0].tier")}`);
        await click('[data-run="ackRelic"]');
      } else if (st.head === "pickCollection") {
        await click('.pick-card[data-run="pick"]'); await sleep(150);
        if (!(await click('[data-run="pickDone"]'))) await click('[data-run="pickSkip"]');
      } else if (st.head === "deck") {
        // a new act wants a bigger deck: filled up by the button in act 2, on the deck screen in act 3
        const act = await runJs("r.planeNo + 1"), size = [30, 45, 60][act - 1], deckNow = () => runJs("r.deck.reduce((a, [, n]) => a + n, 0)");
        if (act === 2) await click('[data-run="fillDeck"]');
        else {
          await click('[data-run="deck"]'); await sleep(500);
          await click('[data-db="done"]'); await sleep(200);
          if (await evalJs("document.body.dataset.screen") !== "deck") bad("Done accepted a deck that is too small");
          await click('[data-db="fill"]'); await sleep(300); await shot("deck-act3");
          await click('[data-db="done"]'); await sleep(400);
        }
        console.log("    deck:", await deckNow(), "cards in act", act);
        if (await deckNow() !== size || (await runJs("r.queue[0]?.kind")) === "deck") bad(`act ${act}: the deck has ${await deckNow()} cards`);
      } else if (st.head === "shop") {
        console.log("    shop:", await evalJs(`[...document.querySelectorAll(".shop-item")].map(s => s.querySelector(".rw-face").dataset.name + " " + s.querySelector("button").textContent).join(" | ")`));
        await click('[data-run="buy"]:not([disabled])'); await sleep(200); await click('[data-run="leaveShop"]');
      } else if (st.head === "planeSelect") {
        await sleep(900); await shot("where-next");
        console.log("    destinations:", await text(".boss-opts"));
        if ((await evalJs(`document.querySelectorAll('[data-run="plane"]').length`)) !== 2) bad("not two planes to choose from");
        const to = via[await runJs("r.planeNo + 1")];
        await click(to ? `[data-run="plane"][data-id="${to}"]` : '[data-run="plane"]'); await sleep(1500); await shot("arrival");
        console.log("    arrived:", await text(".plane-banner"), "| ambience", await evalJs(`window.__snd?.played?.filter((x) => /ambient/.test(x)).join() ?? "-"`));
      }
      await sleep(500);
      continue;
    }
    if (st.fight) {
      await sleep(600);
      await shot(`encounter-${st.fight}`);
      console.log(`[${secs()}s] step ${st.step} · encounter: ${await text(".enc-tags")} ${await text(".enc-info h2")} | ${await text(".encounter .facts")}`);
      await click('[data-run="fight"]');
      let ok = false;
      for (let i = 0; i < 240 && !ok; i++) { await sleep(250); ok = await evalJs(`!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1 && !window.__rw.duel.view?.gameOver`); }
      if (!ok) { bad(`duel vs ${st.fight} didn't start`); await shot("duel-stuck"); break; }
      duels++;
      await sleep(700);
      const seat = await evalJs(`(() => { const d = window.__rw.duel; return d.view.players.map(p => p.name + " " + d.startingLife(p.id) + " life [" + d.relicCards(p.id).map(c => c.identity.name).join(", ") + "]").join(" vs "); })()`);
      console.log("    duel:", seat);
      // the plane's environment behind the board (the enemy's place: Enemy.environment)
      const env = await evalJs(`(() => { const b = document.querySelector("#board"); return { on: b.classList.contains("has-env"), name: b.dataset.env, img: getComputedStyle(b).getPropertyValue("--env-img").slice(0, 60) }; })()`);
      console.log("    backdrop:", JSON.stringify(env));
      if (!env.on || !env.name) bad(`no environment backdrop vs ${st.fight}`);
      await shot(`duel-${st.fight}`);
      if (!firstPlayed || playAll) {
        firstPlayed = true;
        let over = null, last = "", stuck = 0, lastTurn = -1;
        while (Date.now() - t0 < maxSeconds * 1000) {
          await sleep(120);
          // a scry window with 2+ cards: drag the first card past the second (synthetic drag events), check the order
          if (!scryDragged && await evalJs(`document.querySelectorAll("#modal [data-scryid]").length >= 2`)) {
            scryDragged = true;
            const res = await evalJs(`(() => {
              const ids = () => [...document.querySelectorAll("#modal [data-scryid]")].map(e => e.dataset.scryid);
              const before = ids();
              const [a, b] = document.querySelectorAll("#modal [data-scryid]");
              const dt = new DataTransfer(), r = b.getBoundingClientRect();
              a.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
              b.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.right - 5, clientY: r.top + 20 }));
              b.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
              a.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: dt }));
              const after = ids(), state = window.__rw.ui.scry?.order;
              return { before, after, state, swapped: after[0] === before[1] && after[1] === before[0] && JSON.stringify(state) === JSON.stringify(after) };
            })()`);
            console.log("    scry drag:", JSON.stringify(res));
            if (!res.swapped) bad("scry drag didn't reorder");
            await shot("scry-dragged");
          }
          // a target gallery (targets off the board, e.g. Animate Dead): look at it, pick a target by clicking it
          if (await evalJs(`!!document.querySelector("#modal .tg-gallery")`)) {
            galleries++;
            const g = await evalJs(`({ title: document.querySelector("#modal h2")?.textContent, groups: [...document.querySelectorAll("#modal .tg-group .tag")].map(t => t.textContent), n: document.querySelectorAll("#modal .tg-card").length })`);
            console.log("    target gallery:", JSON.stringify(g));
            if (!g.n) bad("target gallery without cards");
            await shot(`target-gallery-${galleries}`);
            const before = await evalJs(`window.__rw.duel.prompt?.promptId`);
            await evalJs(`document.querySelector("#modal .tg-card").click()`);
            await sleep(400);
            if (await evalJs(`document.querySelector("#modal [data-do='targets']:not([disabled])") ? (document.querySelector("#modal [data-do='targets']").click(), true) : false`)) await sleep(300);
            const after = await evalJs(`window.__rw.duel.prompt?.promptId`);
            console.log(`    picked from the gallery: prompt ${before} -> ${after}`);
            if (before === after) bad("clicking a gallery target did nothing");
            continue;
          }
          const r = await evalJs(STEP);
          if (r.state === "over") { over = r; break; }
          if (r.state === "prompt") {
            const sig = `${r.type}|${r.turn}|${r.step}|${r.did}`;
            stuck = sig === last ? stuck + 1 : 0; last = sig;
            if (stuck === 60) { bad("duel bot stuck on " + sig); break; }
            if (r.turn !== lastTurn && (r.turn === 7 || r.turn === 10)) {
              await shot(`duel-midgame-t${r.turn}`);
              const kw = await evalJs(`[...document.querySelectorAll(".field .badge.kw i")].map(i => i.title).join(", ")`);
              console.log(`    turn ${r.turn} icons on the board: ${kw || "(none)"}`);
            }
            if (r.turn !== lastTurn) { lastTurn = r.turn; if (r.turn % 4 === 0) console.log(`    [${secs()}s] turn ${r.turn}: ${await evalJs("window.__rw.duel.view.players.map(p => p.name + ' ' + p.life).join(' vs ')")}`); }
          }
        }
        if (!over) { bad("first duel never ended"); break; }
        // the window opens after the last blow's animation
        for (let i = 0; i < 40 && !(await evalJs(`!!document.querySelector('.promptbar [data-do="toRun"]')`)); i++) await sleep(250);
        if (!(await text(".promptbar .result"))) bad("no result after the duel"); await sleep(600); // new buttons ignore clicks for 0.45 s
        await shot("duel-over");
        console.log(`    game over turn ${over.turn}: winner ${over.winner}; ${over.lives.join(" vs ")} | result: ${await text(".promptbar")}`);
        await click('.promptbar [data-do="toRun"]');
        await sleep(900);
        const lost = await runJs(`r.result === "lost"`);
        if (lost) {
          await shot("run-lost");
          console.log("    the bot lost: run-over screen:", await text(".run-body h2"), "| now continuing from a saved copy of the run as a win");
          // restore the run as it was before the duel was scored, and win the fight through the hook
          await evalJs(`(() => { const r = window.__rw.run(); r.result = null; r.life = 12; r.fight = { enemyId: ${JSON.stringify(st.fight)}, elite: false, lifeDelta: -4, cutCards: 3, reward: { gold: [18, 26], pack: "normal", curated: "normal" }, fromEvent: false }; r.story.pop(); localStorage.setItem("rw.run2", JSON.stringify(r)); location.reload(); })()`);
          await sleep(2500);
          for (let i = 0; i < 80; i++) { if (await evalJs(`document.body.dataset.screen === "run" && !!window.__rw`)) break; await sleep(250); }
          console.log("    after reload: screen", await evalJs("document.body.dataset.screen"), "|", await text(".run-body h2"));
          await click('[data-run="fight"]');
          for (let i = 0; i < 240; i++) { await sleep(250); if (await evalJs(`!!window.__rw.duel.prompt && window.__rw.duel.view?.turn <= 1`)) break; }
          await sleep(500);
          await evalJs(`window.__rw.winFight(12)`);
        }
      } else {
        await evalJs(`window.__rw.winFight(Math.max(1, window.__rw.run().life - 3))`);
      }
      await sleep(800);
      continue;
    }
    if (st.node === "roads") {
      await sleep(400);
      if (!(await evalJs(`(() => { const s = document.querySelector(".runscreen"); return s.scrollHeight <= s.clientHeight + 1; })()`))) bad("the map doesn't fit the screen");
      if (st.step === 0 || st.step === 3) await shot("map");
      // every way has an elite: the way with the most different things
      const go = await runJs(`(() => { const row = r.map.rows[r.step], can = [...document.querySelectorAll(".spot.now")].map((e) => Number(e.dataset.i)); return { can, i: [...can].sort((a, b) => row[b].to.length - row[a].to.length)[0] }; })()`);
      if (!go.can.length) { bad("no spot to choose at step " + st.step); break; }
      console.log(`[${secs()}s] step ${st.step} · map: ${await evalJs(`[...document.querySelectorAll(".spot.now")].map((e) => e.ariaLabel).join("  |  ")`)}`);
      await evalJs(`document.querySelector('.spot.now[data-i="${go.i}"]').dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))`);
      if (!(await text(".map-note b"))) bad("pointing at a spot says nothing");
      await click(`.spot.now[data-i="${go.i}"]`);
      await sleep(500);
      if (await runJs(`r.node.kind === "roads"`)) bad("clicking a spot did nothing");
      continue;
    }
    if (st.node === "choice" && !st.done) {
      await sleep(500);
      await shot("crossroads");
      console.log(`[${secs()}s] step ${st.step} · crossroads:`, await evalJs(`[...document.querySelectorAll(".route")].map(r => r.querySelector("h3").textContent + " (" + r.querySelector(".route-facts").innerText.replace(/\\s+/g, " ") + ")").join("  OR  ")`));
      await click('[data-run="route"][data-elite="1"]');
      await sleep(500);
      continue;
    }
    if (st.node === "event" && !st.done) {
      await sleep(500);
      await shot("event");
      console.log(`[${secs()}s] step ${st.step} · event: ${await text(".ev-info h2")} | choices: ${await evalJs(`[...document.querySelectorAll(".choice")].map(c => c.querySelector("b").textContent + (c.disabled ? " (blocked: " + c.querySelector("em")?.textContent + ")" : "")).join(" | ")`)}`);
      await click('.choice:not([disabled])');
      await sleep(500);
      continue;
    }
    bad(`nothing to click at step ${st.step} (${st.node}, done ${st.done})`);
    await shot("stuck");
    break;
  }
  await sleep(700);
  await shot("result");
  const fin = await runJs(`r && { result: r.result, stats: r.stats, relics: r.relics, curses: r.curses, life: r.life, gold: r.gold, coll: r.collection.reduce((a, [, n]) => a + n, 0) }`);
  console.log(`[${secs()}s] END:`, JSON.stringify(fin), "|", await text(".run-body h2"));
  console.log("story:", await evalJs(`[...document.querySelectorAll(".story li")].map(l => l.textContent).join(" / ")`));
  if (fin?.result !== "won") bad("the run wasn't completed");
  // every way has three fights at least (start, gate, boss)
  const planes = await runJs("r.visited");
  console.log("planes:", planes.join(", "));
  if (via.length && via.join() !== planes.join()) bad("not the planes that were chosen");
  if (planes.length !== 3 || fin.stats.bosses !== planes.length) bad("not every plane was crossed");
  if (duels < 3 * planes.length) bad(`only ${duels} duels started`);
  console.log("page errors:", errors.length ? "\n  " + [...new Set(errors)].slice(0, 15).join("\n  ") : "none");
  if (errors.length) bad("page errors");
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? `\n${problems.length} PROBLEMS` : "\nevery plane OK");
  ws.close();
} finally {
  chrome.kill();
  server.kill();
  process.exit(exit);
}
