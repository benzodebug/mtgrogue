// Plane check (Node, no engine): 1) the data of every plane is sound (deck cards exist and Forge supports them,
// ids unique, events reachable in both slots); 2) many seeded runs walk the whole plane with random choices
// (fights won or lost, every event choice, shops, picks, boss rewards) and the run's rules hold at every step:
// it never gets stuck, the deck never holds cards the collection doesn't, life and gold stay in range, the
// collection only shrinks through a sale/removal/trade, the plane ends in a boss reward and then the run's end.
// Run: node test/plane-check.ts [runs=200]
export {};
(globalThis as any).localStorage ??= (() => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; })();

const { PLANES, PLANES_PER_RUN, planesOfAct, enemiesOf, enemyById } = await import("../src/planes/index.ts");
const { cardInfo, isPlayable, isBasic, total, powerOf } = await import("../src/cards.ts");
const { relicById, allRelics } = await import("../src/relics.ts");
const { RELIC_ART } = await import("../src/relicart.ts");
const PICTURES: Record<string, string> = JSON.parse((await import("node:fs")).readFileSync("src/data/images.json", "utf8"));
const R = await import("../src/run.ts");
const { CHARACTERS } = await import("../src/characters.ts");

let fails = 0;
const fail = (s: string) => { fails++; console.log("FAIL " + s); };

// ---- 1. data ----------------------------------------------------------------------------------------------------
// every relic, curse, modifier and signature has a picture of its own, and the game knows where it is
{
  const used = new Map<string, string>();
  for (const r of allRelics()) {
    const a = RELIC_ART[r.id], key = a && `${a.name}|${a.set}`;
    if (!a) fail(`relic ${r.id} has no picture (src/relicart.ts)`);
    else if (!PICTURES[key]) fail(`relic ${r.id}: picture ${key} isn't in images.json (node scripts/fetch-images.mjs)`);
    else if (used.has(key)) fail(`relics ${used.get(key)} and ${r.id} share a picture`);
    used.set(key, r.id);
  }
  console.log(`  ${allRelics().length} relics, curses and signatures with a picture`);
}
for (let act = 1; act <= PLANES_PER_RUN; act++) if (planesOfAct(act).length < 3) fail(`act ${act} has ${planesOfAct(act).length} planes`);
for (const p of PLANES) {
  const ids = new Set<string>();
  for (const e of enemiesOf(p)) {
    if (ids.has(e.id)) fail(`${p.id}: duplicate enemy id ${e.id}`);
    ids.add(e.id);
    const n = e.deck.cards.reduce((a, c) => a + c.count, 0);
    if (n < 30) fail(`${e.id}: deck has ${n} cards`);
    for (const c of e.deck.cards) {
      if (!cardInfo(c.name)) fail(`${e.id}: unknown card ${c.name}`);
      else if (!isPlayable(c.name)) fail(`${e.id}: Forge doesn't support ${c.name}`);
      if (!isBasic(c.name) && c.count > 4) fail(`${e.id}: ${c.count}x ${c.name}`);
    }
    if (e.environment && !p.environments[e.environment]) fail(`${e.id}: environment ${e.environment} isn't defined`);
    if (!cardInfo(e.portrait.name)) console.log(`  note: ${e.id} portrait ${e.portrait.name} (${e.portrait.set}) isn't in the card data (art only, fine)`);
    console.log(`  ${p.name} · ${e.tier.padEnd(6)} ${e.name.padEnd(26)} ${String(n).padStart(2)} cards, ${e.life} life, difficulty ${e.difficulty}${e.signature ? ", signature " + e.signature.name : ""}`);
  }
  for (const rl of [...p.relicPool, p.modifier]) if (relicById(rl.id) !== rl) fail(`${p.id}: relic ${rl.id} not registered`);
  for (const slot of [1, 2] as const) if (!p.events.some((ev) => ev.slots.includes(slot))) fail(`${p.id}: no event for slot ${slot}`);
  const evIds = new Set(p.events.map((e) => e.id));
  if (evIds.size !== p.events.length) fail(`${p.id}: duplicate event ids`);
  for (const ev of p.events) {
    if (!cardInfo(ev.art.name) || cardInfo(ev.art.name)!.set !== ev.art.set) fail(`${ev.id}: art ${ev.art.name} (${ev.art.set}) isn't in the card data`);
    if (new Set(ev.choices.map((c) => c.id)).size !== ev.choices.length) fail(`${ev.id}: duplicate choice ids`);
  }
  for (const slot of [1, 2]) console.log(`  ${p.name}: ${p.events.filter((ev) => ev.slots.includes(slot as 1)).length} events for slot ${slot}`);
  console.log(`  ${p.name}: ${enemiesOf(p).length} enemies, ${p.events.length} events, ${p.relicPool.length} relics, modifier ${p.modifier.name}`);
  // rewards data: relic pools registered and real, boss pools for every boss, highlight names that exist
  const rw = p.rewards;
  if (!rw.eliteRelics.length) fail(`${p.id}: no elite relics`);
  for (const rl of [...rw.eliteRelics, ...Object.values(rw.bossRelics).flat()]) {
    if (relicById(rl.id) !== rl) fail(`${p.id}: reward relic ${rl.id} not registered`);
    if (!rl.script?.length && !rl.setup?.length && !rl.maxLife && !rl.startLife && !rl.goldFactor) fail(`${p.id}: relic ${rl.id} does nothing`);
  }
  for (const b of p.bosses) {
    if (!rw.bossRelics[b.id]?.length) fail(`${p.id}: boss ${b.id} has no boss relics`);
    if (!rw.boss[b.id]) fail(`${p.id}: boss ${b.id} has no card pool`);
    for (const n of rw.boss[b.id]?.cards ?? []) if (!cardInfo(n)) fail(`${b.id}: boss card ${n} unknown`);
  }
  const missing = rw.highlights.filter((n) => !cardInfo(n) || !isPlayable(n));
  console.log(`  ${p.name}: ${rw.highlights.length} highlights (${missing.length} not usable${missing.length ? ": " + missing.join(", ") : ""}), ${rw.eliteRelics.length} elite relics, boss relics ${Object.entries(rw.bossRelics).map(([k, v]) => `${k} ${v.length}`).join(", ")}`);
  if (cardInfo(p.shop.art.name)?.set !== p.shop.art.set) fail(`${p.id}: shopkeeper art`);
  for (const rl of p.shop.relics) if (relicById(rl.id) !== rl) fail(`${p.id}: shop relic ${rl.id} not registered`);
  for (const [k, cfg] of Object.entries(rw.packs)) if (!cfg.slots.length || !cardInfo(cfg.art.name)) fail(`${p.id}: pack ${k} has no slots or unknown art ${cfg.art.name}`);
}

// ---- 1b. the reward generators on their own: limited pools fall back, never an invalid card -----------------------
{
  const RW = await import("../src/rewards.ts");
  for (const p of PLANES) {
  const planeNo = p.act - 1;
  const rnd = (() => { let s = 7; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();
  const decks: [string, Map<string, number>][] = [
    ["mono-white", new Map([["Savannah Lions", 4], ["Plains", 16]])],
    ["colourless", new Map([["Ornithopter", 4], ["Wastes", 16]])],
    ["five-colour", new Map([["Savannah Lions", 2], ["Mons's Goblin Raiders", 2], ["Llanowar Elves", 2], ["Scathe Zombies", 2], ["Merfolk of the Pearl Trident", 2]])],
  ];
  for (const [label, deck] of decks) {
    const ctx = { plane: p, planeNo, deck, collection: new Map<string, number>() };
    const id = RW.identityOf(deck);
    for (let k = 0; k < 30; k++) {
      for (const tier of ["normal", "elite"] as const) {
        const pack = RW.openPack({ ...ctx, cfg: p.rewards.packs[tier] }, rnd);
        const want = p.rewards.packs[tier].slots.reduce((a, s) => a + s.count, 0);
        if (pack.length !== want) fail(`${label}: ${tier} pack has ${pack.length}/${want} cards`);
        if (new Set(pack).size !== pack.length) fail(`${label}: pack repeats a card`);
        for (const n of pack) {
          if (!cardInfo(n) || !isPlayable(n)) fail(`${label}: pack card ${n} isn't playable`);
          else if (/Planeswalker/.test(cardInfo(n)!.type)) fail(`${label}: planeswalker ${n} in a pack`);
        }
        if (label !== "colourless") for (const n of pack) if (!RW.fitsIdentity(n, id)) fail(`${label}: pack card ${n} off-identity (${id})`);
        const cur = RW.curatedOffer({ ...ctx, cfg: p.rewards.curated[tier], exclude: pack }, rnd);
        if (cur.length !== 3) fail(`${label}: curated ${tier} has ${cur.length} cards`);
        if (cur.some((n) => pack.includes(n))) fail(`${label}: curated repeats a pack card`);
        for (const n of cur) if (!RW.fitsIdentity(n, id) && label !== "colourless") fail(`${label}: curated ${n} off-identity`);
      }
      const boss = RW.bossOffer({ ...ctx, boss: p.rewards.boss[p.bosses[0].id] }, rnd);
      if (boss.length !== 3) fail(`${label}: boss offer has ${boss.length} cards`);
    }
    console.log(`  ${p.name} generators, ${label} deck (identity ${id.join("") || "none"}): packs, curated and boss offers complete`);
  }
  }
}

// ---- 2. seeded runs ---------------------------------------------------------------------------------------------
const runs = Number(process.argv[2] ?? 200);
// somebody has played before: a grave, and a card in the hollow tree
localStorage.setItem("rw.chronicle", JSON.stringify({ v: 1, runs: [{ at: 1, char: "ajani", level: 0, co: false, end: "lost", last: "Fell to Gisa's Ghoulhorde on Innistrad.", planes: ["innistrad"], life: 0, stats: { fights: 3 }, relics: [], deck: [["Savannah Lions", 4], ["Plains", 26]] }] }));
localStorage.setItem("rw.buried", JSON.stringify({ card: "Savannah Lions", char: "Ajani", seed: 1 }));
const { movesOf, sensibleMove } = await import("../src/eventgames.ts");
const tally = { games: new Map<string, number>(), roads: new Map<string, number>(), found: new Map<string, number>(), won: 0, lost: 0, events: new Map<string, number>(), choices: new Map<string, number>(), pend: new Map<string, number>(), elite: 0, bossOpt: new Map<string, number>() };
const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
let rr = 12345;
const rand = () => ((rr = (rr * 1103515245 + 12345) >>> 0) / 4294967296);
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const playable = CHARACTERS.filter((c) => c.playable);

/** A cursed relic can take a card out of every offer. */
const fewer = (r: any) => r.relics.reduce((s: number, id: string) => s + (relicById(id)?.fewerCards ?? 0), 0);
// how well offers fit the deck: share of offered cards in the deck's colours, offers with at least one such card
const fit = { cards: 0, onColour: 0, offers: 0, offersWithOne: 0 };
function offerStats(r: any, offer: string[]) {
  const ch = CHARACTERS.find((c) => c.id === r.charId)!;
  const isOn = (n: string) => { const c = cardInfo(n); return !!c && c.colors.length > 0 && c.colors.every((x: string) => ch.color.includes(x)); };
  if (!offer.length) return;
  fit.offers++; fit.cards += offer.length;
  const k = offer.filter(isOn).length;
  fit.onColour += k; if (k) fit.offersWithOne++;
}

function invariants(r: any, where: string) {
  const col = R.collectionOf(r), deck = R.deckOf(r);
  for (const [n, k] of deck) if (!isBasic(n) && k > (col.get(n) ?? 0)) fail(`${where}: deck has ${k}x ${n}, collection ${col.get(n) ?? 0}`);
  if (r.gold < 0) fail(`${where}: gold ${r.gold}`);
  if (!r.result && (r.life < 1 || r.life > r.maxLife)) fail(`${where}: life ${r.life}/${r.maxLife}`);
}

const RW = await import("../src/rewards.ts");
const rstat = { packCards: 0, packTheme: 0, rarity: new Map<string, number>(), curated: 0, curatedTheme: 0, relics: { common: {}, elite: {}, boss: {} } as Record<string, Record<string, number>>, none: 0, bossOffers: 0 };
/** Which rarity a won relic is, from this plane's pools; it must be one this kind of enemy gives. */
function checkWonRelic(tag: string, p: any, kind: "common" | "elite" | "boss", id: string, bossId = "") {
  const has = (l: any[]) => (l ?? []).some((x) => x.id === id), usual = PLANES.flatMap((x: any) => [...x.relicPool, ...x.shop.relics]);
  const rar = has(p.rewards.bossRelics[bossId]) ? "L" : has(p.rewards.eliteRelics) ? "R" : usual.find((x: any) => x.id === id)?.rarity ?? "?";
  if (!(R.RELIC_ODDS[kind] as any)[rar]) fail(`${tag}: ${kind} enemy gave ${id} (${rar})`);
  inc2(rstat.relics[kind], rar);
}
const inc2 = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
/** The rewards a won fight queued: what its configuration promises, in the player's colours, nothing invalid. */
function checkFightRewards(tag: string, r: any, cfg: any, tier: string, added: any[], relics0: number, id: string[], p: any, fromEvent: boolean) {
  const packs = added.filter((x) => x.kind === "pack"), cur = added.filter((x) => x.kind === "reward"), rel = added.filter((x) => x.kind === "relic");
  const theme = (n: string) => RW.fitsTheme(n, p.rewards.types, p.rewards.mechanics);
  const ok = (n: string, what: string) => {
    const c = cardInfo(n);
    if (!c || !isPlayable(n)) fail(`${tag}: ${what} ${n} isn't a playable card`);
    else if (/Planeswalker/.test(c.type)) fail(`${tag}: ${what} ${n} is a planeswalker`);
    else if (!RW.fitsIdentity(n, id)) fail(`${tag}: ${what} ${n} (${c.colors.join("")}) outside the deck's colours ${id.join("")}`);
  };
  if (cfg.pack) {
    if (packs.length !== 1) fail(`${tag}: ${packs.length} packs after a fight with a ${cfg.pack} pack`);
    for (const pk of packs) {
      const want = p.rewards.packs[cfg.pack].slots.reduce((a: number, s: any) => a + s.count, 0);
      if (pk.cards.length !== want) fail(`${tag}: pack has ${pk.cards.length}/${want} cards`);
      for (const n of pk.cards) {
        ok(n, "pack card");
        const rar = cardInfo(n)?.rarity ?? "?";
        inc(rstat.rarity, `${cfg.pack}:${rar}`);
        if (cfg.pack === "normal" && !["C", "U"].includes(rar)) fail(`${tag}: normal pack has a ${rar} (${n})`);
        rstat.packCards++; if (theme(n)) rstat.packTheme++;
      }
    }
  } else if (packs.length) fail(`${tag}: a pack nobody promised`);
  if (cfg.curated) {
    if (cur.length !== 1 || cur[0].offer.length !== 3 - fewer(r)) fail(`${tag}: curated pick ${cur.map((c) => c.offer.length)} (want one of ${3 - fewer(r)})`);
    for (const c of cur) {
      for (const n of c.offer) { ok(n, "curated card"); rstat.curated++; if (theme(n)) rstat.curatedTheme++; }
      if (new Set(c.offer).size !== c.offer.length) fail(`${tag}: curated offer repeats a card`);
      if (packs[0] && c.offer.some((n: string) => packs[0].cards.includes(n))) fail(`${tag}: curated offer repeats a pack card`);
    }
  }
  // one relic after every ordinary and elite fight; none from a boss (it comes with the boss's pick) or from an event's fight
  const kind = tier === "elite" ? "elite" : "common", want = tier === "boss" || fromEvent ? 0 : 1;
  const left = [...p.relicPool, ...p.shop.relics, ...(kind === "elite" ? p.rewards.eliteRelics : [])].some((x: any) => (R.RELIC_ODDS[kind] as any)[x.rarity] && !r.relics.slice(0, relics0).includes(x.id));
  if (want && !rel.length && !left) rstat.none++;
  else if (rel.length !== want || r.relics.length - relics0 !== want) fail(`${tag}: ${tier} fight gave ${rel.length} relics (want ${want})`);
  for (const x of rel) checkWonRelic(tag, p, kind, x.id);
}

const { ERA_SETS, START } = await import("../src/startpacks.ts");
for (const s of ERA_SETS) if (cardInfo(s.art)?.set !== s.set) fail(`wrapper art ${s.art} isn't a ${s.set} card`);
/** One-colour characters: only their colour. Two colours: either, both, or colourless (equipment). */
const ownColour = (c: any, ch: any) => (ch.color.length === 1 ? c.colors.join() === ch.color : c.colors.every((x: string) => ch.color.includes(x)));
for (const ch of CHARACTERS) {
  for (const [n] of ch.lands) if (!cardInfo(n) || !/Land/.test(cardInfo(n)!.type)) fail(`${ch.id}: ${n} isn't a land we know`);
  const rar: Record<string, number> = {};
  for (const n of [...ch.signature.map(([x]) => x), ...ch.pack.cards]) {
    const c = cardInfo(n);
    if (!c || !isPlayable(n)) { fail(`${ch.id}: own card ${n} unknown or unsupported`); continue; }
    if (!ownColour(c, ch) || /Planeswalker|Land/.test(c.type)) fail(`${ch.id}: own card ${n} is ${c.colors.join("")} ${c.type}`);
  }
  for (const n of ch.pack.cards) { const c = cardInfo(n)!; const k = c.rarity + (/Creature/.test(c.type) ? " creature" : " other"); rar[k] = (rar[k] ?? 0) + 1; if (c.rarity === "M") fail(`${ch.id}: ${n} is mythic, no slot offers it`); }
  if ((rar["C creature"] ?? 0) < 7 || (rar["C other"] ?? 0) < 2 || (rar["U creature"] ?? 0) < 3) fail(`${ch.id}: too few cards for the booster's slots`);
  console.log(`  ${ch.id}'s own booster: ${JSON.stringify(rar)}`);
}
const sstat = new Map<string, { runs: number; own: number; creatures: number; cheap: number; power: number; deckCreatures: number }>();
const seenPools = new Set<string>();
/** A new run: signature cards plus five boosters, and a legal deck in the character's colour. */
function startCheck(tag: string, r: any, ch: any) {
  const packs = r.queue.filter((x: any) => x.kind === "startPack"), col = R.collectionOf(r), deck = R.deckOf(r);
  if (packs.map((p: any) => p.cards.length).join() !== [...Array(START.own).fill(8), ...Array(START.early).fill(10), 5].join()) fail(`${tag}: starting packs ${packs.map((p: any) => p.cards.length)}`);
  if (r.queue.at(-1)?.kind !== "deck") fail(`${tag}: no deck step after the packs`);
  if (total(deck) !== R.DECK_RULES.minDeck) fail(`${tag}: suggested deck has ${total(deck)} cards`);
  const size = START.own * 8 + START.early * 10 + 5 + [...ch.signature, ...ch.lands].reduce((a: number, [, k]: any) => a + k, 0);
  if (total(col) !== size) fail(`${tag}: ${total(col)} cards at the start`);
  for (const [n, k] of [...ch.signature, ...ch.lands]) if ((deck.get(n) ?? 0) < k) fail(`${tag}: signature card ${n} not in the deck`);
  for (const p of packs) {
    if (new Set(p.cards).size !== p.cards.length) fail(`${tag}: ${p.wrap.name} repeats a card`);
    for (const n of p.cards) if (!cardInfo(n) || !isPlayable(n) || isBasic(n)) fail(`${tag}: bad pack card ${n}`);
  }
  for (const p of packs.slice(0, START.own)) for (const n of p.cards) if (!ownColour(cardInfo(n)!, ch)) fail(`${tag}: ${n} in ${p.wrap.name}`);
  // the plane's booster: like a won fight's, commons and uncommons that fit the character
  for (const n of packs.at(-1)?.cards ?? []) if (!["C", "U"].includes(cardInfo(n)!.rarity) || cardInfo(n)!.colors.some((x: string) => !ch.color.includes(x)) || !R.planeOf(r).cardSets.includes(cardInfo(n)!.set)) fail(`${tag}: ${n} in the plane's booster`);
  for (const [n, k] of col) if (k > 4) fail(`${tag}: ${k}x ${n}`);
  for (const n of deck.keys()) if (cardInfo(n)?.colors.some((x: string) => !ch.color.includes(x))) fail(`${tag}: ${n} off-colour in the suggested deck`);
  seenPools.add(JSON.stringify(r.collection));
  const s = sstat.get(ch.id) ?? { runs: 0, own: 0, creatures: 0, cheap: 0, power: 0, deckCreatures: 0 };
  sstat.set(ch.id, s); s.runs++;
  let dc = 0;
  for (const [n, k] of col) { const c = cardInfo(n)!; if (c.colors.length && ownColour(c, ch)) { s.own += k; if (/Creature/.test(c.type)) { s.creatures += k; if (c.cmc <= 3) s.cheap += k; } } }
  for (const [n, k] of deck) if (!isBasic(n)) { s.power += k * powerOf(n); if (/Creature/.test(cardInfo(n)!.type)) dc += k; }
  s.deckCreatures += dc;
  if (dc < 8) fail(`${tag}: only ${dc} creatures in the suggested deck`);
}

const shopStat = { n: 0, gold: 0, afford: 0, cards: 0, price: 0, off: 0, did: new Map<string, number>(), relics: new Map<string, number>(), seen: new Set<string>(), byPlane: new Map<string, number[]>() };
/** The plane's map: every spot can be reached, leads on, and holds something real; what each way promises. */
const mapStat = { n: 0, spots: 0, starts: 0, choices: [] as number[], shapes: new Set<string>(), kinds: new Map<string, number>(), duels: [] as number[], elites: [] as number[], bosses: new Map<string, number>(), noElite: 0, noShop: 0, treasure: 0 };
function mapCheck(tag: string, r: any) {
  const m = r.map, p = R.planeOf(r), rows = m.rows, last = rows.length - 1, t = `${tag} map of ${p.id}`;
  mapStat.n++; mapStat.starts += rows[0].length; mapStat.shapes.add(JSON.stringify(rows.map((row: any) => row.map((s: any) => [s.lane, s.to, s.kind]))));
  if (rows.length !== 7 || rows[last].length !== 1 || rows[last][0].kind !== "boss" || !p.bosses.some((b: any) => b.id === rows[last][0].enemyId)) fail(`${t}: the boss isn't at the end`);
  const events = rows.flat().filter((s: any) => s.eventId).map((s: any) => s.eventId);
  if (new Set(events).size !== events.length) fail(`${t}: an event twice`);
  rows.forEach((row: any[], y: number) => {
    if (y < last && row.length < 2) fail(`${t}: row ${y} has one spot`);
    row.forEach((s, i) => {
      mapStat.spots++; inc(mapStat.kinds, s.kind);
      if (y < last && (!s.to.length || s.to.some((j: number) => !rows[y + 1][j]))) fail(`${t}: ${y}.${i} leads nowhere`);
      if (y && !rows[y - 1].some((q: any) => q.to.includes(i))) fail(`${t}: no way to ${y}.${i}`);
      for (const [k, q] of row.entries()) if (k > i && Math.min(...q.to) < Math.max(...s.to)) fail(`${t}: roads cross in row ${y}`);
      if (["fight", "elite"].includes(s.kind) && enemyById(s.enemyId)?.tier !== (s.kind === "elite" ? "elite" : "common")) fail(`${t}: ${s.kind} with ${s.enemyId}`);
      if (s.kind === "event" && !p.events.some((e: any) => e.id === s.eventId)) fail(`${t}: event ${s.eventId}`);
      if ((y === 0 && s.kind !== "fight") || (y < 2 && s.kind === "elite") || (y === last - 1 && ["fight", "elite"].includes(s.kind))) fail(`${t}: ${s.kind} in row ${y}`);
    });
  });
  const ways: any[][] = []; const go = (y: number, i: number, way: any[]) => { const s = rows[y][i], w = [...way, s]; if (y === last) ways.push(w); else for (const j of s.to) go(y + 1, j, w); };
  rows[0].forEach((_: any, i: number) => go(0, i, []));
  for (const w of ways) { const foes = w.filter((s) => s.enemyId); mapStat.duels.push(foes.length); if (foes.some((s, k) => k && foes[k - 1].enemyId === s.enemyId)) fail(`${t}: the same enemy twice running`); }
  const elites = ways.map((w) => w.filter((s) => s.kind === "elite").length);
  if (elites.some((n) => !n)) fail(`${t}: a way without an elite`);
  if (Math.min(...elites) > 1) fail(`${t}: no way with a single elite`);
  for (const n of elites) mapStat.elites[n] = (mapStat.elites[n] ?? 0) + 1;
  inc(mapStat.bosses, rows[last][0].enemyId);
  if (!rows[last - 1].some((s: any) => s.kind === "shop") || !rows[last - 1].some((s: any) => s.kind === "rest")) fail(`${t}: no shop or rest before the boss`);
  if (rows.flat().some((s: any) => s.kind === "treasure")) mapStat.treasure++;
}
/** The plane's shop: a full, sound shelf. */
function shopCheck(tag: string, r: any, h: any) {
  const p = R.planeOf(r);
  if (r.node.kind !== "shop" || !["shop", "mystery"].includes(r.map.rows[r.step][r.map.at[r.step]].kind)) fail(`${tag}: shop at step ${r.step}`);
  if (shopStat.seen.has(tag + p.id + r.step)) return; // back from a pack or a sale
  shopStat.seen.add(tag + p.id + r.step);
  shopStat.byPlane.set(p.name, [...(shopStat.byPlane.get(p.name) ?? []), r.gold]);
  if (h.cards.length !== R.SHOP.cards || new Set(h.cards.map((c: any) => c.name)).size !== h.cards.length) fail(`${tag}: shop cards ${h.cards.map((c: any) => c.name)}`);
  const id = RW.identityOf(R.deckOf(r));
  const on = h.cards.filter((c: any) => (cardInfo(c.name)!.colors.length || CHARACTERS.find((x) => x.id === r.charId)!.pack.cards.includes(c.name)) && RW.fitsIdentity(c.name, id)).length; // Nahiri's weapons are colourless
  if (on < R.SHOP.onColour) fail(`${tag}: only ${on} shop cards in the deck's colours`);
  if (h.cards.filter((c: any) => c.was).length !== 1) fail(`${tag}: not one half-price card`);
  for (const c of h.cards) if (!isPlayable(c.name) || !(c.price > 0) || /Planeswalker/.test(cardInfo(c.name)!.type)) fail(`${tag}: bad shop card ${c.name} ${c.price}`);
  const cursedLeft = (R.planeOf(r).cursedRelics ?? []).some((x: any) => !r.relics.includes(x.id)) ? 1 : 0;
  if (h.relics.length !== R.SHOP.relics + cursedLeft || h.relics.some((x: any) => r.relics.includes(x.id) || !relicById(x.id))) fail(`${tag}: shop relics ${h.relics.map((x: any) => x.id)}`);
  for (const x of h.relics) inc(shopStat.relics, `${x.id}${relicById(x.id)!.needs ? " (" + r.charId + ")" : ""}`);
  const own = CHARACTERS.find((c) => c.id === r.charId)!.pack.cards;
  if (h.cards.filter((c: any) => own.includes(c.name)).length < R.SHOP.themed) fail(`${tag}: too few of the character's own cards in the shop`);
  shopStat.n++; shopStat.gold += r.gold; shopStat.off += h.cards.length - on; shopStat.cards += h.cards.length;
  for (const c of h.cards) { shopStat.price += c.was ?? c.price; if (r.gold >= c.price) shopStat.afford++; }
}

let bondsEnded = 0, hurtAfterBoss = false;
let lately: string[] = []; // the last 8 events over all runs: none of them may come again
for (let i = 0; i < runs; i++) {
  const ch = playable[i % playable.length];
  const r = R.newRun(ch, 1000 + i, pick(planesOfAct(1)).id);
  const loseAt = rand() < 0.15 ? Math.floor(rand() * 7) : -1; // some runs lose a fight
  let fightsDone = 0, guard = 0, sawBossReward = false;
  const tag = `run ${i} (${ch.id}, seed ${1000 + i})`;
  startCheck(tag, r, ch);
  while (!r.result && guard++ < 1500) {
    R.settle(r);
    invariants(r, `${tag} step ${r.step}`);
    const before = R.collectionOf(r);
    const h = r.queue[0];
    if (h) {
      inc(tally.pend, h.kind);
      if (h.kind === "text") R.ackText(r);
      else if (h.kind === "game") {
        inc(tally.games, h.game.g);
        if (h.game.over != null) R.leaveGame(r);
        else { const can = movesOf(h.game, r), m = rand() < 0.5 ? pick(can) : sensibleMove(h.game, { life: r.life, gold: r.gold, rnd: rand }); if (!R.playMove(r, m)) fail(`${tag}: ${h.game.g}: ${m} was refused`); }
      }
      else if (h.kind === "reward" && (offerStats(r, h.offer), true)) {
        if (h.style === "boss") {
          sawBossReward = true;
          rstat.bossOffers++;
          const id = RW.identityOf(R.deckOf(r));
          if (h.offer.length !== 3 - fewer(r)) fail(`${tag}: boss pick has ${h.offer.length} cards`);
          for (const n of h.offer) if (!RW.fitsIdentity(n, id) || /Planeswalker/.test(cardInfo(n)?.type ?? "")) fail(`${tag}: boss card ${n} doesn't fit ${id.join("")}`);
          const nx = r.queue[1];
          if (nx?.kind !== "relic" || nx.tier !== "boss") fail(`${tag}: no boss relic after the boss pick`);
          else checkWonRelic(tag, R.planeOf(r), "boss", nx.id, h.from);
          if (r.queue.filter((x: any) => x.kind === "relic" && x.tier === "boss").length !== 1) fail(`${tag}: more than one boss relic`);
        }
        if (h.style === "event" && h.offer.length < 3 - fewer(r)) fail(`${tag}: event ${h.from} offers only ${h.offer.length} cards (${h.title})`);
        const took = rand() < 0.8 && h.offer.length ? [pick(h.offer)] : [];
        R.takeReward(r, took);
        if (took.length && (R.collectionOf(r).get(took[0]) ?? 0) !== (before.get(took[0]) ?? 0) + 1) fail(`${tag}: taking ${took[0]} didn't add it`);
      } else if (h.kind === "deck") {
        if (r.planeNo) { // a new act: the deck has to grow; filling it up keeps every spell in it and takes only owned cards
          const old = R.deckOf(r), min = [30, 45, 60][r.planeNo];
          if (total(old) >= min) fail(`${tag}: asked for a bigger deck without need`);
          const full = R.filledDeck(r, ch), col = R.collectionOf(r);
          const lands = [...full].filter(([n]) => /Land/.test(cardInfo(n)!.type)).reduce((a, [, k]) => a + k, 0);
          if (total(full) !== min) fail(`${tag}: filled up to ${total(full)} of ${min}`);
          if (lands < min * 0.33 || lands > min * 0.45) fail(`${tag}: ${lands} lands in ${min} cards`);
          for (const [n, k] of old) if (!isBasic(n) && (full.get(n) ?? 0) < k) fail(`${tag}: filling up took out ${n}`);
          for (const [n, k] of full) if (!isBasic(n) && (k > (col.get(n) ?? 0) || k > 4)) fail(`${tag}: ${k} ${n} in the deck, ${col.get(n)} owned`);
          R.setDeck(r, full);
          if (!R.deckSizeOk(r)) fail(`${tag}: still too small`);
        }
        R.ackDeck(r);
      }
      else if (h.kind === "pack" || h.kind === "startPack") {
        // the pack's cards are already in the collection: the screen only shows them
        for (const n of h.cards) if (!before.get(n)) fail(`${tag}: pack card ${n} not in the collection`);
        R.ackPack(r);
      } else if (h.kind === "relic") {
        if (!r.relics.includes(h.id)) fail(`${tag}: relic ${h.id} shown but not owned`);
        inc(tally.bossOpt, `${h.tier}:${h.id}`);
        R.ackRelic(r);
      }
      else if (h.kind === "pickCollection") {
        const can = R.pickable(r, h);
        if (h.spare) for (const n of can) if ((before.get(n) ?? 0) <= (R.deckOf(r).get(n) ?? 0)) fail(`${tag}: ${n} for sale although the deck uses it`);
        const deck0 = total(R.deckOf(r)), gold0 = r.gold;
        const names = can.length && (h.mandatory || rand() < 0.7) ? [pick(can)] : [];
        const err = R.resolvePick(r, names);
        if (err) fail(`${tag}: pick refused: ${err}`);
        if (h.spare && (total(R.deckOf(r)) !== deck0 || r.gold !== gold0 + names.length * h.goldEach)) fail(`${tag}: selling a spare card changed the deck or paid wrong`);
        if (h.purpose === "duplicate" && names.length && (R.collectionOf(r).get(names[0]) ?? 0) !== (before.get(names[0]) ?? 0) + 2) fail(`${tag}: duplicate didn't add 2`);
      } else if (h.kind === "shop") {
        if (h.full) shopCheck(tag, r, h);
        for (const c of [...h.cards]) if (rand() < 0.4) R.buy(r, { card: c.name });
        for (const x of h.relics) if (rand() < 0.3) R.buy(r, { relic: x.id });
        if (h.full) {
          const did = (k: string, why: string | null) => { if (!why) inc(shopStat.did, k); };
          if (rand() < 0.3) {
              const was = h.relics.map((x: any) => x.id), why = R.buy(r, { reroll: true }), now = h.relics.map((x: any) => x.id);
              did("reroll", why);
              if (!why && (now.length < R.SHOP.relics || new Set(now).size !== now.length || now.some((id: string) => r.relics.includes(id)) || now.every((id: string) => was.includes(id)))) fail(`${tag}: reroll from ${was} to ${now}`);
            }
          if (rand() < 0.5) { const l = r.life, g = r.gold, why = R.buy(r, { heal: true }); did("heal", why); if (!why && (r.life !== Math.min(r.maxLife, l + 8) || r.gold !== g - 25)) fail(`${tag}: the remedy went wrong`); }
          if (h.full.sell.left && rand() < 0.4) did("sell", R.buy(r, { sell: true }));
          else if (rand() < 0.5) did("pack", R.buy(r, { pack: rand() < 0.5 ? "normal" : "elite" }));
        }
        if (rand() < 0.3 && h.removal != null) R.buy(r, { removal: true });
        if (r.queue[0] === h) R.leaveShop(r);
      } else if (h.kind === "planeSelect") {
        // the next plane: everything owned comes along, the plane's own path starts over
        const keep = JSON.stringify([r.collection, r.deck, r.relics, r.curses, r.gold, r.life, r.maxLife]), no = r.planeNo;
        if (h.destinations.some((id: string) => r.visited.includes(id))) fail(`${tag}: offered a plane already visited`);
        if (r.life !== r.maxLife && !hurtAfterBoss) fail(`${tag}: left the plane at ${r.life}/${r.maxLife} life`);
        if (h.destinations.length !== 2 || h.destinations.join() !== R.nextPlanes(r).join() || h.destinations.some((id: string) => PLANES.find((p) => p.id === id)!.act !== r.planeNo + 2)) fail(`${tag}: after act ${r.planeNo + 1} it offers ${h.destinations}`);
        R.choosePlane(r, pick(h.destinations));
        if (JSON.stringify([r.collection, r.deck, r.relics, r.curses, r.gold, r.life, r.maxLife]) !== keep) fail(`${tag}: something was lost between planes`);
        if (!R.deckSizeOk(r) && r.queue[0]?.kind !== "deck") fail(`${tag}: a deck of ${total(R.deckOf(r))} and no deck step in act ${r.planeNo + 1}`);
        if (r.planeNo !== no + 1 || r.step !== 0 || r.trail.length || r.node.kind !== "roads") fail(`${tag}: the next plane didn't start`);
      }
      // nothing leaves the collection except a pick that sells/removes/trades it
      if (h.kind !== "pickCollection") for (const [n, k] of before) if ((R.collectionOf(r).get(n) ?? 0) < k) fail(`${tag}: ${n} left the collection after ${h.kind}`);
      continue;
    }
    if (r.fight) {
      const won = fightsDone++ !== loseAt;
      // a deck edit between fights: drop a random non-land card from the deck (stays in the collection)
      const d = R.deckOf(r);
      const spell = pick([...d.keys()].filter((n) => !isBasic(n)));
      if (spell && total(d) > R.minDeckOf(r)) { d.set(spell, d.get(spell)! - 1); R.setDeck(r, d); if ((R.collectionOf(r).get(spell) ?? 0) !== (before.get(spell) ?? 0)) fail(`${tag}: deck edit changed the collection`); }
      if (r.fight.elite) tally.elite++;
      const f = r.fight, q0 = r.queue.length, relics0 = r.relics.length, id = RW.identityOf(R.deckOf(r)), p = R.planeOf(r);
      const enemy = enemyById(f.enemyId)!;
      const fromEvent = f.fromEvent;
      const ends = new Set((r.bonds ?? []).filter((b: any) => b.left <= 1).map((b: any) => b.name));
      R.finishFight(r, won, won ? Math.max(1, Math.floor(r.life * (0.3 + rand() * 0.7))) : 0);
      if (won) { // what a bond's end brings comes after the fight's own rewards, behind its page
        const all = r.queue.slice(q0), cut = all.findIndex((x: any) => x.kind === "text" && ends.has(x.title)), own = cut < 0 ? all : all.slice(0, cut), more = all.slice(own.length).filter((x: any) => x.kind === "relic").length;
        if (ends.size && cut < 0) fail(`${tag}: ${[...ends]} didn't end`);
        bondsEnded += ends.size;
        if (enemy.tier === "boss") hurtAfterBoss = ends.size > 0 && r.life < r.maxLife; // (a broken vow or an unpaid loan costs life after the healing)
        checkFightRewards(tag, r, f.reward, enemy.tier, own, relics0 + more, id, p, fromEvent);
      }
      continue;
    }
    if (r.node.kind === "choice" && !r.node.done) { R.chooseRoute(r, rand() < 0.5); continue; }
    const can = R.mapChoices(r);
    if (can.length) {
      if (!r.step) mapCheck(tag, r);
      const row = r.map!.rows[r.step], seenBefore = (i: number) => (row[i].eventId ? tally.events.get(row[i].eventId!) ?? 0 : row[i].kind === "mystery" ? 3 : Infinity), life = r.life, gold = r.gold, had = r.relics.length;
      const i = rand() < 0.6 ? [...can].sort((a, b) => seenBefore(a) - seenBefore(b))[0] : pick(can), s = row[i];
      mapStat.choices.push(can.length); inc(tally.roads, s.kind);
      R.chooseSpot(r, row.length); // not a spot
      const far = row.findIndex((_, j) => !can.includes(j)); if (far >= 0) R.chooseSpot(r, far); // no road leads there
      if (r.node.kind !== "roads") fail(`${tag}: went where no road leads`);
      R.chooseSpot(r, i);
      if (s.found) inc(tally.found, s.found);
      const kind = s.found ?? s.kind;
      if (r.node.kind === "roads") fail(`${tag}: still at the map after ${s.kind}`);
      if (kind === "rest" && r.life !== Math.min(r.maxLife, life + R.REST)) fail(`${tag}: a rest from ${life} to ${r.life}`);
      if (kind === "treasure" && (r.gold < gold + R.TREASURE[0] * 0.7 || (r.relics.length !== had + 1 && r.queue[1]?.kind !== "pack"))) fail(`${tag}: treasure gave ${r.gold - gold} gold, ${r.relics.length - had} relics`);
      if ((kind === "elite") !== !!(r as any).fight?.elite || (kind === "fight") !== ((r as any).fight?.elite === false)) fail(`${tag}: ${kind} led to ${JSON.stringify(r.fight)}`);
      continue;
    }
    if (r.node.kind === "event" && !r.node.done) {
      // half of them swapped for the one met least, so that every event is played, whatever the maps brought
      const swap = rand() < 0.5 && R.eventOf(r)!.slots.length ? [...R.planeOf(r).events].filter((e) => e.slots.length && !e.when && !r.seen.includes(e.id)).sort((a, b) => (tally.events.get(a.id) ?? 0) - (tally.events.get(b.id) ?? 0))[0] : null;
      const brought = R.eventOf(r)!; // (what the game itself chose: that's what mustn't repeat)
      if (swap) r.node.eventId = swap.id;
      const ev = R.eventOf(r)!;
      inc(tally.events, ev.id);
      const open = R.eventChoices(r).filter((c) => !c.blocked);
      if (!open.length) { fail(`${tag}: event ${ev.id} has no open choice`); break; }
      const met0 = (x: any) => tally.choices.get(`${ev.id}.${x.id}`) ?? 0, c = rand() < 0.5 ? pick(open) : [...open].sort((a, b) => met0(a) - met0(b))[0]; // often the rarest, so that every choice is tried
      inc(tally.choices, `${ev.id}.${c.id}`);
      if (brought.slots.length) { if (lately.includes(brought.id)) fail(`${tag}: event ${brought.id} again after ${lately.length - lately.indexOf(brought.id)} events`); lately = [...lately, brought.id].slice(-8); }
      R.chooseEvent(r, c.id);
      const told = c.detail.match(/^Fight .*\((\S+) life\)/)?.[1];
      const met = (r as any).fight, has = met && R.enemyLife(enemyById(met.enemyId)!, met.lifeDelta);
      if (/LIFE/.test(c.detail) || (told && has !== Number(told))) fail(`${tag}: event ${ev.id}.${c.id} says "${c.detail}", the enemy has ${has}`);
      if (!r.node.done && r.node.eventId === ev.id) fail(`${tag}: event ${ev.id}.${c.id} didn't finish`);
      continue;
    }
    fail(`${tag}: stuck at step ${r.step} (${r.node.kind}, done ${r.node.done})`);
    break;
  }
  if (guard >= 1500) fail(`${tag}: never ended`);
  // persistence: what's saved is the run, exactly
  if (JSON.stringify(JSON.parse(localStorage.getItem("rw.run2") ?? "null")) !== JSON.stringify(r)) fail(`${tag}: saved run differs from the run`);
  if (r.result === "won") { tally.won++; if (!sawBossReward) fail(`${tag}: won without a boss reward`); if (r.stats.bosses !== PLANES_PER_RUN || r.visited.length !== PLANES_PER_RUN) fail(`${tag}: ${r.stats.bosses} bosses beaten`); }
  if (r.result === "lost") tally.lost++;
  if (r.result === "won" && loseAt >= 0 && loseAt < fightsDone) fail(`${tag}: won although a fight was lost`);
}

for (const [id, s] of sstat) console.log(`  start, ${id.padEnd(8)} own colour ${(s.own / s.runs).toFixed(1)} cards, creatures ${(s.creatures / s.runs).toFixed(1)} (${(s.cheap / s.runs).toFixed(1)} cost 3 or less) | deck: ${(s.deckCreatures / s.runs).toFixed(1)} creatures, average power ${(s.power / s.runs / 18).toFixed(2)}`);
if (seenPools.size !== runs) fail(`only ${seenPools.size} different starts in ${runs} runs`);
console.log(`\n${runs} runs: ${tally.won} won, ${tally.lost} lost; elite fights ${tally.elite}`);
console.log("spots taken:", Object.fromEntries(tally.roads), "| unknown ones were:", Object.fromEntries(tally.found));
{ const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1), d = mapStat.duels;
  console.log(`maps: ${mapStat.n}, ${mapStat.shapes.size} different; ${(mapStat.spots / mapStat.n).toFixed(1)} spots, ${(mapStat.starts / mapStat.n).toFixed(1)} starts, ${avg(mapStat.choices)} choices a step (${Math.round((100 * mapStat.choices.filter((n) => n > 1).length) / mapStat.choices.length)}% with more than one); duels with the boss ${Math.min(...d)}-${Math.max(...d)}, ${avg(d)} on average; treasure on ${Math.round((100 * mapStat.treasure) / mapStat.n)}%; elites on a way ${mapStat.elites.map((n, k) => (n ? `${k}: ${Math.round((100 * n) / mapStat.elites.reduce((a, b) => a + (b ?? 0), 0))}%` : "")).filter(Boolean).join(", ")}`, Object.fromEntries(mapStat.kinds), Object.fromEntries(mapStat.bosses));
  for (const p of PLANES) if (p.bosses.length < 2 || p.bosses.some((b: any) => !mapStat.bosses.has(b.id))) fail(`${p.id}: a boss never met, or only one`);
  if (mapStat.shapes.size < mapStat.n * 0.99) fail("maps repeat"); }
console.log(`bonds that ended: ${bondsEnded}`);
console.log("events met:", Object.fromEntries(tally.events));
console.log("choices taken:", Object.fromEntries(tally.choices));
for (const p of PLANES) {
  const never = p.events.flatMap((ev) => ev.choices.map((c) => `${ev.id}.${c.id}`)).filter((k) => !tally.choices.has(k));
  console.log(`${p.name}: event choices never taken: ${never.join(", ") || "none"}`);
  if (runs >= 300) for (const ev of p.events) if (!tally.events.has(ev.id)) fail(`${ev.id} never came up`);
}
console.log(`shop: ${shopStat.n} visits, ${(shopStat.gold / shopStat.n).toFixed(0)} gold on arrival; cards cost ${(shopStat.price / shopStat.cards).toFixed(0)} on average, ${Math.round((100 * shopStat.afford) / shopStat.cards)}% affordable, ${Math.round((100 * shopStat.off) / shopStat.cards)}% off-colour or colourless`, Object.fromEntries(shopStat.did), Object.fromEntries(shopStat.relics));
for (const [n, g] of shopStat.byPlane) console.log(`  gold on arrival at the shop, ${n}: ${(g.reduce((a, b) => a + b, 0) / g.length).toFixed(0)} on average (${Math.min(...g)}-${Math.max(...g)})`);
console.log("pending screens:", Object.fromEntries(tally.pend));
console.log("relics gained (tier:id):", Object.fromEntries(tally.bossOpt));
console.log("pack rarities:", Object.fromEntries([...rstat.rarity].sort()));
console.log(`plane theme: ${Math.round((100 * rstat.packTheme) / rstat.packCards)}% of pack cards, ${Math.round((100 * rstat.curatedTheme) / rstat.curated)}% of curated cards; ${rstat.bossOffers} boss picks`);
for (const [kind, got] of Object.entries(rstat.relics)) {
  const n = Object.values(got).reduce((a, b) => a + b, 0), odds = R.RELIC_ODDS[kind as "boss"] as Record<string, number>;
  console.log(`relics from ${kind} enemies: ${n}, ${Object.keys(odds).map((k) => `${k} ${Math.round((100 * (got[k] ?? 0)) / n)}% (odds ${Math.round(100 * odds[k])}%)`).join(", ")}`);
  if (n > 300) for (const k of Object.keys(odds)) if (Math.abs((got[k] ?? 0) / n - odds[k]) > 0.1) fail(`${kind} enemies: ${k} relics are off their odds`);
}
console.log(`fights without a relic because all were owned: ${rstat.none}`);
console.log(`reward fit: ${Math.round((100 * fit.onColour) / fit.cards)}% of offered cards in the character's colour; ${Math.round((100 * fit.offersWithOne) / fit.offers)}% of offers have at least one`);
console.log(fails ? `\n${fails} FAILURES` : "\nall checks passed");
process.exit(fails ? 1 : 0);
