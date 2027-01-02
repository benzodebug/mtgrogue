// Win rate of a whole plane: the test player (bot.ts) plays runs from the start packs to the boss with the game's own rules
// (run.ts), life and rewards carried over; several at once. Every run has a fixed seed, so versions can be compared.
// The bot plays worse than a person: read the result as a floor.
// Run: node test/winrate.ts [runs=40] [workers=7]     RW_ROUTE=elite takes the elite path; RW_CHAR=<id,id> only these characters;
//      RW_PLANE=2 or 3 starts at that act with the ones before it simulated; RW_VIA=theros,ixalan picks the planes (later-deck.ts). Takes about 1 GB per worker.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const self = fileURLToPath(import.meta.url);
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "-");

if (process.env.RW_JOB) {
  (globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { playOne } = await import("./bot.ts"), R = await import("../src/run.ts"), { CHARACTERS } = await import("../src/characters.ts");
  const { cardInfo, powerOf } = await import("../src/cards.ts"), { startingLifeOf } = await import("../src/relics.ts"), { laterRun, viaStart, wayFrom } = await import("./later-deck.ts"), { sensibleMove } = await import("../src/eventgames.ts");
  const [from, to] = process.env.RW_JOB.split("-").map(Number), chars = CHARACTERS.filter((c) => !process.env.RW_CHAR || process.env.RW_CHAR.split(",").includes(c.id));
  for (let seed = from; seed <= to; seed++) {
    const ch = chars[seed % chars.length], later = Number(process.env.RW_PLANE ?? 1) - 1;
    const r: any = later ? laterRun(ch, seed, later) : R.newRun(ch, seed * 7919, viaStart()), plane = r.planeId;
    const own = (n: string) => cardInfo(n)!.colors.every((x) => ch.color.includes(x));
    const best = (xs: string[]) => [...xs].sort((a, b) => Number(own(b)) - Number(own(a)) || powerOf(b) - powerOf(a))[0];
    const fights: any[] = [];
    let end = "";
    for (let g = 0; !end && g < 900; g++) {
      R.settle(r);
      const h = r.queue[0];
      if (h) {
        if (h.kind === "text") R.ackText(r);
        else if (h.kind === "game") { const g = h.game, me = { life: r.life, gold: r.gold, rnd: R.rndOf(r) }; if (g.over != null) R.leaveGame(r); else R.playMove(r, sensibleMove(g, me)); }
        else if (h.kind === "reward") R.takeReward(r, h.offer.length ? [best(h.offer)] : []);
        else if (h.kind === "deck") R.ackDeck(r);
        else if (h.kind === "relic") R.ackRelic(r);
        else if (h.kind === "pickCollection") R.resolvePick(r, h.mandatory ? [R.pickable(r, h)[0]] : []);
        else if (h.kind === "shop") {
          if (h.full && r.life <= r.maxLife - 6) R.buy(r, { heal: true });
          for (const x of h.relics) R.buy(r, { relic: x.id });
          for (const c of h.cards) if (own(c.name)) R.buy(r, { card: c.name });
          if (r.queue[0] === h) R.leaveShop(r);
        } else if (h.kind === "planeSelect") end = "cleared";
        else R.ackPack(r);
      } else if (r.node.kind === "choice" && !r.node.done && !r.fight) R.chooseRoute(r, process.env.RW_ROUTE === "elite");
      else if (R.mapChoices(r).length) { const way = (i: number) => wayFrom(r.map!, r.step, i, process.env.RW_ROUTE === "elite"); R.chooseSpot(r, [...R.mapChoices(r)].sort((a, b) => way(b) - way(a))[0]); }
      else if (r.node.kind === "event" && !r.node.done && !r.fight) {
        const open = R.eventChoices(r).filter((c: any) => !c.blocked), says = (c: any) => c.detail ?? "";
        const pick = (r.life <= r.maxLife - 6 && open.find((c: any) => /heal/i.test(says(c)))) || open.find((c: any) => !/lose \d+ life|fight|curse/i.test(says(c))) || open[open.length - 1];
        R.chooseEvent(r, pick.id);
      } else if (!r.fight) end = "stuck at " + r.node.kind;
      else {
        R.setDeck(r, R.suggestedDeck(r, ch));
        const set = R.duelSetup(r, ch), stage = set.enemy.tier === "boss" ? "boss" : r.step === 0 ? "first" : set.enemy.tier === "elite" ? "elite" : "second";
        const res = await playOne({ id: set.enemy.id, name: set.enemy.name, tier: set.enemy.tier, life: startingLifeOf(set.ai), deck: set.theirDeck, curses: set.ai.relics, start: { openingLand: set.ai.openingLand } }, set.myDeck, set.me, 120);
        fights.push({ stage, foe: set.enemy.id, won: res.won, start: startingLifeOf(set.me), left: res.myLife, theirs: res.oppLife, turns: res.turns, sent: res.sent, ready: res.ready, theirBoard: res.theirBoard, myBoard: res.myBoard, myLands: res.myLands, myHand: res.myHand, myLibrary: res.myLibrary, note: res.note?.slice(0, 200) });
        if (res.won === null) end = "unfinished";
        else { R.finishFight(r, res.won, res.myLife); if (!res.won) end = "lost"; else if (stage === "boss") end = "cleared"; }
      }
    }
    fs.appendFileSync(process.env.RW_OUT!, JSON.stringify({ seed, ch: ch.id, plane, end, fights }) + "\n");
  }
  process.exit(0);
}

const runs = Number(process.argv[2] ?? 40), workers = Math.min(Number(process.argv[3] ?? 7), Math.max(1, Math.floor(os.freemem() / 1.2e9)));
const dir = path.resolve(path.dirname(self), "out");
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `winrate-${process.pid}.jsonl`), t0 = Date.now();
const jobs = Array.from({ length: Math.ceil(runs / 2) }, (_, i) => `${2 * i + 1}-${Math.min(runs, 2 * i + 2)}`);
fs.writeFileSync(out, "");
await Promise.all(Array.from({ length: workers }, async () => {
  for (let job; (job = jobs.shift()); ) await new Promise<void>((done) => spawn(process.execPath, [self], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, RW_JOB: job, RW_OUT: out } }).on("exit", () => done()));
}));
const rows = fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
fs.unlinkSync(out);
if (rows.length < runs) console.log(`WARNING: only ${rows.length} of ${runs} runs reported back`);
const over = rows.filter((r) => /cleared|lost/.test(r.end)), won = over.filter((r) => r.end === "cleared");
console.log(`cleared ${won.length} of ${over.length} (${pct(won.length, over.length)}); ${rows.length - over.length} not finished; ${((Date.now() - t0) / 60000).toFixed(1)} minutes with ${workers} workers`);
const table = (title: string, key: (r: any, f: any) => string) => {
  const m = new Map<string, any[]>();
  for (const r of over) for (const f of r.fights) m.set(key(r, f), [...(m.get(key(r, f)) ?? []), f]);
  const avg = (x: number[]) => (x.reduce((a, b) => a + b, 0) / (x.length || 1)).toFixed(0);
  console.log(title + ": " + [...m].sort().map(([k, list]) => { const w = list.filter((f) => f.won); return `${k} ${w.length}/${list.length} (from ${avg(list.map((f) => f.start))} life, ${avg(w.map((f) => f.left))} left, turn ${avg(list.map((f) => f.turns))}, attacked with ${pct(list.reduce((a, f) => a + f.sent, 0), list.reduce((a, f) => a + f.ready, 0))} of its creatures)`; }).join("; "));
};
table("fights", (_, f) => f.stage);
table("enemies", (_, f) => f.stage + ":" + f.foe);
console.log("characters: " + [...new Set(over.map((r) => r.ch))].sort().map((c) => `${c} ${won.filter((r) => r.ch === c).length}/${over.filter((r) => r.ch === c).length}`).join(", "));
for (const r of over.filter((x) => x.end === "lost")) { const f = r.fights.at(-1); console.log(`  lost ${r.seed} ${r.ch} to ${f.foe}, turn ${f.turns}, they had ${f.theirs} life: ${f.theirBoard.join(", ")} | mine: ${f.myBoard.join(", ") || "nothing"} (${f.myLands} lands, ${f.myHand} in hand, ${f.myLibrary} in library, life ${f.left})`); }
for (const r of rows.filter((x) => !over.includes(x))) console.log("  not finished:", r.seed, r.ch, r.end, r.fights.at(-1)?.foe, r.fights.at(-1)?.note ?? "");
