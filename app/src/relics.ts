// Relics in the duel engine (proven by test/relic-spike.ts, 2026-12-27):
// - Every relic is our own Forge card script, added to forge-wasm's asset bundle together with an edition that prints
//   it (Forge only knows cards that are printed somewhere).
// - The duel runs as Forge's Commander variant, and each player's relics are their "commanders", so they sit in the
//   command zone from the start. Uncastable ("no cost") and not creatures, so commander rules never touch them.
// - The Commander variant starts everyone at 40 life, so each player also gets a hidden seat card that sets the real
//   starting life at the beginning of the game. Start-of-duel life bonuses from relics are added into that number,
//   because two "at the beginning of the game" effects resolve in no fixed order.
// Relic ideas live in RELICS.md; only the ones defined here are in the game.

export interface Relic {
  id: string;
  name: string; // also the Forge card name: must be unique and not a real card's name (checked for RELICS.md)
  rarity: "C" | "U" | "R" | "L" | "X" | "S"; // L = legendary, X = cursed (helps and hurts), S = starter
  text: string; // what the player reads
  /** Where it comes from: an elite or a boss reward (shown on the reveal and the chip). */
  tier?: "elite" | "boss";
  /** Run effects (outside duels): the run's maximum life rises by this much when the relic is gained. */
  maxLife?: number;
  /** Extra starting life (folded into the seat card). */
  startLife?: number;
  /**
   * Start-of-duel effects as Forge effect strings ("DB$ Scry | ScryNum$ 2 | Defined$ You"). They run, in relic order,
   * on the seat card's start-of-game trigger right after it sets the starting life: a NewGame trigger on the relic
   * card itself never fires (tested 2026-12-27), only the seat card's does.
   */
  setup?: string[];
  /** Forge card-script lines for effects during the duel (static abilities, triggers…), without Name/ManaCost/Types. */
  script?: string[];
  /** Only found by a deck with 3+ cards that match this (a regular expression, lower case): their type, their text and some
   *  marks (relicFits, rewards.ts): #w #u #b #r #g for the colours, #multi, #colorless, #power4 (creatures of
   *  power 4 or more), #big (creatures of mana value 5 or more). */
  needs?: string;
  /** Earns gold in duels: a GOLD counter on it is 1 gold if the duel is won, this many at most. */
  pays?: number;
  /** Gone for the rest of the run once it has a CHARGE counter (it has done its one job). */
  breaks?: boolean;
  /** Won duels pay this many times the gold; card rewards offer this many cards fewer. */
  goldFactor?: number;
  fewerCards?: number;
  /** A boss curse (works against the player), not a relic. */
  curse?: boolean;
  /** What kind of thing it is on the table: a relic (default), a plane's modifier, or an enemy's signature ability. */
  kind?: "relic" | "plane" | "signature";
  /** A plane's modifier that counts for each player on their own ("the first time each turn"): every seat gets it. */
  everySeat?: boolean;
  /** A word for the relic's icon on the table. */
  glyph: string;
}

export const RELICS: Record<string, Relic> = {
  hearthward_pendant: {
    id: "hearthward_pendant",
    name: "Hearthward Pendant",
    rarity: "S",
    text: "You start each duel with 3 extra life. At the beginning of your upkeep, you gain 1 life.",
    startLife: 3,
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigGain | TriggerDescription$ At the beginning of your upkeep, you gain 1 life.",
      "SVar:TrigGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
    ],
    glyph: "♥",
  },
  // Jace. "At the beginning of the game" triggers resolve after mulligans, before turn 1.
  seers_lens: {
    id: "seers_lens",
    name: "Seer's Lens",
    rarity: "S",
    text: "After mulligans, scry 2 before your first turn.",
    setup: ["DB$ Scry | ScryNum$ 2 | Defined$ You"],
    glyph: "◎",
  },
  // Liliana.
  spiteful_thorn: {
    id: "spiteful_thorn",
    name: "Spiteful Thorn",
    rarity: "S",
    text: "Whenever a creature you control dies, your opponent loses 1 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever a creature you control dies, your opponent loses 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1",
    ],
    glyph: "✶",
  },
  // Chandra.
  rusty_training_sword: {
    id: "rusty_training_sword",
    name: "Rusty Training Sword",
    rarity: "S",
    text: "Creatures you control with power 1 or less get +1/+0.",
    script: [
      "S:Mode$ Continuous | Affected$ Creature.YouCtrl+powerLE1 | AddPower$ 1 | EffectZone$ Command | Description$ Creatures you control with power 1 or less get +1/+0.",
    ],
    glyph: "†",
  },
  // Nissa (since 2026-12-28; Surveyor's Stake was too strong as a starter).
  wurmroot_acorn: {
    id: "wurmroot_acorn",
    name: "Wurmroot Acorn",
    rarity: "S",
    text: "Creature spells you cast with mana value 5 or more cost {1} less.",
    script: [
      "S:Mode$ ReduceCost | ValidCard$ Creature.cmcGE5 | Type$ Spell | Activator$ You | Amount$ 1 | EffectZone$ Command | Description$ Creature spells you cast with mana value 5 or more cost {1} less.",
    ],
    glyph: "♣",
  },
  // The two-colour characters' starters: each helps its character's one mechanic (PLAN.md 7c).
  borrowed_hourglass: {
    id: "borrowed_hourglass", name: "Borrowed Hourglass", rarity: "S",
    text: "The first time each turn a nontoken creature enters under your control without being cast, your opponent loses 2 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Creature.!token+!wasCast+YouCtrl | TriggerZones$ Command | ActivationLimit$ 1 | Execute$ TrigDrain | TriggerDescription$ The first time each turn a nontoken creature enters under your control without being cast, your opponent loses 2 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 2",
    ],
    glyph: "⧗",
  },
  paper_lantern: {
    id: "paper_lantern", name: "Paper Lantern", rarity: "S",
    text: "Whenever one or more creatures you control deal combat damage to your opponent, they lose 1 life and you scry 1.",
    script: [
      "T:Mode$ DamageDoneOnce | CombatDamage$ True | ValidSource$ Creature.YouCtrl | ValidTarget$ Opponent | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever one or more creatures you control deal combat damage to your opponent, they lose 1 life and you scry 1.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1 | SubAbility$ DBScry",
      "SVar:DBScry:DB$ Scry | Defined$ You | ScryNum$ 1",
    ],
    glyph: "✧",
  },
  ringmasters_whip: {
    id: "ringmasters_whip", name: "Ringmaster's Whip", rarity: "S",
    text: "The first time each turn a creature you control dies, your opponent loses 2 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | ActivationLimit$ 1 | Execute$ TrigDrain | TriggerDescription$ The first time each turn a creature you control dies, your opponent loses 2 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 2",
    ],
    glyph: "➰",
  },
  moon_worn_collar: {
    id: "moon_worn_collar", name: "Moon-Worn Collar", rarity: "S",
    text: "Wolves and Werewolves you control get +1/+0.",
    script: [
      "S:Mode$ Continuous | Affected$ Creature.Wolf+YouCtrl,Creature.Werewolf+YouCtrl | AddPower$ 1 | EffectZone$ Command | Description$ Wolves and Werewolves you control get +1/+0.",
    ],
    glyph: "☾",
  },
  restless_taproot: {
    id: "restless_taproot", name: "Restless Taproot", rarity: "S",
    text: "Landfall: whenever a land enters under your control, your opponent loses 1 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Land.YouCtrl | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Landfall: whenever a land enters under your control, your opponent loses 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1",
    ],
    glyph: "⚘",
  },
  conclave_seedpod: {
    id: "conclave_seedpod", name: "Conclave Seedpod", rarity: "S",
    text: "You start each duel with a 1/1 Saproling.",
    setup: ["DB$ Token | TokenAmount$ 1 | TokenScript$ g_1_1_saproling | TokenOwner$ You"],
    glyph: "❦",
  },
  cracked_chalice: {
    id: "cracked_chalice", name: "Cracked Chalice", rarity: "S",
    text: "The first time you gain life each turn, your opponent loses 1 life.",
    script: [
      "T:Mode$ LifeGained | ValidPlayer$ You | TriggerZones$ Command | ActivationLimit$ 1 | Execute$ TrigDrain | TriggerDescription$ The first time you gain life each turn, your opponent loses 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1",
    ],
    glyph: "♆",
  },
  overcharged_coil: {
    id: "overcharged_coil", name: "Overcharged Coil", rarity: "S",
    text: "Whenever you draw your second card each turn, your opponent loses 2 life.",
    script: [
      "T:Mode$ Drawn | ValidCard$ Card.YouCtrl | Number$ 2 | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever you draw your second card each turn, your opponent loses 2 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 2",
    ],
    glyph: "ϟ",
  },
  boneyard_lantern: {
    id: "boneyard_lantern", name: "Boneyard Lantern", rarity: "S",
    text: "Whenever a creature you control dies, your opponent loses 1 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever a creature you control dies, your opponent loses 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1",
    ],
    glyph: "☥",
  },
  masons_chisel: {
    id: "masons_chisel", name: "Mason's Chisel", rarity: "S",
    text: "You start each duel with an Equipment of mana value 2 or less from your library on the battlefield. Your equip abilities cost {1} less. Equipped creatures you control get +2/+2.",
    script: [
      "S:Mode$ ReduceCost | ValidCard$ Card | ValidSpell$ Activated.Equip | Activator$ You | Amount$ 1 | EffectZone$ Command | Description$ Your equip abilities cost {1} less.",
      "S:Mode$ Continuous | Affected$ Creature.equipped+YouCtrl | AddPower$ 2 | AddToughness$ 2 | EffectZone$ Command | Description$ Equipped creatures you control get +2/+2.",
    ],
    setup: ["DB$ ChangeZone | Origin$ Library | Destination$ Battlefield | ChangeType$ Equipment.cmcLE2 | ChangeNum$ 1"],
    glyph: "⚒",
  },
  tidepool_vial: {
    id: "tidepool_vial", name: "Tidepool Vial", rarity: "S",
    text: "The first creature that enters under your control each turn gets a +1/+1 counter.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | ActivationLimit$ 1 | Execute$ TrigGrow | TriggerDescription$ The first creature that enters under your control each turn gets a +1/+1 counter.",
      "SVar:TrigGrow:DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 1",
    ],
    glyph: "⚗",
  },
  // Not a starter any more (too strong for one); kept for the shop as a rare.
  surveyors_stake: {
    id: "surveyors_stake",
    name: "Surveyor's Stake",
    rarity: "R",
    text: "You start each duel with a basic land from your library on the battlefield.",
    setup: ["DB$ ChangeZone | Origin$ Library | Destination$ Battlefield | ChangeType$ Land.Basic+YouOwn | ChangeNum$ 1"],
    glyph: "▲",
  },
  // Shop relics that help any deck (RELICS.md).
  sunrise_tonic: {
    id: "sunrise_tonic",
    name: "Sunrise Tonic",
    rarity: "C",
    text: "At the beginning of your upkeep, if you have 10 or less life, you gain 1 life.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ LE10 | Execute$ TrigGain | TriggerDescription$ At the beginning of your upkeep, if you have 10 or less life, you gain 1 life.",
      "SVar:TrigGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
      "SVar:X:Count$YourLifeTotal",
    ],
    glyph: "☀",
  },
  watchtower_bell: {
    id: "watchtower_bell",
    name: "Watchtower Bell",
    rarity: "C",
    // (until end of turn: a bonus that ends with combat lets the creature die of its damage right after)
    text: "Whenever a creature you control blocks, it gets +1/+1 until end of turn.",
    script: [
      "T:Mode$ Blocks | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | Static$ True | Execute$ TrigToll | TriggerDescription$ Whenever a creature you control blocks, it gets +1/+1 until end of turn.",
      "SVar:TrigToll:DB$ Pump | Defined$ TriggeredBlockerLKICopy | NumAtt$ +1 | NumDef$ +1",
    ],
    glyph: "♜",
  },
  empty_hand_idol: {
    id: "empty_hand_idol",
    name: "Empty-Hand Idol",
    rarity: "U",
    text: "At the beginning of your upkeep, if you have no cards in hand, draw a card.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ EQ0 | Execute$ TrigDraw | TriggerDescription$ At the beginning of your upkeep, if you have no cards in hand, draw a card.",
      "SVar:TrigDraw:DB$ Draw | Defined$ You | NumCards$ 1",
      "SVar:X:Count$InYourHand",
    ],
    glyph: "✋",
  },
};

// Boss curses (PLAN T14, §4.3): built like relics, but they sit on the boss's seat and work against the player.
// Only the ones in use are defined here.
export const CURSES: Record<string, Relic> = {
  mires_patience: {
    id: "mires_patience",
    name: "Mire's Patience",
    rarity: "C",
    curse: true,
    text: "Curse: at the beginning of the boss's upkeep, the boss gains 1 life.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigGain | TriggerDescription$ At the beginning of your upkeep, you gain 1 life.",
      "SVar:TrigGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
    ],
    glyph: "☠",
  },
};

/**
 * What every elite and boss has on its side, shown like a signature ability (user, 2026-12-31: instead of creatures in play at the start).
 * Their decks have 30 to 35 cards, so the extra card stops near the end: otherwise a long duel is lost by an empty library.
 */
export const ABUNDANCE: Relic = {
  id: "rivals_abundance", name: "Rival's Abundance", rarity: "S", kind: "signature", glyph: "❖",
  text: "Elites and bosses have more to work with: they draw an extra card each turn (until ten cards are left in their library) and may play an extra land each turn.",
  script: [
    "T:Mode$ Phase | Phase$ Draw | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ RWLeft | SVarCompare$ GT10 | Static$ True | Execute$ TrigMore | TriggerDescription$ At the beginning of your draw step, if your library has more than ten cards, draw an additional card.",
    "SVar:TrigMore:DB$ Draw | Defined$ You | NumCards$ 1",
    "SVar:RWLeft:Count$InYourLibrary",
    "S:Mode$ Continuous | Affected$ You | AdjustLandPlays$ 1 | EffectZone$ Command | Description$ You may play an additional land on each of your turns.",
  ],
};

/** The same, but only from the rival's fourth turn on (balance.ts `late`): two cards a turn from the start beat even a much better deck. */
export const LATE_FROM = 4;
export const ABUNDANCE_LATE: Relic = {
  ...ABUNDANCE, id: "rivals_hunger", name: "Rival's Hunger",
  text: "It grows hungrier as the duel goes on: from its fourth turn it draws an extra card each turn (until ten cards are left in its library) and may play an extra land each turn.",
  script: [
    "T:Mode$ Phase | Phase$ Draw | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ RWLeft | SVarCompare$ GT10 | Static$ True | Execute$ TrigMore | TriggerDescription$ At the beginning of your draw step, from your fourth turn on, if your library has more than ten cards, draw an additional card.",
    `SVar:TrigMore:DB$ Draw | Defined$ You | NumCards$ 1 | ConditionCheckSVar$ RWTurn | ConditionSVarCompare$ GE${LATE_FROM}`,
    "SVar:RWLeft:Count$InYourLibrary",
    "SVar:RWTurn:Count$YourTurns",
    `S:Mode$ Continuous | Affected$ You | AdjustLandPlays$ 1 | EffectZone$ Command | CheckSVar$ RWTurn | SVarCompare$ GE${LATE_FROM} | Description$ From your fourth turn on, you may play an additional land on each of your turns.`,
  ],
};

const SEAT_NAMES = ["Roguewalker Seat of the Wanderer", "Roguewalker Seat of the Rival", "Roguewalker Seat of the Companion", "Roguewalker Seat of the Second Rival"]; // you, the AI; with a friend: host, enemy, friend, enemy
/**
 * The player always goes first (user, 2026-12-30). Forge gives the first turn to whoever has a card of exactly this name in the
 * command zone (GameAction.determineFirstTurnPlayer), so the first seat gets a hidden one that does nothing else. With a friend
 * that's the host, and the whole team starts.
 */
const GOES_FIRST = "Power Play";
export const isSeatCard = (name: string) => name === GOES_FIRST || SEAT_NAMES.includes(name);
// Planes bring their own relics, curses, modifiers and enemy signatures (planes/*.ts); they register here so the
// table and the run can find any of them by id or name.
/** What the player reads as its rarity (the bosses' relics are the legendary ones). */
export const relicRarity = (r: Relic) => (r.curse || r.kind === "plane" || r.kind === "signature" ? "" : r.tier === "boss" ? "Legendary" : { C: "Common", U: "Uncommon", R: "Rare", L: "Legendary", X: "Cursed", S: "Starter" }[r.rarity]);
/** The colour of its rim (style.css). */
export const relicTone = (r: Relic) => { const x = relicRarity(r); return x ? `ra-${x.toLowerCase()}` : ""; };
const REGISTRY = new Map<string, Relic>();
export function registerRelics(list: Relic[]) { for (const r of list) REGISTRY.set(r.id, r); }
registerRelics([...Object.values(RELICS), ...Object.values(CURSES), ABUNDANCE, ABUNDANCE_LATE]);
export const allRelics = () => [...REGISTRY.values()];
export const relicById = (id: string) => REGISTRY.get(id) ?? null;
export const relicByName = (name: string) => [...REGISTRY.values()].find((r) => r.name === name) ?? null;
/** Relics and curses named in a text (for previews: an event choice that gives one shows it). */
export const relicsIn = (text: string) => [...REGISTRY.values()].filter((r) => r.kind !== "signature" && r.kind !== "plane" && text.includes(r.name));

// Forge finds a card's script by a file name made from the card name: apostrophes dropped (Seer's -> seers), other
// non-alphanumerics become "_". A wrong file name makes Forge call the relic unsupported and remove it from the deck.
const fileOf = (name: string) => {
  const base = name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "_");
  return `res/cardsfolder/${base[0]}/${base}.txt`;
};
const frame = (path: string, body: string) => `${path}\0${body}\0`;

function relicScript(r: Relic) {
  return ["Name:" + r.name, "ManaCost:no cost", "Types:Artifact", ...(r.script ?? []), "Oracle:" + r.text].join("\n");
}
/** Tokens that Forge has no script for; the engine takes ours like its own. */
const TOKENS: Record<string, string[]> = {
  rw_g_1_1_wolf: ["Name:Wolf Token", "ManaCost:no cost", "Colors:green", "Types:Creature Wolf", "PT:1/1", "Oracle:"],
  rw_c_1_1_shapeshifter: ["Name:Shapeshifter Token", "ManaCost:no cost", "Types:Creature Shapeshifter", "K:Changeling", "PT:1/1", "Oracle:Changeling"],
  rw_w_1_1_zombie: ["Name:Zombie Token", "ManaCost:no cost", "Colors:white", "Types:Creature Zombie", "PT:1/1", "Oracle:"],
  rw_b_1_1_spirit: ["Name:Spirit Token", "ManaCost:no cost", "Colors:black", "Types:Creature Spirit", "PT:1/1", "Oracle:"],
  rw_c_2_2_elemental: ["Name:Elemental Token", "ManaCost:no cost", "Types:Creature Elemental", "PT:2/2", "Oracle:"],
  rw_g_1_1_elemental: ["Name:Elemental Token", "ManaCost:no cost", "Colors:green", "Types:Creature Elemental", "PT:1/1", "Oracle:"],
  rw_c_3_2_eldrazi: ["Name:Eldrazi Token", "ManaCost:no cost", "Types:Creature Eldrazi", "PT:3/2", "Oracle:"],
  rw_g_1_1_dinosaur: ["Name:Dinosaur Token", "ManaCost:no cost", "Colors:green", "Types:Creature Dinosaur", "PT:1/1", "Oracle:"],
  rw_c_1_1_a_golem: ["Name:Golem Token", "ManaCost:no cost", "Types:Artifact Creature Golem", "PT:1/1", "Oracle:"],
  rw_c_1_1_e_spirit: ["Name:Spirit Token", "ManaCost:no cost", "Types:Enchantment Creature Spirit", "PT:1/1", "Oracle:"],
};
const LAND_IN_PLAY = "DB$ ChangeZone | Origin$ Library | Destination$ Battlefield | ChangeType$ Land.Basic+YouOwn | ChangeNum$ 1";
/**
 * The AI holds back too much on its own, so rules on its seat make it press, but only when there's something to gain (user,
 * 2026-12-30: "it should at least aim to trade"): a creature attacks if it would at least trade with anything untapped that could
 * block it, as long as the AI isn't nearly dead itself. A creature that can't block attacks then too, however low the AI is, and
 * also when nothing can kill it or, flying, nothing can reach it. Everything else is the AI's own decision.
 * (Count$ needs exactly this form: until 2026-12-30 it was one Forge doesn't know, and every creature had to attack every turn.)
 */
function pressScript(neverBlock: string[]) {
  const must = (who: string, when = "") => `S:Mode$ MustAttack | ValidCreature$ ${who}${when} | EffectZone$ Command | Description$ The rival presses the attack.`;
  const wall = "Creature.OppCtrl+untapped";
  return [
    ...neverBlock.map((n) => `Creature.YouCtrl+named${n.replace(/,/g, ";")}`).flatMap((who) => [
      must(who + "+powerGEPressX"), must(who + "+toughnessGTPressY"),
      must(who + "+withFlying", ` | IsPresent$ ${wall}+withFlying,${wall}+withReach | PresentCompare$ EQ0`),
    ]),
    must("Creature.YouCtrl+powerGEPressX", " | CheckSVar$ PressLife | SVarCompare$ GE6"),
    `SVar:PressX:Count$Valid ${wall}$GreatestCardToughness`,
    `SVar:PressY:Count$Valid ${wall}$GreatestCardPower`,
    "SVar:PressLife:Count$YourLifeTotal",
  ];
}
function seatScript(name: string, life: number, relics: Relic[], healTo?: number, openingCards = 0, openingLand = false, press?: string[], openingCreatures: number[] = []) {
  const steps = [`DB$ SetLife | Defined$ You | LifeAmount$ ${life}`, ...(openingLand ? [LAND_IN_PLAY] : []), ...openingCreatures.map((n) => `DB$ ChangeZone | Origin$ Library | Destination$ Battlefield | ChangeType$ Creature.YouOwn+cmcLE${n} | ChangeNum$ 1 | Mandatory$ True`), ...(openingCards ? [`DB$ Draw | Defined$ You | NumCards$ ${openingCards}`] : []), ...relics.flatMap((r) => r.setup ?? [])];
  const svar = (n: number) => (n === 0 ? "TrigLife" : `RWSetup${n}`);
  return [
    "Name:" + name, "ManaCost:no cost", "Types:Artifact",
    `T:Mode$ NewGame | TriggerZones$ Command | Execute$ TrigLife | Static$ True | TriggerDescription$ Your starting life is ${life}.`,
    // playtesting only: the "Heal to full" button uses this ability (duel.ts healToFull)
    ...(healTo ? [`A:AB$ SetLife | Cost$ 0 | ActivationZone$ Command | Defined$ You | LifeAmount$ ${healTo} | SpellDescription$ Your life total becomes ${healTo}.`] : []),
    ...(press ? pressScript(press) : []),
    ...steps.map((s, n) => `SVar:${svar(n)}:${s}${n + 1 < steps.length ? ` | SubAbility$ ${svar(n + 1)}` : ""}`),
    `Oracle:Your starting life is ${life}.`,
  ].join("\n");
}

export interface Loadout {
  baseLife: number;
  relics: Relic[];
  /** Extra cards in the opening hand (drawn once mulligans are done). */
  openingCards?: number;
  /** Starts with a basic land from the library on the battlefield. */
  openingLand?: boolean;
  /** Creatures from its library that start on the battlefield: for each one, the most it may cost. */
  openingCreatures?: number[];
  /** An AI seat that attacks on principle (pressScript): the creatures of its deck that can't block. */
  press?: string[];
  /** Playtesting: the life the "Heal to full" button heals to (left out: the button can't work in this duel). */
  healTo?: number;
}

/** What a player starts with once relics are applied. */
export const startingLifeOf = (l: Loadout) => Math.max(1, l.baseLife + l.relics.reduce((n, r) => n + (r.startLife ?? 0), 0));

/**
 * The command-zone cards for both seats, and the asset frames (scripts + an edition) to append to the engine's bundle.
 */
export function relicSetup(me: Loadout, ai: Loadout) {
  const { frames, commanders } = seatSetup([me, { ...ai, healTo: undefined }]);
  return { frames, myCommanders: commanders[0], aiCommanders: commanders[1] };
}
/** The same for any table, one loadout per seat. */
export function seatSetup(loadouts: Loadout[]) {
  const seats = loadouts.map((l, i) => ({ seat: SEAT_NAMES[i], life: startingLifeOf(l), relics: l.relics, healTo: l.healTo, openingCards: l.openingCards, openingLand: l.openingLand, press: l.press, openingCreatures: l.openingCreatures }));
  const all = [...new Map(loadouts.flatMap((l) => l.relics).map((r) => [r.id, r])).values()];
  const printed = [GOES_FIRST, ...seats.map((s) => s.seat), ...all.map((r) => r.name)];
  const edition = ["[metadata]", "Code=RWR", "Date=2026-12-27", "Name=Roguewalker Relics", "Type=Other", "", "[cards]",
    ...printed.map((n, i) => `${i + 1} S ${n}`)].join("\n");
  const frames =
    frame(fileOf(GOES_FIRST), [`Name:${GOES_FIRST}`, "ManaCost:no cost", "Types:Artifact", "Oracle:You are the starting player."].join("\n")) +
    seats.map((s) => frame(fileOf(s.seat), seatScript(s.seat, s.life, s.relics, s.healTo, s.openingCards, s.openingLand, s.press, s.openingCreatures))).join("") +
    all.map((r) => frame(fileOf(r.name), relicScript(r))).join("") +
    Object.entries(TOKENS).map(([id, lines]) => frame(`res/tokenscripts/${id}.txt`, lines.join("\n"))).join("") +
    frame("res/editions/Roguewalker Relics.txt", edition);
  const commanders = seats.map((s, i) => [s.seat, ...(i ? [] : [GOES_FIRST]), ...s.relics.map((r) => r.name)].map((name) => ({ identity: { name }, count: 1 })));
  return { frames, commanders };
}
