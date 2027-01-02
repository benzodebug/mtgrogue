// How often the test player beats each enemy. Goals (user): ordinary fights 90% or more, elites and bosses about half.
// Encounters are balanced with Ajani only (user, 2027-01-02: how strong the characters are is the user's own work); RW_CHAR=<id> or "all" plays others.
// Only those duels are played: the way there is walked without duels, so the deck, relics and life are what a run has by then.
// An ordinary enemy is met in both places it can stand: "first" (the plane's first fight) and "later" (the safer path), half of the games each.
// Run: node test/tune.ts [games per enemy=20] [workers=12] [enemy ids, or common / elite / boss; all by default]
//      RW_TRY='{"olivia":{"life":-3,"cut":2}}' tries other numbers than src/balance.ts; RW_KEEP=<file> keeps every duel's result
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
    const who = process.env.RW_CHAR ?? "ajani", ch = who === "all" ? CHARACTERS[(seed * 7 + act) % CHARACTERS.length] : CHARACTERS.find((c) => c.id === who)!; // 7: neighbours in the list are of one kind
    const first = foe.tier === "common" && seed % 2 === 1;
    const r: any = act > 1 ? laterRun(ch, seed, act - 1) : R.newRun(ch, seed * 7919, viaStart());
    if (foe.tier === "boss") r.map.rows.at(-1)[0].enemyId = id; // (a plane has more than one)
    walk(r, ch, seed, seed % 4 < 2, () => (first ? r.step === 0 && r.node.kind === "roads" && !r.queue.length : foe.tier === "boss" ? r.node.kind === "boss" && !!r.fight : r.node.kind === "roads" && r.step === 3));
    if (foe.tier !== "boss") { r.node = { kind: "fight", done: false, enemyId: id }; r.fight = R.fightPlan(r, foe); }
    const tried = JSON.parse(process.env.RW_TRY ?? "{}")[id], other = tried?.[first ? "first" : "later"] ?? tried; // (fit.ts asks for both places)
    if (other) { r.fight.lifeDelta = other.life ?? r.fight.lifeDelta; r.fight.cutCards = other.cut ?? r.fight.cutCards; }
    if (!first) r.life = r.maxLife - (foe.tier === "boss" ? 3 : 2); // what the normal fights before it cost
    R.setDeck(r, R.suggestedDeck(r, ch));
    const set = R.duelSetup(r, ch);
    set.ai.baseLife += Number(process.env.RW_LIFE ?? 0);
    const t1 = Date.now();
    const res = await playOne({ id, name: foe.name, tier: foe.tier, life: startingLifeOf(set.ai), deck: set.theirDeck, curses: set.ai.relics, start: { openingLand: set.ai.openingLand } }, set.myDeck, set.me, 150);
    fs.appendFileSync(process.env.RW_OUT!, JSON.stringify({ id, first, seed, lifeDelta: r.fight.lifeDelta, cut: r.fight.cutCards, ch: ch.id, won: res.won, turns: res.turns, left: res.myLife, theirs: res.oppLife, life: startingLifeOf(set.ai), mine: startingLifeOf(set.me), sent: res.sent, ready: res.ready, library: res.myLibrary, secs: Math.round((Date.now() - t1) / 1000), note: res.note?.slice(0, 160) }) + "\n");
  }
  process.exit(0);
}

const games = Number(process.argv[2] ?? 20), workers = Math.min(Number(process.argv[3] ?? 12), Math.max(1, Math.floor(os.freemem() / 1.2e9)));
const all = PLANES.flatMap((p) => [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses]), asked = process.argv[4]?.split(",");
const ids = all.filter((e) => !asked || asked.includes(e.id) || asked.includes(e.tier)).map((e) => e.id);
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
if (process.env.RW_KEEP) fs.appendFileSync(process.env.RW_KEEP, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
const avg = (x: number[]) => (x.reduce((a, b) => a + b, 0) / (x.length || 1)).toFixed(0);
const played = rows.filter((r) => r.won !== null);
for (const tier of ["common", "elite", "boss"]) for (const act of [1, 2, 3]) {
  const list = played.filter((r) => enemyById(r.id)!.tier === tier && planeById(enemyById(r.id)!.planeId)!.act === act), won = list.filter((r) => r.won).length;
  if (list.length) console.log(`act ${act} ${tier}: ${Math.round((100 * won) / list.length)}% (${won}/${list.length})`);
}
for (const id of ids) for (const first of enemyById(id)!.tier === "common" ? [true, false] : [false]) {
  const list = played.filter((r) => r.id === id && r.first === first), won = list.filter((r) => r.won), e = enemyById(id)!;
  console.log(`${planeById(e.planeId)!.act} ${e.tier.padEnd(5)} ${(id + (e.tier === "common" ? (first ? " first" : " later") : "")).padEnd(24)} ${String(Math.round((100 * won.length) / (list.length || 1))).padStart(3)}% won (${won.length}/${list.length}) | their life ${list[0]?.life}, ${list.filter((r) => !r.won && !r.library).length} lost by an empty library, mine ${avg(list.map((r) => r.mine))}, ${avg(won.map((r) => r.left))} left after a win, turn ${avg(list.map((r) => r.turns))}, sent ${Math.round((100 * list.reduce((a, r) => a + r.sent, 0)) / Math.max(1, list.reduce((a, r) => a + r.ready, 0)))}%`);
}
const unfinished = rows.filter((r) => r.won === null).length;
console.log(`${rows.length} of ${ids.length * games} duels, ${unfinished} not finished, ${((Date.now() - t0) / 60000).toFixed(1)} minutes with ${workers} workers`);
