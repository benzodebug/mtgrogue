// What every relic really does in the engine: for each one the test player (bot.ts) plays a duel with a deck that can use it, and
// one line says how often it triggered and what changed (life, hand, tokens, sizes, spell costs, gold on the relic).
// Read the lines; "NOTHING" at the end lists relics that showed no sign of working.
// RW_FX_CARDS="Name:4,…" picks the player's deck, RW_FX_OPP the opponent's; once-a-turn replacements count on a PROBE counter.
// Run in parts, side by side: node test/relic-effects.ts <planes: innistrad,theros,...|all> [part=0] [parts=1] [turns=16] [ids]
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
process.env.RW_EFFECTS = "1"; process.env.RW_COSTS = "1";
const { playOne, evidence, limits } = await import("./bot.ts");
const { PLANES, enemiesOf } = await import("../src/planes/index.ts");
const { cardInfo, setOf } = await import("../src/cards.ts");
export type Relic = import("../src/relics.ts").Relic;

const list = (s: string) => ({ name: "test", cards: s.split(",").map((x) => { const [name, n] = x.trim().split(":"); if (!cardInfo(name)) throw new Error("unknown card " + name); return { name, count: Number(n), setCode: setOf(name) }; }) });
const DECKS: Record<string, string> = {
  rg: "Mountain:9,Forest:9,Grizzly Bears:4,Lightning Bolt:4,Giant Growth:4,Hill Giant:4,Craw Wurm:3,Llanowar Elves:4",
  wb: "Plains:9,Swamp:8,Savannah Lions:4,Healing Salve:4,Doomed Traveler:4,Lingering Souls:4,Vampire Interloper:4,White Knight:4",
  sac: "Swamp:17,Altar's Reap:4,Gravecrawler:4,Walking Corpse:4,Diregraf Ghoul:4,Ghoulraiser:4,Reassembling Skeleton:4",
  ench: "Plains:8,Forest:9,Holy Strength:4,Nyxborn Wolf:4,Leafcrown Dryad:4,Hopeful Eidolon:4,Grizzly Bears:4",
  blue: "Island:16,Vaporkin:4,Opt:4,Think Twice:4,Omenspeaker:4,Unsummon:4,Merfolk of the Pearl Trident:4",
  art: "Plains:14,Ornithopter:4,Perilous Myr:4,Pirate's Cutlass:4,Myr Sire:4,Grizzly Bears:1,Savannah Lions:4,Accorder's Shield:4",
  gold: "Plains:8,Forest:8,Fleecemane Lion:4,Selesnya Guildmage:4,Watchwolf:4,Grizzly Bears:4,Savannah Lions:4",
};
const enemyDeck = (id: string) => PLANES.flatMap(enemiesOf).find((e) => e.id === id)!.deck;
/** Which deck shows a relic at work, by what it needs or says. */
function deckFor(r: Relic) {
  const t = `${r.needs ?? ""} ${r.text}`.toLowerCase();
  if (/pirate/.test(r.needs ?? "")) return enemyDeck(PIRATES);
  if (/dinosaur|#big/.test(r.needs ?? "")) return enemyDeck("gishath");
  const k = /merfolk|blue|instant or sorcery|second card|flash|opponent's turn, draw/.test(t) && !/single creature/.test(t) ? "blue" : /single creature/.test(t) ? "rg" : /multicolor/.test(t) ? "gold" : /artifact|equip|colorless spell/.test(t) ? "art" : /enchant/.test(t) ? "ench"
    : /sacrifice a creature|from your graveyard|leaves your graveyard|creature card/.test(t) ? "sac" : /gain life|gained|white|token|flying|vampire/.test(t) ? "wb" : /treasure/.test(t) ? "rg" : "rg";
  return list(DECKS[k]);
}
const PIRATES = PLANES.find((p) => p.id === "ixalan")!.commonEnemies.find((e) => /pirate/i.test(e.archetype + e.name + e.deck.name))!.id;

const [which = "all", part = "0", parts = "1", turns = "16", only = ""] = process.argv.slice(2);
limits.turn = Number(turns);
const all = PLANES.filter((p) => which === "all" || which.split(",").includes(p.id)).flatMap((p) => [...p.relicPool, ...(p.cursedRelics ?? []), ...p.rewards.eliteRelics, ...Object.values(p.rewards.bossRelics).flat()]);
const mine = (only ? all.filter((r) => only.split(",").includes(r.id)) : all).filter((r) => r.script || r.setup).filter((_, i) => i % Number(parts) === Number(part));
const nothing: string[] = [];
for (const r of mine) {
  evidence.clear();
  if (r.script?.some((l) => l.startsWith("R:")) && !r.breaks) r.script = r.script.map((l) => (l.startsWith("SVar:DBSpend:") ? l + " | SubAbility$ DBProbe" : l)).concat("SVar:DBProbe:DB$ PutCounter | Defined$ Self | CounterType$ PROBE | CounterNum$ 1");
  const deck = process.env.RW_FX_CARDS ? list(process.env.RW_FX_CARDS) : deckFor(r), low = /10 or less|would kill you/.test(r.text);
  const opp = { id: "x", name: "x", tier: "-", life: 60, deck: process.env.RW_FX_OPP ? list(process.env.RW_FX_OPP) : enemyDeck(/leaves your|attacks you|combat damage to you|blocked/.test(r.text) ? "kessig_pack" : "gisa"), curses: [], start: { openingLand: true } };
  const res = await playOne(opp as any, deck, { baseLife: low ? 9 : 40, relics: [r], openingCards: 1 }, 60);
  const e = [...evidence].filter(([k]) => !/^(theirs|tokens at|mine entered untapped|mine counters)/.test(k) || (/opponent|creature/.test(r.text) && /^theirs (entered|other)/.test(k) && !/entered untapped/.test(k)));
  const own = e.filter(([k]) => k.includes(r.name)), rest = e.filter(([k]) => !k.includes(r.name) && !/^cost/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const costs = /cost/.test(r.text) ? e.filter(([k]) => /^cost/.test(k)).slice(0, 7) : [];
  if (!own.length && !costs.length && !(r.setup && rest.length)) nothing.push(r.id);
  console.log(`${r.id} [t${res.turns} ${res.myLife}:${res.oppLife}${res.note ? " " + res.note.slice(0, 260) : ""}${res.unsupported.length ? " UNSUPPORTED " + res.unsupported.join(";") : ""}] ${[...own, ...rest, ...costs].map(([k, n]) => `${k.replace(r.name, "it")} x${n}`).join(" | ")}`);
}
console.log("NOTHING:", nothing.join(", ") || "none");
process.exit(0);
