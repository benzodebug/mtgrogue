// The run: one character crossing the multiverse, plane by plane. Pure state and rules, no DOM (main.ts draws it,
// test/run-check.ts drives it in Node).
//  - The COLLECTION (every card owned this run) and the ACTIVE DECK (what's played) are separate. Taking a card out
//    of the deck never touches the collection; the collection only changes through rewards, events and shops, and it
//    carries across planes. Both are thrown away when the run ends.
//  - Alone, a plane is a map (planemap.ts): each row is a step, the player chooses the spot. With a friend it is a list of steps
//    (Plane.steps). Each step becomes a node when reached (which enemy, which event).
//  - Anything waiting for the player (a reward to pick, a shop, choosing cards from the collection, the result of
//    an event) goes into `queue`; the run moves to the next step when the queue is empty, no fight is pending and
//    the node is done.
//  - Life carries over between duels; above maxLife it drops back after a duel; only beating a boss heals (to maxLife).
import { CHARACTERS, startingCards, type Character } from "./characters.ts";
import type { Decklist } from "./decks.ts";
import type { Loadout } from "./relics.ts";
import { relicById } from "./relics.ts";
import { allCards, cantAdd, cardInfo, neverBlocks, fillDeck, isBasic, isLandCard, isPlayable, majorType, powerOf, setOf, suggestDeck, total, MAX_COPIES, BASICS, type CardCounts } from "./cards.ts";
import { startingPacks, type PackWrap } from "./startpacks.ts";
import { offerCards, poolOf, priceOf, relicPrice, upgradeOf, openPack, curatedOffer, bossOffer, pickRelic, relicFits, identityOf, fitsIdentity } from "./rewards.ts";
import { ABUNDANCE, ABUNDANCE_LATE, type Relic } from "./relics.ts";
import { PLANES, START_PLANE, PLANES_PER_RUN, offeredPlanes, planeById, enemyById, enemiesOf } from "./planes/index.ts";
import type { Plane, Enemy, Tier, RewardConfig, StepKind, EventCtx, GameEvent } from "./planes/types.ts";
import { levelRules } from "./challenge.ts";
import { BALANCE } from "./balance.ts";
import { makeMap, type PlaneMap } from "./planemap.ts";

export const BASE_LIFE = 20;
export const START_GOLD = 30;
/** Deck rules (configurable here; the deckbuilder and the fight check use them). */
/** What makes the player stronger than a plain duel would (tuned with test/winrate.ts). */
export const PLAYER = { openingCards: 1 };
/** Every enemy starts with a land from its deck in play. */
export const HEAD_START = { openingLand: true };
/** What an enemy has on its side of the table, besides the plane's modifier. */
export const enemyRelics = (e: Enemy, co = false): Relic[] => [...(e.signature ? [e.signature] : []), ...(e.tier === "common" ? [] : [!co && BALANCE[e.id]?.late ? ABUNDANCE_LATE : ABUNDANCE]), ...(e.curses ?? [])];
const planeOfEnemy = (e: Enemy) => PLANES.find((p) => enemiesOf(p).some((x) => x.id === e.id));
export const DECK_RULES = { minDeck: 30, maxCopies: 4 };
/** The smallest deck allowed in each act (user, 2026-12-30). */
export const DECK_SIZES = [DECK_RULES.minDeck, 45, 60];
export const minDeckOf = (r: { planeNo: number }, later = 0) => DECK_SIZES[Math.min(r.planeNo + later, DECK_SIZES.length - 1)];
/**
 * The shop step's stock and prices (gold). Cards: `cards` in all: `themed` hand-picked ones of the character
 * (ownpacks.ts), the rest from the plane, `onColour` in all in the deck's colours, at `factor` of the usual price (rewards.ts priceOf), one of them half price. A reroll costs twice as much each time.
 */
export const SHOP = {
  cards: 6, themed: 2, onColour: 4, power: [4, 8] as [number, number], factor: 0.7, relics: 2,
  packs: { normal: 30, elite: 70 }, heal: { life: 8, price: 25 }, sell: { count: 3, each: 8 }, reroll: 10,
};
/**
 * The relic after a won duel, by the kind of enemy: how likely each rarity is (user, 2026-12-30: more relics, fewer strong ones; legendary
 * relics stay strong, so they are rare). Every ordinary duel gives one; a duel started by an event gives what the event promised.
 */
export const RELIC_ODDS: Record<"common" | "elite" | "boss", Partial<Record<RelicTier, number>>> = {
  common: { C: 0.65, U: 0.35 },
  elite: { U: 0.65, R: 0.35 },
  boss: { U: 0.4, R: 0.35, L: 0.25 },
};
type RelicTier = "C" | "U" | "R" | "L";
const KEY = "rw.run2";
/** Events met lately, over several runs (newest last): the next run prefers others. */
const RECENT_KEY = "rw.recentEvents", RECENT = 8;
function recentEvents(): string[] { try { const a = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); return Array.isArray(a) ? a : []; } catch { return []; } }

/** Life a rest gives, and the gold in a treasure. */
export const REST = 6, TREASURE: [number, number] = [20, 35];
export interface RunNode {
  kind: StepKind;
  done: boolean;
  enemyId?: string;
  eventId?: string;
  /** "choice": the normal and the elite option. */
  options?: { enemyId: string; elite: boolean; second?: string }[];
  /** With a friend: the enemy's partner. */
  second?: string;
}

export interface FightPlan {
  enemyId: string;
  elite: boolean;
  /** Easier version (the plane's first fight, an event's hunt): life change and strongest cards cut. */
  lifeDelta: number;
  cutCards: number;
  reward: RewardConfig;
  /** Started by an event (not a step of the plane). */
  fromEvent: boolean;
  /** With a friend: the enemy's partner. */
  second?: { enemyId: string; lifeDelta: number; cutCards: number };
}

/**
 * With a friend (cooprun.ts): each of the two has a run of their own; the steps, the fights and the life are shared. The team's
 * life is `base` (when the current step began) plus what each of them gained or lost since (dl, dm), so nobody waits for the other.
 */
export interface RunCo {
  id: string;
  seat: 0 | 1;
  /** How many shared turns this run has taken part in. */
  seq: number;
  base: number; baseMax: number; dl: number; dm: number;
  /** The life last written into the run: a difference is something this player just did. */
  shown: number; shownMax: number;
  /** What this player chose where both must agree: "fight", "normal", "elite", or a plane. */
  vote: string | null;
  /** The fight this player's event asks for. */
  wants: FightPlan | null;
}

export type Pending =
  | { kind: "text"; title: string; text: string }
  | { kind: "reward"; title: string; gold: number; offer: string[]; pick: number; from: string; style?: "curated" | "boss" | "event"; tier?: "normal" | "elite" | "boss" }
  /** A booster: its cards joined the collection when it was made; the screen opens and reveals it. */
  | { kind: "pack"; title: string; packName: string; tier: "normal" | "elite"; cards: string[]; gold: number; /** From an event, not a won fight. */ found?: boolean }
  /** One of the boosters a run starts with (its cards are in the collection already, like the others). */
  | { kind: "startPack"; wrap: PackWrap; cards: string[]; no: number; of: number }
  /** After the starting boosters: look at the suggested deck, or build your own. */
  | { kind: "deck" }
  /** A relic gained (already in r.relics): the screen reveals it. */
  | { kind: "relic"; id: string; tier: "common" | "elite" | "boss" | "event"; from: string }
  | { kind: "pickCollection"; purpose: "remove" | "sell" | "duplicate" | "upgrade"; count: number; title: string; goldEach: number; price?: number; only?: "creature"; mandatory?: boolean; /** Only copies the deck doesn't use. */ spare?: boolean }
  | { kind: "shop"; title: string; cards: ShopCard[]; relics: { id: string; price: number; sold: boolean }[]; removal: number | null; /** The plane's own shop (step "shop"); an event's merchant has none of this. */ full?: ShopFull }
  | { kind: "planeSelect"; destinations: string[] };
export interface ShopCard { name: string; price: number; sold: boolean; /** The price before the discount. */ was?: number }
export interface ShopFull {
  packs: { tier: "normal" | "elite"; price: number; sold: boolean }[];
  heal: { life: number; price: number; sold: boolean };
  /** Cards the keeper still buys, and for how much. */
  sell: { left: number; each: number };
  reroll: number;
  /** What just happened, in the keeper's panel. */
  note: string;
}
const PENDING_KINDS = new Set(["text", "reward", "pack", "startPack", "deck", "relic", "pickCollection", "shop", "planeSelect"]);

export interface Run {
  v: 2;
  charId: string;
  rng: number;
  /** What `rng` began with (not in runs saved before 2027-01-02): which planes the run is offered. */
  seed?: number;
  life: number;
  maxLife: number;
  gold: number;
  collection: [string, number][];
  deck: [string, number][];
  relics: string[];
  curses: string[];
  planeId: string;
  /** Planes cleared before this one (0 on the first plane). */
  planeNo: number;
  visited: string[];
  step: number;
  /** The plane's map (solo): `step` counts its rows, then the boss's reward and the next plane. None with a friend, or in a run saved before there were maps. */
  map?: PlaneMap;
  node: RunNode;
  /** Enemies and events already met this run (no repeats). */
  seen: string[];
  queue: Pending[];
  fight: FightPlan | null;
  result: null | "won" | "lost";
  /** What happened, in order: the story of the run. */
  story: string[];
  /** What each step of the current plane was (enemy beaten, event met), for the plane's path. */
  trail: string[];
  stats: { fights: number; elites: number; bosses: number; cards: number; gold: number };
  co?: RunCo;
  /** Challenge level (challenge.ts); none is 0. */
  level?: number;
  /** The day of a daily run (chronicle.ts daily): "2027-01-02". */
  daily?: string;
  /** The run is in the chronicle, and this is what it opened: a challenge level, feats (chronicle.ts). */
  news?: { level: number | null; feats: string[] };
}

// ---- persistence ----------------------------------------------------------------------------------------------------
let current: Run | null = load();
function load(): Run | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!(r && r.v === 2 && planeById(r.planeId))) return null;
    // a run saved by an older build: drop screens that don't exist any more (the old boss-reward choice)
    r.queue = (r.queue ?? []).filter((p: { kind: string }) => PENDING_KINDS.has(p.kind));
    // a merchant saved when shops had one relic
    for (const p of r.queue) if (p.kind === "shop" && !p.relics) { p.relics = p.relic ? [p.relic] : []; delete p.relic; }
    // saved before the plane had a shop: its later steps moved on by one
    const steps = planeById(r.planeId)!.steps, road = r.node.paths?.find((x: { eventId?: string }) => x.eventId);
    if (road && !r.node.eventId && !r.node.enemyId) r.node.eventId = road.eventId; // (from a test build with three roads at an event)
    if (!r.map && steps[r.step] !== r.node.kind && steps.includes(r.node.kind)) { r.step = steps.lastIndexOf(r.node.kind); r.trail.splice(steps.indexOf("shop"), 0, ""); }
    // a run that ended because no other plane was built yet goes on now that there is one
    if (r.result === "won" && r.node.kind === "next") {
      const next = nextPlanes(r);
      if (next.length) { r.result = null; r.queue = [{ kind: "planeSelect", destinations: next }]; }
    }
    return r;
  } catch { return null; }
}
/** The planes this run can go to in the next act: two of them, drawn once (none after the last act). With a friend both are offered the same.
 *  A run saved before there were acts may have been to one of them already. */
export function nextPlanes(r: Run) { return r.planeNo + 1 < PLANES_PER_RUN ? offeredPlanes(r.planeNo + 2, r.co?.id ?? String(r.seed ?? r.charId), r.visited).map((p) => p.id) : []; }
/** While a run with a friend is open, it is the current one and this keeps it (the player's own run stays where it is). */
let keeper: (() => void) | null = null;
export function useRun(r: Run | null, keep: () => void) { current = r; keeper = keep; }
export function useOwnRun() { keeper = null; current = load(); }
export function save() { if (keeper) return keeper(); if (current) localStorage.setItem(KEY, JSON.stringify(current)); else localStorage.removeItem(KEY); }
export const run = () => current;
export function endRun() { current = null; save(); }
/** For tests: use this run as the current one. */
export function setRun(r: Run | null) { current = r; save(); }

// ---- small helpers -----------------------------------------------------------------------------------------------
/** The run's seeded random numbers (mulberry32), so a saved run continues the same way. */
export function rndOf(r: Run) {
  return () => {
    let t = (r.rng = (r.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = <T,>(xs: T[], rnd: () => number): T | undefined => xs[Math.floor(rnd() * xs.length)];
export const counts = (entries: [string, number][]): CardCounts => new Map(entries.filter(([, n]) => n > 0));
export const planeOf = (r: Run): Plane => planeById(r.planeId)!;
export const collectionOf = (r: Run) => counts(r.collection);
export const deckOf = (r: Run) => counts(r.deck);
/** Playtesting: life back to full between duels. */
export function healRun(r: Run) {
  if (r.result || r.life >= r.maxLife) return false;
  r.life = r.maxLife; save();
  return true;
}
export function setDeck(r: Run, deck: CardCounts) { if (r.co?.vote === "fight") r.co.vote = null; r.deck = [...deck].filter(([, n]) => n > 0); save(); }
function setCollection(r: Run, c: CardCounts) {
  r.collection = [...c].filter(([, n]) => n > 0);
  // the deck never holds more copies than the collection (basics are free)
  const d = deckOf(r);
  for (const [n, k] of d) if (!isBasic(n)) d.set(n, Math.min(k, c.get(n) ?? 0));
  setDeck(r, d);
}
function addCards(r: Run, names: string[]) {
  const c = collectionOf(r);
  for (const n of names) if (!isBasic(n)) c.set(n, (c.get(n) ?? 0) + 1);
  setCollection(r, c);
  r.stats.cards += names.length;
}
function removeCard(r: Run, name: string) {
  const c = collectionOf(r);
  if (c.get(name)) c.set(name, c.get(name)! - 1);
  setCollection(r, c);
}
const tell = (r: Run, s: string) => { r.story.push(s); };
/** What the reward generators need to know about the run. */
const rewardCtx = (r: Run) => ({ plane: planeOf(r), planeNo: r.planeNo, deck: deckOf(r), collection: collectionOf(r) });
/** Gain a relic: into the run, with its run effects (more maximum life). */
export function gainRelic(r: Run, id: string, verb = "Gained") {
  const rl = relicById(id);
  if (!rl || r.relics.includes(id)) return null;
  r.relics.push(id);
  if (rl.maxLife) { r.maxLife += rl.maxLife; r.life += rl.maxLife; }
  tell(r, `${verb} the relic ${rl.name}.`);
  return rl;
}
/** A card reward, with fewer cards for a run whose relics say so. */
const trimOffer = (r: Run, offer: string[]) => offer.slice(0, Math.max(1, offer.length - r.relics.reduce((n, id) => n + (relicById(id)?.fewerCards ?? 0), 0)));
/** The common and uncommon relics (and the shop's few others) to be had here: this plane's; when fewer than five are left that the deck can use
 *  (Ravnica and New Phyrexia have only a handful so far), also those of the planes the run has been to. */
function usualRelics(r: Run): Relic[] {
  const p = planeOf(r), deck = deckOf(r), here = [...new Set([...p.relicPool, ...p.shop.relics])];
  if (here.filter((x) => !r.relics.includes(x.id) && relicFits(x, deck)).length >= 5) return here;
  return [...new Set([...here, ...r.visited.flatMap((id) => planeById(id)?.relicPool ?? [])])];
}
/** The relic for beating an enemy: a rarity by RELIC_ODDS, then one of this plane the deck can use. When that rarity has none left it is a
 *  weaker one, then a stronger one, but never one this kind of enemy doesn't give. Null when the run owns them all. */
function winRelic(r: Run, tier: keyof typeof RELIC_ODDS, rnd: () => number, bossId = ""): string | null {
  const p = planeOf(r), deck = deckOf(r), odds = RELIC_ODDS[tier], usual = usualRelics(r);
  const pools: Record<RelicTier, Relic[]> = { C: usual.filter((x) => x.rarity === "C"), U: usual.filter((x) => x.rarity === "U"), R: p.rewards.eliteRelics, L: p.rewards.bossRelics[bossId] ?? [] };
  const given = (["C", "U", "R", "L"] as const).filter((x) => odds[x]);
  let roll = rnd(), at = given.length - 1;
  for (let i = 0; i < given.length; i++) { roll -= odds[given[i]]!; if (roll < 0) { at = i; break; } }
  const order = [...given.slice(0, at + 1).reverse(), ...given.slice(at + 1)];
  for (const useful of [true, false]) for (const x of order) {
    const rl = pickRelic(useful ? pools[x].filter((y) => relicFits(y, deck)) : pools[x], r.relics, rnd);
    if (rl) { gainRelic(r, rl.id, "Claimed"); return rl.id; }
  }
  return null;
}
export const fightEnemy = (r: Run) => (r.fight ? enemyById(r.fight.enemyId) : null);

// ---- starting a run ------------------------------------------------------------------------------------------------
/** The deck the game suggests from everything owned right now. */
export const suggestedDeck = (r: Run, ch: Character): CardCounts => suggestDeck(collectionOf(r), minDeckOf(r), ch.color, ch.signature, ch.pack.cards);
/** This deck with the best cards you own added, up to the act's size. */
export const filledDeck = (r: Run, ch: Character, deck = deckOf(r)): CardCounts => fillDeck(collectionOf(r), deck, minDeckOf(r), ch.color, ch.pack.cards);
/** Starting boosters still to open. */
export const openingPacks = (r: Run) => r.queue.some((p) => p.kind === "startPack");

export function newRun(ch: Character, seed = (Math.random() * 2 ** 32) >>> 0, start = START_PLANE, level = 0, daily?: string): Run {
  current = null; // (cards are saved with the finished run, not while it is made)
  current = makeRun(ch, seed, start, undefined, undefined, level, daily);
  save();
  return current;
}
/** The run itself; with a friend: the shared part, and the first step if the host has drawn it already. */
export function makeRun(ch: Character, seed: number, start: string, co?: RunCo, node?: RunNode, level = 0, daily?: string): Run {
  const life = levelRules(level).life ?? BASE_LIFE;
  const r: Run = {
    v: 2, charId: ch.id, rng: seed, seed, life, maxLife: life, gold: START_GOLD,
    collection: startingCards(ch).map(([n, k]) => [n, k]), deck: [],
    relics: ch.starterRelic ? [ch.starterRelic.id] : [], curses: [],
    planeId: start, planeNo: 0, visited: [start], step: 0, node: { kind: "fight", done: false },
    seen: [], queue: [], fight: null, result: null, story: [], trail: [], stats: { fights: 0, elites: 0, bosses: 0, cards: 0, gold: 0 },
    ...(co ? { co, life: co.base, maxLife: co.baseMax } : {}), ...(level ? { level } : {}), ...(daily ? { daily } : {}),
  };
  tell(r, `${ch.name} set out for ${planeOf(r).name}.`);
  // the starting boosters, and a deck to begin with
  const packs = startingPacks(ch, planeOf(r), rndOf(r));
  const c = collectionOf(r);
  for (const p of packs) for (const n of p.cards) c.set(n, (c.get(n) ?? 0) + 1);
  setCollection(r, c);
  setDeck(r, suggestedDeck(r, ch));
  packs.forEach((p, i) => r.queue.push({ kind: "startPack", wrap: p.wrap, cards: p.cards, no: i + 1, of: packs.length }));
  r.queue.push({ kind: "deck" });
  tell(r, `Opened ${packs.map((p) => p.wrap.name).join(", ")}.`);
  if (!co) r.map = drawMap(r);
  enterStep(r, node);
  return r;
}

// ---- steps ---------------------------------------------------------------------------------------------------------
/** How much easier this enemy is right now: its own numbers (balance.ts), else its plane's (Plane.ease). With a friend always the plane's:
 *  co-op isn't balanced before the user says so. */
export function easeOf(r: Run, e: Enemy) {
  const first = r.step === 0 && e.tier === "common", own = r.co ? undefined : BALANCE[e.id], x = levelRules(r.level), ease = planeOf(r).ease[first ? "first" : e.tier];
  const { life = ease.lifeDelta, cut = ease.cutCards } = (first && own?.first) || own || {};
  return { lifeDelta: life + x.enemyLife + (e.tier === "common" ? 0 : x.rivalLife), cutCards: e.tier === "common" ? Math.round(cut * x.commonCuts) : cut };
}
/** Every enemy has this many times the life written in its plane's file (user, 2026-12-29). */
const ENEMY_LIFE = 2;
export const enemyLife = (e: Enemy, lifeDelta: number) => ENEMY_LIFE * Math.max(5, e.life + lifeDelta);
/** With a friend: the enemy at the other one's side. */
export const secondOf = (r: Run, id: string) => { const e = enemyById(id)!, { lifeDelta, cutCards } = easeOf(r, e); return { enemyId: id, lifeDelta, cutCards }; };
/** Who that is (user, 2026-12-31): two ordinary enemies, two elites, or the boss and an elite. */
export function drawSecond(r: Run, first: string, rnd: () => number) {
  const p = planeOf(r), free = (enemyById(first)!.tier === "common" ? p.commonEnemies : p.eliteEnemies).filter((e) => e.id !== first);
  return pickOne(freshEnemies(r, free), rnd)!.id;
}
export function fightPlan(r: Run, e: Enemy, opts: Partial<FightPlan> = {}): FightPlan {
  return { enemyId: e.id, elite: e.tier === "elite", ...easeOf(r, e), reward: e.reward, fromEvent: false, ...opts };
}
function freshEnemies(r: Run, list: Enemy[]) {
  const fresh = list.filter((e) => !r.seen.includes(e.id));
  return fresh.length ? fresh : list;
}
function eventSlot(r: Run) { return planeOf(r).steps.slice(0, r.step).filter((s) => s === "event").length + 1 as 1 | 2; }

/** What the step just reached holds: which enemy, which event. (With a friend the host draws it for both.) */
export function drawNode(r: Run): RunNode {
  const p = planeOf(r), rnd = rndOf(r), kind = stepsOf(r)[r.step], node: RunNode = { kind, done: false };
  if (r.map) { if (kind === "boss") { node.enemyId = r.map.rows[r.step][0].enemyId; r.map.at[r.step] = 0; } return node; }
  if (kind === "fight") node.enemyId = pickOne(freshEnemies(r, p.commonEnemies), rnd)!.id;
  else if (kind === "boss") node.enemyId = pickOne(p.bosses, rnd)!.id;
  else if (kind === "event") {
    const slot = eventSlot(r);
    const pool = p.events.filter((ev) => ev.slots.includes(slot) && !r.seen.includes(ev.id));
    const lately = r.daily ? [] : recentEvents(), fresh = pool.filter((ev) => !lately.includes(ev.id));
    const from = fresh.length ? fresh : pool.length ? pool : p.events.filter((x) => x.slots.includes(slot)), ev = pickOne(from, rnd)!;
    remember(ev.id); node.eventId = ev.id;
  } else if (kind === "choice") {
    const normal = pickOne(freshEnemies(r, p.commonEnemies), rnd)!;
    const elite = pickOne(freshEnemies(r, p.eliteEnemies), rnd)!;
    node.options = [{ enemyId: normal.id, elite: false }, { enemyId: elite.id, elite: true }];
    if (r.co) for (const o of node.options) o.second = drawSecond(r, o.enemyId, rnd);
  }
  if (r.co && node.enemyId) node.second = drawSecond(r, node.enemyId, rnd);
  return node;
}

function remember(eventId: string) { localStorage.setItem(RECENT_KEY, JSON.stringify([...recentEvents().filter((id) => id !== eventId), eventId].slice(-RECENT))); }
/** The map of the plane just reached (solo). */
function drawMap(r: Run): PlaneMap {
  const p = planeOf(r), rnd = rndOf(r), lately = r.daily ? [] : recentEvents();
  const mix = (slot: 1 | 2) => p.events.filter((e) => e.slots.includes(slot) && !r.seen.includes(e.id) && !lately.includes(e.id)).map((e) => ({ id: e.id, k: rnd() })).sort((a, b) => a.k - b.k).map((e) => e.id);
  return makeMap(rnd, { commons: p.commonEnemies.map((e) => e.id), elites: p.eliteEnemies.map((e) => e.id), boss: pickOne(p.bosses, rnd)!.id, events: [mix(1), mix(2)] });
}
/** The spots that can be chosen now (places in the map's row `r.step`); none while something else is waiting. */
export function mapChoices(r: Run): number[] {
  const row = r.map?.rows[r.step];
  if (!row || r.node.kind !== "roads" || r.result || r.queue.length || r.fight) return [];
  const from = r.step ? r.map!.rows[r.step - 1][r.map!.at[r.step - 1]] : null;
  return from ? from.to : row.map((_, i) => i);
}
/** Goes to one of them. */
export function chooseSpot(r: Run, i: number) {
  if (!mapChoices(r).includes(i)) return;
  const m = r.map!, s = m.rows[r.step][i], rnd = rndOf(r), p = planeOf(r);
  m.at[r.step] = i;
  if (s.kind === "mystery") {
    const roll = rnd(), there = new Set(m.rows.flat().map((x) => x.eventId)), lately = r.daily ? [] : recentEvents();
    const ev = pickOne(p.events.filter((e) => e.slots.length && !there.has(e.id) && !r.seen.includes(e.id) && !lately.includes(e.id)), rnd);
    s.found = roll < 0.55 && ev ? "event" : roll < 0.75 ? "fight" : roll < 0.9 ? "treasure" : "shop";
    if (s.found === "event") s.eventId = ev!.id;
    if (s.found === "fight") s.enemyId = pickOne(freshEnemies(r, p.commonEnemies), rnd)!.id;
  }
  const kind = s.found ?? s.kind;
  if (kind === "fight" || kind === "elite") {
    tell(r, `${kind === "elite" ? "Challenged" : "Met"} ${enemyById(s.enemyId!)!.name}.`);
    enterStep(r, { kind: "fight", done: false, enemyId: s.enemyId });
  } else if (kind === "event") { remember(s.eventId!); enterStep(r, { kind: "event", done: false, eventId: s.eventId }); }
  else if (kind === "shop") enterStep(r, { kind: "shop", done: false });
  else {
    r.node = { kind: "event", done: true };
    if (kind === "rest") {
      const was = r.life;
      r.life = Math.min(r.maxLife, r.life + REST);
      r.trail[r.step] = "A night's rest";
      tell(r, `Rested: ${r.life - was} life.`);
      r.queue.push({ kind: "text", title: "A night's rest", text: `Nothing happens, for once. You wake with ${r.life} life.` });
    } else if (kind === "train") {
      r.trail[r.step] = "An old master";
      r.queue.push({ kind: "pickCollection", purpose: "upgrade", count: 1, title: "Which card do you bring to the old master?", goldEach: 0 });
    } else { // treasure
      const gold = Math.round(levelRules(r.level).gold * (TREASURE[0] + rnd() * (TREASURE[1] - TREASURE[0])));
      r.gold += gold; r.stats.gold += gold; r.trail[r.step] = "Treasure";
      tell(r, `Found a treasure: ${gold} gold.`);
      r.queue.push({ kind: "text", title: "A chest nobody guards", text: `Or not any more. There are ${gold} gold in it, and something wrapped in cloth.` });
      const relic = winRelic(r, "common", rnd);
      if (relic) r.queue.push({ kind: "relic", id: relic, tier: "event", from: "" });
      else r.queue.push(foundPack(r, "normal", "Something wrapped in cloth", rnd));
    }
  }
  save();
}

/** Set up the node for the step just reached. */
export function enterStep(r: Run, node = drawNode(r)) {
  const p = planeOf(r), rnd = rndOf(r);
  const kind = node.kind;
  r.node = node;
  if (kind === "fight" || kind === "boss") {
    const e = enemyById(node.enemyId!)!;
    r.seen.push(e.id);
    r.fight = fightPlan(r, e);
    if (node.second) { r.seen.push(node.second); r.fight.second = secondOf(r, node.second); }
  } else if (kind === "event") {
    if (node.eventId) r.seen.push(node.eventId);
  } else if (kind === "shop") {
    r.queue.push(planeShop(r, rnd));
    r.trail[r.step] = p.shop.title;
    r.node.done = true;
  } else if (kind === "bossReward") {
    // the boss's card pick (one of three) and a relic (always one, seldom a legendary one)
    const boss = enemyById(r.seen.filter((id) => enemyById(id)?.tier === "boss").pop() ?? "");
    const ctx = rewardCtx(r);
    const pool = boss && p.rewards.boss[boss.id];
    const offer = trimOffer(r, pool ? bossOffer({ ...ctx, boss: pool }, rnd) : curatedOffer({ ...ctx, cfg: p.rewards.curated.elite }, rnd));
    r.queue.push({ kind: "reward", title: boss ? `The spoils of ${boss.name}` : "The boss's spoils", gold: 0, offer, pick: 1, from: boss?.id ?? "", style: "boss", tier: "boss" });
    const relic = winRelic(r, "boss", rnd, boss?.id);
    if (relic) r.queue.push({ kind: "relic", id: relic, tier: "boss", from: boss?.id ?? "" });
    r.node.done = true;
  } else if (kind === "next") {
    const next = nextPlanes(r);
    if (next.length) r.queue.push({ kind: "planeSelect", destinations: next });
    else {
      r.result = "won";
      tell(r, `${planeOf(r).name} is conquered, and with it the run.`);
    }
    r.node.done = true;
  }
}

// ---- the plane's shop ----------------------------------------------------------------------------------------------
/** The shelf of cards: most in the deck's colours, one at half price. */
function shopCards(r: Run, rnd: () => number, exclude: string[] = []): ShopCard[] {
  const deck = deckOf(r), id = identityOf(deck);
  const opts = { plane: planeOf(r), planeNo: r.planeNo, collection: collectionOf(r), deck, power: SHOP.power, planeShare: 1 };
  const left = (CHARACTERS.find((c) => c.id === r.charId)?.pack.cards ?? []).filter((n) => !exclude.includes(n) && (opts.collection.get(n) ?? 0) < 4 && powerOf(n) >= SHOP.power[0]);
  const themed: string[] = [];
  for (const pool of [left.filter((n) => fitsIdentity(n, id)), left.filter((n) => !fitsIdentity(n, id))]) // those that fit the deck as it is now come first
    while (themed.length < SHOP.themed && pool.length) themed.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  const own = [...themed, ...offerCards({ ...opts, count: SHOP.onColour - themed.length, exclude: [...exclude, ...themed], filter: (n) => !!cardInfo(n)?.colors.length && fitsIdentity(n, id) }, rnd)];
  const rest = offerCards({ ...opts, count: SHOP.cards - own.length, exclude: [...exclude, ...own] }, rnd);
  const cards: ShopCard[] = [...own, ...rest].map((name) => ({ name, price: Math.max(5, Math.round((priceOf(name) * SHOP.factor) / 5) * 5), sold: false }));
  const deal = pickOne(cards, rnd);
  if (deal) { deal.was = deal.price; deal.price = Math.ceil(deal.price / 2); }
  return cards;
}
/** The shelf of relics: two that fit the deck and a cursed one, cheaply. `shown`: those seen before a reroll only come back when there are no others. */
function shopRelics(r: Run, rnd: () => number, shown: string[] = []) {
  const p = planeOf(r), relics: Relic[] = [], deck = deckOf(r);
  const pick = (pool: Relic[]) => {
    const have = [...r.relics, ...relics.map((y) => y.id)], x = pickRelic(pool, [...have, ...shown], rnd, deck) ?? pickRelic(pool, have, rnd, deck);
    if (x) relics.push(x);
    return !!x;
  };
  const useful = usualRelics(r).filter((x) => relicFits(x, deck));
  while (relics.length < SHOP.relics && pick(useful));
  pick(p.cursedRelics ?? []);
  return relics.map((x) => ({ id: x.id, price: relicPrice(x.rarity), sold: false }));
}
function planeShop(r: Run, rnd: () => number): Pending {
  const p = planeOf(r);
  return {
    kind: "shop", title: p.shop.title, cards: shopCards(r, rnd), removal: null,
    relics: shopRelics(r, rnd),
    full: {
      packs: (["normal", "elite"] as const).map((tier) => ({ tier, price: SHOP.packs[tier], sold: false })),
      heal: { ...SHOP.heal, sold: false }, sell: { left: SHOP.sell.count, each: SHOP.sell.each }, reroll: SHOP.reroll, note: "",
    },
  };
}
/** A booster of the plane: its cards join the collection now, its screen shows them. */
function foundPack(r: Run, tier: "normal" | "elite", title: string, rnd: () => number): Pending {
  const cfg = planeOf(r).rewards.packs[tier], cards = openPack({ ...rewardCtx(r), cfg }, rnd);
  addCards(r, cards);
  tell(r, `Opened a pack (${cfg.name}): ${cards.join(", ")}.`);
  return { kind: "pack", title, packName: cfg.name, tier, cards, gold: 0, found: true };
}

/** After every action: move on while nothing is waiting. */
export function settle(r: Run) {
  if (r.co) return save(); // both have to be done here first (cooprun.ts)
  while (!r.result && !r.queue.length && !r.fight && r.node.done && r.step < stepsOf(r).length - 1) {
    r.step++;
    enterStep(r);
  }
  save();
}

// ---- the normal / elite choice -----------------------------------------------------------------------------------
export function chooseRoute(r: Run, elite: boolean) {
  const opt = r.node.options?.find((o) => o.elite === elite);
  const e = opt && enemyById(opt.enemyId);
  if (!e || r.fight) return;
  if (r.co) { r.co.vote = elite ? "elite" : "normal"; return save(); }
  r.node.enemyId = e.id;
  r.seen.push(e.id);
  r.fight = fightPlan(r, e);
  tell(r, elite ? `Chose the elite path: ${e.name}.` : `Chose the safer path: ${e.name}.`);
  save();
}

// ---- duels ---------------------------------------------------------------------------------------------------------
/** Everything a duel needs: both loadouts, both decks. */
export function duelSetup(r: Run, ch: Character) {
  const f = r.fight!, e = enemyById(f.enemyId)!, p = planeOf(r);
  const mine = [...r.relics, ...r.curses].map(relicById).filter((x): x is NonNullable<typeof x> => !!x);
  const me: Loadout = { baseLife: r.life, relics: [...mine, ...(p.modifier.everySeat ? [p.modifier] : [])], openingCards: PLAYER.openingCards };
  const ai: Loadout = { baseLife: enemyLife(e, f.lifeDelta), relics: [p.modifier, ...enemyRelics(e)], press: neverBlocks(e.deck), ...HEAD_START };
  return { me, ai, myDeck: toDecklist(`${ch.name}'s deck`, deckOf(r)), theirDeck: easedDeck(e, f.cutCards), enemy: e };
}

/** An eased deck has at most this many lands of 30: more, and the enemy draws nothing else. */
const EASED_LANDS = 13;
/**
 * Plain little creatures of the enemy's plane and colours, those of the deck's own kind (Zombies for Gisa) first: what an eased deck
 * plays instead of its best cards. Always the same ones for the same enemy.
 */
function fillersFor(e: Enemy): string[] {
  const sets = planeOfEnemy(e)?.cardSets ?? [], mine = new Set(e.colors), deck = e.deck.cards.map((c) => cardInfo(c.name));
  const kinds = (type: string) => (type.split("—")[1] ?? "").trim().split(/\s+/).filter(Boolean);
  const tribe = new Map<string, number>();
  e.deck.cards.forEach((c, i) => { for (const k of kinds(deck[i]?.type ?? "")) tribe.set(k, (tribe.get(k) ?? 0) + c.count); });
  const infects = deck.filter((c) => /\binfect\b/i.test(c?.text ?? "")).length > 2;
  const fits = allCards().filter((c) => {
    const text = c.text.replace(/\([^)]*\)/g, "").trim();
    return sets.includes(c.set) && isPlayable(c.name) && !c.back && majorType(c.type) === "Creature" && c.colors.length > 0 && c.colors.every((x) => mine.has(x))
      && c.cmc >= 1 && c.cmc <= 4 && Number(c.power) >= 1 && powerOf(c.name) <= 3 && text.length < 60
      && !/defender|can't (block|attack|be blocked)|intimidate|\{T\}|sacrifice|infect|bloodthirst|graft|add \{/i.test(infects ? text.replace(/infect/gi, "") : text)
      && [...text.matchAll(/\{([WUBRG])\}/g)].every(([, x]) => mine.has(x));
  });
  const score = (c: (typeof fits)[number]) => Math.max(0, ...kinds(c.type).map((k) => tribe.get(k) ?? 0)) - c.text.length / 20 - (c.cmc > 3 ? 50 : 0); // (four mana only when there is nothing smaller)
  return fits.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name)).map((c) => c.name);
}
/** An enemy's deck with its strongest cards, and lands beyond EASED_LANDS, swapped for plain little creatures. The card it's named after stays. */
export function easedDeck(e: Enemy, cut: number): Decklist {
  if (!cut) return e.deck;
  const copies = e.deck.cards.flatMap((c) => (majorType(cardInfo(c.name)?.type ?? "") === "Land" || c.name === e.portrait.name ? [] : Array<string>(c.count).fill(c.name)));
  const gone = copies.sort((a, b) => powerOf(b) - powerOf(a) || (cardInfo(b)?.cmc ?? 0) - (cardInfo(a)?.cmc ?? 0)).slice(0, cut);
  const m = new Map(e.deck.cards.map((c) => [c.name, c.count]));
  for (const g of gone) m.set(g, m.get(g)! - 1);
  let free = gone.length;
  const lands = [...m].reduce((n, [name, k]) => n + (isLandCard(name) ? k : 0), 0), most = Math.round((EASED_LANDS * (total(m) + free)) / 30);
  for (let i = lands; i > most; i--) {
    const big = [...m].filter(([n]) => isBasic(n)).sort((a, b) => b[1] - a[1])[0];
    if (!big || big[1] < 2) break;
    m.set(big[0], big[1] - 1); free++;
  }
  const fillers = fillersFor(e);
  while (free) { // the three best, one of each in turn
    const next = fillers.filter((n) => (m.get(n) ?? 0) < MAX_COPIES).slice(0, 3);
    if (!next.length) break;
    for (const n of next) if (free) { m.set(n, (m.get(n) ?? 0) + 1); free--; }
  }
  const basic = BASICS.find((b) => b.color === e.colors[0])!.name; // not enough of them on this plane
  if (free) m.set(basic, (m.get(basic) ?? 0) + free);
  return { name: e.deck.name, cards: [...m].filter(([, n]) => n > 0).map(([name, count]) => ({ name, count, setCode: setOf(name) })) };
}

export function toDecklist(name: string, deck: CardCounts): Decklist {
  return { name, cards: [...deck].filter(([, n]) => n > 0).map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) };
}

/** A duel ended: the result goes into the run (once). `marks`: the counters on each relic when it ended (Relic.pays, Relic.breaks). */
export type RelicMarks = Record<string, Record<string, number>>;
export function finishFight(r: Run, won: boolean, lifeLeft: number, marks: RelicMarks = {}) {
  const f = r.fight;
  if (!f) return;
  const e = enemyById(f.enemyId)!, p = planeOf(r), rnd = rndOf(r);
  const names = [e.name, ...(f.second ? [enemyById(f.second.enemyId)!.name] : [])].join(" and ");
  r.fight = null;
  if (!won) {
    r.result = "lost";
    r.life = Math.max(0, lifeLeft);
    tell(r, `Fell to ${names} on ${p.name}.`);
    save();
    return;
  }
  r.stats.fights++;
  if (e.tier === "elite") r.stats.elites++;
  if (e.tier === "boss") r.stats.bosses++;
  const left = Math.min(r.maxLife, Math.max(1, lifeLeft)), heals = levelRules(r.level).bossHeals;
  r.life = e.tier === "boss" ? left + Math.ceil((r.maxLife - left) * heals) : left;
  const mine = r.relics.map(relicById).filter((x): x is Relic => !!x);
  const earned = mine.reduce((n, x) => n + Math.min(x.pays ?? 0, marks[x.id]?.GOLD ?? 0), 0);
  const gold = earned + Math.round(levelRules(r.level).gold * (f.reward.gold[0] + rnd() * (f.reward.gold[1] - f.reward.gold[0])) * mine.reduce((n, x) => n * (x.goldFactor ?? 1), 1));
  r.gold += gold;
  r.stats.gold += gold;
  tell(r, `Beat ${names}${e.tier === "boss" ? (heals < 1 ? ` and healed to ${r.life} life` : " and healed to full") : ` with ${Math.max(0, lifeLeft)} life left`}.`);
  if (earned) tell(r, `Relics earned ${earned} gold.`);
  for (const x of mine) if (x.breaks && marks[x.id]?.CHARGE) {
    r.relics = r.relics.filter((id) => id !== x.id);
    tell(r, `${x.name} broke.`);
    r.queue.push({ kind: "text", title: `${x.name} is broken`, text: "It saved your life, and that was all it had in it. The relic is gone for the rest of the run." });
  }
  // the rewards: a booster (straight into the collection), a curated pick, and a relic
  const tier = f.reward.relic === "elite" ? "elite" : "normal";
  let packCards: string[] = [];
  if (f.reward.pack) {
    const cfg = p.rewards.packs[f.reward.pack];
    packCards = openPack({ ...rewardCtx(r), cfg }, rnd);
    addCards(r, packCards);
    tell(r, `Opened a pack (${cfg.name}): ${packCards.join(", ")}.`);
    r.queue.push({ kind: "pack", title: `Spoils of ${e.name}`, packName: cfg.name, tier: f.reward.pack, cards: packCards, gold });
  }
  if (f.reward.curated) {
    const cfg = p.rewards.curated[f.reward.curated];
    const offer = trimOffer(r, curatedOffer({ ...rewardCtx(r), cfg, exclude: packCards }, rnd));
    r.queue.push({ kind: "reward", title: cfg.title, gold: f.reward.pack ? 0 : gold, offer, pick: 1, from: e.id, style: "curated", tier });
  }
  if (!f.reward.pack && !f.reward.curated) r.queue.push({ kind: "text", title: `${e.name} is beaten`, text: `You found ${gold} gold.` });
  if (e.tier !== "boss" && !f.fromEvent) {
    const relic = winRelic(r, tier === "elite" ? "elite" : "common", rnd);
    if (relic) r.queue.push({ kind: "relic", id: relic, tier: tier === "elite" ? "elite" : "common", from: e.id });
  }
  if (!f.fromEvent) { r.node.done = true; r.trail[r.step] = e.name; }
  save();
}

// ---- resolving what's waiting ----------------------------------------------------------------------------------------
const head = (r: Run) => r.queue[0];
function done(r: Run) { r.queue.shift(); settle(r); }

export function ackText(r: Run) { if (head(r)?.kind === "text") done(r); }

/**
 * Putting a card you own (or are about to: `gained`) straight into the deck: what makes room for it. null: it can't go in, or it
 * isn't in the deck's colours. `out` null: there is room, nothing has to leave.
 */
export function deckSwap(r: Run, name: string, gained = 0): { out: string | null; /** Than the card that would leave. */ weaker?: boolean } | null {
  const pool = collectionOf(r), deck = deckOf(r);
  if (gained) pool.set(name, (pool.get(name) ?? 0) + gained);
  if (isBasic(name) || !cardInfo(name) || cantAdd(pool, deck, name) || !fitsIdentity(name, identityOf(deck))) return null;
  if (total(deck) < minDeckOf(r)) return { out: null };
  const all = [...deck].filter(([n, k]) => k > 0 && n !== name);
  // a land for a basic land; a spell for the weakest one that isn't a signature card; of equals one of its own kind, the dearest first
  if (isLandCard(name)) { const b = all.filter(([n]) => isBasic(n)).sort((x, y) => y[1] - x[1])[0]; return b ? { out: b[0] } : null; }
  const ch = CHARACTERS.find((c) => c.id === r.charId), own = new Set((ch?.signature ?? []).map(([n]) => n));
  const worth = (n: string) => powerOf(n) + (ch?.pack.cards.includes(n) ? 2 : 0); // hand-picked for this character (as in suggestDeck)
  const creature = (n: string) => majorType(cardInfo(n)!.type) === "Creature";
  const worst = all.map(([n]) => n).filter((n) => !isLandCard(n) && !own.has(n))
    .sort((a, b) => worth(a) - worth(b) || Number(creature(b) === creature(name)) - Number(creature(a) === creature(name)) || cardInfo(b)!.cmc - cardInfo(a)!.cmc || a.localeCompare(b))[0];
  return worst ? { out: worst, weaker: worth(name) < worth(worst) } : null;
}
export function putInDeck(r: Run, name: string): string | null {
  const s = deckSwap(r, name);
  if (!s) return null;
  const d = deckOf(r);
  if (s.out) d.set(s.out, d.get(s.out)! - 1);
  d.set(name, (d.get(name) ?? 0) + 1);
  setDeck(r, d);
  return s.out ? `${name} is in your deck. ${s.out} went back to your collection.` : `${name} is in your deck.`;
}

/** Take cards from a reward; an empty list skips them. */
export function takeReward(r: Run, names: string[]) {
  const h = head(r);
  if (h?.kind !== "reward") return;
  const chosen = names.filter((n) => h.offer.includes(n)).slice(0, h.pick);
  if (chosen.length) { addCards(r, chosen); tell(r, `Took ${chosen.join(", ")}.`); }
  done(r);
}
/** The booster and relic screens only show what was already gained. */
export function ackPack(r: Run) { if (head(r)?.kind === "pack" || head(r)?.kind === "startPack") done(r); }
export function ackDeck(r: Run) { if (head(r)?.kind === "deck") done(r); }
export function ackRelic(r: Run) { if (head(r)?.kind === "relic") done(r); }

export function resolvePick(r: Run, names: string[]): string | null {
  const h = head(r);
  if (h?.kind !== "pickCollection") return null;
  const can = new Set(pickable(r, h));
  const chosen = names.filter((n) => can.has(n)).slice(0, h.count);
  if (h.mandatory && chosen.length < Math.min(h.count, pickable(r, h).length)) return "Choose a card first.";
  const p = planeOf(r), rnd = rndOf(r);
  r.queue.shift();
  const lines: string[] = [];
  for (const n of chosen) {
    if (h.purpose === "remove") { removeCard(r, n); lines.push(`${n} left your collection.`); }
    if (h.purpose === "sell") { removeCard(r, n); r.gold += h.goldEach; lines.push(`Sold ${n} for ${h.goldEach} gold.`); }
    if (h.purpose === "duplicate") { addCards(r, [n, n]); lines.push(`You now own two more copies of ${n}.`); }
    if (h.purpose === "upgrade") {
      const to = upgradeOf(n, p, rnd);
      if (to) { removeCard(r, n); addCards(r, [to]); lines.push(`${n} became ${to}.`); }
      else lines.push(`Nothing stronger fits ${n}; you keep it.`);
    }
  }
  const shop = head(r)?.kind === "shop" ? (head(r) as Extract<Pending, { kind: "shop" }>) : null; // chosen inside a shop
  if (h.price && chosen.length) { r.gold -= h.price; if (shop) shop.removal = null; } // once per shop
  if (shop?.full) {
    if (lines.length) { tell(r, lines.join(" ")); shop.full.sell.left -= chosen.length; shop.full.note = `Sold ${chosen.join(", ")} for ${chosen.length * h.goldEach} gold.`; }
  } else if (lines.length) { tell(r, lines.join(" ")); r.queue.unshift({ kind: "text", title: "Done", text: lines.join(" ") }); }
  settle(r);
  return null;
}
/** Cards that can be chosen for a pick from the collection. */
export function pickable(r: Run, h: Extract<Pending, { kind: "pickCollection" }>) {
  const deck = deckOf(r);
  return [...collectionOf(r)].filter(([n, k]) => !h.spare || k > (deck.get(n) ?? 0)).map(([n]) => n).filter((n) => h.only !== "creature" || majorType(cardInfo(n)?.type ?? "") === "Creature");
}

export function buy(r: Run, what: { card?: string; relic?: string; removal?: boolean; pack?: "normal" | "elite"; heal?: boolean; sell?: boolean; reroll?: boolean }) {
  const h = head(r);
  if (h?.kind !== "shop") return "No shop here.";
  const full = h.full, note = (s: string) => { if (full) full.note = s; };
  if (what.card) {
    const item = h.cards.find((c) => c.name === what.card && !c.sold);
    if (!item) return "Already sold.";
    if (r.gold < item.price) return `You need ${item.price} gold.`;
    r.gold -= item.price; item.sold = true; addCards(r, [item.name]); tell(r, `Bought ${item.name}.`);
    note(`${item.name} joined your collection.`);
  } else if (what.relic) {
    const item = h.relics.find((x) => x.id === what.relic && !x.sold);
    if (!item) return "Already sold.";
    if (r.gold < item.price) return `You need ${item.price} gold.`;
    r.gold -= item.price; item.sold = true; gainRelic(r, item.id, "Bought");
    note(`${relicById(item.id)?.name} is yours for the rest of the run.`);
  } else if (what.pack && full) {
    const item = full.packs.find((x) => x.tier === what.pack && !x.sold);
    if (!item) return "Already sold.";
    if (r.gold < item.price) return `You need ${item.price} gold.`;
    r.gold -= item.price; item.sold = true;
    const pack = foundPack(r, item.tier, h.title, rndOf(r));
    note("The pack's cards are in your collection.");
    r.queue.unshift(pack);
  } else if (what.heal && full) {
    if (full.heal.sold) return "Already sold.";
    if (r.life >= r.maxLife) return "You're at full life.";
    if (r.gold < full.heal.price) return `You need ${full.heal.price} gold.`;
    const before = r.life;
    r.gold -= full.heal.price; full.heal.sold = true; r.life = Math.min(r.maxLife, r.life + full.heal.life);
    note(`You're back up to ${r.life} life.`);
    tell(r, `Bought a remedy: ${r.life - before} life.`);
  } else if (what.sell && full) {
    if (full.sell.left < 1) return "That's all the keeper buys.";
    r.queue.unshift({ kind: "pickCollection", purpose: "sell", count: full.sell.left, title: "Sell cards your deck doesn't use", goldEach: full.sell.each, spare: true });
  } else if (what.reroll && full) {
    if (r.gold < full.reroll) return `You need ${full.reroll} gold.`;
    r.gold -= full.reroll; full.reroll *= 2;
    h.cards = shopCards(r, rndOf(r), h.cards.map((c) => c.name));
    h.relics = shopRelics(r, rndOf(r), h.relics.map((x) => x.id));
    note("Other cards and relics from under the counter.");
  } else if (what.removal && h.removal != null) {
    if (r.gold < h.removal) return `You need ${h.removal} gold.`;
    const price = h.removal;
    r.queue.unshift({ kind: "pickCollection", purpose: "remove", count: 1, title: "Choose a card to get rid of", goldEach: 0, price });
  }
  save();
  return null;
}
export function leaveShop(r: Run) { if (head(r)?.kind === "shop") done(r); }

export function choosePlane(r: Run, id: string) {
  const h = head(r);
  if (h?.kind !== "planeSelect" || !h.destinations.includes(id)) return;
  if (r.co) { r.co.vote = id; return save(); }
  arrive(r, id);
  settle(r);
}
/** On to the next plane. */
export function arrive(r: Run, id: string, node?: RunNode) {
  r.queue.shift();
  r.planeId = id; r.planeNo++; r.visited.push(id); r.step = 0; r.trail = []; delete r.map;
  tell(r, `Planeswalked to ${planeOf(r).name}.`);
  if (!deckSizeOk(r)) r.queue.push({ kind: "deck" }); // the new act asks for a bigger deck
  if (!r.co) r.map = drawMap(r);
  enterStep(r, node);
}

// ---- events --------------------------------------------------------------------------------------------------------
export const eventOf = (r: Run): GameEvent | null => (r.node.kind === "event" && r.node.eventId ? planeOf(r).events.find((e) => e.id === r.node.eventId) ?? null : null);

export function eventCtx(r: Run): EventCtx {
  const rnd = rndOf(r), p = planeOf(r);
  const deck = deckOf(r);
  const deckColors: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const [n, k] of deck) for (const c of cardInfo(n)?.colors ?? []) deckColors[c] += k;
  const later: Pending[] = [];
  const ctx: EventCtx & { later: Pending[]; stage?: string } = {
    later, rnd, life: r.life, maxLife: r.maxLife, gold: r.gold, collection: collectionOf(r), deck, relics: r.relics, curses: r.curses, deckColors,
    gainGold: (n) => { r.gold = Math.max(0, r.gold + n); if (n > 0) r.stats.gold += n; },
    loseLife: (n) => { r.life = Math.max(1, r.life - n); },
    heal: (n) => { r.life = Math.min(r.maxLife, r.life + n); },
    addCards: (names) => addCards(r, names),
    offerCards: (o) => {
      const share = o.from === "plane" ? 1 : o.from === "band" ? 0 : 0.5;
      const offer = trimOffer(r, offerCards({ plane: p, planeNo: r.planeNo, collection: collectionOf(r), deck, count: o.count, power: o.power, planeShare: share, filter: o.filter }, rnd));
      if (offer.length) later.push({ kind: "reward", title: o.title, gold: 0, offer, pick: o.pick ?? 1, from: r.node.eventId ?? "", style: "event" });
    },
    pickFromCollection: (o) => later.push({ kind: "pickCollection", purpose: o.purpose, count: o.count, title: o.title, goldEach: o.goldEach ?? 0, only: o.only, mandatory: o.mandatory }),
    openBooster: (tier, title) => {
      later.push(foundPack(r, tier, title, rnd));
    },
    nextStage: (id) => { ctx.stage = id; },
    gainMaxLife: (n) => { r.maxLife += n; r.life += n; },
    openShop: (o) => {
      const cards = offerCards({ plane: p, planeNo: r.planeNo, collection: collectionOf(r), deck, count: o.cards, power: o.power, planeShare: 0.6 }, rnd).map((name) => ({ name, price: priceOf(name), sold: false }));
      const rl = o.relic ? pickRelic(p.relicPool, r.relics, rnd, deck) ?? pickRelic(usualRelics(r), r.relics, rnd, deck) : null;
      later.push({ kind: "shop", title: o.title, cards, relics: rl ? [{ id: rl.id, price: relicPrice(rl.rarity), sold: false }] : [], removal: o.removal });
    },
    gainRelic: (id) => {
      const rl = id ? relicById(id) : pickRelic(p.relicPool, r.relics, rnd, deck) ?? pickRelic(usualRelics(r), r.relics, rnd, deck);
      if (!rl) return null;
      return gainRelic(r, rl.id)?.name ?? null;
    },
    addCurse: (id) => { r.curses.push(id); tell(r, `Cursed: ${relicById(id)?.name}.`); },
    removeCurse: () => { const id = r.curses.shift(); return id ? relicById(id)?.name ?? id : null; },
    fight: (enemyId, reward, lifeDelta = 0) => {
      const e = enemyById(enemyId);
      if (e && r.co) r.co.wants = fightPlan(r, e, { reward, lifeDelta: eventFoe(r, e, lifeDelta), fromEvent: true, elite: false });
      else if (e) { r.fight = fightPlan(r, e, { reward, lifeDelta: eventFoe(r, e, lifeDelta), fromEvent: true, elite: false }); r.seen.push(e.id); }
    },
    cardsWhere: (filter) => poolOf(p, "plane").filter(filter),
  };
  return ctx;
}

/** The life change of an enemy an event brings. Solo enemies have their own numbers (balance.ts), so an event takes only a little more off. */
const eventFoe = (r: Run, e: Enemy, lifeDelta: number) => easeOf(r, e).lifeDelta + (r.co ? lifeDelta : Math.max(-2, lifeDelta));
/** Choices the player sees for the current event, with why each one is blocked (if it is). */
export function eventChoices(r: Run) {
  const ev = eventOf(r);
  if (!ev || r.node.done) return [];
  const ctx = eventCtx(r);
  return ev.choices.filter((c) => !c.showIf || c.showIf(ctx)).map((c) => ({ id: c.id, label: c.label, detail: c.foe ? c.detail.replace("LIFE", String(enemyLife(enemyById(c.foe.id)!, eventFoe(r, enemyById(c.foe.id)!, c.foe.life)))) : c.detail, blocked: c.blocked?.(ctx) ?? null }));
}

export function chooseEvent(r: Run, choiceId: string) {
  const ev = eventOf(r);
  if (!ev || r.node.done) return;
  const ctx = eventCtx(r) as EventCtx & { later: Pending[]; stage?: string };
  const c = ev.choices.find((x) => x.id === choiceId);
  if (!c || (c.showIf && !c.showIf(ctx)) || c.blocked?.(ctx)) return;
  const text = c.run(ctx);
  tell(r, `${ev.title}: ${c.label.toLowerCase()}.`);
  if (ev.slots.length) r.trail[r.step] = ev.title; // (a later stage keeps the event's first title on the path)
  r.queue.push({ kind: "text", title: ev.title, text }, ...ctx.later);
  if (ctx.stage) r.node.eventId = ctx.stage; // the event goes on once what's waiting is done
  else r.node.done = true;
  settle(r);
}

// ---- checks for the UI -------------------------------------------------------------------------------------------
export const deckSizeOk = (r: Run) => total(deckOf(r)) >= minDeckOf(r);
/** The plane's steps: the map's rows and what follows them, or the plane's own list. */
export const stepsOf = (r: Run): StepKind[] => (r.map ? [...r.map.rows.map((row) => (row[0].kind === "boss" ? "boss" : "roads") as StepKind), "bossReward", "next"] : planeOf(r).steps);
