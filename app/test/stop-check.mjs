// The rules engine breaks down in the middle of a duel with a friend (an answer it can't handle, sent on purpose): nobody may be left
// waiting. Both are told, are back before the same fight, and can begin it again. Run: npx vite build; node test/stop-check.mjs
import { twoPages, RUN_STEP } from "./two-pages.mjs";
process.env.RW_SLOT ??= "8";
const { page: openPage, bad, problems, sleep, secs, shutdown, ready, url, OPEN_SETUP } = await twoPages("stop");
let exit = 1;
try {
  await ready();
  const host = await openPage("host", url, 1500, 950);
  await host.ev(OPEN_SETUP); await sleep(1500);
  await host.until(`!!document.querySelector('[data-do="coopHost"]')`, "no button"); await host.click('[data-do="coopHost"]');
  const guest = await openPage("friend", await host.ev(`document.querySelector(".invite input").value`), 1500, 950), both = [host, guest], each = (f) => Promise.all(both.map(f));
  const HERE = `(() => { const r = window.__rw.run(); return document.body.dataset.screen === "run" && !!r?.fight && !r.queue.length; })()`;
  const toFight = async () => { for (let i = 0; i < 400; i++) { const at = await each(async (p) => (await p.ev(HERE)) || (await p.ev(RUN_STEP), false)); if (at.every(Boolean)) return true; await sleep(120); } bad("never got to a fight"); return false; };
  const begin = async () => { await each((p) => p.click('.encounter [data-run="fillDeck"]')); await host.click('[data-run="fight"]'); await sleep(600); await guest.click('[data-run="fight"]'); for (let i = 0; i < 450; i++) { if ((await each((p) => p.ev("!!window.__rw.duel.prompt"))).some(Boolean)) return true; await sleep(200); } bad("the duel didn't begin"); return false; };
  if (await toFight() && await begin()) {
    const fight = await each((p) => p.ev("JSON.stringify(window.__rw.run().fight)"));
    const who = (await host.ev("!!window.__rw.duel.prompt")) ? host : guest;
    console.log(`[${secs()}s] ${who.name} answers nonsense to`, await who.ev(`(() => { const d = window.__rw.duel, t = d.prompt.input.type; d.engine.respond(d.prompt.promptId, { type: "chooseBoolean", output: { type: "decision", value: true } }); return t; })()`));
    const back = await each((p) => p.until(HERE, "still at the dead table", 15));
    console.log(`[${secs()}s] told:`, await each((p) => p.ev(`document.querySelector("#toast").textContent`)));
    if (back.every(Boolean)) {
      if ((await each((p) => p.ev("JSON.stringify(window.__rw.run().fight)"))).join() !== fight.join()) bad("the fight changed");
      if (await begin()) { console.log(`[${secs()}s] the duel began again`); await sleep(1500); if ((await each((p) => p.ev("window.__rw.duel.view?.players.length"))).some((n) => n !== 4)) bad("no table the second time"); }
    }
  }
  exit = problems.length ? 2 : 0; console.log(problems.length ? `${problems.length} PROBLEMS` : "stop OK");
} catch (e) { console.error(e); } finally { shutdown(); process.exit(exit); }
