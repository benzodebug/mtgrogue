// The run with a friend, rules only (Node, no engine, no browser): two players with random choices play whole runs over a connection
// that is slow, breaks off, and where either page is closed and opened again (with or without its own save). At every quiet moment
// both must be at the same place with the same life, and every run must reach its end for both.
// Run: node test/cooprun-check.ts [runs=200] [part=0]
export {};
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const R = await import("../src/run.ts");
const C = await import("../src/cooprun.ts"), { relicById } = await import("../src/relics.ts"), { movesOf } = await import("../src/eventgames.ts");
const { CHARACTERS } = await import("../src/characters.ts");
const { planesOfAct, enemyById, PLANES_PER_RUN } = await import("../src/planes/index.ts");
type Msg = { meet: import("../src/cooprun.ts").Meeting } | import("../src/cooprun.ts").RunMsg;

let fails = 0;
const fail = (s: string) => { if (fails++ < 25) console.log("FAIL " + s); };
let s0 = 7 + 1000 * Number(process.argv[3] ?? 0);
const rand = () => { s0 = (s0 + 0x6d2b79f5) >>> 0; let t = s0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const runs = Number(process.argv[2] ?? 200);
const playable = CHARACTERS.filter((c) => c.playable);
const tally = { won: 0, lost: 0, ended: 0, duels: 0, eventFights: 0, elite: 0, drops: 0, hostBack: 0, guestBack: 0, guestNew: 0, bothChangedLife: 0, moreLife: 0, turns: 0 };

// a player's own run on this computer must stay as it is
const own = JSON.stringify(R.newRun(playable[0], 5));

for (let i = 0; i < runs; i++) {
  const tag = `run ${i}`, rough = i % 4 !== 0, loses = rand() < 0.25, quits = rand() < 0.06;
  const chars: [string, string] = [playable[i % playable.length].id, pick(playable).id];
  const lines: [Msg[], Msg[]] = [[], []]; // to seat 0, to seat 1
  const saved: (string | null)[] = [null, null];
  let up = true, duel = 0, pages: InstanceType<typeof C.CoopRun>[] = [];
  const open = (seat: 0 | 1) => {
    const page: InstanceType<typeof C.CoopRun> = new C.CoopRun(seat, {
      send: (m) => { if (up) lines[seat ? 0 : 1].push(clone(m)); },
      duel: () => { if (!duel) { duel = 1 + Math.floor(rand() * 12); tally.duels++; } },
      turned: () => { tally.turns++; },
      changed: () => { const s = pages[seat]?.saved; if (s) saved[seat] = JSON.stringify(s); },
    });
    return (pages[seat] = page);
  };
  open(0); open(1);
  pages[0].begin(chars, pick(planesOfAct(1)).id);
  const hello = () => { lines[0] = [{ meet: clone(pages[1].meeting(false)) }]; lines[1] = [{ meet: clone(pages[0].meeting(!!duel)) }]; };
  const deliver = (seat: 0 | 1) => { const m = lines[seat].shift(); if (!m) return; if ("meet" in m) pages[seat].meet(m.meet); else pages[seat].receive(m); };

  const act = (seat: 0 | 1) => {
    const p = pages[seat], r = p.run;
    if (!r || r.result) return;
    if (seat === 1 && duel && r.co!.vote === "fight") return; // at the table
    if (seat === 0 && duel) return;
    R.useRun(r, () => p.changed());
    const other = p.friend?.co?.seq === r.co!.seq ? p.friend.co!.vote : null, life = r.life, h = r.queue[0];
    if (h) switch (h.kind) {
      case "text": R.ackText(r); break;
      case "game": if (h.game.over != null) R.leaveGame(r); else if (!R.playMove(r, pick(movesOf(h.game, r)))) fail(`${tag}: a move was refused`); break;
      case "reward": R.takeReward(r, h.offer.length && rand() < 0.8 ? [pick(h.offer)] : []); break;
      case "pack": case "startPack": R.ackPack(r); break;
      case "relic": R.ackRelic(r); break;
      case "deck": if (!R.deckSizeOk(r)) R.setDeck(r, R.filledDeck(r, CHARACTERS.find((c) => c.id === r.charId)!)); R.ackDeck(r); break;
      case "pickCollection": { const can = R.pickable(r, h); R.resolvePick(r, can.length && (h.mandatory || rand() < 0.6) ? [pick(can)] : []); break; }
      case "shop":
        for (const x of [...h.relics]) if (rand() < 0.3) R.buy(r, { relic: x.id });
        if (h.full && rand() < 0.6) R.buy(r, { heal: true });
        for (const c of [...h.cards]) if (rand() < 0.3) R.buy(r, { card: c.name });
        if (r.queue[0] === h) R.leaveShop(r);
        break;
      case "planeSelect": R.choosePlane(r, other && rand() < 0.6 ? other : pick(h.destinations)); break;
    }
    else if (r.fight && !R.deckSizeOk(r)) R.setDeck(r, R.filledDeck(r, CHARACTERS.find((c) => c.id === r.charId)!)); // (an event took cards out of it)
    else if (r.fight) p.ready(r.co!.vote === "fight" ? rand() > 0.05 : true);
    else if (r.node.kind === "choice" && !r.node.done) R.chooseRoute(r, other && rand() < 0.6 ? other === "elite" : rand() < 0.5);
    else if (r.node.kind === "event" && !r.node.done) {
      const c = R.eventChoices(r).filter((x) => !x.blocked);
      if (!c.length) return fail(`${tag}: event ${r.node.eventId} has no open choice`);
      R.chooseEvent(r, pick(c).id);
    }
    if (r.co!.seq === p.run!.co!.seq && r.life !== life && p.friend?.co?.seq === r.co!.seq && p.friend.co!.dl) tally.bothChangedLife++;
  };

  const same = (when: string) => {
    const [a, b] = [pages[0].run!, pages[1].run!];
    if (!b) return fail(`${tag} ${when}: the friend has no run`);
    const shared = (r: typeof a) => JSON.stringify([r.co!.id, r.co!.seq, r.planeId, r.planeNo, r.visited, r.step, r.life, r.maxLife, r.result, r.fight, r.node.kind, r.node.enemyId, r.node.options, r.stats.fights, r.stats.elites, r.stats.bosses]);
    if (shared(a) !== shared(b)) fail(`${tag} ${when}: the two differ\n   ${shared(a)}\n   ${shared(b)}`);
    const told = (r: typeof a | null) => r && JSON.stringify({ ...r, life: 0, maxLife: 0, co: { ...r.co, shown: 0, shownMax: 0 } }); // (each works out the life itself)
    if (told(pages[0].friend) !== told(b) || told(pages[1].friend) !== told(a)) fail(`${tag} ${when}: a copy of the partner's run is old`);
    if (a.charId !== chars[0] || b.charId !== chars[1]) fail(`${tag} ${when}: characters mixed up`);
    const costs = [a, b].flatMap((r) => r.relics).reduce((n, id) => n + Math.max(0, -(relicById(id)?.maxLife ?? 0)), 0); // (some cursed relics lower the maximum)
    if (!a.result && (a.life < 1 || a.life > a.maxLife || a.maxLife < C.TEAM_LIFE - costs)) fail(`${tag} ${when}: life ${a.life}/${a.maxLife}`);
    if (a.fight && (!a.fight.second || a.fight.second.enemyId === a.fight.enemyId || !enemyById(a.fight.second.enemyId))) fail(`${tag} ${when}: no second enemy`);
    const tiers = (x?: string, y?: string) => [x, y].map((id) => enemyById(id ?? "")?.tier).join("+"), proper = ["common+common", "elite+elite", "boss+elite"];
    if (a.fight && !a.fight.fromEvent && !proper.includes(tiers(a.fight.enemyId, a.fight.second?.enemyId))) fail(`${tag} ${when}: the enemies are ${tiers(a.fight.enemyId, a.fight.second?.enemyId)}`);
    for (const o of a.node.options ?? []) if (tiers(o.enemyId, o.second) !== (o.elite ? "elite+elite" : "common+common") || o.enemyId === o.second) fail(`${tag} ${when}: a road leads to ${o.enemyId} and ${o.second}`);
    if (a.maxLife > C.TEAM_LIFE) tally.moreLife++;
  };

  let n = 0;
  for (; n < 20000; n++) {
    const [a, b] = pages;
    if (a.run?.result && b.run?.result && !lines[0].length && !lines[1].length) break;
    const x = rand();
    if (rough && x < 0.012) { // the line breaks; perhaps a page is closed too
      tally.drops++; up = false; lines[0] = []; lines[1] = [];
      for (let k = Math.floor(rand() * 5); k > 0; k--) act(rand() < 0.5 ? 0 : 1); // both go on meanwhile
      const y = rand();
      if (y < 0.25 && saved[0]) { duel = 0; const s = JSON.parse(saved[0]); open(0).restore(s); tally.hostBack++; }
      else if (y < 0.5) { const s = saved[1] && JSON.parse(saved[1]); if (s) open(1).restore(s); tally.guestBack++; }
      else if (y < 0.6) { open(1); saved[1] = null; tally.guestNew++; }
      up = true; hello();
    } else if (x < 0.6) deliver(rand() < 0.5 ? 0 : 1);
    else if (duel && x < 0.75) {
      if (!a.run!.fight) duel = 0; // (the run was ended in the middle of it)
      else if (!--duel) {
        const r = a.run!, won = !(loses && rand() < 0.15);
        if (r.fight!.fromEvent) tally.eventFights++;
        if (r.fight!.elite) tally.elite++;
        a.result(won, won ? Math.ceil(rand() * (r.life + 6)) : 0, [{}, {}]);
      }
    } else if (quits && rand() < 0.01 && b.run) pages[rand() < 0.5 ? 0 : 1].end();
    else act(rand() < 0.5 ? 0 : 1);
    if (rand() < 0.1) { while (lines[0].length || lines[1].length) deliver(lines[0].length ? 0 : 1); same(`after ${n}`); }
    if (fails > 25) break;
  }
  const r = pages[0].run!;
  if (n >= 20000) { fail(`${tag}: never ended: step ${r.step} ${r.node.kind}, stages ${C.stageOf(r)} / ${pages[1].run && C.stageOf(pages[1].run)}, duel ${duel}`); continue; }
  same("at the end");
  if (r.result === "won") { tally.won++; if (r.stats.bosses !== PLANES_PER_RUN || r.visited.length !== PLANES_PER_RUN) fail(`${tag}: won after ${r.stats.bosses} bosses`); }
  else if (r.story.at(-1)?.includes("ended the run")) tally.ended++;
  else tally.lost++;
  R.useOwnRun();
  if (JSON.stringify(R.run()) !== own) { fail(`${tag}: the player's own run changed`); break; }
}
console.log(runs, "runs:", tally);
for (const k of ["won", "lost", "ended", "eventFights", "elite", "hostBack", "guestBack", "guestNew", "bothChangedLife", "moreLife"] as const) if (!tally[k]) fail(`never happened: ${k}`);
console.log(fails ? `${fails} FAILED` : "co-op run check OK");
process.exit(fails ? 1 : 0);
