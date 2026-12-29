// How often the test player beats each elite and boss (the goal is about half: user, 2026-12-29; normal fights stay near 90%).
// Only those duels are played: the way there is walked without duels, so the deck, relics and life are what a run has by then.
// Run: node test/tune.ts [games per enemy=20] [workers=12] [enemy ids, all by default]     RW_LIFE=-4 tries another life total
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { PLANES, planesOfAct, enemyById, planeById } = await import("../src/planes/index.ts");
const self = fileURLToPath(import.meta.url);

if (process.env.RW_JOB) {
  const { playOne } = await import("./bot.ts"), R = await import("../src/run.ts"), { CHARACTERS } = await import("../src/characters.ts");
  const { startingLifeOf } = await import("../src/relics.ts"), { laterRun, viaStart, walk } = await import("./later-deck.ts");
  const [id, from, to] = process.env.RW_JOB.split(":"), foe = enemyById(id)!, act = planeById(foe.planeId)!.act;
  for (let seed = Number(from); seed <= Number(to); seed++) {
    const ch = CHARACTERS[(seed * 7 + act) % CHARACTERS.length]; // 7: neighbours in the list are of one kind
    const r: any = act > 1 ? laterRun(ch, seed, act - 1) : R.newRun(ch, seed * 7919, viaStart());
    walk(r, ch, seed, seed % 2 === 0, () => (foe.tier === "boss" ? r.node.kind === "boss" && !!r.fight : r.node.kind === "choice" && !r.node.done));
    if (foe.tier === "elite") { r.node.options.find((o: any) => o.elite).enemyId = id; R.chooseRoute(r, true); }
    r.life = r.maxLife - (foe.tier === "boss" ? 3 : 2); // what the normal fights before it cost
    R.setDeck(r, R.suggestedDeck(r, ch));
    const set = R.duelSetup(r, ch);
    set.ai.baseLife += Number(process.env.RW_LIFE ?? 0);
    const res = await playOne({ id, name: foe.name, tier: foe.tier, life: startingLifeOf(set.ai), deck: set.theirDeck, curses: set.ai.relics, start: { openingLand: set.ai.openingLand, openingCreatures: set.ai.openingCreatures } }, set.myDeck, set.me, 120);
    fs.appendFileSync(process.env.RW_OUT!, JSON.stringify({ id, ch: ch.id, won: res.won, turns: res.turns, left: res.myLife, theirs: res.oppLife, life: startingLifeOf(set.ai), mine: startingLifeOf(set.me), sent: res.sent, ready: res.ready }) + "\n");
  }
  process.exit(0);
}

const games = Number(process.argv[2] ?? 20), workers = Math.min(Number(process.argv[3] ?? 12), Math.max(1, Math.floor(os.freemem() / 1.2e9)));
const ids = process.argv[4]?.split(",") ?? PLANES.flatMap((p) => [...p.eliteEnemies, ...p.bosses].map((e) => e.id));
const out = path.join(path.dirname(self), "out", `tune-${process.pid}.jsonl`), t0 = Date.now(), first = Number(process.env.RW_SEED ?? 1);
fs.writeFileSync(out, "");
const jobs = Array.from({ length: Math.ceil(games / 3) }, (_, i) => ids.map((id) => ({ id, job: `${id}:${first + 3 * i}:${Math.min(first + games - 1, first + 3 * i + 2)}` }))).flat();
await Promise.all(Array.from({ length: workers }, async () => {
  for (let j; (j = jobs.shift()); ) {
    // the road there: this plane, and before it one plane of each earlier act
    const p = planeById(enemyById(j.id)!.planeId)!, side = planesOfAct(p.act).indexOf(p), via = [1, 2, 3].slice(0, p.act).map((a) => (a === p.act ? p : planesOfAct(a)[side]).id).join(",");
    await new Promise<void>((done) => spawn(process.execPath, [self], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, RW_JOB: j!.job, RW_VIA: via, RW_OUT: out } }).on("exit", () => done()));
  }
}));
const rows = fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
fs.unlinkSync(out);
const avg = (x: number[]) => (x.reduce((a, b) => a + b, 0) / (x.length || 1)).toFixed(0);
for (const id of ids) {
  const list = rows.filter((r) => r.id === id && r.won !== null), won = list.filter((r) => r.won), e = enemyById(id)!;
  console.log(`${planeById(e.planeId)!.act} ${e.tier.padEnd(5)} ${id.padEnd(12)} ${String(Math.round((100 * won.length) / (list.length || 1))).padStart(3)}% won (${won.length}/${list.length}) | their life ${list[0]?.life}, mine ${avg(list.map((r) => r.mine))}, ${avg(won.map((r) => r.left))} left after a win, turn ${avg(list.map((r) => r.turns))}, sent ${Math.round((100 * list.reduce((a, r) => a + r.sent, 0)) / Math.max(1, list.reduce((a, r) => a + r.ready, 0)))}%`);
}
const unfinished = rows.filter((r) => r.won === null).length;
console.log(`${rows.length} of ${ids.length * games} duels, ${unfinished} not finished, ${((Date.now() - t0) / 60000).toFixed(1)} minutes with ${workers} workers`);
