// Card rewards, shop stock and trade-ups. Cards come from two pools: the plane's own cards (Plane.cardSets, its
// flavour) and the progression band (progression.ts, Magic's history so far). What gets offered depends on:
//  - power (cards.ts powerOf, never release date), in the range the fight or event asks for, plus a bonus per plane
//    cleared so rewards keep getting stronger;
//  - the active deck: its colours weigh more (other colours still show up, for splashing), and creature types the
//    deck already has (an archetype) weigh more too;
//  - the collection: cards owned 4 times aren't offered again;
//  - the very strongest cards (power 9-10: the Power Nine, Griselbrand…) are very rare.
import { allCards, cardInfo, isBasic, isPlayable, majorType, powerOf, type CardCounts } from "./cards.ts";
import { bandSets, planePowerBonus } from "./progression.ts";
import type { Plane, PackConfig, CuratedConfig, BossCards, Rarity } from "./planes/types.ts";
import type { Relic } from "./relics.ts";

export type Rnd = () => number;
export type PoolKind = "plane" | "band" | "both";

const poolCache = new Map<string, string[]>();
export function poolOf(plane: Plane, from: PoolKind): string[] {
  const key = `${plane.id}|${from}`;
  let p = poolCache.get(key);
  if (!p) {
    const sets = new Set(from === "plane" ? plane.cardSets : from === "band" ? bandSets(plane.band) : [...plane.cardSets, ...bandSets(plane.band)]);
    // no planeswalker cards (the characters are the planeswalkers, decision D7)
    p = allCards().filter((c) => sets.has(c.set) && !isBasic(c.name) && isPlayable(c.name) && !/^Basic /.test(c.type) && !/Planeswalker/.test(c.type)).map((c) => c.name);
    poolCache.set(key, p);
  }
  return p;
}

/** What the active deck leans towards: its main colours and its creature types. */
export function deckProfile(deck: CardCounts) {
  const colors: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const types = new Map<string, number>();
  let spells = 0;
  for (const [name, n] of deck) {
    const c = cardInfo(name);
    if (!c || majorType(c.type) === "Land") continue;
    spells += n;
    for (const col of c.colors) colors[col] += n;
    if (majorType(c.type) === "Creature") for (const t of (c.type.split("—")[1] ?? "").trim().split(/\s+/).filter(Boolean)) types.set(t, (types.get(t) ?? 0) + n);
  }
  const main = Object.keys(colors).filter((k) => spells && colors[k] / spells >= 0.25);
  return { colors, main, types };
}

/** A card all of whose colours are the deck's main colours. */
const onColour = (name: string, prof: ReturnType<typeof deckProfile>) => {
  const c = cardInfo(name);
  return !!c && c.colors.length > 0 && c.colors.every((x) => prof.main.includes(x));
};

function weight(name: string, prof: ReturnType<typeof deckProfile>) {
  const c = cardInfo(name)!;
  let w = 1;
  if (!c.colors.length) w *= 1.5;
  else if (onColour(name, prof)) w *= 5;
  else if (c.colors.some((x) => prof.main.includes(x))) w *= 2;
  if (majorType(c.type) === "Creature") {
    const sub = (c.type.split("—")[1] ?? "").trim().split(/\s+/);
    if (sub.some((t) => (prof.types.get(t) ?? 0) >= 2)) w *= 1.8;
  }
  if (powerOf(name) >= 9) w *= 0.05;
  return w;
}

function pickWeighted(names: string[], w: (n: string) => number, rnd: Rnd): string | null {
  const ws = names.map(w);
  let sum = ws.reduce((a, b) => a + b, 0);
  if (!sum) return null;
  let r = rnd() * sum;
  for (let i = 0; i < names.length; i++) { r -= ws[i]; if (r <= 0) return names[i]; }
  return names[names.length - 1];
}

export interface OfferOpts {
  plane: Plane;
  planeNo: number;
  collection: CardCounts;
  deck: CardCounts;
  count: number;
  power: [number, number];
  /** Share of the offer from the plane's own cards (the rest from the band). */
  planeShare: number;
  filter?: (name: string) => boolean;
  exclude?: Iterable<string>;
}

/** Distinct cards to choose from. */
export function offerCards(o: OfferOpts, rnd: Rnd): string[] {
  const bonus = planePowerBonus(o.planeNo);
  const [lo, hi] = [o.power[0] + bonus, Math.min(10, o.power[1] + bonus)];
  const prof = deckProfile(o.deck);
  const taken = new Set<string>(o.exclude ?? []);
  const ok = (n: string) => !taken.has(n) && (o.collection.get(n) ?? 0) < 4 && (!o.filter || o.filter(n));
  const inRange = (pool: string[], widen: number) => pool.filter((n) => { const p = powerOf(n); return ok(n) && p >= lo - widen && p <= hi + widen; });
  const fromPlane = Math.round(o.count * o.planeShare);
  const out: string[] = [];
  for (let i = 0; i < o.count; i++) {
    const kind: PoolKind = i < fromPlane ? "plane" : "band";
    // the last card of an offer with nothing in the deck's colours yet is in its colours (when one fits)
    const needColour = i === o.count - 1 && o.count > 1 && !o.filter && prof.main.length > 0 && !out.some((n) => onColour(n, prof));
    // widen the power range, then the pool, until something fits
    let pick: string | null = null;
    for (const [pool, widen] of [[kind, 0], [kind, 1], ["both", 1], ["both", 3]] as [PoolKind, number][]) {
      const cands = inRange(poolOf(o.plane, pool), widen);
      pick = pickWeighted(needColour ? cands.filter((n) => onColour(n, prof)) : cands, (n) => weight(n, prof), rnd);
      if (pick) break;
    }
    if (!pick && needColour) for (const widen of [1, 3]) { pick = pickWeighted(inRange(poolOf(o.plane, "both"), widen), (n) => weight(n, prof), rnd); if (pick) break; }
    if (!pick) break;
    taken.add(pick);
    out.push(pick);
  }
  return out;
}

// ---- plane-themed rewards (boosters, curated picks, boss picks, relics) ------------------------------------------
// All of them respect the player's colour identity (the colours their deck is really built on) and favour cards that
// fit the plane (its creature types and mechanics, Plane.rewards). Every pool is built from the card data, so
// nothing invalid can come out; when a pool runs dry the search widens step by step.

/**
 * The deck's colour identity: colours that make up at least a fifth of its coloured spells, or 5+ of them (so an
 * established splash counts). Rewards only hand out cards whose colours all belong to it (colourless always fits).
 */
export function identityOf(deck: CardCounts): string[] {
  const prof = deckProfile(deck);
  const coloured = Object.values(prof.colors).reduce((a, b) => a + b, 0);
  const id = Object.keys(prof.colors).filter((k) => prof.colors[k] > 0 && (prof.colors[k] / Math.max(1, coloured) >= 0.2 || prof.colors[k] >= 5));
  return id.length ? id : Object.keys(prof.colors);
}
/**
 * Does the card fit the deck's colours? Its colours, and for a colourless land also the mana symbols in its text
 * (Moorland Haunt's {W}{U} ability is no use to a red deck). A coloured spell's other symbols (a flashback cost in
 * another colour) don't count: the card itself is still castable.
 */
export function fitsIdentity(name: string, id: string[]) {
  const c = cardInfo(name);
  if (!c) return false;
  const cols = new Set(c.colors);
  if (!c.colors.length && /Land/.test(c.type)) for (const m of (c.text ?? "").matchAll(/\{([WUBRG])(?:\/[WUBRGP])?\}/g)) cols.add(m[1]);
  return [...cols].every((x) => id.includes(x));
}

/** Creature types on either face. */
export function subtypesOf(name: string): string[] {
  const c = cardInfo(name);
  if (!c) return [];
  const sub = (t: string | undefined) => (t?.split("—")[1] ?? "").trim().split(/\s+/).filter(Boolean);
  return [...sub(c.type), ...sub(c.backType)];
}
const regexCache = new Map<string, RegExp>();
const rx = (s: string) => { let r = regexCache.get(s); if (!r) regexCache.set(s, (r = new RegExp(s))); return r; };
/** Does the card fit these creature types or mechanics (rules text on either face)? */
export function fitsTheme(name: string, types: string[], mechanics: string[]): boolean {
  const c = cardInfo(name);
  if (!c) return false;
  if (subtypesOf(name).some((t) => types.includes(t))) return true;
  const text = `${c.text ?? ""}\n${c.backText ?? ""}`.toLowerCase();
  return mechanics.some((m) => rx(m).test(text));
}

interface RewardCtx { plane: Plane; planeNo: number; deck: CardCounts; collection: CardCounts }

function baseWeight(name: string, o: RewardCtx, prof: ReturnType<typeof deckProfile>) {
  const r = o.plane.rewards;
  const c = cardInfo(name)!;
  let w = fitsTheme(name, r.types, r.mechanics) ? r.themeWeight : 1;
  if (!c.colors.length) w *= 0.6; // colourless filler only when little else fits
  if (subtypesOf(name).some((t) => (prof.types.get(t) ?? 0) >= 2)) w *= 1.8; // the deck's tribe
  if ((o.collection.get(name) ?? 0) > 0) w *= 0.5; // already owned: something new is better
  if (powerOf(name) >= 9) w *= 0.1;
  return w;
}

/** A booster from the plane's cards: every slot a rarity by weight, all in the player's colours, no repeats. */
export function openPack(o: RewardCtx & { cfg: PackConfig }, rnd: Rnd): string[] {
  const id = identityOf(o.deck), prof = deckProfile(o.deck);
  const out: string[] = [];
  const plane = poolOf(o.plane, "plane"), both = poolOf(o.plane, "both");
  const rarity = (n: string) => cardInfo(n)?.rarity ?? "C";
  const NEAR: Record<Rarity, Rarity[]> = { C: ["U"], U: ["C", "R"], R: ["M", "U"], M: ["R"] };
  for (const slot of o.cfg.slots) {
    for (let k = 0; k < slot.count; k++) {
      const want = pickRarity(slot.rarity, rnd);
      const ok = (n: string) => !out.includes(n) && (o.collection.get(n) ?? 0) < 4;
      const ladders: ((n: string) => boolean)[] = [
        (n) => rarity(n) === want && fitsIdentity(n, id),
        (n) => NEAR[want].includes(rarity(n) as Rarity) && fitsIdentity(n, id),
        (n) => fitsIdentity(n, id),
      ];
      let pick: string | null = null;
      for (const pool of [plane, both]) {
        for (const f of ladders) {
          // colourless cards fit every deck: at most about one per pack, so the pack is about the deck's colours
          const colourless = out.filter((x) => !cardInfo(x)?.colors.length).length;
          pick = pickWeighted(pool.filter((n) => ok(n) && f(n)), (n) => baseWeight(n, o, prof) * (0.5 + powerOf(n) / 10) * (!cardInfo(n)!.colors.length ? 0.15 ** colourless : 1), rnd);
          if (pick) break;
        }
        if (pick) break;
      }
      // last resort: any card of the plane of that rarity (never an empty slot)
      pick ??= pickWeighted(plane.filter((n) => !out.includes(n) && rarity(n) === want), () => 1, rnd);
      if (pick) out.push(pick);
    }
  }
  // rarest last (the reveal saves the best for the end)
  const order: Record<string, number> = { C: 0, U: 1, R: 2, M: 3 };
  return out.sort((a, b) => order[rarity(a)] - order[rarity(b)]);
}

function pickRarity(w: Partial<Record<Rarity, number>>, rnd: Rnd): Rarity {
  const entries = Object.entries(w) as [Rarity, number][];
  let r = rnd() * entries.reduce((a, [, x]) => a + x, 0);
  for (const [k, x] of entries) { r -= x; if (r <= 0) return k; }
  return entries[entries.length - 1][0];
}

/** Pick `count` different cards, steering away from near-identical options (same type and cost, same tribe). */
function pickDiverse(cands: string[], w: (n: string) => number, count: number, rnd: Rnd, taken: string[] = []): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const chosen = [...taken, ...out];
    const pick = pickWeighted(cands.filter((n) => !chosen.includes(n)), (n) => {
      const c = cardInfo(n)!, t = majorType(c.type);
      let x = w(n);
      for (const m of out) {
        const d = cardInfo(m)!;
        if (majorType(d.type) === t && d.cmc === c.cmc) x *= 0.2;
        else if (majorType(d.type) === t) x *= 0.6;
        if (subtypesOf(n).some((s) => subtypesOf(m).includes(s))) x *= 0.7;
      }
      return x;
    }, rnd);
    if (!pick) break;
    out.push(pick);
  }
  return out;
}

/** A curated pick: three strong or interesting cards of the plane in the player's colours. */
export function curatedOffer(o: RewardCtx & { cfg: CuratedConfig; exclude?: string[] }, rnd: Rnd): string[] {
  const r = o.plane.rewards, id = identityOf(o.deck), prof = deckProfile(o.deck);
  const bonus = planePowerBonus(o.planeNo);
  const highlights = new Set(r.highlights.filter((n) => cardInfo(n) && isPlayable(n)));
  const rarity = (n: string) => (cardInfo(n)?.rarity ?? "C") as Rarity;
  const owned = (n: string) => (o.collection.get(n) ?? 0) >= 4;
  const ex = new Set(o.exclude ?? []);
  const w = (n: string) => baseWeight(n, o, prof) * (highlights.has(n) ? o.cfg.highlightWeight : 1) * (0.4 + powerOf(n) / 8);
  const pools = [poolOf(o.plane, "plane"), poolOf(o.plane, "both")];
  // widen: power range, then rarities, then the band's cards; the colour identity is kept to the end
  for (const [pool, widen, anyRarity] of [[0, 0, false], [0, 1, false], [0, 2, true], [1, 2, true], [1, 4, true]] as [number, number, boolean][]) {
    const [lo, hi] = [o.cfg.power[0] + bonus - widen, Math.min(10, o.cfg.power[1] + bonus + widen)];
    const cands = pools[pool].filter((n) => !ex.has(n) && !owned(n) && fitsIdentity(n, id) && (anyRarity || o.cfg.rarities.includes(rarity(n))) && powerOf(n) >= lo && powerOf(n) <= hi);
    if (cands.length >= o.cfg.count) return pickDiverse(cands, w, o.cfg.count, rnd);
  }
  return pickDiverse(pools[1].filter((n) => !ex.has(n) && fitsIdentity(n, id)), w, o.cfg.count, rnd);
}

/** The boss's card pick: its own cards in the player's colours first, then fitting rares and mythics of the plane. */
export function bossOffer(o: RewardCtx & { boss: BossCards; count?: number }, rnd: Rnd): string[] {
  const id = identityOf(o.deck), prof = deckProfile(o.deck);
  const count = o.count ?? 3;
  const own = new Set(o.boss.cards.filter((n) => cardInfo(n) && isPlayable(n) && !/Planeswalker/.test(cardInfo(n)!.type)));
  const rare = (n: string) => ["R", "M"].includes(cardInfo(n)?.rarity ?? "");
  const notFull = (n: string) => (o.collection.get(n) ?? 0) < 4;
  const plane = poolOf(o.plane, "plane");
  const cands = [...new Set([...own, ...plane.filter(rare)])].filter((n) => notFull(n) && fitsIdentity(n, id) && (own.has(n) || powerOf(n) >= 6));
  const w = (n: string) => (own.has(n) ? 6 : fitsTheme(n, o.boss.types, o.boss.mechanics) ? 2.5 : 1) * baseWeight(n, o, prof) * (0.4 + powerOf(n) / 8);
  const out = pickDiverse(cands, w, count, rnd);
  // too few in these colours: fill with the plane's best of the colours
  if (out.length < count) out.push(...pickDiverse(plane.filter((n) => notFull(n) && fitsIdentity(n, id) && powerOf(n) >= 5), w, count - out.length, rnd, out));
  return out;
}

/** A relic from a pool that the run doesn't have yet, one the deck can use if there is any (null if it has them all). */
export function pickRelic(pool: Relic[], owned: string[], rnd: Rnd, deck?: Map<string, number>): Relic | null {
  const all = pool.filter((r) => !owned.includes(r.id)), fit = deck ? all.filter((r) => relicFits(r, deck)) : all, left = fit.length ? fit : all;
  return left.length ? left[Math.floor(rnd() * left.length)] : null;
}

/** Shop price in gold. */
export function priceOf(name: string): number {
  const c = cardInfo(name);
  const rarity = c?.rarity === "M" ? 20 : c?.rarity === "R" ? 10 : 0;
  return Math.round((8 + powerOf(name) * 7 + rarity) / 5) * 5;
}
export const relicPrice = (rarity: string) => ({ L: 180, R: 120, U: 90, X: 50 }[rarity] ?? 70);
/** Whether this deck can use the relic (Relic.needs). */
export function relicFits(x: Relic, deck: Map<string, number>): boolean {
  if (!x.needs) return true;
  const re = new RegExp(x.needs);
  let n = 0;
  for (const [name, k] of deck) {
    const c = cardInfo(name);
    if (c && !isBasic(name) && re.test([c.type, c.text, c.colors.map((q) => "#" + q).join(" "), c.colors.length > 1 ? "#multi" : "", !c.colors.length && !/Land/.test(c.type) ? "#colorless" : "", Number(c.power) >= 4 ? "#power4" : "", c.power != null && c.cmc >= 5 ? "#big" : ""].join("\n").toLowerCase())) n += k;
  }
  return n >= 3;
}

/** Trade-up: a stronger card of the same colour (and the same kind when there is one). */
export function upgradeOf(name: string, plane: Plane, rnd: Rnd): string | null {
  const c = cardInfo(name);
  if (!c) return null;
  const p = powerOf(name), kind = majorType(c.type);
  const sameColors = (n: string) => { const x = cardInfo(n)!; return x.colors.length === c.colors.length && x.colors.every((col) => c.colors.includes(col)); };
  const pool = poolOf(plane, "both").filter((n) => n !== name && sameColors(n) && powerOf(n) >= Math.min(9, p + 2) && powerOf(n) <= p + 4);
  const same = pool.filter((n) => majorType(cardInfo(n)!.type) === kind);
  const from = same.length ? same : pool;
  return from.length ? from[Math.floor(rnd() * from.length)] : null;
}
