// Browser check of the two-colour characters' mechanics on the real page (built game, launcher, headless Chrome), with
// clicks only and small test decks: Yuriko's ninjutsu from the hand once blockers are declared, Meren's experience
// counters and her choice from the graveyard, Zegana's vial (a counter, no question asked); and that revealed cards (Ghoulraiser) never stop the game.
// Screenshots: test/out/duo-*.png.   Run: npx vite build; node test/duo-check.mjs [yuriko,meren,reveal,zegana]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve("test/out");
fs.mkdirSync(out, { recursive: true });
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const PORT = 8161, DBG = 9361;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
// deck; which card to play in the main phases; when the goal is reached
const TESTS = {
  yuriko: { deck: [["Changeling Outcast", 10], ["Ninja of the Deep Hours", 8], ["Island", 6], ["Swamp", 6]], play: ["Changeling Outcast"], fight: "Ninja of the Deep Hours" },
  meren: { deck: [["Fume Spitter", 10], ["Meren of Clan Nel Toth", 8], ["Swamp", 6], ["Forest", 6]], play: ["Meren of Clan Nel Toth", "Fume Spitter"], use: "Fume Spitter" },
  reveal: { as: "liliana", deck: [["Ghoulraiser", 9], ["Screeching Skaab", 7], ["Swamp", 9], ["Island", 5]], play: ["Screeching Skaab", "Ghoulraiser"] }, // (the Skaab puts Zombies into the graveyard, so it doesn't take a fight)
  nahiri: { deck: [["Bonesplitter", 5], ["Vulshok Morningstar", 5], ["Loxodon Warhammer", 4], ["Plains", 16]], play: [] },
  wrenn: { deck: [["Plated Geopede", 8], ["Wooded Foothills", 8], ["Mountain", 7], ["Forest", 7]], play: ["Plated Geopede"] },
  zegana: { deck: [["Experiment One", 9], ["Cloudfin Raptor", 9], ["Island", 6], ["Forest", 6]], play: ["Experiment One", "Cloudfin Raptor"] },
};
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(out, "profile-duo")}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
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
  const shot = async (n) => fs.writeFileSync(path.join(out, `duo-${n}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Page.enable"); await send("Runtime.enable");
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await until("!!window.__rw");
  for (const who of (process.argv[2] ?? Object.keys(TESTS).join(",")).split(",")) {
    const T = TESTS[who];
    await js(`localStorage.removeItem("rw.run2"); localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); window.__old = 1; location.reload()`);
    await until(`!window.__old && (() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 40000);
    if (who === "wrenn") { await js(`document.querySelector('[data-do="pick"][data-id="wrenn"]').click()`); await sleep(1500); await shot("wrenn-select"); check(!(await js(`!!document.querySelector('[data-do="pick"][data-id="arlinn"]')`)), "Arlinn isn't offered any more"); }
    await js(`document.querySelector('[data-do="pick"][data-id="${T.as ?? who}"]').click(); document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
    await until("!!window.__rw.run()");
    await js(`(() => { const r = window.__rw.run(); r.queue = []; r.step = 0; r.planeId = "innistrad"; r.life = r.maxLife = 60; r.node = { kind: "fight", done: false, enemyId: "gisa" }; r.fight = { enemyId: "gisa", elite: false, lifeDelta: 60, cutCards: 3, reward: { gold: [1, 1], pack: "normal", curated: "normal" }, fromEvent: false }; r.collection = ${JSON.stringify(T.deck.slice(0, 2))}; r.deck = ${JSON.stringify(T.deck)}; localStorage.setItem("rw.run2", JSON.stringify(r)); window.__old = 1; location.reload(); })()`);
    await until(`!window.__old && !!document.querySelector('[data-run="fight"]')`, 20000);
    await js(`document.querySelector('[data-run="fight"]').click()`);
    if (!(await until('window.__rw.duel.prompt?.input.type === "mulligan"', 40000))) { check(false, `${who}: the duel starts`); continue; }
    const seen = { questions: new Set() };
    let done = false, swapped = null;
    for (const end = Date.now() + 100000; !done && Date.now() < end; await sleep(60)) {
      const s = await js(`(() => {
        const d = window.__rw.duel, v = d.view, p = d.prompt; if (!v || !p) return null;
        const mine = (z) => (d.zone(d.me.id, z)?.cards ?? []).filter((c) => c.identity);
        return { asked: !!document.querySelector('[data-do="pickOption"], [data-do="bool"]') || !document.querySelector("#modal").hidden, shown: window.__rw.ui.shown && !document.querySelector("#modal").hidden ? document.querySelector("#modal h2").textContent : "", over: v.gameOver, turn: v.turn, step: v.step, my: v.activePlayerId === d.me.id, type: p.input.type, title: p.input.presentation?.title ?? "",
          board: mine("battlefield").map((c) => [c.identity.name, c.counters ?? {}, !!c.isAttacking]), hand: mine("hand").map((c) => c.identity.name), gy: mine("graveyard").length,
          exp: v.players.find((x) => x.id === d.me.id).counters?.experience ?? 0, plate: document.querySelector(".seat.me .handcount")?.textContent ?? "", modal: !!document.querySelector("#modal .tg-gallery") };
      })()`);
      if (!s) continue;
      if (who === "nahiri") {
        const gear = s.board.find(([n]) => /Bonesplitter|Morningstar|Warhammer/.test(n));
        if (gear) { check(gear[0] !== "Loxodon Warhammer" && s.turn <= 2, `the chisel: ${gear[0]} is in play on turn ${s.turn}`); await shot("nahiri"); done = true; break; }
        if (s.type === "chooseCards") {
          const offer = await js(`[...document.querySelectorAll("#modal [data-pickid]")].map((e) => window.__rw.duel.prompt.input.cards.find((c) => c.id === e.dataset.pickid)?.identity.name).join()`);
          if (!offer) continue;
          check(!/Warhammer|Plains/.test(offer), `offered: ${offer}`); await shot("nahiri-choice"); await js(`document.querySelector("#modal [data-pickid]").click()`); await sleep(800); continue;
        }
        if (s.turn > 1) { check(false, "no Equipment at the start"); done = true; break; }
      }
      if (who === "reveal" && s.shown) {
        check(!/Reveal|reveal/.test(s.type), `cards are shown (${s.shown}) and play goes on (${s.type})`); await shot("reveal");
        check(await until("!window.__rw.ui.shown && document.querySelector('#modal').hidden", 9000), "and they leave by themselves"); done = true; break;
      }
      if (who === "wrenn" && s.type === "chooseCards" && await js(`(() => { const e = document.querySelector("#modal [data-pickid]"); if (!e) return false; e.click(); return true; })()`)) { await sleep(300); await js(`document.querySelector('[data-do="cards"]:not([disabled])')?.click()`); continue; } // the land a Foothills finds
      if (who === "wrenn") { // a Foothills played and cracked: two lands, two lost life, a Geopede grown twice
        const w = await js(`(() => { const d = window.__rw.duel, v = d.view, foe = v.players.find((x) => x.id !== d.me.id), g = (d.zone(d.me.id, "battlefield")?.cards ?? []).filter((c) => c.identity?.name === "Plated Geopede").map((c) => Number(c.power)); return { foe: foe.life, big: Math.max(0, ...g) }; })()`);
        seen.foe = Math.max(seen.foe ?? 0, w.foe); seen.low = w.foe; seen.big = Math.max(seen.big ?? 0, w.big);
        if (seen.big >= 5) { check(seen.low < seen.foe, `landfall: the enemy went from ${seen.foe} to ${seen.low}, a Geopede grew to ${seen.big} with a cracked Foothills`); check([...seen.questions].join() === "Pay 1 life" && !(await js("!!window.__rw.ui.shown")), `one question for a Foothills: ${[...seen.questions].join(" | ")}`); await shot("wrenn"); done = true; break; }
      }
      if (s.over) { console.log(`        ${who}: the duel ended on turn ${s.turn}`); break; }
      if (["chooseFromSelection", "chooseBoolean"].includes(s.type) && s.title && s.asked) seen.questions.add(s.title);
      if (who === "yuriko" && swapped && s.board.some(([n]) => n === T.fight)) { check(true, `ninjutsu: ${T.fight} is on the table, ${swapped} went back`); check(s.hand.includes("Changeling Outcast"), "the attacker is back in the hand"); await shot("yuriko-after"); done = true; break; }
      if (who === "zegana") { const c = s.board.find(([n]) => /Experiment|Cloudfin/.test(n)); if (c) { await sleep(500); const n = await js(`(() => { const d = window.__rw.duel; return JSON.stringify((d.zone(d.me.id, "battlefield").cards).map((c) => c.counters)); })()`); if (/P1P1/.test(n)) { check(true, `the vial: ${c[0]} has ${n}`); check(![...seen.questions].some((q) => /vial/i.test(q)), "no question asked about it"); await shot("zegana"); done = true; break; } } }
      if (who === "meren" && s.type === "chooseBoardTargets" && s.modal && s.exp > 0) { // (without experience she only asks for a card to the hand)
        check(s.exp > 0, `experience counters: ${s.exp}`); check(/experience/.test(s.plate), `the plate shows them: "${s.plate}"`); await shot("meren-choice");
        const before = s.board.length + s.hand.length; await js(`document.querySelector('#modal [data-do="pickTarget"]').click(); document.querySelector('#modal [data-do="targets"]').click()`); await sleep(1500);
        const after = await js(`(() => { const d = window.__rw.duel; return d.zone(d.me.id, "battlefield").cards.length + d.zone(d.me.id, "hand").cards.length; })()`);
        check(after > before, `Meren brings a creature back (${before} -> ${after})`); await shot("meren-after"); done = true; break;
      }
      if (who === "meren" && s.type === "chooseBoardTargets" && s.modal) { await js(`document.querySelector('#modal [data-do="pickTarget"]').click(); document.querySelector('#modal [data-do="targets"]').click()`); await sleep(500); continue; }
      if (s.type !== "chooseAction") { if (s.type === "chooseBoardTargets" && who === "yuriko") swapped ??= "asked which attacker"; await js(STEP); continue; }
      // the main phases: a land, then the wanted cards; ninjutsu after blocks; Fume Spitter once Meren is out
      const did = await js(`(() => {
        const d = window.__rw.duel, v = d.view, p = d.prompt, my = v.activePlayerId === d.me.id;
        const cards = [...document.querySelectorAll("[data-card]")].filter((el) => el.matches(".playable") || el.querySelector(":scope > .card.playable")).map((el) => ({ el, c: d.card(el.dataset.card) })).filter((x) => x.c);
        const inHand = new Set((d.zone(d.me.id, "hand")?.cards ?? []).map((c) => c.id)), meren = (d.zone(d.me.id, "battlefield")?.cards ?? []).some((c) => /^Meren/.test(c.identity?.name ?? ""));
        const main = my && /^main/.test(v.step), find = (n, hand = true) => cards.find((x) => x.c.identity.name === n && inHand.has(x.c.id) === hand);
        window.__n ??= {}; const once = (x) => { const k = v.turn + v.step + x.c.id; return (window.__n[k] = (window.__n[k] ?? 0) + 1) <= 2; };
        const out = new Set((d.zone(d.me.id, "battlefield")?.cards ?? []).map((c) => c.identity?.name)), lands = cards.filter((y) => y.c.types.includes("Land") && inHand.has(y.c.id));
        let x = main ? lands.find((y) => !out.has(y.c.identity.name)) ?? lands[0] : null; // both colours first
        ${T.fight ? `if (my && /Blockers/.test(v.step)) { x = find(${JSON.stringify(T.fight)}); if (x) { x.el.click(); return "NINJA"; } }` : ""}
        ${who === "wrenn" ? `if (main && !x && (out.has("Plated Geopede") || !out.has("Mountain") || !out.has("Forest"))) x = find("Wooded Foothills", false);` : ""}
        ${T.use ? `if (main && meren) x ??= find(${JSON.stringify(T.use)}, false);` : ""}
        if (main && !x) for (const n of ${JSON.stringify(T.play)}) if (n !== "Ghoulraiser" || (d.zone(d.me.id, "graveyard")?.cards ?? []).some((c) => /Ghoulraiser|Skaab/.test(c.identity?.name ?? ""))) x ??= find(n); // (it needs a Zombie in the graveyard)
        if (x && once(x)) { x.el.click(); document.querySelector(".menu button")?.click(); return x.c.identity.name; }
        document.querySelector(".promptbar .btn.primary")?.click(); return "pass";
      })()`);
      if (process.env.RW_TRACE) console.log(s.turn, s.step, s.my, did, "| hand", s.hand.join(","), "| board", s.board.map((b) => b[0]).join(","));
      if (did === "NINJA") { swapped = "clicked"; await sleep(400); await shot("yuriko-ninjutsu"); }
    }
    if (!done) { await shot(`${who}-stuck`); check(false, `${who}: not seen in this duel`); }
  }
  console.log(problems.length ? `${problems.length} PROBLEMS\n${problems.join("\n")}` : "two-colour characters OK");
  exit = problems.length ? 2 : 0;
  ws.close();
} finally { chrome.kill(); server.kill(); process.exit(exit); }
