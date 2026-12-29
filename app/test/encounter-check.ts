// Encounter check (Node): a simple bot plays a character's starting deck (a new run's packs, a new
// start each game; RW_FIXED=1 uses the old fixed deck) + relic against an act-1 opponent (its deck,
// life and curses), several games, and reports wins, turns and the bot's life at the end (how much a fight costs).
// Also reports cards Forge doesn't support and how often a curse triggered.
// The bot is weaker than a person (it casts whatever it can, attacks when it's safe-ish, blocks when it survives), so
// read the numbers as a floor: a fight the bot wins easily is easy.
// Run: node test/encounter-check.ts <characterId|all> <opponentId,opponentId|all|tier:elite> [games=3] [maxSeconds=300]
import { playOne, evidence, tokensSeen, type Opponent, type Result } from "./bot.ts";
import { deckSize, WHITE_TEST_DECK } from "../src/decks.ts";
import { CHARACTERS } from "../src/characters.ts";
import { startingLifeOf, relicById } from "../src/relics.ts";
import { setOf } from "../src/cards.ts";
import { PLANES, enemiesOf } from "../src/planes/index.ts";
import type { Relic } from "../src/relics.ts";
import type { Decklist } from "../src/decks.ts";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { headStart, enemyLife, easedDeck, newRun, deckOf, toDecklist } = await import("../src/run.ts");
let seed = Number(process.env.RW_SEED ?? 1);
// RW_PLANE=2: the deck (and relics) of a run that just beat the first plane, elite path, built by the game's own
// deck suggestion from everything it gained on the way (test/later-deck.ts)
const { laterRun } = await import("./later-deck.ts");
let laterRelics: Relic[] = [], laterLife = 20;
const startDeck = (ch: (typeof CHARACTERS)[number]) => {
  if (process.env.RW_FIXED) return ch.deck!;
  if (Number(process.env.RW_PLANE ?? 1) < 2) return toDecklist(ch.name, deckOf(newRun(ch, seed++)));
  const r = laterRun(ch, seed++, Number(process.env.RW_PLANE) - 1);
  laterRelics = r.relics.map((id) => relicById(id)!); laterLife = r.maxLife;
  return toDecklist(ch.name, deckOf(r));
};
const [whoArg = "all", oppArg = "all", gamesArg = "3", secArg = "300"] = process.argv.slice(2);
const games = Number(gamesArg), maxSeconds = Number(secArg);
const chars = CHARACTERS.filter((c) => c.playable && (whoArg === "all" || c.id === whoArg));
// An opponent as the run would seat it: deck, life, and on its side the plane modifier + signature + curses.
// "<id>@first" plays the enemy as the plane's eased first fight (fewer life, strongest cards cut).
const opponents: Opponent[] = PLANES.flatMap((p) => enemiesOf(p).flatMap((e) => {
  const seat = [p.modifier, ...(e.signature ? [e.signature] : []), ...(e.curses ?? [])];
  const base = { id: e.id, name: e.name, tier: e.tier, life: enemyLife(e, p.ease[e.tier].lifeDelta), deck: easedDeck(e, p.ease[e.tier].cutCards), curses: seat, start: headStart(e) };
  return e.tier === "common"
    ? [base, { ...base, id: e.id + "@first", name: e.name + " (first fight)", life: enemyLife(e, p.ease.first.lifeDelta), deck: easedDeck(e, p.ease.first.cutCards) }]
    : [base];
}));
// "baseline": the white test deck at 20 life (the duel-test opponent), to compare the fights with
const BASELINE: Opponent = { id: "baseline", name: "White Test Deck", tier: "-", life: 20, deck: WHITE_TEST_DECK, curses: [] };
const opps = [...opponents, BASELINE].filter((o) => (oppArg === "all" && o !== BASELINE) || oppArg.split(",").includes(o.id) || (oppArg === "tier:" + o.tier));

// Script testing: RW_ME_RELICS=id,id gives the bot these relics (instead of the starter relic), RW_ME_DECK=<enemy id>
// gives it that enemy's deck; every trigger from a relic/curse on either side and every creature whose P/T differs
// from the printed one is logged (evidence the scripts work).
const meRelics = (process.env.RW_ME_RELICS ?? "").split(",").filter(Boolean).map((id) => { const r = relicById(id); if (!r) throw new Error("no relic " + id); return r; });
// RW_ME_CARDS="The Hive:4,Swamp:16" gives it those cards; RW_ACTIVATE=1 lets it use activated abilities
const meCards = process.env.RW_ME_CARDS?.split(",").map((s) => { const [name, n] = s.split(":"); return { name, count: Number(n ?? 1), setCode: setOf(name) }; });
const meDeck = meCards ? { name: "Test cards", cards: meCards } : process.env.RW_ME_DECK ? PLANES.flatMap(enemiesOf).find((e) => e.id === process.env.RW_ME_DECK)?.deck : null;
for (const opp of opps) console.log(`${opp.name} [${opp.tier}]: ${deckSize(opp.deck)} cards, ${opp.life} life${opp.curses.length ? ", seat " + opp.curses.map((c) => c.name).join(", ") : ""}`);
for (const ch of chars) {
  for (const opp of opps) {
    const rs: Result[] = [];
    for (let g = 0; g < games; g++) {
      const myDeck = meDeck ?? startDeck(ch);
      rs.push(await playOne(opp, myDeck, { baseLife: laterLife, relics: meRelics.length ? meRelics : laterRelics.length ? laterRelics : ch.starterRelic ? [ch.starterRelic] : [] }, maxSeconds));
    }
    const wins = rs.filter((r) => r.won).length;
    const start = startingLifeOf({ baseLife: 20, relics: ch.starterRelic ? [ch.starterRelic] : [] });
    console.log(`${ch.name} vs ${opp.name}: ${wins}/${games} wins | games: ${rs.map((r) => `${r.won ? "W" : r.won === false ? "L" : "-"} t${r.turns} ${r.myLife}/${start} atk${r.attacks}${r.note ? " " + r.note : ""}`).join(", ")}` +
      `${rs.some((r) => r.unsupported.length) ? " | UNSUPPORTED " + [...new Set(rs.flatMap((r) => r.unsupported))].join("; ") : ""}` +
      `${opp.curses?.length ? " | curse triggers " + rs.map((r) => r.curseTriggers).join("/") : ""}`);
  }
}
if (evidence.size) console.log("evidence:", Object.fromEntries([...evidence].sort((a, b) => b[1] - a[1])));
if (tokensSeen.size) console.log("tokens and their pictures:", Object.fromEntries(tokensSeen));
process.exit(0);
