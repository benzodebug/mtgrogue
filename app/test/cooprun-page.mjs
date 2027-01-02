// Real-browser check of a whole run with a friend: two windows go from the lobby through three planes to the end. Every duel really
// starts and is then won with the playtest button (sometimes the host's, sometimes the friend's). On the way each of them reloads the
// page between duels, the host reloads in the middle of a duel (it starts over), and both leave and come back by "Continue with your
// friend". Checked all the time: both are at the same place with the same life, nobody gets stuck, no page errors.
// RW_ONLINE=direct or =relay: over the internet's way, as in coop-check.mjs. Screenshots: test/out/cooprun-*.png.
// Run: npx vite build; node test/cooprun-page.mjs [maxSeconds=540]
import { twoPages, RUN_STEP } from "./two-pages.mjs";
const maxSeconds = Number(process.argv[2] ?? 540);
const { page: openPage, bad, problems, sleep, secs, t0, shutdown, ready, url, ONLINE, OPEN_SETUP } = await twoPages("cooprun");
const SHARED = `(() => { const c = window.__rw.coop, r = c?.run; return r ? { seq: r.co.seq, mateSeq: c.mate?.co.seq, key: JSON.stringify([r.co.id, r.planeId, r.planeNo, r.step, r.node.kind, r.result, r.stats.fights, r.fight?.enemyId, r.fight?.second?.enemyId]), life: r.life + "/" + r.maxLife, at: r.planeId + " " + r.step + " " + r.node.kind, result: r.result, deck: r.deck.reduce((n, [, k]) => n + k, 0), away: c.away, screen: document.body.dataset.screen, over: !!window.__rw.duel.view?.gameOver, players: window.__rw.duel.view?.players.length ?? 0, prompt: !!window.__rw.duel.prompt } : { screen: document.body.dataset.screen }; })()`;
const WIDE = `(() => { const out = []; for (const e of document.querySelectorAll(".run-head, .co-bar, .run-body > *, .run-body .btn, .co-bar > *")) { const b = e.getBoundingClientRect(); if (b.width && (b.left < -2 || b.right > innerWidth + 2)) out.push(e.className + " leaves the window"); } return [...new Set(out)]; })()`;
let exit = 1;
try {
  await ready();
  const host = await openPage("host", url, 1500, 950);
  await host.ev(OPEN_SETUP);
  await sleep(1500);
  await host.ev(`localStorage.setItem("rw.playtest", "1")`);
  await host.until(`!!document.querySelector('[data-do="coopHost"]')`, "no With a friend button");
  // the friend has an own run on this computer: it has to stay (the two windows share one browser)
  await host.ev(`document.querySelector('[data-do="begin"]').click(); document.querySelector('[data-do="startPlane"]').click()`);
  await sleep(300);
  const own = await host.ev(`localStorage.getItem("rw.run2")`);
  if (!own) bad("no own run to begin with");
  await host.ev("window.__rw.ui.screen"); await host.click("#menuBtn"); await sleep(300);
  await host.click('[data-do="coopHost"]');
  const link = await host.ev(`document.querySelector(".invite input")?.value`);
  const guest = await openPage("friend", link, 1280, 720);
  const both = [host, guest], each = (f) => Promise.all(both.map(f));
  await each((p) => p.until(`/Your friend is here/.test(document.querySelector(".lobby")?.innerText ?? "")`, "the lobby doesn't see the other page", 25));
  await guest.click('[data-do="pick"][data-id="liliana"]');
  await sleep(300);
  await each((p) => p.click('[data-do="coopReady"]'));
  await each((p) => p.until(`!!document.querySelector(".first-plane")`, "no choice of the first plane", 10));
  await host.click(".boss-opt:nth-child(2)"); await sleep(ONLINE === "relay" ? 2500 : 400);
  await each((p) => p.shot("1-plane"));

  const seen = new Set(), done = new Set();
  let duels = 0, last = "", since = Date.now(), end = false, both2 = null;
  const shot = async (k, ps = both) => { if (!seen.has(k)) { seen.add(k); for (const p of ps) { await p.shot(k); const l = await p.ev(WIDE); if (l.length) bad(`${p.name}, ${k}: ${l.join("; ")}`); } } };
  const back = async (p, how) => { await p.until(`window.__rw?.coop?.run && !window.__rw.coop.away`, "isn't back at the table after " + how, 60); console.log(`[${secs()}s] ${p.name} is back after ${how}`); };
  while (Date.now() - t0 < maxSeconds * 1000 && !end) {
    const a = await each((p) => p.ev(SHARED));
    if (a[0].seq && a[0].seq === a[1].seq && a[0].key !== a[1].key) { await sleep(300); const b = await each((p) => p.ev(SHARED)); if (b[0].seq === b[1].seq && b[0].key !== b[1].key) { bad(`the two differ: ${b[0].key} | ${b[1].key}`); break; } }
    if (a[0].seq === a[1].seq && a[0].life !== a[1].life && a[0].screen === "run") { await sleep(ONLINE === "relay" ? 4000 : 500); const b = await each((p) => p.ev(SHARED)); if (b[0].seq === b[1].seq && b[0].life !== b[1].life) bad(`life differs at ${b[0].at}: ${b[0].life} | ${b[1].life}`); }
    const sig = JSON.stringify(a);
    if (sig !== last) { last = sig; since = Date.now(); }
    if (Date.now() - since > 60000) { bad("nobody moves: " + sig); await each((p) => p.shot("stuck")); break; }
    if (a.every((x) => x.result)) { end = true; break; }

    if (a.every((x) => x.screen === "duel")) {
      if (a.every((x) => x.over)) {
        await each((p) => p.until(`!!document.querySelector('.promptbar [data-do="toRun"]:not([disabled])')`, "no Continue after the duel", 20));
        await shot("4-won");
        await sleep(550);
        await each((p) => p.click('.promptbar [data-do="toRun"]'));
        await sleep(200);
        continue;
      }
      if (a.every((x) => x.players === 4) && a.some((x) => x.prompt)) {
        await shot("3-duel");
        if (duels === 2 && !done.has("host reloads in a duel")) {
          done.add("host reloads in a duel");
          await host.ev("location.reload()"); await sleep(2500);
          await each((p) => back(p, "the host's reload in a duel"));
          const s = await each((p) => p.ev(SHARED));
          if (s.some((x) => x.screen !== "run")) bad("after the host's reload in a duel they should be back in the run: " + s.map((x) => x.screen));
          continue;
        }
        const who = duels++ % 2 ? guest : host;
        await sleep(300);
        await who.ev(`document.querySelector("#winBtn").click()`);
        await each((p) => p.until("window.__rw.duel.view?.gameOver === true", "the duel isn't won after " + who.name + "'s button", 20));
        console.log(`[${secs()}s] duel ${duels} won at ${a[0].at} (${a[0].life}), decks ${a[0].deck} and ${a[1].deck}`);
        continue;
      }
      await sleep(300);
      continue;
    }
    if (duels === 1 && !done.has("reloads") && a.every((x) => x.screen === "run")) {
      done.add("reloads");
      await guest.ev("location.reload()"); await sleep(2000); await back(guest, "a reload");
      await host.ev("location.reload()"); await sleep(2000); await each((p) => back(p, "the host's reload"));
      continue;
    }
    if (duels === 4 && !done.has("leaves") && a.every((x) => x.screen === "run")) {
      done.add("leaves");
      for (const p of [guest, host]) {
        const other = p === host ? guest : host;
        await p.click('[data-run="leave"]');
        await other.until(`!!document.querySelector(".co-bar.away")`, "isn't told that the other one left", 25);
        await shot("5-left", [other]);
        await p.until(`document.body.dataset.screen === "select"`, "Leave doesn't lead to the menu", 5);
        await shot("5-menu", [p]);
        await p.click('[data-do="toTitle"]'); await sleep(300); // the way back to the table stands in the title menu
        if (!await p.click(`[data-do="coopContinue"][data-id="${p === host ? "host" : "guest"}"]`)) { bad(p.name + ": no Continue with your friend"); await p.shot("nocontinue"); }
        await each((q) => back(q, p.name + " left and continued"));
      }
      continue;
    }
    const did = await each((p) => p.ev(RUN_STEP));
    for (const [i, p] of both.entries()) for (const [re, k] of [[/fight$/, "2-encounter"], [/fork$/, "2-fork"], [/plane$/, "2-nextplane"], [/^waits$/, "2-waiting"]]) if (re.test(did[i] ?? "") && a[0].screen === "run") await shot(k + "-" + p.name, [p]);
    await sleep(ONLINE === "relay" ? 250 : 90);
  }
  if (!end) bad("the run didn't end in time");
  else {
    await sleep(1500);
    const r = await each((p) => p.ev(SHARED));
    console.log(`[${secs()}s] the end: ${r.map((x) => x.result + " " + x.key).join(" | ")}; ${duels} duels`);
    if (r.some((x) => x.result !== "won")) bad("the run wasn't won");
    await shot("6-end");
    if (await host.ev(`localStorage.getItem("rw.run2")`) !== own) bad("the own run on this computer changed");
    await each((p) => p.click('[data-run="newRun"]'));
    await each((p) => p.until(`/Your friend is here/.test(document.querySelector(".lobby")?.innerText ?? "")`, "Play again together doesn't lead to the lobby", 15));
    await each((p) => p.click('[data-do="coopReady"]'));
    if ((await each((p) => p.until(`!!document.querySelector(".first-plane")`, "a second run can't begin", 15))).every(Boolean)) console.log("a second run can begin");
  }
  for (const k of ["host reloads in a duel", "reloads", "leaves"]) if (!done.has(k)) bad("never tried: " + k);
  for (const p of both) if (p.errors.length) bad(`${p.name}'s page errors:\n  ` + [...new Set(p.errors)].slice(0, 10).join("\n  "));
  exit = problems.length ? 2 : 0;
  console.log(problems.length ? `\n${problems.length} PROBLEMS` : "\nco-op run in two windows OK");
} catch (e) { console.error(e); } finally {
  shutdown();
  process.exit(exit);
}
