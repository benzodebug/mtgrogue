// Does the AI throw creatures away? (user, 2026-12-30: "it should at least aim to trade".) The test player fights ordinary enemies of
// every plane; attackers that an untapped blocker could kill and survive are listed. RW_PRESS=0: Forge's AI without our rules, for comparison.
// The test player keeps its creatures at home, so there are blockers.
// Run in parts, side by side: node test/attack-check.ts [part=0] [parts=1] [games per part=4]
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
process.env.RW_STAY = "1";
export {};
const { playOne } = await import("./bot.ts");
const { PLANES } = await import("../src/planes/index.ts");
const { CHARACTERS } = await import("../src/characters.ts");
const [part, parts, games] = [process.argv[2] ?? 0, process.argv[3] ?? 1, process.argv[4] ?? 4].map(Number);
const foes = PLANES.flatMap((p) => [...p.commonEnemies, ...p.eliteEnemies].map((e) => ({ p, e }))), decks = CHARACTERS.filter((c) => c.deck);
let sent = 0, ready = 0, turns = 0, wasted: string[] = [];
const began = Date.now();
for (let k = 0; k < games; k++) {
  const n = (part + k * parts) * 5, { p, e } = foes[n % foes.length], hero = decks[(part + k) % decks.length];
  const res = await playOne({ id: e.id, name: e.name, tier: e.tier, life: 40, deck: e.deck, curses: [p.modifier], start: { openingLand: true, openingCreatures: [2] } } as any, hero.deck!, { baseLife: 40, relics: [], openingCards: 1 }, 45);
  sent += res.sent; ready += res.ready; turns += res.turns; wasted = [...wasted, ...res.wasted.map((w) => `${e.id} ${w}`)];
  if (res.note) console.log("note", e.id, res.note.slice(0, 200));
}
console.log(`RESULT sent ${sent} ready ${ready} wasted ${wasted.length} turns ${turns} seconds ${((Date.now() - began) / 1000).toFixed(0)}`);
for (const w of wasted.slice(0, 6)) console.log("  ", w);
process.exit(0);
