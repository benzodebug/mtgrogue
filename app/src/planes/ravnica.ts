// RAVNICA, the third plane: one city without an end, and ten guilds of two colours each who share it badly. Multicoloured
// cards matter. Enemy decks are real cards of the first Ravnica block (RAV, GPT, DIS). Relic, curse, modifier and ability
// names and all texts are our own (names checked against Scryfall, 2026-12-29).
import type { Plane, Enemy, RewardConfig, PlaneRewards, Environment } from "./types.ts";
import { RAVNICA_EVENTS } from "./ravnica-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import type { Decklist } from "../decks.ts";
import { setOf } from "../cards.ts";

const P = "ravnica";
const deck = (name: string, cards: [string, number][]): Decklist => ({ name, cards: cards.map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) });

// ---- the plane modifier, relics, curse, enemy abilities ------------------------------------------------------
const FAVOUR: Relic = {
  id: "guildpact_favour", name: "The Guildpact's Favour", rarity: "S", kind: "plane", glyph: "⚖",
  text: "Ravnica: whenever a player casts a multicolored spell, that player gains 2 life (you too).",
  script: [
    // (Static: it just happens, without waiting on the stack at every spell)
    "T:Mode$ SpellCast | ValidCard$ Card.MultiColor | TriggerZones$ Command | Static$ True | Execute$ TrigFavour | TriggerDescription$ Whenever a player casts a multicolored spell, that player gains 2 life.",
    "SVar:TrigFavour:DB$ GainLife | Defined$ TriggeredActivator | LifeAmount$ 2",
  ],
};

// Elite relics: every elite victory gives one.
export const RAVNICA_ELITE_RELICS: Relic[] = [
  {
    id: "tenth_district_curio", name: "Curio of the Tenth District", rarity: "R", tier: "elite", glyph: "❖",
    text: "Whenever you cast your first multicolored spell each turn, draw a card.",
    script: [
      "T:Mode$ SpellCast | ValidCard$ Card.MultiColor | ValidActivatingPlayer$ You | ActivationLimit$ 1 | TriggerZones$ Command | Execute$ TrigDraw | TriggerDescription$ Whenever you cast your first multicolored spell each turn, draw a card.",
      "SVar:TrigDraw:DB$ Draw | Defined$ You | NumCards$ 1",
    ],
  },
  {
    id: "sunhome_warhammer", name: "Sunhome Warhammer", rarity: "R", tier: "elite", glyph: "⚒",
    text: "Attacking creatures you control have first strike.",
    script: ["S:Mode$ Continuous | Affected$ Creature.attacking+YouCtrl | AddKeyword$ First Strike | EffectZone$ Command | Description$ Attacking creatures you control have first strike."],
  },
  {
    id: "obzedat_ledger", name: "The Obzedat's Ledger", rarity: "R", tier: "elite", glyph: "✒",
    text: "At the beginning of your upkeep, your opponent loses 1 life and you gain 1 life.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ At the beginning of your upkeep, your opponent loses 1 life and you gain 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1 | SubAbility$ DBGain",
      "SVar:DBGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
    ],
  },
  {
    id: "rix_maadi_knife", name: "Knife of Rix Maadi", rarity: "R", tier: "elite", glyph: "†",
    text: "Whenever a creature an opponent controls dies, that player loses 2 life.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.OppCtrl | TriggerZones$ Command | Execute$ TrigLose | TriggerDescription$ Whenever a creature an opponent controls dies, that player loses 2 life.",
      "SVar:TrigLose:DB$ LoseLife | Defined$ TriggeredCardController | LifeAmount$ 2",
    ],
  },
];

// Boss relics: every boss victory gives one.
export const FIREMIND_RELICS: Relic[] = [
  {
    id: "mizzium_focus", name: "Mizzium Focus", rarity: "R", tier: "boss", glyph: "✷",
    text: "Whenever you cast an instant or sorcery spell, your opponent loses 2 life.",
    script: [
      "T:Mode$ SpellCast | ValidCard$ Instant,Sorcery | ValidActivatingPlayer$ You | TriggerZones$ Command | Execute$ TrigBurn | TriggerDescription$ Whenever you cast an instant or sorcery spell, your opponent loses 2 life.",
      "SVar:TrigBurn:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 2",
    ],
  },
  {
    id: "ten_guild_lantern", name: "Lantern of the Ten Guilds", rarity: "R", tier: "boss", glyph: "☼", maxLife: 3,
    text: "Your maximum life is 3 higher. Lands you control can be tapped for one mana of any color.",
    script: [
      "S:Mode$ Continuous | Affected$ Land.YouCtrl | AddAbility$ AnyMana | EffectZone$ Command | Description$ Lands you control have \"{T}: Add one mana of any color.\"",
      "SVar:AnyMana:AB$ Mana | Cost$ T | Produced$ Any | Amount$ 1 | SpellDescription$ Add one mana of any color.",
    ],
  },
  {
    id: "parun_seal", name: "Seal of the Paruns", rarity: "R", tier: "boss", glyph: "⬢",
    text: "Multicolored spells you cast cost {1} less.",
    script: ["S:Mode$ ReduceCost | ValidCard$ Card.MultiColor | Type$ Spell | Activator$ You | Amount$ 1 | EffectZone$ Command | Description$ Multicolored spells you cast cost {1} less."],
  },
];

// Ordinary relics: events and the shop.
export const RAVNICA_RELICS: Relic[] = [
  {
    id: "watchmans_whistle", name: "Watchman's Whistle", rarity: "C", glyph: "♪",
    text: "Creatures you control have vigilance.",
    script: ["S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddKeyword$ Vigilance | EffectZone$ Command | Description$ Creatures you control have vigilance."],
  },
  {
    id: "skarrg_war_tusk", name: "Skarrg War Tusk", rarity: "U", glyph: "⋔",
    text: "Creatures you control have trample.",
    script: ["S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddKeyword$ Trample | EffectZone$ Command | Description$ Creatures you control have trample."],
  },
  {
    id: "twofold_crest", name: "Twofold Crest", rarity: "U", glyph: "◐",
    text: "Multicolored creatures you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.MultiColor+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Multicolored creatures you control get +1/+1."],
  },
];

export const RAVNICA_CURSES: Relic[] = [
  {
    id: "unpaid_debt", name: "Unpaid Debt", rarity: "C", curse: true, glyph: "⛓",
    text: "Curse: your opponent starts each duel with a 1/1 white Spirit with flying. It's here to collect.",
    setup: ["DB$ Token | TokenAmount$ 1 | TokenScript$ w_1_1_spirit_flying | TokenOwner$ Opponent"],
  },
];

const STOLEN_THOUGHTS: Relic = {
  id: "stolen_thoughts", name: "Stolen Thoughts", rarity: "S", kind: "signature", glyph: "◌",
  text: "He takes your mind apart: the first time each turn one of his creatures deals combat damage to you, you put the top two cards of your library into your graveyard.",
  script: [
    "T:Mode$ DamageDone | ValidSource$ Creature.YouCtrl | ValidTarget$ Player.Opponent | CombatDamage$ True | ActivationLimit$ 1 | TriggerZones$ Command | Execute$ TrigMill | TriggerDescription$ Whenever a creature you control deals combat damage to an opponent for the first time each turn, that player mills two cards.",
    "SVar:TrigMill:DB$ Mill | Defined$ TriggeredTarget | NumCards$ 2",
  ],
};
const CARNIVAL: Relic = {
  id: "endless_carnival", name: "The Carnival Never Stops", rarity: "S", kind: "signature", glyph: "♠",
  text: "Every death is a show: whenever a creature you control dies, you lose 1 life.",
  script: [
    "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.OppCtrl | TriggerZones$ Command | Execute$ TrigShow | TriggerDescription$ Whenever a creature an opponent controls dies, that player loses 1 life.",
    "SVar:TrigShow:DB$ LoseLife | Defined$ TriggeredCardController | LifeAmount$ 1",
  ],
};
// The boss's second phase: once, when it drops to 10 life or less (built like Zendikar's PRISON_BREAKS).
const FIREMIND_OPENS: Relic = {
  id: "firemind_opens", name: "The Firemind Opens", rarity: "S", kind: "signature", glyph: "✹",
  text: "Second phase: the first time Niv-Mizzet is at 10 life or less, he draws two cards and deals 1 damage to each creature you control.",
  script: [
    "T:Mode$ LifeLost | ValidPlayer$ You | TriggerZones$ Command | LifeTotal$ You | LifeAmount$ LE10 | CheckSVar$ Spent | SVarCompare$ EQ0 | Execute$ TrigOpen | TriggerDescription$ When you're at 10 life or less for the first time, draw two cards and deal 1 damage to each creature your opponents control.",
    "SVar:TrigOpen:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBDraw",
    "SVar:DBDraw:DB$ Draw | Defined$ You | NumCards$ 2 | SubAbility$ DBScorch",
    "SVar:DBScorch:DB$ DamageAll | ValidCards$ Creature.OppCtrl | NumDmg$ 1 | ValidDescription$ each creature your opponents control.",
    "SVar:Spent:Number$0",
  ],
};

// ---- rewards ------------------------------------------------------------------------------------------------------
const COMMON: RewardConfig = { gold: [20, 28], pack: "normal", curated: "normal" };
const ELITE: RewardConfig = { gold: [45, 58], pack: "elite", curated: "elite", relic: "elite" };
const BOSS: RewardConfig = { gold: [90, 110] };

const REWARDS: PlaneRewards = {
  // what makes a card feel like Ravnica
  types: ["Elf", "Spirit", "Goblin", "Weird", "Thrull", "Mutant", "Rogue", "Soldier", "Lizard", "Angel"],
  mechanics: [
    "bloodthirst", "graft", "haunt", "dredge", "transmute", "radiance", "convoke", "replicate", "hellbent", "forecast",
    "multicolored", "was spent to cast", "saproling", "\\+1/\\+1 counter",
  ],
  themeWeight: 2.5,
  packs: {
    normal: { name: "Ravnica booster", art: { name: "Temple Garden", set: "RAV" }, blurb: "5 cards · commons and uncommons", slots: [{ count: 3, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }] },
    elite: {
      name: "Guild-sealed booster",
      art: { name: "Hallowed Fountain", set: "DIS" },
      blurb: "7 cards · one rare slot",
      slots: [{ count: 4, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }, { count: 1, rarity: { R: 0.85, U: 0.15 } }],
    },
  },
  curated: {
    normal: { title: "Choose a card", count: 3, power: [5, 7], rarities: ["C", "U", "R"], highlightWeight: 5 },
    elite: { title: "Choose a prize", count: 3, power: [6, 9], rarities: ["U", "R", "M"], highlightWeight: 5 },
    rare: { title: "Choose a rare", count: 3, power: [6, 8], rarities: ["R", "M"], highlightWeight: 4 },
  },
  highlights: [
    // the ten guilds
    "Azorius First-Wing", "Azorius Guildmage", "Sky Hussar", "Windreaver", "Pride of the Clouds", "Isperia the Inscrutable", "Grand Arbiter Augustin IV",
    "Dimir Cutpurse", "Moroii", "Dimir Guildmage", "Dimir Doppelganger", "Szadek, Lord of Secrets",
    "Rakdos Guildmage", "Gobhobbler Rats", "Hellhole Rats", "Wrecking Ball", "Lyzolda, the Blood Witch", "Anthem of Rakdos", "Avatar of Discord",
    "Burning-Tree Shaman", "Scab-Clan Mauler", "Giant Solifuge", "Rumbling Slum", "Streetbreaker Wurm", "Gruul Guildmage", "Borborygmos",
    "Watchwolf", "Loxodon Hierarch", "Selesnya Guildmage", "Selesnya Evangel", "Glare of Subdual", "Tolsimir Wolfblood", "Phytohydra",
    "Mortify", "Blind Hunter", "Agent of Masks", "Orzhov Guildmage", "Orzhov Pontiff", "Teysa, Orzhov Scion", "Ghost Council of Orzhova", "Angel of Despair",
    "Electrolyze", "Gelectrode", "Wee Dragonauts", "Izzet Chronarch", "Izzet Guildmage", "Niv-Mizzet, the Firemind",
    "Putrefy", "Golgari Rotwurm", "Shambling Shell", "Vulturous Zombie", "Golgari Guildmage", "Grave-Shell Scarab", "Gleancrawler",
    "Lightning Helix", "Skyknight Legionnaire", "Boros Swiftblade", "Boros Guildmage", "Flame-Kin Zealot", "Sunhome Enforcer", "Agrus Kos, Wojek Veteran", "Firemane Angel",
    "Trygon Predator", "Coiling Oracle", "Plaxcaster Frogling", "Assault Zeppelid", "Omnibian", "Simic Sky Swallower", "Experiment Kraj",
    // white
    "Faith's Fetters", "Wakestone Gargoyle", "Mistral Charger", "Veteran Armorer", "Belfry Spirit", "Twilight Drover", "Hunted Lammasu", "Condemn", "Oathsworn Giant", "Celestial Ancient", "Blazing Archon",
    // blue
    "Remand", "Compulsive Research", "Court Hussar", "Repeal", "Drake Familiar", "Cerulean Sphinx", "Belltower Sphinx", "Vedalken Dismisser", "Stratozeppelid", "Halcyon Glaze", "Tidespout Tyrant", "Spell Snare",
    // black
    "Dark Confidant", "Last Gasp", "Seal of Doom", "Keening Banshee", "Stinkweed Imp", "Skeletal Vampire", "Abyssal Nocturnus", "Ribbons of Night", "Daggerclaw Imp", "Vigor Mortis", "Orzhov Euthanist", "Helldozer",
    // red
    "Char", "Seal of Fire", "Demonfire", "Hunted Dragon", "Rakdos Pit Dragon", "Skarrgan Firebird", "Cackling Flames", "Galvanic Arc", "Stalking Vengeance", "Viashino Fangtail", "Greater Forgeling", "Molten Sentry",
    // green
    "Vinelasher Kudzu", "Silhana Ledgewalker", "Dryad Sophisticate", "Civic Wayfinder", "Farseek", "Moldervine Cloak", "Carven Caryatid", "Cytoplast Root-Kin", "Doubling Season", "Protean Hulk", "Scion of the Wild", "Siege Wurm",
    "Bramble Elemental", "Indrik Stomphowler", "Ursapine", "Fists of Ironwood",
  ],
  boss: {
    // Niv-Mizzet's hoard: himself, and what the other guilds' champions left behind
    niv_mizzet: {
      cards: [
        "Niv-Mizzet, the Firemind", "Djinn Illuminatus", "Isperia the Inscrutable", "Szadek, Lord of Secrets", "Rakdos the Defiler", "Borborygmos", "Chorus of the Conclave",
        "Angel of Despair", "Ghost Council of Orzhova", "Gleancrawler", "Razia, Boros Archangel", "Firemane Angel", "Experiment Kraj", "Simic Sky Swallower",
        "Blazing Archon", "Celestial Ancient", "Hunted Lammasu", "Cerulean Sphinx", "Tidespout Tyrant", "Sky Swallower",
        "Skeletal Vampire", "Helldozer", "Dark Confidant", "Hunted Dragon", "Rakdos Pit Dragon", "Skarrgan Firebird", "Living Inferno",
        "Protean Hulk", "Doubling Season", "Primordial Sage", "Ursapine",
      ],
      types: ["Dragon", "Angel", "Sphinx", "Demon", "Vampire", "Avatar"],
      mechanics: ["whenever you draw", "instant or sorcery", "damage to any target", "flying"],
    },
  },
  eliteRelics: RAVNICA_ELITE_RELICS,
  bossRelics: { niv_mizzet: FIREMIND_RELICS },
};

// battlefield backdrops: art of the guilds' halls, dimmed and tinted behind the table
const ENVIRONMENTS: Record<string, Environment> = {
  skarrg: { name: "The rubble of Skarrg", art: { name: "Skarrg, the Rage Pits", set: "GPT" }, tint: "#33200f", fog: 0.4 },
  sunhome: { name: "The parade ground of Sunhome", art: { name: "Sunhome, Fortress of the Legion", set: "RAV" }, tint: "#33261a", fog: 0.35 },
  orzhova: { name: "The nave of Orzhova", art: { name: "Orzhova, the Church of Deals", set: "GPT" }, tint: "#25222b", fog: 0.45 },
  novijen: { name: "The tanks of Novijen", art: { name: "Novijen, Heart of Progress", set: "DIS" }, tint: "#12302c", fog: 0.45 },
  duskmantle: { name: "The halls of Duskmantle", art: { name: "Duskmantle, House of Shadow", set: "RAV" }, tint: "#161a30", fog: 0.5 },
  rix_maadi: { name: "The revels of Rix Maadi", art: { name: "Rix Maadi, Dungeon Palace", set: "DIS" }, tint: "#351210", fog: 0.4 },
  nivix: { name: "The aerie of Nivix", art: { name: "Nivix, Aerie of the Firemind", set: "GPT" }, tint: "#2a1a33", fog: 0.35 },
};

// ---- enemies -----------------------------------------------------------------------------------------------------
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "gruul_clans", name: "The Burning Tree Clan", title: "Gruul · the ones the city forgot", tier: "common", archetype: "Bloodthirst",
    blurb: "Whatever hits you first makes everything after it bigger. Block early, even badly: on a turn where you take no damage, their warriors stay small.",
    portrait: { name: "Burning-Tree Shaman", set: "GPT" }, colors: "RG", difficulty: 3, life: 17, reward: COMMON, environment: "skarrg",
    deck: deck("The Burning Tree Clan", [["Mountain", 7], ["Forest", 7], ["Scab-Clan Mauler", 3], ["Skarrgan Pit-Skulk", 2], ["Tin Street Hooligan", 2], ["Burning-Tree Bloodscale", 2],
      ["Gruul Scrapper", 2], ["Burning-Tree Shaman", 1], ["Bloodscale Prowler", 1], ["Ghor-Clan Savage", 1], ["Streetbreaker Wurm", 1], ["Seal of Fire", 1]]),
  }),
  enemy({
    id: "boros_legion", name: "The Wojek Patrol", title: "Boros · law, order and a sword", tier: "common", archetype: "Aggressive soldiers",
    blurb: "Small soldiers who attack together and hit first, with a few in the air. They hit hard but break easily: trade creatures whenever they let you.",
    portrait: { name: "Boros Swiftblade", set: "RAV" }, colors: "RW", difficulty: 2, life: 17, reward: COMMON, environment: "sunhome",
    deck: deck("The Wojek Patrol", [["Plains", 7], ["Mountain", 7], ["Boros Recruit", 2], ["Thundersong Trumpeter", 2], ["Boros Swiftblade", 2], ["Veteran Armorer", 2], ["Skyknight Legionnaire", 2],
      ["Sell-Sword Brute", 1], ["Nightguard Patrol", 1], ["Sunhome Enforcer", 1], ["Flame-Kin Zealot", 1], ["Screeching Griffin", 1], ["Lightning Helix", 1]]),
  }),
  enemy({
    id: "orzhov_church", name: "Teysa's Collectors", title: "Orzhov · the church of deals", tier: "common", archetype: "Drain and fliers",
    blurb: "They take a little of your life every turn and call it interest. Don't let it drag on: a long duel belongs to the church.",
    portrait: { name: "Teysa, Orzhov Scion", set: "GPT" }, colors: "WB", difficulty: 3, life: 18, reward: COMMON, environment: "orzhova",
    deck: deck("Teysa's Collectors", [["Swamp", 8], ["Plains", 7], ["Mourning Thrull", 3], ["Blind Hunter", 2], ["Ostiary Thrull", 2], ["Orzhov Guildmage", 1], ["Teysa, Orzhov Scion", 1],
      ["Souls of the Faultless", 1], ["Shrieking Grotesque", 1], ["Agent of Masks", 1], ["Belfry Spirit", 1], ["Douse in Gloom", 1], ["Mortify", 1]]),
  }),
  enemy({
    id: "simic_combine", name: "The Simic Combine", title: "Simic · nature, improved", tier: "common", archetype: "Graft",
    blurb: "Creatures made of counters, handed on from one to the next. Kill them while the counters are still spread out, before one of them collects the lot.",
    portrait: { name: "Cytoplast Root-Kin", set: "DIS" }, colors: "GU", difficulty: 2, life: 18, reward: COMMON, environment: "novijen",
    deck: deck("The Simic Combine", [["Forest", 8], ["Island", 6], ["Simic Initiate", 2], ["Aquastrand Spider", 2], ["Coiling Oracle", 2], ["Sporeback Troll", 2], ["Simic Ragworm", 2],
      ["Vigean Hydropon", 1], ["Plaxcaster Frogling", 1], ["Cytoplast Root-Kin", 1], ["Assault Zeppelid", 1], ["Helium Squirter", 1], ["Snapping Drake", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "szadek", name: "Szadek, Lord of Secrets", title: "Elite · the guild that doesn't exist", tier: "elite", archetype: "Evasive thieves",
    blurb: "Officially there is no tenth guild. Its agents slip past your blockers, and every turn they reach you, two cards of your library are gone. Run out of cards and you've lost, whatever your life says.",
    portrait: { name: "Szadek, Lord of Secrets", set: "RAV" }, colors: "UB", difficulty: 4, life: 19, reward: ELITE, signature: STOLEN_THOUGHTS, environment: "duskmantle",
    deck: deck("House Dimir", [["Island", 8], ["Swamp", 7], ["Dimir Infiltrator", 2], ["Surveilling Sprite", 2], ["Lurking Informant", 2], ["Dimir Cutpurse", 2], ["Roofstalker Wight", 1],
      ["Stinkweed Imp", 1], ["Keening Banshee", 1], ["Moroii", 1], ["Vedalken Dismisser", 1], ["Last Gasp", 1], ["Szadek, Lord of Secrets", 1]]),
  }),
  enemy({
    id: "lyzolda", name: "Lyzolda, the Blood Witch", title: "Elite · mistress of the revels", tier: "elite", archetype: "Reckless carnival",
    blurb: "The cult of Rakdos throws its hand, its friends and itself at you. Every creature you lose costs you life as well, so don't trade the small ones away for nothing.",
    portrait: { name: "Lyzolda, the Blood Witch", set: "DIS" }, colors: "BR", difficulty: 4, life: 19, reward: ELITE, signature: CARNIVAL, environment: "rix_maadi",
    deck: deck("The Revels", [["Swamp", 8], ["Mountain", 7], ["Gobhobbler Rats", 2], ["Rakdos Ickspitter", 2], ["Hellhole Rats", 2], ["Lyzolda, the Blood Witch", 1], ["Rakdos Guildmage", 1],
      ["Jagged Poppet", 1], ["Frenzied Goblin", 1], ["Sadistic Augermage", 1], ["Demon's Jester", 1], ["Slaughterhouse Bouncer", 1], ["Seal of Fire", 1], ["Last Gasp", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "niv_mizzet", name: "Niv-Mizzet, the Firemind", title: "Boss · the cleverest dragon alive", tier: "boss", archetype: "Izzet spells",
    blurb: "Small creatures that sting, spells that burn, and a dragon who turns every card he draws into fire. Keep an answer for him. At 10 life his mind opens: two more cards, and a wave of heat over your side.",
    portrait: { name: "Niv-Mizzet, the Firemind", set: "GPT" }, colors: "UR", difficulty: 5, life: 24, reward: BOSS, signature: FIREMIND_OPENS, environment: "nivix",
    deck: deck("The Firemind", [["Island", 8], ["Mountain", 8], ["Wee Dragonauts", 3], ["Gelectrode", 2], ["Petrahydrox", 2], ["Steamcore Weird", 2], ["Izzet Guildmage", 1], ["Izzet Chronarch", 1],
      ["Tibor and Lumia", 1], ["Ogre Savant", 1], ["Snapping Drake", 1], ["Electrolyze", 1], ["Char", 1], ["Cackling Flames", 1], ["Compulsive Research", 1], ["Niv-Mizzet, the Firemind", 1]]),
  }),
];

export const RAVNICA: Plane = {
  id: P, act: 3, 
  name: "Ravnica",
  tagline: "One city, ten guilds, no edge",
  description: "The whole world is a city. There are streets on top of streets, and towers built on the roofs of older towers. Ten guilds run it between them under an ancient treaty, and each of them has already noticed you.",
  themes: ["multicolored", "guilds", "counters", "drain", "spells"],
  art: { name: "Vitu-Ghazi, the City-Tree", set: "RAV" },
  cardSets: ["RAV", "GPT", "DIS"],
  band: 2,
  steps: ["fight", "event", "choice", "event", "shop", "boss", "bossReward", "next"],
  commonEnemies: COMMONS,
  eliteEnemies: ELITES,
  bosses: BOSSES,
  events: RAVNICA_EVENTS,
  relicPool: RAVNICA_RELICS,
  rewards: REWARDS,
  shop: {
    title: "The Tin Street Broker",
    art: { name: "Spawnbroker", set: "RAV" },
    greeting: "\"Licensed by four guilds and wanted by three. Look as long as you like. Looking is free until sundown.\"",
    remedy: { name: "Sanctuary honey", text: "From bees that sing in harmony." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...RAVNICA_RELICS],
  },
  environments: ENVIRONMENTS,
  accent: "#c08a3e",
  ambient: "ravnica",
  modifier: FAVOUR,
  ease: { first: { lifeDelta: -3, cutCards: 3 }, common: { lifeDelta: -2, cutCards: 2 }, elite: { lifeDelta: -2, cutCards: 2 }, boss: { lifeDelta: -4, cutCards: 2 } },
};
export const RAVNICA_EXTRA_RELICS = [...RAVNICA_ELITE_RELICS, ...FIREMIND_RELICS, STOLEN_THOUGHTS, CARNIVAL, FIREMIND_OPENS, ...RAVNICA_CURSES];
