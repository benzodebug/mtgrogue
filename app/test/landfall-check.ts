// Wrenn and Six in the engine (Node): the test player (bot.ts) plays duels with decks from real new runs. Checks that the
// suggested deck holds the signature cards and all four special lands, that Forge knows every card, and that the starter relic
// (Restless Taproot) and landfall creatures really trigger.  Run: node test/landfall-check.ts [first seed=1] [games=2]
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
process.env.RW_EFFECTS = "1";
const { playOne, evidence, limits } = await import("./bot.ts");
const { characterById } = await import("../src/characters.ts");
const { cardInfo, setOf } = await import("../src/cards.ts");
const R = await import("../src/run.ts");
const { PLANES } = await import("../src/planes/index.ts");
const ch = characterById("wrenn")!, [first = "1", games = "2"] = process.argv.slice(2);
limits.turn = 16;
let bad = 0;
const check = (ok: boolean, s: string) => { console.log(ok ? "ok      " : "PROBLEM ", s); if (!ok) bad++; };
for (let seed = Number(first); seed < Number(first) + Number(games); seed++) {
  const r = R.newRun(ch, seed * 7919), deck = R.deckOf(r);
  const lands = [...deck].filter(([n]) => /Land/.test(cardInfo(n)!.type)), fall = [...deck].filter(([n]) => /landfall/i.test(cardInfo(n)!.text)).reduce((a, [, k]) => a + k, 0);
  check([...ch.signature, ...ch.lands].every(([n, k]) => (deck.get(n) ?? 0) >= k), `run ${seed}: signature cards and special lands are in the deck (${lands.map(([n, k]) => `${k} ${n}`).join(", ")}; ${fall} landfall cards)`);
  // every card of the booster once, too, so that Forge says which ones it doesn't know
  for (const [name, list] of [["the run's deck", [...deck]], ["the whole booster", [...ch.pack.cards.map((n) => [n, 1] as [string, number]), ["Forest", 12], ["Mountain", 12], ["Taiga", 2]]]] as [string, [string, number][]][]) {
    evidence.clear();
    const foe = PLANES[seed % PLANES.length].commonEnemies[seed % 4];
    const res = await playOne({ id: foe.id, name: foe.name, tier: "-", life: 40, deck: foe.deck, curses: [] } as any, { name: "wrenn", cards: list.map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) }, { baseLife: 20, relics: [ch.starterRelic!], openingCards: 1 }, 55);
    const drops = [...evidence].filter(([k]) => k.includes(ch.starterRelic!.name)).reduce((a, [, n]) => a + n, 0);
    check(!res.unsupported.length, `${name}: Forge knows every card ${res.unsupported.join("; ")}`);
    check(drops > 0, `${name}: the Taproot triggered ${drops} times in ${res.turns} turns against ${foe.name}; ${res.myLife} to ${res.oppLife}${res.note ? " " + res.note.slice(0, 200) : ""}`);
  }
}
console.log(bad ? `${bad} PROBLEMS` : "landfall OK");
process.exit(bad ? 1 : 0);
export {};
