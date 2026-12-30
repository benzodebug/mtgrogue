// Real-browser check of playing with a friend (src/coop.ts): two windows of one browser. The host opens a table, the
// friend opens the link, both get ready, and the duel bot plays both sides to the end. Checked along the way: four seats,
// one life and one turn per team on both pages (both are asked at the same time, a pass can be taken back),
// each page shows its own hand only, attacks on the second enemy, layout; afterwards
// the run goes on: the friend leaves in the middle of the next duel, comes back and gives up. (A whole run: cooprun-page.mjs.)
// RW_ONLINE=direct or =relay: the same over the internet's way (src/online.ts, api/room.js with a store in memory), and in the first
// duel the line is cut, the friend reloads the page, and a stranger opens the link. RW_URL=<site> uses that site's own meeting point.
// Screenshots go to test/out/coop-*.png.
// Run: npx vite build; node test/coop-check.mjs [maxSeconds=420]
import { twoPages, duelStep, RUN_STEP } from "./two-pages.mjs";

const maxSeconds = Number(process.argv[2] ?? 420);
const { page: openPage, bad, problems, sleep, secs, t0, shutdown, ready, url, ONLINE, N, OPEN_SETUP } = await twoPages("coop");
const STEP = duelStep();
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
  await ready();
  const host = await openPage("host", url, 1500, 950);
  await host.ev(OPEN_SETUP);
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
  /** Both go through the run's screens until they stand before a fight; the host says "ready" first. */
  const toFight = async () => {
    for (let i = 0, a = null, b = null; i < 400; i++) {
      if (a !== "at the fight") a = await host.ev(`(() => { const r = window.__rw.run(); return document.body.dataset.screen === "run" && r?.fight && !r.queue.length ? "at the fight" : null; })()`) ?? await host.ev(RUN_STEP);
      if (b !== "at the fight") b = await guest.ev(`(() => { const r = window.__rw.run(); return document.body.dataset.screen === "run" && r?.fight && !r.queue.length ? "at the fight" : null; })()`) ?? await guest.ev(RUN_STEP);
      if (a === "at the fight" && b === a) { console.log(`[${secs()}s] both stand before ${await host.text(".enc-info h2")}`); return true; }
      if (a === "over" || b === "over") { bad("the run is over before the fight"); return false; }
      await sleep(120);
    }
    bad("they never got to a fight");
    return false;
  };
  const start = async () => {
    if (!await toFight()) return false;
    await each((p) => p.shot("2-before"));
    await each((p) => p.click('.encounter [data-run="fillDeck"]')); // (an event may have taken a card out of the deck)
    await host.click('[data-run="fight"]');
    await guest.until(`/is ready/.test(document.querySelector(".co-note")?.innerText ?? "")`, "isn't told that the host is ready", 8);
    await guest.click('[data-run="fight"]');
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
      await third.ev(`sessionStorage.clear(); localStorage.removeItem("rw.coop.guest"); location.reload()`); // (a stranger has no run of theirs with this host)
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
      const goOn = async (what) => { await each((p) => p.until(`!!document.querySelector('.promptbar [data-do="toRun"]')`, "no Continue after " + what, 15)); await sleep(600); await each((p) => p.click('.promptbar [data-do="toRun"]')); await sleep(400); };
      const RUN = `(() => { const r = window.__rw.run(); return JSON.stringify([r.co.id, r.co.seq, r.life, r.maxLife, r.result, r.stats.fights]); })()`;
      await each((p) => p.shot("5-over"));
      await each((p) => p.until(`!!document.querySelector('.promptbar [data-do="toRun"]')`, "no Continue after the duel", 15));
      const overText = await each((p) => p.text(".promptbar"));
      console.log("after the duel:", overText);
      await goOn("the duel");
      const rs = await each((p) => p.ev(RUN));
      const said = overText.map((t) => Number(/with (\d+) life/.exec(t ?? "")?.[1] ?? NaN)).filter((n) => !Number.isNaN(n));
      if (said.some((n) => n !== ends[0].players[0].life)) bad(`the duel ended with ${ends[0].players[0].life} life, the pages say ${said}`);
      console.log("the run after it:", rs.join(" | "));
      if (rs[0] !== rs[1]) bad("the two runs differ after the duel");
      if (!!JSON.parse(rs[0])[4] === ends[0].won) bad("the duel's result isn't in the run");
      await each((p) => p.shot("5-run"));
      if (!ends[0].won) { // a new run together
        await each((p) => p.click('[data-run="newRun"]'));
        await each((p) => p.until(`!!document.querySelector(".lobby")`, "Play again together doesn't lead to the lobby", 10));
      }
      // the next duel: the friend goes away in the middle, comes back, and gives up for both
      if (await start()) {
        await sleep(1000);
        await guest.go("about:blank");
        await host.until(`!document.querySelector("#line").hidden`, "no note after the friend closed the page", 25);
        console.log(`[${secs()}s] the friend is gone: ${await host.text("#line")}`);
        await host.shot("6-gone");
        await guest.go(link);
        await guest.until(`window.__rw?.duel.view?.players.length === 4`, "the link doesn't lead back to the table", 60);
        await host.until(`document.querySelector("#line").hidden`, "the note stays although the friend is back", 10);
        for (let i = 0; i < 140; i++) {
          if (i === 40) await guest.click("#concedeBtn");
          const v = await each((p) => p.ev(VIEW));
          if (v.every((x) => x?.over)) break;
          await each((p) => p.ev(STEP));
          await sleep(150);
        }
        const v = await each((p) => p.ev(VIEW));
        console.log(`[${secs()}s] conceded: over ${v.map((x) => x?.over)}, won ${v.map((x) => x?.won)}, turn ${v[0]?.turn}`);
        if (!v.every((x) => x?.over && !x.won)) bad("giving up didn't end the duel for both");
        await goOn("giving up");
        const end = await each((p) => p.text(".panel-card.result h2"));
        console.log("result:", end.join(" | "));
        if (end.some((x) => x !== "Defeated")) bad("giving up didn't end the run for both");
        await each((p) => p.shot("7-end"));
        await host.click('[data-run="leave"]');
        await host.until(`document.body.dataset.screen === "select" && !document.querySelector(".lobby")`, "Main menu doesn't lead back to the select screen", 10);
        if (await host.ev(`!!document.querySelector('[data-do="coopContinue"][data-id="host"]')`)) bad("a finished run is offered to continue");
        // an ordinary run still boots the ordinary engine
        await host.until(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, "Begin run stays unavailable after a run with a friend", 60);
      }
    }
  }
  for (const p of both) if (p.errors.length) bad(`${p.name}'s page errors:\n  ` + [...new Set(p.errors)].slice(0, 10).join("\n  "));
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? `\n${problems.length} PROBLEMS` : "\ncoop OK");
} catch (e) { console.error(e); } finally {
  shutdown();
  process.exit(exit);
}
