// The data model of the multiverse campaign. A plane is pure data: its enemies, events, relics, card pool and
// modifier. The run engine (run.ts) only knows the step kinds below, so a new plane is a new data file plus an entry
// in planes/index.ts; nothing in the engine is plane-specific.
import type { Decklist } from "../decks.ts";
import type { Relic } from "../relics.ts";
import type { GameSpec, Prize } from "../eventgames.ts";
import type { Icon } from "../icons.ts";

export type Tier = "common" | "elite" | "boss";

/**
 * What a won fight gives, by name of the plane's reward pools (Plane.rewards): gold, a booster pack opened into the
 * collection, a curated pick (one of three), a guaranteed relic. Bosses give their card pick and relic in the
 * plane's "bossReward" step instead.
 */
export interface RewardConfig {
  gold: [number, number];
  pack?: "normal" | "elite";
  curated?: "normal" | "elite" | "rare";
  relic?: "elite";
}

export type Rarity = "C" | "U" | "R" | "M";

/** A booster: slots of cards, each slot a rarity drawn by weight (e.g. { R: .6, M: .15, U: .25 }). */
export interface PackConfig {
  name: string;
  /** The wrapper's picture (an art crop) and a short line printed on it. */
  art: { name: string; set: string };
  blurb: string;
  slots: { count: number; rarity: Partial<Record<Rarity, number>> }[];
}

/** A curated pick: stronger or more interesting cards than a booster, three different options. */
export interface CuratedConfig {
  title: string;
  count: number;
  /** Power range (cards.ts powerOf 1-10, raised by one per plane cleared). */
  power: [number, number];
  rarities: Rarity[];
  /** Hand-picked cards of the plane are this many times more likely (they're the plane's standouts). */
  highlightWeight: number;
}

/** A boss's card pick: its own cards first, then rares that fit its themes, all in the player's colours. */
export interface BossCards {
  cards: string[];
  types: string[];
  /** Rules-text patterns (regular expressions, lower case). */
  mechanics: string[];
}

/** Everything a plane's rewards draw on. Pools are all built from the card data, so a card can't be invalid. */
export interface PlaneRewards {
  /** Creature types and rules-text patterns (regular expressions, lower case) that make a card fit the plane. */
  types: string[];
  mechanics: string[];
  /** How much more likely a fitting card is (1 = no preference). */
  themeWeight: number;
  packs: { normal: PackConfig; elite: PackConfig };
  curated: { normal: CuratedConfig; elite: CuratedConfig; rare: CuratedConfig };
  /** The plane's standout cards (curated picks favour them). */
  highlights: string[];
  /** Per boss id. */
  boss: Record<string, BossCards>;
  /** The rare relics (elites and bosses give one now and then) and the legendary ones (per boss id): run.ts RELIC_ODDS. Everything else uses relicPool. */
  eliteRelics: Relic[];
  bossRelics: Record<string, Relic[]>;
}

export interface Ease { lifeDelta: number; cutCards: number }

/** A battlefield backdrop: card art (any set Scryfall knows) plus a tint and fog strength. */
export interface Environment { name: string; art: { name: string; set: string }; tint: string; fog: number }

export interface Enemy {
  id: string;
  name: string;
  /** A few words under the name. */
  title: string;
  planeId: string;
  tier: Tier;
  archetype: string;
  /** What the encounter screen says. */
  blurb: string;
  /** A card whose art is the portrait (any set Scryfall knows). */
  portrait: { name: string; set: string };
  /** Colours of the deck, "B" or "BR". */
  colors: string;
  /** 1 (very easy) … 5 (a boss). */
  difficulty: number;
  life: number;
  deck: Decklist;
  /** A seat ability: works like a relic on the enemy's side (a boss's phase, an elite's tribal engine). */
  signature?: Relic;  /** Boss curses: relic-like effects against the player. */
  curses?: Relic[];
  reward: RewardConfig;
  /** Where its duel is fought (an environment id of the plane; default the plane's first). */
  environment?: string;
}

/** The plane's shop (step "shop"): who keeps it and which relics can be on the shelf. Stock and prices: SHOP in run.ts. */
export interface PlaneShop {
  title: string;
  art: { name: string; set: string };
  greeting: string;
  /** What the keeper sells against wounds. */
  remedy: { name: string; text: string };
  relics: Relic[];
}

/** What a step is. A plane's own list of steps is for a run with a friend; alone it's a map (planemap.ts), where "roads" = choose the next spot.
 *  "choice" = normal or elite; "next" = choose the next plane. */
export type StepKind = "roads" | "fight" | "event" | "choice" | "shop" | "boss" | "bossReward" | "next";

export interface Plane {
  id: string;
  /** Where in a run it can come: 1 = where runs start, 2, 3 = the last. Every act has planes to choose from. */
  act: 1 | 2 | 3;
  name: string;
  tagline: string;
  description: string;
  themes: string[];
  /** Backdrop art for the plane screen. */
  art: { name: string; set: string };
  /** Set codes of the plane's own cards (its flavour in rewards, shops and events). */
  cardSets: string[];
  /** The progression band this plane draws general rewards from (progression.ts). */
  band: number;
  steps: StepKind[];
  commonEnemies: Enemy[];
  eliteEnemies: Enemy[];
  bosses: Enemy[];
  events: GameEvent[];
  /** Ordinary relics (events, shops). Elite and boss relics are in rewards. */
  relicPool: Relic[];
  /** Relics that help and hurt: from events that name them, and one cheap one in the shop. */
  cursedRelics?: Relic[];
  rewards: PlaneRewards;
  shop: PlaneShop;
  /** Battlefield backdrops (id -> environment); enemies name theirs. */
  environments: Record<string, Environment>;
  /** UI accents of the plane (CSS colours): the blood-red of Innistrad, say. */
  accent: string;
  /** The plane's ambience: public/sounds/ambient-<name>.mp3, a seamless loop (scripts/build-sounds.py). */
  ambient?: string;
  /** On both sides of every duel on this plane. */
  modifier: Relic;
  /** How much easier the enemies are here than their full decks: less life, and their strongest cards (never the one they're
   *  named after) swapped for lands. Tuned with test/winrate.ts. */
  ease: Record<"first" | Tier, Ease>;
}

// ---- events ------------------------------------------------------------------------------------------------------
export type EventCategory = "exploration" | "character" | "treasure" | "card" | "upgrade" | "removal" | "healing" | "shop" | "risk" | "sacrifice" | "special" | "game" | "bond";

export interface GameEvent {
  id: string;
  planeId: string;
  category: EventCategory;
  /** Which event slots of the plane it can appear in (1 = after the first fight, 2 = before the boss); none for a
   *  later stage of another event (EventCtx.nextStage). */
  slots: (1 | 2)[];
  title: string;
  art: { name: string; set: string };
  text: string;
  /** Instead of `text`, when it depends on the run (who lies in the grave, what you did to somebody last time). */
  tell?: (ctx: EventCtx) => string;
  choices: EventChoice[];
  /** It turns into this game (eventgames.ts): a run prefers games it hasn't had yet. */
  game?: GameSpec["g"];
  /** One of the events you play or that stay with you (played-events.ts): at least half of a map's events are. */
  lively?: boolean;
  /** Not with a friend: it needs things the two don't share. */
  solo?: boolean;
  /** Only when this holds. */
  when?: (w: EventWorld) => boolean;
  /** A story goes on: it comes before all others. */
  urgent?: boolean;
}
/** What is known when a plane's events are drawn. */
export interface EventWorld { facts: Record<string, number>; act: number; buried: Buried | null; grave: Grave | null }
/** A card left for the next run, and whose it was. */
export interface Buried { card: string; char: string; seed: number }
/** How the last run that failed ended. */
export interface Grave { char: string; last: string; duels: number; card: string | null }

/** Something an event left behind that goes along with the run (run.ts settleBonds): it ends after `left` won duels. */
export interface Bond {
  id: string;
  icon: Icon;
  name: string;
  /** What it is, for its tooltip; the duels left are added. */
  text: string;
  left: number;
  /** What the end brings, and the words for it. */
  then: Prize[];
  says: string;
  /** Gold that is due at the end. Without it: `fail`. */
  debt?: number;
  /** A vow: the duel may cost this much life at most. Else: `fail`. */
  vow?: number;
  fail?: Prize[];
  failSays?: string;
  /** A relic that works until then. */
  lent?: string;
  /** Every enemy has this much more life until then. */
  foe?: number;
}

export interface EventChoice {
  id: string;
  label: string;
  /** What it costs or gives, shown under the label. */
  detail: string;
  /** The enemy this choice leads to and its life change: LIFE in the detail becomes the life it will have (run.ts). */
  foe?: { id: string; life: number };
  /** Shown only when this holds (conditional options: your deck, collection or relics). */
  showIf?: (ctx: EventCtx) => boolean;
  /** Why it can't be chosen now (not enough gold…), or null. */
  blocked?: (ctx: EventCtx) => string | null;
  /** Do it: change the run through ctx, return what the player reads. */
  run: (ctx: EventCtx) => string;
}

/** What an event can do to the run (run.ts implements it). */
export interface EventCtx {
  rnd: () => number;
  life: number;
  maxLife: number;
  gold: number;
  /** Cards owned (name -> copies) and in the deck. */
  collection: Map<string, number>;
  deck: Map<string, number>;
  relics: string[];
  curses: string[];
  /** Non-land cards of the deck in each colour. */
  deckColors: Record<string, number>;
  gainGold(n: number): void;
  loseLife(n: number): void;
  heal(n: number): void;
  addCards(names: string[]): void;
  /** Offer cards to pick from (a reward screen after the event). */
  offerCards(o: { from: "plane" | "band" | "both"; count: number; pick?: number; power: [number, number]; filter?: (name: string) => boolean; title: string }): void;
  /** Let the player choose cards from their collection (to remove, sell, copy or trade up). */
  pickFromCollection(o: { purpose: "remove" | "sell" | "duplicate" | "upgrade"; count: number; title: string; goldEach?: number; only?: "creature"; mandatory?: boolean }): void;
  /** A booster of the plane, opened on its own screen (its cards join the collection). */
  openBooster(tier: "normal" | "elite", title: string): void;
  /** The event goes on: this event comes next instead of the plane's next step. */
  nextStage(eventId: string): void;
  /** More maximum life for the rest of the run (and that much life). */
  gainMaxLife(n: number): void;
  /** A shop: cards, maybe a relic, maybe card removal. */
  openShop(o: { cards: number; power: [number, number]; relic: boolean; removal: number | null; title: string }): void;
  gainRelic(id?: string): string | null;
  addCurse(id: string): void;
  removeCurse(): string | null;
  /** An extra duel from the event (win: the reward; lose: the run ends). */
  fight(enemyId: string, reward: RewardConfig, lifeDelta?: number): void;
  /** A game begins. */
  play(spec: GameSpec): void;
  /** Something goes along with the run from here on. */
  bond(b: Bond): void;
  bonds: Bond[];
  /** Prizes as the games give them. */
  give(prizes: Prize[]): void;
  /** What the run remembers about what you did ("wren": 1). */
  facts: Record<string, number>;
  /** The card somebody left here, and the last one of yours who fell. */
  buried: Buried | null;
  grave: Grave | null;
  /** Leave a card of the collection for the next run. */
  bury(title: string): void;
  /** Take what was left: it's gone from there. */
  unbury(): string | null;
  /** Cards of the plane pool or band that pass a filter. */
  cardsWhere(filter: (name: string) => boolean): string[];
}
