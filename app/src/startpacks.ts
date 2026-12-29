// What a run starts with: the character's signature cards plus five boosters, different every run.
//  - three boosters of the character's own (ownpacks.ts: hand-picked cards of their theme from all of Magic);
//  - one booster of a set from Magic's first years (mixed colours, at least three cards in the character's colour);
//  - the first plane's normal booster, the one a won fight gives (rewards.ts openPack).
// The packs are made when the run begins (seeded, so a saved run is the same run) and opened on the run screen.
import { startingCards, type Character } from "./characters.ts";
import type { Plane } from "./planes/types.ts";
import { allCards, cardInfo, isBasic, isHoser, isPlayable, majorType, powerOf, type CardCounts } from "./cards.ts";
import { bandSets } from "./progression.ts";
import { openPack, type Rnd } from "./rewards.ts";

export interface PackWrap { name: string; label: string; blurb: string; art: { name: string; set: string } }
export interface StartPack { wrap: PackWrap; cards: string[] }

/** How many boosters of each kind a run starts with (plus one of the plane). */
export const START = { own: 3, early: 1 };

/** The sets a starting booster can come from, with the card on the wrapper. */
export const ERA_SETS: { set: string; name: string; art: string }[] = [
  { set: "LEA", name: "Alpha", art: "Shivan Dragon" },
  { set: "ARN", name: "Arabian Nights", art: "Juzám Djinn" },
  { set: "ATQ", name: "Antiquities", art: "Mishra's Factory" },
  { set: "LEG", name: "Legends", art: "Nicol Bolas" },
  { set: "DRK", name: "The Dark", art: "Ball Lightning" },
  { set: "FEM", name: "Fallen Empires", art: "Hymn to Tourach" },
  { set: "ICE", name: "Ice Age", art: "Polar Kraken" },
];

interface Slot { rarity: string; creature?: boolean; maxCost?: number; own?: boolean }
const times = (n: number, s: Slot): Slot[] => Array.from({ length: n }, () => s);
/** 8 cards: 5 commons, 2 uncommons, 1 rare; at least 5 creatures, 3 of them cheap. */
const OWN_SLOTS: Slot[] = [...times(3, { rarity: "C", creature: true, maxCost: 3 }), { rarity: "C", creature: true }, { rarity: "C", creature: false }, { rarity: "U", creature: true }, { rarity: "U" }, { rarity: "R" }];
/** 10 cards: 7 commons, 2 uncommons, 1 rare; "own" slots are in the character's colour. */
const ERA_SLOTS: Slot[] = [...times(2, { rarity: "C", own: true }), ...times(5, { rarity: "C" }), { rarity: "U", own: true }, { rarity: "U" }, { rarity: "R" }];

const usable = (n: string) => { const c = cardInfo(n)!; return !isBasic(n) && isPlayable(n) && !/^Basic |Planeswalker/.test(c.type); };

function fill(slots: Slot[], pool: string[], color: string, weight: (n: string) => number, have: CardCounts, rnd: Rnd): string[] {
  const out: string[] = [];
  const own = (n: string) => { const c = cardInfo(n)!.colors; return c.length > 0 && c.every((x) => color.includes(x)); };
  for (const s of slots) {
    const free = pool.filter((n) => !out.includes(n) && (have.get(n) ?? 0) < 4 && (!s.own || own(n)));
    const fits = (n: string, strict: boolean) => {
      const c = cardInfo(n)!;
      if (c.rarity !== s.rarity) return false;
      if (!strict) return true;
      return (s.creature == null || (majorType(c.type) === "Creature") === s.creature) && (s.maxCost == null || c.cmc <= s.maxCost);
    };
    // small sets can run out of a slot's cards: loosen the slot rather than leave it empty
    const cands = [free.filter((n) => fits(n, true)), free.filter((n) => fits(n, false)), free].find((x) => x.length) ?? [];
    const ws = cands.map(weight);
    let r = rnd() * ws.reduce((a, b) => a + b, 0);
    const i = ws.findIndex((x) => (r -= x) <= 0);
    const pick = cands[i < 0 ? cands.length - 1 : i];
    if (pick) { out.push(pick); have.set(pick, (have.get(pick) ?? 0) + 1); }
  }
  const order: Record<string, number> = { C: 0, U: 1, R: 2, M: 3 };
  return out.sort((a, b) => (order[cardInfo(a)!.rarity] ?? 0) - (order[cardInfo(b)!.rarity] ?? 0)); // rarest last
}

/** The five boosters of a new run. */
export function startingPacks(ch: Character, plane: Plane, rnd: Rnd): StartPack[] {
  const signature: CardCounts = new Map(ch.signature), have: CardCounts = new Map(startingCards(ch));
  const era = new Set(bandSets(1));
  const pool = allCards().filter((c) => era.has(c.set) && usable(c.name));
  // stronger cards a little more often, the Power Nine very rarely, cards that only hurt one colour hardly ever
  const base = (n: string) => (0.4 + powerOf(n) / 10) * (powerOf(n) >= 9 ? 0.1 : 1) * (isHoser(n) ? 0.15 : 1);
  const packs: StartPack[] = [];
  for (let i = 0; i < START.own; i++) packs.push({
    wrap: { name: ch.pack.name, label: `${ch.name}'s own`, blurb: `8 of ${ch.name}'s best · one rare`, art: ch.portrait },
    cards: fill(OWN_SLOTS, ch.pack.cards.filter(usable), ch.color, (n) => ((have.get(n) ?? 0) > 1 ? 0.2 : have.get(n) ? 0.5 : 1), have, rnd),
  });
  const sets = [...ERA_SETS];
  for (let i = 0; i < START.early; i++) {
    const s = sets.splice(Math.floor(rnd() * sets.length), 1)[0];
    packs.push({
      wrap: { name: `${s.name} booster`, label: "From Magic's first years", blurb: "10 cards of every colour · one rare", art: { name: s.art, set: s.set } },
      cards: fill(ERA_SLOTS, pool.filter((c) => c.set === s.set).map((c) => c.name), ch.color, base, have, rnd),
    });
  }
  // user, 2026-12-28: "add a pack that you would normally get after defeating an enemy"
  const cfg = plane.rewards.packs.normal;
  packs.push({ wrap: { name: cfg.name, label: plane.name, blurb: cfg.blurb, art: cfg.art }, cards: openPack({ plane, planeNo: 0, deck: signature, collection: have, cfg }, rnd) });
  return packs;
}
