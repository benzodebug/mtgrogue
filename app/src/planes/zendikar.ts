// ZENDIKAR, the second plane: a wild world that fights back. Lands matter (landfall), expeditions and Allies, traps and
// ruins, and the Eldrazi waking under it all. Enemy decks are real Zendikar-block cards (ZEN, WWK, ROE). Relic, curse,
// modifier and ability names and all texts are our own (names checked against Scryfall, 2026-12-28).
import type { Plane, Enemy, RewardConfig, PlaneRewards, Environment } from "./types.ts";
import { ZENDIKAR_EVENTS } from "./zendikar-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import type { Decklist } from "../decks.ts";
import { setOf } from "../cards.ts";

const P = "zendikar";
const deck = (name: string, cards: [string, number][]): Decklist => ({ name, cards: cards.map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) });

// ---- the plane modifier, relics, curse, enemy abilities ------------------------------------------------------
/** A landfall trigger for the owner of the ability. */
const landfall = (effect: string, says: string) => [
  `T:Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Land.YouCtrl | TriggerZones$ Command | Execute$ TrigLand | TriggerDescription$ ${says}`,
  `SVar:TrigLand:${effect}`,
];

const ROIL: Relic = {
  id: "roil_surge", name: "Surge of the Roil", rarity: "S", kind: "plane", glyph: "≋",
  text: "Zendikar: whenever a land enters under a player's control, that player's creatures get +1/+0 until end of turn (yours too, so play your land before you attack).",
  script: [
    // (Static: it just happens, without waiting on the stack at every land)
    "T:Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Land | TriggerZones$ Command | Static$ True | Execute$ TrigRoil | TriggerDescription$ Whenever a land enters under a player's control, that player's creatures get +1/+0 until end of turn.",
    "SVar:TrigRoil:DB$ PumpAll | ValidCards$ Creature.ControlledBy TriggeredCardController | NumAtt$ +1",
  ],
};

// Elite relics: every elite victory gives one.
export const ZENDIKAR_ELITE_RELICS: Relic[] = [
  {
    id: "hedron_field_shard", name: "Shard of the Hedron Field", rarity: "R", tier: "elite", glyph: "◆",
    text: "Whenever you cast a spell with mana value 5 or more, draw a card.",
    script: [
      "T:Mode$ SpellCast | ValidCard$ Card.cmcGE5 | ValidActivatingPlayer$ You | TriggerZones$ Command | Execute$ TrigDraw | TriggerDescription$ Whenever you cast a spell with mana value 5 or more, draw a card.",
      "SVar:TrigDraw:DB$ Draw | Defined$ You | NumCards$ 1",
    ],
  },
  {
    id: "goma_fada_drum", name: "Drum of Goma Fada", rarity: "R", tier: "elite", glyph: "◍",
    text: "Creatures you control have haste.",
    script: ["S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddKeyword$ Haste | EffectZone$ Command | Description$ Creatures you control have haste."],
  },
  {
    id: "baloth_tooth_collar", name: "Baloth-Tooth Collar", rarity: "R", tier: "elite", glyph: "⩕",
    text: "Whenever a land enters under your control, put a +1/+1 counter on target creature you control.",
    script: landfall("DB$ PutCounter | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | CounterType$ P1P1 | CounterNum$ 1", "Whenever a land enters under your control, put a +1/+1 counter on target creature you control."),
  },
  {
    id: "trapfinders_spyglass", name: "Trapfinder's Spyglass", rarity: "R", tier: "elite", glyph: "⌖",
    text: "At the beginning of your upkeep, scry 2.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigScry | TriggerDescription$ At the beginning of your upkeep, scry 2.",
      "SVar:TrigScry:DB$ Scry | ScryNum$ 2 | Defined$ You",
    ],
  },
];

// Boss relics: every boss victory gives one.
export const ULAMOG_RELICS: Relic[] = [
  {
    id: "unmade_crown", name: "Crown of the Unmade", rarity: "R", tier: "boss", glyph: "♆",
    text: "Spells you cast with mana value 5 or more cost {2} less.",
    script: ["S:Mode$ ReduceCost | ValidCard$ Card.cmcGE5 | Type$ Spell | Activator$ You | Amount$ 2 | EffectZone$ Command | Description$ Spells you cast with mana value 5 or more cost {2} less."],
  },
  {
    id: "brood_cradle", name: "Cradle of the Brood", rarity: "R", tier: "boss", glyph: "❂",
    text: "You start each duel with two 0/1 Eldrazi Spawn. (Sacrifice one: add {C}.)",
    setup: ["DB$ Token | TokenAmount$ 2 | TokenScript$ c_0_1_eldrazi_spawn_sac | TokenOwner$ You"],
  },
  {
    id: "living_heart", name: "Heart of the Living World", rarity: "R", tier: "boss", glyph: "❦", maxLife: 3,
    text: "Your maximum life is 3 higher. Whenever a land enters under your control, you gain 2 life.",
    script: landfall("DB$ GainLife | Defined$ You | LifeAmount$ 2", "Whenever a land enters under your control, you gain 2 life."),
  },
];

// Ordinary relics: events and the shop.
export const ZENDIKAR_RELICS: Relic[] = [
  {
    id: "climbers_hookline", name: "Climber's Hookline", rarity: "C", glyph: "⚓",
    text: "Creatures you control have reach.",
    script: ["S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddKeyword$ Reach | EffectZone$ Command | Description$ Creatures you control have reach."],
  },
  {
    id: "roilstone_amulet", name: "Roilstone Amulet", rarity: "U", glyph: "◉",
    text: "Whenever a land enters under your control, you gain 1 life.",
    script: landfall("DB$ GainLife | Defined$ You | LifeAmount$ 1", "Whenever a land enters under your control, you gain 1 life."),
  },
  {
    id: "expedition_banner", name: "Banner of the Expedition", rarity: "U", glyph: "⚑", needs: "\\bally\\b",
    text: "Allies you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Ally+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Allies you control get +1/+1."],
  },
];

export const ZENDIKAR_CURSES: Relic[] = [
  {
    id: "brood_mark", name: "Mark of the Brood", rarity: "C", curse: true, glyph: "✺",
    text: "Curse: your opponent starts each duel with a 0/1 Eldrazi Spawn. (Sacrifice it: add {C}.)",
    setup: ["DB$ Token | TokenAmount$ 1 | TokenScript$ c_0_1_eldrazi_spawn_sac | TokenOwner$ Opponent"],
  },
];

const FALLEN_TOLL: Relic = {
  id: "fallen_toll", name: "Toll of the Fallen", rarity: "S", kind: "signature", glyph: "⛧",
  text: "The land pays him tribute: whenever a land enters under his control, you lose 1 life.",
  script: landfall("DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1", "Whenever a land enters under your control, each opponent loses 1 life."),
};
const WILD_LOCUS: Relic = {
  id: "wild_locus", name: "Pulse of the Wild Locus", rarity: "S", kind: "signature", glyph: "❃",
  text: "The wilds feed his herd: whenever a land enters under his control, one of his creatures gets a +1/+1 counter.",
  script: landfall("DB$ PutCounter | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | CounterType$ P1P1 | CounterNum$ 1", "Whenever a land enters under your control, put a +1/+1 counter on target creature you control."),
};
// The boss's second phase: once, when it drops to 10 life or less. Spent is checked again when the trigger resolves, so
// two hits at the same moment don't set it off twice.
const PRISON_BREAKS: Relic = {
  id: "prison_breaks", name: "The Prison Breaks", rarity: "S", kind: "signature", glyph: "✹",
  text: "Second phase: the first time Ulamog's side is at 10 life or less, it creates three 0/1 Eldrazi Spawn and finds an Eldrazi creature in its library.",
  script: [
    "T:Mode$ LifeLost | ValidPlayer$ You | TriggerZones$ Command | LifeTotal$ You | LifeAmount$ LE10 | CheckSVar$ Spent | SVarCompare$ EQ0 | Execute$ TrigBreak | TriggerDescription$ When you're at 10 life or less for the first time, create three 0/1 Eldrazi Spawn, then search your library for an Eldrazi creature card and put it into your hand.",
    "SVar:TrigBreak:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBSpawn",
    "SVar:DBSpawn:DB$ Token | TokenAmount$ 3 | TokenScript$ c_0_1_eldrazi_spawn_sac | TokenOwner$ You | SubAbility$ DBFind",
    "SVar:DBFind:DB$ ChangeZone | Origin$ Library | Destination$ Hand | ChangeType$ Creature.Eldrazi+YouOwn+cmcGE6 | ChangeNum$ 1 | Mandatory$ True",
    "SVar:Spent:Number$0",
  ],
};

// ---- rewards ------------------------------------------------------------------------------------------------------
const COMMON: RewardConfig = { gold: [20, 28], pack: "normal", curated: "normal" };
const ELITE: RewardConfig = { gold: [45, 58], pack: "elite", curated: "elite", relic: "elite" };
const BOSS: RewardConfig = { gold: [90, 110] };

const REWARDS: PlaneRewards = {
  // what makes a card feel like Zendikar
  types: ["Ally", "Kor", "Merfolk", "Goblin", "Elemental", "Beast", "Eldrazi", "Scout", "Plant", "Hydra"],
  mechanics: [
    "landfall", "whenever a land", "lands? you control", "additional land", "search your library for .*land", "quest counter", "\\ball(y|ies)\\b",
    "eldrazi", "level up", "kicked", "trap", "equipped creature",
  ],
  themeWeight: 2.5,
  packs: {
    normal: { name: "Zendikar booster", art: { name: "Misty Rainforest", set: "ZEN" }, blurb: "5 cards · commons and uncommons", slots: [{ count: 3, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }] },
    elite: {
      name: "Hedron-sealed booster",
      art: { name: "Eye of Ugin", set: "WWK" },
      blurb: "7 cards · one rare or mythic slot",
      slots: [{ count: 4, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }, { count: 1, rarity: { R: 0.65, M: 0.2, U: 0.15 } }],
    },
  },
  curated: {
    normal: { title: "Choose a card", count: 3, power: [5, 7], rarities: ["C", "U", "R"], highlightWeight: 5 },
    elite: { title: "Choose a prize", count: 3, power: [6, 9], rarities: ["U", "R", "M"], highlightWeight: 5 },
    rare: { title: "Choose a rare", count: 3, power: [6, 8], rarities: ["R", "M"], highlightWeight: 4 },
  },
  highlights: [
    // white: Kor, angels, Allies
    "Kor Skyfisher", "Steppe Lynx", "Emeria Angel", "Journey to Nowhere", "Day of Judgment", "Kazandu Blademaster", "Kor Aeronaut", "Kor Hookmaster",
    "Conqueror's Pledge", "World Queller", "Felidar Sovereign", "Kabira Evangel", "Shepherd of the Lost", "Stoneforge Mystic", "Admonition Angel", "Archon of Redemption",
    "Lightkeeper of Emeria", "Loam Lion", "Talus Paladin", "Marshal's Anthem", "Knight of Cliffhaven", "Kabira Vindicator", "Student of Warfare",
    "Transcendent Master", "Deathless Angel", "Linvala, Keeper of Silence", "Wall of Omens", "Oust", "Makindi Griffin",
    // blue: merfolk, fliers, tempo
    "Welkin Tern", "Windrider Eel", "Into the Roil", "Living Tsunami", "Roil Elemental", "Sphinx of Jwar Isle", "Sphinx of Lost Truths", "Rite of Replication",
    "Umara Raptor", "Merfolk Seastalkers", "Horizon Drake", "Calcite Snapper", "Tideforce Elemental", "Goliath Sphinx", "Vapor Snare", "Coralhelm Commander",
    "Merfolk Skyscout", "Sea Gate Oracle", "Sphinx of Magosi", "Skywatcher Adept", "Narcolepsy", "Domestication", "Phantasmal Abomination",
    // black: vampires, removal, landfall
    "Vampire Nighthawk", "Bloodghast", "Gatekeeper of Malakir", "Malakir Bloodwitch", "Ob Nixilis, the Fallen", "Hideous End", "Disfigure", "Surrakar Marauder",
    "Guul Draz Specter", "Kalitas, Bloodchief of Ghet", "Halo Hunter", "Kalastria Highborn", "Smother", "Tomb Hex", "Butcher of Malakir", "Abyssal Persecutor",
    "Caustic Crawler", "Drana, Kalastria Bloodchief", "Consuming Vapors", "Nirkana Revenant", "Vendetta", "Last Kiss", "Pawn of Ulamog", "Corpsehatch",
    // red: goblins, landfall, burn
    "Burst Lightning", "Goblin Guide", "Plated Geopede", "Hellkite Charger", "Obsidian Fireheart", "Geyser Glider", "Punishing Fire", "Goblin Bushwhacker",
    "Torch Slinger", "Searing Blaze", "Comet Storm", "Chain Reaction", "Cunning Sparkmage", "Kazuul, Tyrant of the Cliffs", "Mordant Dragon", "Flame Slash",
    "Staggershock", "Forked Bolt", "Conquering Manticore", "Kargan Dragonlord", "Lord of Shatterskull Pass", "Emrakul's Hatcher", "Kiln Fiend",
    // green: landfall, beasts, ramp
    "Rampaging Baloths", "Lotus Cobra", "Territorial Baloth", "Grazing Gladehart", "Baloth Woodcrasher", "Harrow", "Oracle of Mul Daya", "River Boa", "Scute Mob",
    "Turntimber Ranger", "Oran-Rief Survivalist", "Leatherback Baloth", "Bestial Menace", "Avenger of Zendikar", "Wolfbriar Elemental", "Omnath, Locus of Mana",
    "Joraga Warcaller", "Summit Apes", "Vengevine", "Nest Invader", "Kozilek's Predator", "Pelakka Wurm", "Awakening Zone", "Stomper Cub", "Growth Spasm",
    // colourless
    "Adventuring Gear", "Trusty Machete", "Basilisk Collar", "Kitesail", "Lodestone Golem", "Eldrazi Monument", "Everflowing Chalice",
  ],
  boss: {
    // Ulamog's pick: the smaller Eldrazi, and what every colour of Zendikar threw against them
    ulamog: {
      cards: [
        "Ulamog, the Infinite Gyre", "Ulamog's Crusher", "All Is Dust", "Eldrazi Monument",
        "Admonition Angel", "Felidar Sovereign", "Deathless Angel", "Linvala, Keeper of Silence", "Iona, Shield of Emeria", "Emeria Angel",
        "Sphinx of Jwar Isle", "Sphinx of Magosi", "Lorthos, the Tidemaker", "Roil Elemental", "Rite of Replication",
        "Abyssal Persecutor", "Kalitas, Bloodchief of Ghet", "Pestilence Demon", "Drana, Kalastria Bloodchief", "Nirkana Revenant",
        "Hellkite Charger", "Conquering Manticore", "Mordant Dragon", "Obsidian Fireheart", "Comet Storm",
        "Avenger of Zendikar", "Rampaging Baloths", "Vengevine", "Terastodon", "Pelakka Wurm",
      ],
      types: ["Eldrazi", "Angel", "Sphinx", "Demon", "Dragon", "Hydra"],
      mechanics: ["eldrazi", "annihilator", "landfall", "create "],
    },
  },
  eliteRelics: ZENDIKAR_ELITE_RELICS,
  bossRelics: { ulamog: ULAMOG_RELICS },
};

// battlefield backdrops: art of Zendikar's places, dimmed and tinted behind the table
const ENVIRONMENTS: Record<string, Environment> = {
  cliffs: { name: "The sea cliffs of Kabira", art: { name: "Soaring Seacliff", set: "ZEN" }, tint: "#1c2a33", fog: 0.35 },
  volcano: { name: "The burning mountains of Akoum", art: { name: "Valakut, the Molten Pinnacle", set: "ZEN" }, tint: "#331a10", fog: 0.35 },
  depths: { name: "The Halimar shallows", art: { name: "Halimar Depths", set: "WWK" }, tint: "#10282f", fog: 0.5 },
  trail: { name: "The Turntimber trail", art: { name: "Turntimber Grove", set: "ZEN" }, tint: "#1f2a17", fog: 0.45 },
  agadeem: { name: "The crypt of Agadeem", art: { name: "Crypt of Agadeem", set: "ZEN" }, tint: "#1e1a2a", fog: 0.5 },
  vastwood: { name: "The Vastwood", art: { name: "Oran-Rief, the Vastwood", set: "ZEN" }, tint: "#142a1a", fog: 0.5 },
  temple: { name: "The broken hedron prison", art: { name: "Eldrazi Temple", set: "ROE" }, tint: "#2a1f33", fog: 0.4 },
};

// ---- enemies -----------------------------------------------------------------------------------------------------
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "tuktuk", name: "Tuktuk's Blast Crew", title: "Goblins who dig with explosives", tier: "common", archetype: "Goblin rush",
    blurb: "Fast, cheap goblins and burn. They want you dead before the smoke clears; hold the first few turns and they run out of fuel.",
    portrait: { name: "Tuktuk the Explorer", set: "ROE" }, colors: "R", difficulty: 2, life: 17, reward: COMMON, environment: "volcano",
    deck: deck("Tuktuk's Blast Crew", [["Mountain", 13], ["Goblin Guide", 2], ["Goblin Bushwhacker", 2], ["Goblin Shortcutter", 3], ["Goblin Roughrider", 2],
      ["Torch Slinger", 1], ["Tuktuk the Explorer", 1], ["Goblin Ruinblaster", 1], ["Battle-Rattle Shaman", 1], ["Plated Geopede", 1], ["Tuktuk Scrapper", 1], ["Burst Lightning", 2]]),
  }),
  enemy({
    id: "nahiri_kor", name: "The Stoneforge Kor", title: "Rope-walkers with borrowed blades", tier: "common", archetype: "Kor and equipment",
    blurb: "Small, evasive Kor who pick up equipment and become dangerous. Kill the one holding the machete.",
    portrait: { name: "Stoneforge Mystic", set: "WWK" }, colors: "W", difficulty: 2, life: 18, reward: COMMON, environment: "cliffs",
    deck: deck("The Stoneforge Kor", [["Plains", 14], ["Kor Duelist", 2], ["Kor Skyfisher", 2], ["Kor Hookmaster", 2], ["Kor Aeronaut", 2], ["Kor Outfitter", 1],
      ["Cliff Threader", 1], ["Armament Master", 1], ["Kitesail Apprentice", 1], ["Makindi Griffin", 1], ["Trusty Machete", 2], ["Journey to Nowhere", 1]]),
  }),
  enemy({
    id: "thada", name: "Thada Adel's Tidecallers", title: "Merfolk thieves of the Halimar", tier: "common", archetype: "Merfolk tempo",
    blurb: "Fliers and slippery merfolk that hit from where you can't block, while Paralyzing Grasp holds your best creature down.",
    portrait: { name: "Thada Adel, Acquisitor", set: "WWK" }, colors: "U", difficulty: 2, life: 18, reward: COMMON, environment: "depths",
    deck: deck("Thada Adel's Tidecallers", [["Island", 14], ["Welkin Tern", 3], ["Merfolk Observer", 2], ["Windrider Eel", 2], ["Thada Adel, Acquisitor", 1],
      ["Coralhelm Commander", 1], ["Merfolk Skyscout", 1], ["Merfolk Seastalkers", 1], ["Calcite Snapper", 1], ["Enclave Elite", 1], ["Frostwind Invoker", 1], ["Into the Roil", 1], ["Paralyzing Grasp", 1]]),
  }),
  enemy({
    id: "expedition", name: "The Sea Gate Expedition", title: "Adventurers who found you first", tier: "common", archetype: "Allies",
    blurb: "Every Ally that joins makes the others stronger. One is harmless, four are not: break up the party early.",
    portrait: { name: "Kazuul Warlord", set: "ZEN" }, colors: "RG", difficulty: 3, life: 18, reward: COMMON, environment: "trail",
    deck: deck("The Sea Gate Expedition", [["Mountain", 7], ["Forest", 7], ["Oran-Rief Survivalist", 3], ["Highland Berserker", 2], ["Akoum Battlesinger", 2],
      ["Graypelt Hunter", 2], ["Tuktuk Grunts", 2], ["Tajuru Archer", 1], ["Joraga Bard", 1], ["Kazuul Warlord", 1], ["Turntimber Ranger", 1], ["Burst Lightning", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "ob_nixilis", name: "Ob Nixilis, the Fallen", title: "Elite · a planeswalker turned demon", tier: "elite", archetype: "Landfall drain",
    blurb: "Once he walked the planes like you. Now every land he plays costs you life, and when he comes down himself it costs you a lot more.",
    portrait: { name: "Ob Nixilis, the Fallen", set: "ZEN" }, colors: "B", difficulty: 4, life: 19, reward: ELITE, signature: FALLEN_TOLL, environment: "agadeem",
    deck: deck("The Fallen", [["Swamp", 15], ["Ob Nixilis, the Fallen", 1], ["Bloodghast", 2], ["Surrakar Marauder", 2], ["Giant Scorpion", 2], ["Hagra Crocodile", 2],
      ["Vampire Nighthawk", 1], ["Gatekeeper of Malakir", 1], ["Caustic Crawler", 1], ["Halo Hunter", 1], ["Disfigure", 1], ["Hideous End", 1]]),
  }),
  enemy({
    id: "omnath", name: "Omnath, Locus of Mana", title: "Elite · the wild given a shape", tier: "elite", archetype: "Landfall beasts",
    blurb: "Beasts that grow with every land. It starts slowly, so use the time: a Baloth with a few counters is hard to stop.",
    portrait: { name: "Omnath, Locus of Mana", set: "WWK" }, colors: "G", difficulty: 4, life: 19, reward: ELITE, signature: WILD_LOCUS, environment: "vastwood",
    deck: deck("Locus of the Wild", [["Forest", 15], ["Omnath, Locus of Mana", 1], ["Arbor Elf", 1], ["Scute Mob", 1], ["River Boa", 1], ["Grazing Gladehart", 2],
      ["Snapping Creeper", 2], ["Leatherback Baloth", 1], ["Territorial Baloth", 2], ["Baloth Woodcrasher", 1], ["Rampaging Baloths", 1], ["Harrow", 2]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "ulamog", name: "Ulamog's Brood", title: "Boss · the titan under the world", tier: "boss", archetype: "Eldrazi ramp",
    blurb: "Drones and Spawn feed something enormous. Kill the Spawn before they pay for it. At 10 life the prison breaks: more Spawn, and a bigger Eldrazi on its way.",
    portrait: { name: "Ulamog, the Infinite Gyre", set: "ROE" }, colors: "RG", difficulty: 5, life: 24, reward: BOSS, signature: PRISON_BREAKS, environment: "temple",
    deck: deck("Ulamog's Brood", [["Forest", 11], ["Mountain", 5], ["Eldrazi Temple", 1], ["Nest Invader", 2], ["Overgrown Battlement", 3], ["Ondu Giant", 1], ["Growth Spasm", 2],
      ["Kozilek's Predator", 1], ["Emrakul's Hatcher", 2], ["Rapacious One", 1], ["Awakening Zone", 1], ["Flame Slash", 1],
      ["Ulamog's Crusher", 2], ["Artisan of Kozilek", 1], ["Ulamog, the Infinite Gyre", 1]]),
  }),
];

export const ZENDIKAR: Plane = {
  id: P, act: 2, 
  name: "Zendikar",
  tagline: "A wild world that fights back",
  description: "The ground here won't hold still. Mountains hang in the air, forests move overnight, and stone hedrons as big as houses drift over ruins nobody remembers building. Adventurers come for the treasure. Something underneath is waking up.",
  themes: ["landfall", "allies", "equipment", "traps", "ramp", "eldrazi"],
  art: { name: "Emeria, the Sky Ruin", set: "ZEN" },
  cardSets: ["ZEN", "WWK", "ROE"],
  band: 2,
  steps: ["fight", "event", "choice", "event", "shop", "boss", "bossReward", "next"],
  commonEnemies: COMMONS,
  eliteEnemies: ELITES,
  bosses: BOSSES,
  events: ZENDIKAR_EVENTS,
  relicPool: ZENDIKAR_RELICS,
  rewards: REWARDS,
  shop: {
    title: "The Goblin Bazaar",
    art: { name: "Bazaar Trader", set: "WWK" },
    greeting: "\"All real! All found! Nobody using it any more, promise. You want discount? Point at the red tag. You want a story? Costs extra.\"",
    remedy: { name: "Kabira salve", text: "Smells of rope and honey." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...ZENDIKAR_RELICS],
  },
  environments: ENVIRONMENTS,
  accent: "#2f9e8f",
  ambient: "zendikar",
  modifier: ROIL,
  ease: { first: { lifeDelta: -3, cutCards: 3 }, common: { lifeDelta: -2, cutCards: 2 }, elite: { lifeDelta: -2, cutCards: 2 }, boss: { lifeDelta: -4, cutCards: 2 } },
};
export const ZENDIKAR_EXTRA_RELICS = [...ZENDIKAR_ELITE_RELICS, ...ULAMOG_RELICS, FALLEN_TOLL, WILD_LOCUS, PRISON_BREAKS, ...ZENDIKAR_CURSES];
