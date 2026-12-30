// Card data and deck-building rules.
// - Card data: Alpha, Arabian Nights to Ice Age, and the Innistrad block, and the characters' own cards
//   (ownpacks.ts), fetched from Scryfall once by scripts/fetch-cards.mjs into data/cards.json (one printing per name, the first in Alpha-first order).
// - Rules and stats are ported from Babam/mtg-site/deckbuilder.html (addToDeck ~3571, manaValue ~2095,
//   majorType ~3888, renderStats ~4586), trimmed to the run's rules (PLAN.md D4): at most 4 copies of a card,
//   no more copies than you own, basic lands free and unlimited, lands count toward the deck minimum.
import CARDS from "./data/cards.json" with { type: "json" }; // (the attribute lets the Node tests import this too)
import UNSUPPORTED from "./data/unsupported.json" with { type: "json" };

export interface CardInfo {
  name: string;
  set: string; // the printing we use: "LEA", "ISD"…
  num: string;
  rarity: "C" | "U" | "R" | "M" | "S" | string;
  cost: string; // "{3}{G}{G}"
  cmc: number;
  type: string; // "Creature — Wurm"
  text: string;
  power: string | null;
  toughness: string | null;
  colors: string[]; // ["G"]
  /** Double-faced cards: the back face (an Innistrad werewolf once it transforms). */
  back?: string;
  backText?: string;
  backType?: string;
  backPT?: string | null;
  kw?: string[];
}

const ALL = CARDS as CardInfo[];
const BY_NAME = new Map<string, CardInfo>(ALL.map((c) => [c.name, c]));
const BY_BACK = new Map<string, CardInfo>(ALL.filter((c) => c.back).map((c) => [c.back!, c]));
export const cardInfo = (name: string) => BY_NAME.get(name) ?? null;
/** The card whose back face has this name (the table shows a transformed werewolf by its back face's name). */
export const frontOf = (name: string) => BY_BACK.get(name) ?? null;
/** The set of the printing we show and play. */
export const setOf = (name: string) => cardInfo(name)?.set ?? frontOf(name)?.set ?? "LEA";
export const allCards = () => ALL;
/** Cards Forge removes (ante cards, test/support-check.ts): never offered. */
const UNPLAYABLE = new Set<string>(UNSUPPORTED as string[]);
export const isPlayable = (name: string) => !UNPLAYABLE.has(name);

/**
 * How strong a card is, 1 (filler) to 10 (Black Lotus), for rewards and shop prices. Release date never decides it:
 * the number comes from rarity, mana efficiency, stats, evasion and what the rules text does. A guess by rules, with
 * hand-set values where the guess is far off (POWER_OVERRIDES).
 */
export function powerOf(name: string): number {
  const o = POWER_OVERRIDES[name];
  if (o != null) return o;
  const c = cardInfo(name);
  if (!c) return 3;
  const t = c.text.toLowerCase();
  const kw = (c.kw ?? []).map((k) => k.toLowerCase());
  let p = { C: 3, U: 4, R: 5, M: 6, S: 4 }[c.rarity] ?? 3;
  if (majorType(c.type) === "Creature" && c.power != null) {
    const pw = Number(c.power) || 0, tg = Number(c.toughness) || 0, mv = Math.max(1, c.cmc);
    const rate = (pw + tg) / (mv * 2 + 1); // 2/2 for 2 = 0.8, 4/4 for 4 ≈ 0.9, 1/1 for 1 ≈ 0.67
    p += Math.round((rate - 0.8) * 4);
    for (const k of ["flying", "first strike", "trample", "deathtouch", "lifelink", "vigilance", "haste", "hexproof", "undying"]) if (kw.includes(k)) p += k === "flying" || k === "undying" || k === "deathtouch" ? 1 : 0.5;
  }
  if (/destroy target (creature|nonblack creature|nonartifact)|exile target creature|deals? \d+ damage to (any target|target creature)/.test(t)) p += 1.5;
  if (/draw (two|three|a) card/.test(t)) p += 1;
  if (/destroy all creatures|each creature/.test(t)) p += 1;
  if (/counter target spell/.test(t)) p += 1;
  if (/flashback/.test(t)) p += 0.5;
  if (/create .*token/.test(t)) p += 0.5;
  if (/defender|can't block|can't attack/.test(t) && majorType(c.type) === "Creature") p -= 1;
  if (/at the beginning of your upkeep, (sacrifice|you lose)|cumulative upkeep/.test(t)) p -= 1;
  if (/banding/.test(t)) p -= 0.5;
  return Math.max(1, Math.min(10, Math.round(p)));
}
/** Where the rules-based guess is far off (the Power Nine and friends, era bombs, cards that do nothing in a duel). */
const POWER_OVERRIDES: Record<string, number> = {
  "Black Lotus": 10, "Ancestral Recall": 10, "Time Walk": 10, "Timetwister": 9, "Mox Pearl": 9, "Mox Sapphire": 9,
  "Mox Jet": 9, "Mox Ruby": 9, "Mox Emerald": 9, "Sol Ring": 9, "Library of Alexandria": 7, "Mana Drain": 8,
  "Mind Twist": 8, "Balance": 8, "Wrath of God": 7, "Armageddon": 6, "Sengir Vampire": 6, "Serra Angel": 6,
  "Shivan Dragon": 7, "Lord of the Pit": 6, "Juzám Djinn": 8, "Erhnam Djinn": 7, "Serendib Efreet": 7,
  "Griselbrand": 9, "Olivia Voldaren": 8, "Geist of Saint Traft": 7, "Huntmaster of the Fells": 8, "Avacyn, Angel of Hope": 9,
  "Bloodline Keeper": 9, "Sorin, Lord of Innistrad": 8, "Liliana of the Veil": 8, "Garruk Relentless": 8,
  "Lightning Bolt": 6, "Swords to Plowshares": 7, "Dark Ritual": 5, "Llanowar Elves": 5, "Counterspell": 6,
  "Shahrazad": 1, "Chaos Orb": 1, "Falling Star": 1, "Gauntlet of Might": 4,
};

/** Rarity names for the UI. */
export const RARITY_NAMES: Record<string, string> = { C: "Common", U: "Uncommon", R: "Rare", M: "Mythic", S: "Special" };

export const COLORS = ["W", "U", "B", "R", "G"] as const;
export const COLOR_NAMES: Record<string, string> = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colourless" };
/** The free basic lands, by the colour they make. */
export const BASICS: { name: string; color: string }[] = [
  { name: "Plains", color: "W" }, { name: "Island", color: "U" }, { name: "Swamp", color: "B" },
  { name: "Mountain", color: "R" }, { name: "Forest", color: "G" },
];
export const isBasic = (name: string) => BASICS.some((b) => b.name === name);
export const MAX_COPIES = 4;

export type MajorType = "Creature" | "Land" | "Artifact" | "Enchantment" | "Instant" | "Sorcery" | "Other";
/** The type a card is grouped under (artifact creatures count as creatures). */
export function majorType(type: string): MajorType {
  for (const t of ["Creature", "Land", "Artifact", "Enchantment", "Instant", "Sorcery"] as const) if (type.includes(t)) return t;
  return "Other";
}
export const isLandCard = (name: string) => majorType(cardInfo(name)?.type ?? "") === "Land";

/** Cards that are dead against most decks: colour hosers, "laces", snow support. Packs and suggested decks avoid them. */
export function isHoser(name: string) {
  const c = cardInfo(name);
  if (!c) return false;
  return /^circle of protection|elemental blast$/i.test(name) || /snow|becomes? (white|blue|black|red|green)\b|(all|target|each|nontoken) (white|blue|black|red|green|plains|islands?|swamps?|mountains?|forests?)\b/i.test(`${c.type}\n${c.text}`);
}

/** Name -> copies. Used for both the pool you own and the deck you play. */
export type CardCounts = Map<string, number>;
export const total = (m: CardCounts) => [...m.values()].reduce((n, c) => n + c, 0);

/** Why a copy of `name` can't go into the deck, or null if it can. */
export function cantAdd(pool: CardCounts, deck: CardCounts, name: string): string | null {
  if (isBasic(name)) return null;
  const inDeck = deck.get(name) ?? 0;
  if (inDeck >= MAX_COPIES) return `At most ${MAX_COPIES} copies of ${name}.`;
  const owned = pool.get(name) ?? 0;
  if (inDeck >= owned) return owned ? `You own only ${owned} ${owned === 1 ? "copy" : "copies"} of ${name}.` : `You don't own ${name}.`;
  return null;
}

/** Copies you own that aren't in the deck yet (basics: unlimited). */
export const copiesLeft = (pool: CardCounts, deck: CardCounts, name: string) =>
  isBasic(name) ? Infinity : Math.max(0, Math.min(pool.get(name) ?? 0, MAX_COPIES) - (deck.get(name) ?? 0));

/**
 * A playable deck out of the cards you own: 60 % spells of the character's one or two colours (and colourless ones), the best cards
 * first but with enough creatures and not too many expensive ones, plus basic lands. Signature cards always go in.
 * The character's own cards (`own`, ownpacks.ts) are hand-picked, so they go before others of about the same strength.
 * When the colours run short it borrows from the next colour with the best cards. Dual lands of the character's colours
 * take the place of basics.
 */
export function suggestDeck(pool: CardCounts, minDeck: number, color: string, signature: [string, number][] = [], own: string[] = []): CardCounts {
  const want = Math.round(minDeck * 0.6), deck: CardCounts = new Map();
  let n = 0, creatures = 0, heavy = 0;
  const put = (name: string) => {
    const c = cardInfo(name)!;
    deck.set(name, (deck.get(name) ?? 0) + 1); n++;
    if (majorType(c.type) === "Creature") creatures++;
    if (c.cmc >= 5) heavy++;
  };
  for (const [name, k] of signature) for (let i = 0; i < Math.min(k, pool.get(name) ?? 0) && n < want; i++) put(name);
  const score = (name: string) => {
    const c = cardInfo(name)!, t = majorType(c.type);
    let s = powerOf(name);
    // a spell has to do something to the board or the hand; the power guess goes by rarity and likes odd rares too much
    if (t === "Creature") s += creatures < Math.round(want * 0.65) ? 3 : 0;
    else if (!/destroy target|destroy all creatures|exile target|deals? (\d+|x|that much) damage|draws? |counter target spell|gets? [+-]|-\d+\/-\d+|create |onto the battlefield/i.test(c.text)) s -= 3;
    if (t === "Artifact") s -= 1.5;
    else if (/Aura/.test(c.type)) s -= 1;
    if (c.cmc >= 5) s -= heavy; // each expensive card makes the next one worth less
    if (isHoser(name)) s -= 5;
    if (own.includes(name)) s += 2;
    return s;
  };
  const fill = (colors: string[]) => {
    while (n < want) {
      const cands = [...pool.keys()].filter((x) => cardInfo(x) && !isLandCard(x) && copiesLeft(pool, deck, x) > 0 && cardInfo(x)!.colors.every((y) => colors.includes(y)));
      if (!cands.length) return;
      put(cands.reduce((a, b) => (score(b) > score(a) ? b : a)));
    }
  };
  fill([...color]);
  if (n < want) {
    const worth = (x: string) => [...pool].reduce((a, [name, k]) => a + (cardInfo(name)?.colors.join() === x ? k * powerOf(name) : 0), 0);
    fill([...color, [...COLORS].filter((x) => !color.includes(x)).sort((a, b) => worth(b) - worth(a))[0]]);
  }
  if (color.length > 1) for (const [name, k] of pool) {
    const makes = isLandCard(name) && !isBasic(name) ? BASICS.filter((b) => (cardInfo(name)!.type + (cardInfo(name)!.text.match(/Search your library for an? (\w+ or \w+) card/)?.[1] ?? "")).includes(b.name)) : []; // (Wooded Foothills too)
    if (makes.length > 1 && makes.every((b) => color.includes(b.color))) deck.set(name, Math.min(k, MAX_COPIES));
  }
  for (const [name, k] of suggestLands(deck, minDeck, color)) if (k) deck.set(name, k);
  return deck;
}

/**
 * This deck brought up to `minDeck` cards: everything in it stays, the best cards you own come in (about 60 % spells), and the
 * basics are dealt out again to match.
 */
export function fillDeck(pool: CardCounts, deck: CardCounts, minDeck: number, color: string, own: string[] = []): CardCounts {
  if (total(deck) >= minDeck) return new Map(deck);
  const spells = [...deck].filter(([n, k]) => k > 0 && cardInfo(n) && !isLandCard(n)), special = [...deck].filter(([n, k]) => k > 0 && isLandCard(n) && !isBasic(n));
  if (spells.reduce((a, [, k]) => a + k, 0) >= Math.round(minDeck * 0.6)) { // spells enough: only lands are missing
    const out = new Map([...spells, ...special]);
    for (const [name, k] of suggestLands(out, minDeck, color)) if (k) out.set(name, k);
    return out;
  }
  const out = suggestDeck(pool, minDeck, color, spells, own);
  for (const [name, k] of special) { // the deck's own special lands stay, in the place of basics
    const more = k - (out.get(name) ?? 0);
    if (more <= 0) continue;
    out.set(name, k);
    for (let i = 0; i < more; i++) { const b = [...out].filter(([n]) => isBasic(n)).sort((x, y) => y[1] - x[1])[0]; if (b?.[1] > 1) out.set(b[0], b[1] - 1); }
  }
  return out;
}

export interface DeckStats {
  curve: number[]; // mana value 0..6, 7+
  colors: Record<string, number>; // cards per colour (non-land), C = colourless
  pips: Record<string, number>; // coloured mana symbols in costs
  creatures: number;
  spells: number;
  lands: number;
  avgMv: number | null;
}

export function deckStats(deck: CardCounts): DeckStats {
  const s: DeckStats = { curve: Array(8).fill(0), colors: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, pips: { W: 0, U: 0, B: 0, R: 0, G: 0 }, creatures: 0, spells: 0, lands: 0, avgMv: null };
  let mv = 0;
  for (const [name, n] of deck) {
    const c = cardInfo(name);
    if (!c) continue;
    const t = majorType(c.type);
    if (t === "Land") { s.lands += n; continue; }
    s.curve[Math.min(7, Math.floor(c.cmc))] += n;
    mv += c.cmc * n;
    if (t === "Creature") s.creatures += n; else s.spells += n;
    if (!c.colors.length) s.colors.C += n;
    for (const col of c.colors) s.colors[col] += n;
    for (const [, sym] of c.cost.matchAll(/\{([WUBRG])\}/g)) s.pips[sym] += n;
  }
  const nonLand = s.creatures + s.spells;
  s.avgMv = nonLand ? mv / nonLand : null;
  return s;
}

/**
 * Basic lands for this deck (PLAN T5's land helper; new, the site has none): about 40 % of the deck (12 of 30),
 * at least enough to reach the minimum, split by the coloured mana symbols in the spells' costs.
 */
/** Creatures of a deck that can never block, so they have no reason to stay at home. */
export const neverBlocks = (deck: { cards: { name: string }[] }) => [...new Set(deck.cards.map((c) => c.name))].filter((n) => {
  const c = cardInfo(n);
  return !!c && /creature/i.test(c.type) && (c.text ?? "").split("\n").some((l) => /^[^.:]*\bcan't block\.?( \(|$)/i.test(l) && !/target|\bif\b|unless|when|as long|enchanted|other|creatures/i.test(l));
});

export function suggestLands(deck: CardCounts, minDeck: number, fallbackColor: string): Map<string, number> {
  const s = deckStats(deck);
  const nonLand = s.creatures + s.spells;
  const otherLands = [...deck].filter(([n]) => isLandCard(n) && !isBasic(n)).reduce((a, [, c]) => a + c, 0);
  const want = Math.max(Math.round((nonLand * 0.4) / 0.6), minDeck - nonLand) - otherLands;
  const pipTotal = Object.values(s.pips).reduce((a, b) => a + b, 0);
  const shares = BASICS.map((b) => ({ name: b.name, w: pipTotal ? s.pips[b.color] / pipTotal : fallbackColor.includes(b.color) ? 1 / fallbackColor.length : 0 }));
  // largest remainder, and every colour you cast gets at least one land
  const out = new Map(shares.map((x) => [x.name, Math.floor(x.w * Math.max(0, want))]));
  for (const x of shares) if (x.w > 0 && !out.get(x.name) && want > 0) out.set(x.name, 1);
  let left = Math.max(0, want) - total(out);
  const byRest = [...shares].sort((a, b) => (b.w * want) % 1 - (a.w * want) % 1 || b.w - a.w);
  for (let i = 0; left > 0 && i < byRest.length * 4; i++) { const x = byRest[i % byRest.length]; if (x.w > 0) { out.set(x.name, out.get(x.name)! + 1); left--; } }
  while (left < 0) { const big = [...out].sort((a, b) => b[1] - a[1])[0]; out.set(big[0], big[1] - 1); left++; }
  return out;
}
