// Challenge levels and the chronicle, without a browser: what each level changes, what a finished run opens, and that it happens once.
// Run: node test/chronicle-check.ts
export {};
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const R = await import("../src/run.ts"), C = await import("../src/chronicle.ts"), { LEVELS, MAX_LEVEL } = await import("../src/challenge.ts");
const { CHARACTERS } = await import("../src/characters.ts"), { enemyById, PLANES, planesOfAct } = await import("../src/planes/index.ts"), { walk } = await import("./later-deck.ts");
let bad = 0;
const check = (ok: boolean, what: string) => { console.log(ok ? "ok      " : "PROBLEM ", what); if (!ok) bad++; };
const ajani = CHARACTERS.find((c) => c.id === "ajani")!, jace = CHARACTERS.find((c) => c.id === "jace")!;
const runAt = (level: number, seed = 5) => R.newRun(ajani, seed, "innistrad", level);

const base = runAt(0), common = PLANES[0].commonEnemies[0], elite = PLANES[0].eliteEnemies[0], boss = PLANES[0].bosses[0];
const lifeAt = (level: number, e: any) => { const r = runAt(level); r.step = 2; return R.enemyLife(e, R.easeOf(r, e).lifeDelta); };
check(!("level" in base) && base.life === 20, "an ordinary run carries no level");
check([common, elite, boss].every((e) => lifeAt(1, e) === lifeAt(0, e) + 4), "level 1: 4 more life for everyone");
const cuts = (level: number) => { const r = runAt(level); r.step = 2; return R.easeOf(r, common).cutCards; };
check(cuts(2) === cuts(0) && cuts(3) === Math.round(cuts(0) / 2), `level 3: ${cuts(3)} cards cut instead of ${cuts(0)}`);
check(lifeAt(5, common) === lifeAt(1, common) && lifeAt(5, elite) === lifeAt(1, elite) + 6 && lifeAt(5, boss) === lifeAt(1, boss) + 6, "level 5: 6 more life for elites and bosses only");
check(runAt(6).maxLife === 16 && runAt(6).life === 16, "level 6: 16 life");
const goldOf = (level: number) => { const r = runAt(level); r.queue = []; R.finishFight(r, true, 10); return r.stats.gold; };
check(Math.abs(goldOf(2) - 0.75 * goldOf(0)) <= 1, `level 2: ${goldOf(2)} gold instead of ${goldOf(0)}`);
const afterBoss = (level: number) => { const r = runAt(level); r.queue = []; r.step = 5; r.fight = R.fightPlan(r, enemyById(boss.id)!); R.finishFight(r, true, 6); return r.life; };
check(afterBoss(3) === 20 && afterBoss(4) === 13, `level 4: a boss heals to ${afterBoss(4)} from 6, not to ${afterBoss(3)}`);

// whole runs: every level opens the next one, for this character only
for (let level = 0; level <= MAX_LEVEL; level++) {
  check(C.openLevel("ajani") === level, `level ${level} (${LEVELS[level].name}) is the highest open`);
  const r = runAt(level, 11 + level);
  walk(r, ajani, 11 + level, true, () => false);
  check(r.result === "won", "  the run is won");
  C.record(r); C.record(r);
  check(C.chronicle().runs.length === level + 1 && r.news!.level === (level < MAX_LEVEL ? level + 1 : null), `  written down once; opens ${r.news!.level ?? "nothing more"}; feats: ${r.news!.feats.join(", ") || "none"}`);
}
check(C.openLevel("jace") === 0, "another character starts at 0");
const again = runAt(2, 40); walk(again, ajani, 40, true, () => false); C.record(again);
check(again.news!.level === null && C.openLevel("ajani") === MAX_LEVEL, "winning at a lower level again opens nothing");
const lost = R.newRun(jace, 9, "theros"); lost.queue = []; R.chooseSpot(lost, 0); R.finishFight(lost, false, 0); C.record(lost);
check(C.chronicle().runs[0].end === "lost" && /^Fell to .* on Theros\.$/.test(C.chronicle().runs[0].last), `a lost run: ${C.chronicle().runs[0].last}`);
const co: any = R.newRun(jace, 9, "theros"); co.result = "won"; co.co = {}; C.record(co);
check(C.openLevel("jace") === 0, "a run with a friend opens no level");
const feats = Object.keys(C.chronicle().feats);
check(["first_crown", "three_worlds", "off_the_road", "rising", "summit"].every((f) => feats.includes(f)), `feats: ${feats.join(", ")}`);
const locked = C.FEATS.find((f) => !feats.includes(f.id));
if (locked) { C.wearSleeve(locked.id); check(C.sleeve() === null, `a locked sleeve (${locked.id}) can't be used`); }
C.wearSleeve("summit"); check(C.sleeve()?.id === "summit", "an unlocked one can");
// the daily run: the same for everybody on a day, another one the day after, whatever events were met lately
const noon = (d: number) => new Date(2027, 0, d, 12), t = C.daily(noon(5));
const dayRun = (d: number) => { const x = C.daily(noon(d)); const r = R.newRun(x.char, x.seed, x.plane.id, 0, x.day); return r; };
const one = dayRun(5); store.set("rw.recentEvents", JSON.stringify(PLANES[0].events.slice(0, 8).map((e: any) => e.id))); const two = dayRun(5);
check(t.day === "2027-01-05" && JSON.stringify(one) === JSON.stringify(two), `daily run of ${t.day}: ${t.char.name} on ${t.plane.name}, the same twice`);
const month = Array.from({ length: 30 }, (_, d) => C.daily(noon(d + 1)));
check(new Set(month.map((x) => x.char.id)).size >= 8 && new Set(month.map((x) => x.plane.id)).size === planesOfAct(1).length && new Set(month.map((x) => x.seed)).size === 30, `30 days: ${new Set(month.map((x) => x.char.id)).size} characters, every first plane, 30 different starts`);
one.queue = []; R.chooseSpot(one, 0); R.finishFight(one, false, 0); C.record(one); two.result = "won"; C.record(two);
check(C.chronicle().days["2027-01-05"].end === "lost", "only the first try of a day counts");
C.forget(); check(C.chronicle().runs.length === MAX_LEVEL + 6 && C.sleeve()?.id === "summit", `all of it is still there after a reload (${Math.round(store.get("rw.chronicle")!.length / 1024)} KB)`);
console.log(bad ? `\n${bad} PROBLEMS` : "\nchronicle OK");
process.exit(bad ? 1 : 0);
