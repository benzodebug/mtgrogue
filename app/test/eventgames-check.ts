// The games of events (Node, no browser): every game of every plane is played many times, by random moves and by a player with average luck and
// attention (sensibleMove). A game always ends, gives only what its rules say, a whodunit has exactly one answer, and nobody is asked about
// a card that doesn't exist. Then what the games give on average, in gold, so none of them is worth much more than the others.
// Run: node test/eventgames-check.ts [plays=400]
export {};
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const E = await import("../src/eventgames.ts"), R = await import("../src/run.ts"), { PLANES } = await import("../src/planes/index.ts"), { CHARACTERS } = await import("../src/characters.ts");
const { allCards, cardInfo } = await import("../src/cards.ts"), { relicById, relicsIn } = await import("../src/relics.ts"), C = await import("../src/chronicle.ts");

let fails = 0;
const fail = (s: string) => { if (fails++ < 40) console.log("FAIL " + s); };
const N = Number(process.argv[2] ?? 400);
let s0 = 99;
const rnd = () => { s0 = (s0 + 0x6d2b79f5) >>> 0; let t = s0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const names = new Set(allCards().map((c) => c.name));
for (const f of E.FAKES) if (names.has(f)) fail(`${f} is a real card`);

const WORTH = (p: any): number => ({ gold: p.n, heal: 3 * p.n, hurt: -4 * p.n, sturdy: 8 * p.n, pack: p.tier === "elite" ? 60 : 28, relic: 50, card: 12, cards: p.rare ? 45 : 32, better: 25, copy: 25, curse: -40 } as any)[p.k];
const stat = new Map<string, { n: number; sum: number; moves: number; life: number }>(), runners = [0, 0, 0, 0].map(() => ({ n: 0, back: 0 }));
const ajani = CHARACTERS.find((c) => c.id === "ajani")!;
for (const p of PLANES) {
  const r = R.newRun(ajani, 77, p.id); r.queue = [];
  const own = p.events.filter((e) => e.lively), games = own.filter((e) => e.game);
  if (new Set(games.map((e) => e.game)).size !== 5) fail(`${p.id}: games ${games.map((e) => e.game)}`);
  if (own.filter((e) => e.category === "bond").length < 3) fail(`${p.id}: too few bonds`);
  for (const e of own) {
    if (!cardInfo(e.art.name) || p.events.some((x) => x !== e && x.art.name === e.art.name)) fail(`${p.id} ${e.id}: picture ${e.art.name} is unknown or used twice`);
    if (/—|undefined|NaN/.test(JSON.stringify([e.text, e.choices.map((c) => [c.label, c.detail])]))) fail(`${e.id}: text`);
  }
  for (const e of games) for (let i = 0; i < N; i++) {
    for (const how of ["random", "sensible"] as const) {
      Object.assign(r, { life: 20, maxLife: 20, gold: 60, queue: [], bonds: [], node: { kind: "event", done: false, eventId: e.id } });
      const me = { life: 20, gold: 60, rnd };
      R.chooseEvent(r, "way1");
      const h: any = r.queue[0];
      if (h?.kind !== "game") { fail(`${e.id}: no game, but ${h?.kind}`); break; }
      const g = h.game, tag = `${p.id} ${e.id} (${how})`;
      if (g.g === "liar") { if (E.suspectsLeft(g.claims).join() !== String(g.guilty)) fail(`${tag}: suspects left ${E.suspectsLeft(g.claims)}`); for (const [, c] of g.spec.who) if (!cardInfo(c)) fail(`${tag}: face ${c}`); }
      if (g.g === "race") for (const [, c] of g.spec.runners) if (!cardInfo(c)) fail(`${tag}: face ${c}`);
      if (g.g === "auction") { for (const [, c] of g.spec.rivals) if (!cardInfo(c)) fail(`${tag}: face ${c}`); if (g.lots.length !== 3) fail(`${tag}: ${g.lots.length} lots`); }
      if (g.g === "quiz") for (const q of g.qs) {
        if (new Set(q.options).size !== 4) fail(`${tag}: options ${q.options}`);
        q.options.forEach((o: string, k: number) => { if (names.has(o) === (q.ask === "fake" && k === q.right)) fail(`${tag}: ${q.ask} with ${o}`); });
        if (q.ask === "dearest" && q.options.some((o: string, k: number) => k !== q.right && cardInfo(o)!.cmc >= cardInfo(q.options[q.right])!.cmc)) fail(`${tag}: dearest isn't clear`);
        if (q.ask === "strongest" && q.options.some((o: string, k: number) => k !== q.right && Number(cardInfo(o)!.power) >= Number(cardInfo(q.options[q.right])!.power))) fail(`${tag}: strongest isn't clear`);
      }
      let sum = 0, moves = 0;
      while (g.over == null && moves++ < 300) {
        const can = E.movesOf(g, me);
        if (!can.length) { fail(`${tag}: nothing can be done: ${JSON.stringify(g).slice(0, 200)}`); break; }
        const m = how === "random" ? can[Math.floor(rnd() * can.length)] : E.sensibleMove(g, me);
        const got = E.move(g, m, me);
        if (!got) { fail(`${tag}: ${m} was refused`); break; }
        for (const x of got) {
          sum += WORTH(x);
          if (x.k === "gold") me.gold += x.n; if (x.k === "hurt") me.life -= x.n; if (x.k === "heal") me.life = Math.min(20, me.life + x.n);
          if (x.k === "card" && !cardInfo(x.name)) fail(`${tag}: card ${x.name}`);
          if (x.k === "relic" && x.id && !relicById(x.id)) fail(`${tag}: relic ${x.id}`);
        }
        if (me.gold < 0 || me.life < 1) fail(`${tag}: ${me.gold} gold, ${me.life} life after ${m}`);
        if (JSON.stringify(JSON.parse(JSON.stringify(g))) !== JSON.stringify(g)) fail(`${tag}: can't be saved`);
      }
      if (moves >= 300) fail(`${tag}: never ended`);
      if (E.movesOf(g, me).length || E.move(g, "0", me)) fail(`${tag}: goes on after its end`);
      if (g.g === "race") { runners[g.bet].n += g.stake; runners[g.bet].back += sum + g.stake; }
      if (how === "sensible") { const k = stat.get(g.g) ?? { n: 0, sum: 0, moves: 0, life: 0 }; k.n++; k.sum += sum; k.moves += moves; k.life += 20 - me.life; stat.set(g.g, k); }
    }
  }
  // the bonds: each is taken, and its end comes after as many won duels as it says
  for (const e of own.filter((x) => x.category === "bond" && !x.solo)) for (const good of [true, false]) {
    Object.assign(r, { life: 20, maxLife: 20, gold: good ? 200 : 60, queue: [], bonds: [], curses: [], relics: [], result: null, node: { kind: "event", done: false, eventId: e.id } });
    const c = R.eventChoices(r)[0];
    if (c.blocked) { fail(`${e.id}: blocked: ${c.blocked}`); continue; }
    R.chooseEvent(r, c.id);
    const b = r.bonds![0];
    if (!b) { fail(`${e.id}: nothing goes along`); continue; }
    const at = R.enemyLife(p.commonEnemies[0], R.easeOf({ ...r, step: 2 }, p.commonEnemies[0]).lifeDelta), before = R.enemyLife(p.commonEnemies[0], R.easeOf({ ...r, step: 2, bonds: [] }, p.commonEnemies[0]).lifeDelta);
    if (at - before !== (b.foe ?? 0)) fail(`${e.id}: enemies have ${at - before} more life, not ${b.foe}`);
    if (b.lent && (!relicById(b.lent) || !relicsIn(c.detail).some((x: any) => x.id === b.lent) || !R.duelSetup({ ...r, fight: R.fightPlan(r, p.commonEnemies[0]) } as any, ajani).me.relics.some((x: any) => x.id === b.lent))) fail(`${e.id}: the lent relic ${b.lent} doesn't work or isn't explained`);
    for (let k = 0, n = b.left; k < n; k++) {
      if (!r.bonds!.length) fail(`${e.id}: over after ${k} of ${n}`);
      r.queue = []; r.life = 20; if (!good && b.debt) r.gold = 0; r.fight = R.fightPlan(r, p.commonEnemies[0], { fromEvent: true, reward: { gold: [0, 0] } }); R.finishFight(r, true, good ? 18 : 5);
    }
    const end = r.queue.slice(1).map((x: any) => x.kind);
    if (r.bonds!.length || (r.queue[1] as any)?.title !== b.name) fail(`${e.id}: didn't end: ${JSON.stringify(r.queue.map((x: any) => x.title ?? x.kind))}`);
    if (good && b.then.some((x) => x.k === "relic") && !end.includes("relic")) fail(`${e.id}: no relic at the end`);
    if (good && b.then.some((x) => x.k === "cards") && !end.includes("reward")) fail(`${e.id}: no cards at the end`);
    if (!good && b.fail?.some((x) => x.k === "curse") && !r.curses.length) fail(`${e.id}: no curse`);
    if (good && b.debt && r.gold !== 200 + (/Gain (\d+) gold/.exec(c.detail) ? Number(/Gain (\d+) gold/.exec(c.detail)![1]) : 0) - b.debt) fail(`${e.id}: paid wrong, ${r.gold} left`);
  }
}
// with one life left, no gold and no creature there's still something to do, in every event and every stage of it
for (const p of PLANES) for (const e of p.events) for (const quill of e.id.startsWith("quill") ? [1, 2, 3, 4, 5] : [0]) {
  const r = R.newRun(ajani, 78, p.id);
  Object.assign(r, { life: 1, gold: 0, queue: [], bonds: [], relics: [], curses: [], collection: [["Plains", 30]], deck: [["Plains", 30]], facts: quill ? { quill } : {}, node: { kind: "event", done: false, eventId: e.id } });
  if (e.id === "quill_2" && quill > 3) continue; // (not before the second meeting)
  if (!R.eventChoices(r).some((c) => !c.blocked)) fail(`${p.id} ${e.id}: nothing can be chosen with 1 life and no gold`);
}
// the story, the grave and the hollow tree
for (const [first, act2, act3] of [[1, 2, 2], [2, 1, 2], [3, 3, 2], [3, 1, 1]] as const) {
  const r = R.newRun(ajani, 5, "innistrad"); r.queue = []; r.gold = 300;
  const at = (plane: string, no: number, ev: string) => { r.planeId = plane; r.planeNo = no; r.queue = []; r.life = 20; r.node = { kind: "event", done: false, eventId: ev }; return R.eventChoices(r); };
  const go = (c: any[], i: number) => { const x = c[Math.min(i - 1, c.length - 1)]; if (x.blocked) fail(`quill: ${x.label}: ${x.blocked}`); R.chooseEvent(r, x.id); };
  go(at("innistrad", 0, "quill_1"), first);
  const two = at("zendikar", 1, "quill_2"), t2 = R.eventText(r); if (two.length < 2 || t2.length < 60) fail(`quill, after ${first}: ${two.length} choices, "${t2}"`); go(two, act2);
  const three = at("ravnica", 2, "quill_3"), t3 = R.eventText(r); if (!three.length || t3.length < 60) fail(`quill's end after ${first}, ${act2}: ${three.length} choices`); go(three, act3);
}
{
  const r = R.newRun(ajani, 6, "innistrad"); r.queue = [];
  const open = (ev: string) => { Object.assign(r, { queue: [], life: 9, node: { kind: "event", done: false, eventId: ev } }); return R.eventChoices(r); };
  let c = open("hollow_tree"); if (c.length !== 2) fail(`hollow tree, empty: ${c.map((x) => x.label)}`);
  R.chooseEvent(r, c[0].id); R.ackText(r); const card = R.pickable(r, r.queue[0] as any)[0]; R.resolvePick(r, [card]);
  const next = R.newRun(ajani, 7, "innistrad"); next.queue = []; next.node = { kind: "event", done: false, eventId: "hollow_tree" };
  const had = R.collectionOf(next).get(card) ?? 0; c = R.eventChoices(next); if (c.length !== 3 || !R.eventText(next).includes(card)) fail(`hollow tree, full: ${R.eventText(next)}`);
  R.chooseEvent(next, c[0].id); if ((R.collectionOf(next).get(card) ?? 0) !== had + 1 || store.get("rw.buried")) fail("hollow tree: the card wasn't there");
  next.result = "lost"; next.story.push("Fell to Gisa's Ghoulhorde on Innistrad."); C.record(next);
  const third = R.newRun(ajani, 8, "theros"); third.queue = []; third.node = { kind: "event", done: false, eventId: "own_grave" };
  if (R.eventChoices(third).length !== 3 || !/AJANI/.test(R.eventText(third)) || !/Gisa/.test(R.eventText(third))) fail(`grave: ${R.eventText(third)}`);
}
// how the maps are filled, over whole runs' worth of planes
{
  const kinds = { lively: 0, plain: 0 }, seen = new Set<string>();
  for (let i = 0; i < 200; i++) { const r = R.newRun(ajani, 9000 + i, PLANES.filter((p) => p.act === 1)[i % 3].id), p = R.planeOf(r); for (const s of r.map!.rows.flat()) if (s.eventId) { const e = p.events.find((x) => x.id === s.eventId)!; kinds[e.lively ? "lively" : "plain"]++; seen.add(e.id); } }
  console.log(`on 200 maps: ${kinds.lively} lively events, ${kinds.plain} others, ${seen.size} different ones`);
}
console.log("what a game gives an average player, in gold:");
for (const [k, x] of stat) console.log(`  ${k.padEnd(8)} ${(x.sum / x.n).toFixed(0).padStart(4)}   ${(x.moves / x.n).toFixed(1)} moves, ${(x.life / x.n).toFixed(1)} life lost`);
console.log("the race, for each gold staked (with help whenever there is):", runners.map((x) => (x.back / x.n).toFixed(2)).join(", "));
console.log(`${PLANES.reduce((n, p) => n + p.events.length, 0)} events on ${PLANES.length} planes`);
console.log(fails ? `\n${fails} FAILURES` : "\nall checks passed");
process.exit(fails ? 1 : 0);
