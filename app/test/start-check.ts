// What elites and bosses can have in play when the duel starts (HEAD_START, run.ts): the cheap creatures of each deck.
// Every one of them must have something for each of its places. Run: node test/start-check.ts
export {};
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { PLANES, enemiesOf } = await import("../src/planes/index.ts");
const { cardInfo } = await import("../src/cards.ts");
const { HEAD_START, easedDeck } = await import("../src/run.ts");
let bad = 0;
for (const p of PLANES) for (const e of enemiesOf(p)) {
  const places = HEAD_START[p.act][e.tier];
  if (!places.length) continue;
  const list = easedDeck(e, p.ease[e.tier].cutCards).cards.filter((c) => /creature/i.test(cardInfo(c.name)?.type ?? "")).map((c) => ({ ...c, cmc: cardInfo(c.name)!.cmc }));
  const can = places.map((n) => list.filter((c) => c.cmc <= n));
  if (can.some((c, i) => c.reduce((a, x) => a + x.count, 0) <= i)) { bad++; console.log("FAIL", e.id, "has too few cheap creatures"); }
  console.log(`${p.name} ${e.tier} ${e.name}: ${[...new Set(can.flat().map((c) => `${c.name} (${c.cmc})`))].join(", ")}`);
}
console.log(bad ? `${bad} FAILURES` : "every elite and boss has a head start");
process.exit(bad ? 1 : 0);
