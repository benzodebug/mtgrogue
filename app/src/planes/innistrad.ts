// INNISTRAD, the first plane: gothic horror. Vampires, werewolves, zombies, demons, churches; graveyard, sacrifice,
// death triggers and life manipulation. Enemy decks are real Innistrad-block cards (Forge plays them all,
// test/support-check.ts). Relic, curse, modifier and ability names are our own (checked against Scryfall and the
// original game's content, 2026-12-28); event texts are our own.
import type { Plane, Enemy, GameEvent, RewardConfig, EventCtx, PlaneRewards, Environment } from "./types.ts";
import { MORE_EVENTS, alreadyCursed } from "./innistrad-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import type { Decklist } from "../decks.ts";
import { cardInfo, setOf, majorType, powerOf } from "../cards.ts";

const P = "innistrad";
// (a name listed twice is merged into one entry)
const deck = (name: string, cards: [string, number][]): Decklist => {
  const m = new Map<string, number>();
  for (const [n, k] of cards) m.set(n, (m.get(n) ?? 0) + k);
  return { name, cards: [...m].map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) };
};

// ---- the plane modifier, relics, curse, enemy abilities ------------------------------------------------------
const CRIMSON_MOON: Relic = {
  id: "crimson_moon", name: "Night of the Crimson Moon", rarity: "S", kind: "plane", glyph: "☾",
  text: "Innistrad: all Vampires get +1/+0 and all Zombies get +0/+1 (yours too).",
  script: [
    "S:Mode$ Continuous | Affected$ Creature.Vampire | AddPower$ 1 | EffectZone$ Command | Description$ All Vampires get +1/+0.",
    "S:Mode$ Continuous | Affected$ Creature.Zombie | AddToughness$ 1 | EffectZone$ Command | Description$ All Zombies get +0/+1.",
  ],
};

// Elite relics: every elite victory gives one (never from events or shops).
export const INNISTRAD_ELITE_RELICS: Relic[] = [
  {
    id: "bloodstained_sigil", name: "Bloodstained Sigil", rarity: "R", tier: "elite", glyph: "⚱",
    text: "Vampires you control get +1/+0 and have lifelink.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Vampire+YouCtrl | AddPower$ 1 | AddKeyword$ Lifelink | EffectZone$ Command | Description$ Vampires you control get +1/+0 and have lifelink."],
  },
  {
    id: "necromantic_grimoire", name: "Necromantic Grimoire", rarity: "R", tier: "elite", glyph: "✠",
    text: "At the beginning of your end step, if a creature died this turn, draw a card.",
    script: [
      "T:Mode$ Phase | Phase$ End of Turn | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ GE1 | Execute$ TrigDraw | TriggerDescription$ At the beginning of your end step, if a creature died this turn, draw a card.",
      "SVar:TrigDraw:DB$ Draw | Defined$ You | NumCards$ 1",
      "SVar:X:Count$Morbid.1.0",
    ],
  },
  {
    id: "howlmoon_totem", name: "Howlmoon Totem", rarity: "R", tier: "elite", glyph: "☽",
    text: "Whenever a creature you control transforms, put a +1/+1 counter on it and you gain 2 life.",
    script: [
      "T:Mode$ Transformed | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | Execute$ TrigGrow | TriggerDescription$ Whenever a creature you control transforms, put a +1/+1 counter on it and you gain 2 life.",
      "SVar:TrigGrow:DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 1 | SubAbility$ DBGain",
      "SVar:DBGain:DB$ GainLife | Defined$ You | LifeAmount$ 2",
    ],
  },
  {
    id: "cathars_oath", name: "Cathar's Oath", rarity: "R", tier: "elite", glyph: "✙",
    text: "Humans you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Human+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Humans you control get +1/+1."],
  },
];

// Boss relics (per boss): every boss victory gives one; they shape the rest of the run.
export const GRISELBRAND_RELICS: Relic[] = [
  {
    id: "demonlord_ledger", name: "Ledger of the Demonlord", rarity: "R", tier: "boss", glyph: "⛧",
    text: "At the beginning of your upkeep, if you have 10 or more life, you may pay 2 life. If you do, draw a card.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ GE10 | OptionalDecider$ You | Execute$ TrigDraw | TriggerDescription$ At the beginning of your upkeep, if you have 10 or more life, you may pay 2 life. If you do, draw a card.",
      "SVar:TrigDraw:AB$ Draw | Cost$ PayLife<2> | Defined$ You | NumCards$ 1",
      "SVar:X:Count$YourLifeTotal",
    ],
  },
  {
    id: "helvault_shard", name: "Shard of the Helvault", rarity: "R", tier: "boss", glyph: "◈", maxLife: 5, startLife: 2,
    text: "Your maximum life for the rest of the run is 5 higher, and you start each duel with 2 more life.",
  },
  {
    id: "gravecallers_bell", name: "Gravecaller's Bell", rarity: "R", tier: "boss", glyph: "🔔",
    text: "Whenever a nontoken creature you control dies, create a tapped 2/2 black Zombie creature token.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.nonToken+YouCtrl | TriggerZones$ Command | Execute$ TrigRise | TriggerDescription$ Whenever a nontoken creature you control dies, create a tapped 2/2 black Zombie creature token.",
      "SVar:TrigRise:DB$ Token | TokenAmount$ 1 | TokenScript$ b_2_2_zombie | TokenOwner$ You | TokenTapped$ True",
    ],
  },
];

// Ordinary relics: events and shops.
export const INNISTRAD_RELICS: Relic[] = [
  {
    id: "cursed_reliquary", name: "Cursed Reliquary", rarity: "U", needs: "sacrifice (a|an|another|two|x) ", glyph: "⚰",
    text: "Whenever you sacrifice a creature, each opponent loses 1 life and you gain 1 life.",
    script: [
      "T:Mode$ Sacrificed | ValidCard$ Creature.YouCtrl | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever you sacrifice a creature, each opponent loses 1 life and you gain 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1 | SubAbility$ DBGain",
      "SVar:DBGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
    ],
  },
  {
    id: "moonsilver_charm", name: "Moonsilver Charm", rarity: "U", needs: "werewolf|wolf", glyph: "◐",
    text: "Werewolves and Wolves you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Werewolf+YouCtrl,Creature.Wolf+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Werewolves and Wolves you control get +1/+1."],
  },
  {
    id: "gravedust_pouch", name: "Gravedust Pouch", rarity: "U", needs: "zombie", glyph: "☗",
    text: "Zombies you control get +1/+0.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Zombie+YouCtrl | AddPower$ 1 | EffectZone$ Command | Description$ Zombies you control get +1/+0."],
  },
];
const relic = (id: string) => INNISTRAD_RELICS.find((r) => r.id === id)!;

export const INNISTRAD_CURSES: Relic[] = [
  { id: "graveyard_chill", name: "Graveyard Chill", rarity: "C", curse: true, glyph: "❄", startLife: -2, text: "Curse: you start each duel with 2 less life." },
];

const VOLDAREN_FEAST: Relic = {
  id: "voldaren_feast", name: "Voldaren Feast", rarity: "S", kind: "signature", glyph: "♛",
  text: "Olivia's court: whenever a creature you control dies, each of her Vampires gets a +1/+1 counter.",
  script: [
    "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.OppCtrl | TriggerZones$ Command | Execute$ TrigFeast | TriggerDescription$ Whenever a creature an opponent controls dies, put a +1/+1 counter on each Vampire you control.",
    "SVar:TrigFeast:DB$ PutCounterAll | ValidCards$ Vampire.YouCtrl | CounterType$ P1P1 | CounterNum$ 1",
  ],
};
const MIKAEUS_BLESSING: Relic = {
  id: "mikaeus_blessing", name: "Mikaeus's Blessing", rarity: "S", kind: "signature", glyph: "✚",
  text: "The Lunarch's dark gift: whenever one of his nontoken Zombies dies, he makes a tapped 2/2 Zombie.",
  script: [
    "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.Zombie+nonToken+YouCtrl | TriggerZones$ Command | Execute$ TrigRise | TriggerDescription$ Whenever a nontoken Zombie you control dies, create a tapped 2/2 black Zombie creature token.",
    "SVar:TrigRise:DB$ Token | TokenAmount$ 1 | TokenScript$ b_2_2_zombie | TokenOwner$ You | TokenTapped$ True",
  ],
};
// The boss's second phase: once, when it drops to 10 life or less (then the ability leaves the table).
const DEMONLORD_PACT: Relic = {
  id: "demonlord_pact", name: "Pact of the Demonlord", rarity: "S", kind: "signature", glyph: "⛧",
  text: "Second phase: the first time Griselbrand's master is at 10 life or less, they draw two cards and a creature card returns from their graveyard to the battlefield.",
  script: [
    "T:Mode$ LifeLost | ValidPlayer$ You | TriggerZones$ Command | LifeTotal$ You | LifeAmount$ LE10 | CheckSVar$ Spent | SVarCompare$ EQ0 | Execute$ TrigPact | TriggerDescription$ When you're at 10 life or less for the first time, draw two cards and return a creature card from your graveyard to the battlefield.",
    "SVar:TrigPact:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBDraw",
    "SVar:DBDraw:DB$ Draw | Defined$ You | NumCards$ 2 | SubAbility$ DBReturn",
    "SVar:DBReturn:DB$ ChangeZone | Origin$ Graveyard | Destination$ Battlefield | ChangeType$ Creature.YouOwn | ChangeNum$ 1 | Hidden$ True | Mandatory$ True",
    "SVar:Spent:Number$0",
  ],
};

// ---- rewards ------------------------------------------------------------------------------------------------------
// normal: a booster + a curated pick; elite: a premium booster + a stronger pick + a relic (guaranteed);
// boss: gold here, its card pick and relic in the plane's bossReward step (rewards.boss / rewards.bossRelics)
const COMMON: RewardConfig = { gold: [18, 26], pack: "normal", curated: "normal" };
const ELITE: RewardConfig = { gold: [42, 55], pack: "elite", curated: "elite", relic: "elite" };
const BOSS: RewardConfig = { gold: [80, 100] };

const REWARDS: PlaneRewards = {
  // what makes a card feel like Innistrad
  types: ["Vampire", "Werewolf", "Wolf", "Zombie", "Spirit", "Demon", "Angel", "Human", "Horror", "Devil", "Skeleton"],
  mechanics: [
    "graveyard", "flashback", "morbid", "undying", "transform", "sacrifice", "fateful hour", "miracle",
    "return target creature card", "lifelink", "pay \\d+ life", "loses? \\d+ life", "dies",
  ],
  themeWeight: 2.5,
  packs: {
    normal: { name: "Innistrad booster", art: { name: "Moorland Haunt", set: "ISD" }, blurb: "5 cards · commons and uncommons", slots: [{ count: 3, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }] },
    elite: {
      name: "Blood-sealed booster",
      art: { name: "Stensia Bloodhall", set: "ISD" },
      blurb: "7 cards · one rare or mythic slot",
      slots: [{ count: 4, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }, { count: 1, rarity: { R: 0.6, M: 0.15, U: 0.25 } }],
    },
  },
  curated: {
    normal: { title: "Choose a card", count: 3, power: [5, 7], rarities: ["C", "U", "R"], highlightWeight: 4 },
    elite: { title: "Choose a prize", count: 3, power: [6, 9], rarities: ["U", "R", "M"], highlightWeight: 4 },
    rare: { title: "Choose a rare", count: 3, power: [6, 8], rarities: ["R", "M"], highlightWeight: 3 },
  },
  // the plane's standouts (missing or unsupported names are skipped; test/plane-check.ts lists them)
  highlights: [
    // white: humans, spirits, cathars
    "Champion of the Parish", "Fiend Hunter", "Midnight Haunting", "Doomed Traveler", "Mentor of the Meek", "Silverblade Paladin",
    "Geist-Honored Monk", "Chapel Geist", "Voiceless Spirit", "Lingering Souls", "Seraph of Dawn", "Restoration Angel",
    "Banishing Stroke", "Smite the Monstrous", "Thalia, Guardian of Thraben", "Elgaud Inquisitor", "Gather the Townsfolk", "Cathedral Sanctifier",
    // blue: skaabs, spirits, flashback
    "Delver of Secrets", "Snapcaster Mage", "Stitched Drake", "Moon Heron", "Claustrophobia", "Forbidden Alchemy", "Think Twice",
    "Fettergeist", "Stormbound Geist", "Nephalia Smuggler", "Deadeye Navigator", "Latch Seeker", "Murder of Crows", "Skaab Ruinator",
    "Makeshift Mauler", "Dissipate", "Frightful Delusion",
    // black: vampires, zombies, removal, reanimation
    "Bloodline Keeper", "Falkenrath Noble", "Vampire Interloper", "Diregraf Ghoul", "Gravecrawler", "Geralf's Messenger", "Tragic Slip",
    "Victim of Night", "Dead Weight", "Bloodgift Demon", "Unburial Rites", "Ghoulraiser", "Highborn Ghoul", "Undying Evil", "Death Wind",
    "Gloom Surgeon", "Skirsdag High Priest", "Corpse Lunge", "Mikaeus, the Unhallowed", "Moan of the Unhallowed",
    // red: vampires, werewolves, burn
    "Brimstone Volley", "Bloodcrazed Neonate", "Kruin Outlaw", "Reckless Waif", "Instigator Gang", "Devil's Play", "Geistflame",
    "Stromkirk Noble", "Pillar of Flame", "Village Ironsmith", "Hellrider", "Zealous Conscripts", "Lightning Mauler", "Thunderous Wrath",
    "Bonfire of the Damned", "Night Revelers",
    // green: werewolves, wolves, spiders
    "Daybreak Ranger", "Ambush Viper", "Villagers of Estwald", "Travel Preparations", "Prey Upon", "Mayor of Avabruck", "Wolfir Silverheart",
    "Avacyn's Pilgrim", "Festerhide Boar", "Grizzled Outcasts", "Darkthicket Wolf", "Gatstaf Shepherd", "Briarpack Alpha", "Kessig Cagebreakers",
    "Wild Hunger", "Gravetiller Wurm", "Hunger of the Howlpack", "Spider Spawning", "Ghoultree", "Wolfir Avenger",
    // two colours
    "Olivia Voldaren", "Falkenrath Aristocrat", "Huntmaster of the Fells", "Geist of Saint Traft", "Drogskol Captain", "Grimgrin, Corpse-Born",
    "Havengul Lich", "Stromkirk Captain", "Immerwolf", "Drogskol Reaver",
  ],
  boss: {
    // Griselbrand's pick: his demons and the angels of Avacyn's return (so every colour has something), reanimation and pacts
    griselbrand: {
      cards: [
        "Griselbrand", "Bloodgift Demon", "Harvester of Souls", "Reaper from the Abyss", "Demonic Taskmaster", "Demonlord of Ashmouth",
        "Unburial Rites", "Exquisite Blood", "Requiem Angel", "Restoration Angel", "Herald of War", "Angel of Jubilation",
        "Emancipation Angel", "Seraph of Dawn", "Gisela, Blade of Goldnight", "Bruna, Light of Alabaster", "Sigarda, Host of Herons",
        "Avacyn, Angel of Hope", "Malignus", "Bonfire of the Damned", "Craterhoof Behemoth", "Wolfir Silverheart",
        "Deadeye Navigator", "Temporal Mastery",
      ],
      types: ["Demon", "Angel"],
      mechanics: ["return target creature card", "sacrifice", "pay \\d+ life", "draw"],
    },
  },
  eliteRelics: INNISTRAD_ELITE_RELICS,
  bossRelics: { griselbrand: GRISELBRAND_RELICS },
};

// battlefield backdrops: art of Innistrad's places, dimmed and tinted behind the table
const ENVIRONMENTS: Record<string, Environment> = {
  moor: { name: "The moonlit moors", art: { name: "Moorland Haunt", set: "ISD" }, tint: "#1b2430", fog: 0.5 },
  cemetery: { name: "A haunted cemetery", art: { name: "Haunted Fengraf", set: "DKA" }, tint: "#1d2221", fog: 0.7 },
  village: { name: "An abandoned village", art: { name: "Gavony Township", set: "ISD" }, tint: "#2a2219", fog: 0.4 },
  forest: { name: "The Kessig woods", art: { name: "Kessig Wolf Run", set: "ISD" }, tint: "#18231a", fog: 0.6 },
  castle: { name: "A vampire castle", art: { name: "Stensia Bloodhall", set: "ISD" }, tint: "#2a1518", fog: 0.35 },
  cathedral: { name: "A ruined cathedral", art: { name: "Seraph Sanctuary", set: "AVR" }, tint: "#241a22", fog: 0.45 },
};

// ---- enemies -----------------------------------------------------------------------------------------------------
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "gisa", name: "Gisa's Ghoulhorde", title: "The ghoulcaller's shambling army", tier: "common", archetype: "Zombie swarm",
    blurb: "Cheap Zombies that keep coming back: Gravecrawler, Ghoulraiser and Moan of the Unhallowed refill the ranks from the graveyard.",
    portrait: { name: "Ghoulcaller Gisa", set: "C14" }, colors: "B", difficulty: 1, life: 16, reward: COMMON, environment: "cemetery",    deck: deck("Gisa's Ghoulhorde", [["Swamp", 14], ["Diregraf Ghoul", 3], ["Walking Corpse", 3], ["Typhoid Rats", 2], ["Ghoulraiser", 2],
      ["Gravecrawler", 2], ["Crypt Creeper", 1], ["Moan of the Unhallowed", 2], ["Dead Weight", 1]]),
  }),
  enemy({
    id: "geralf", name: "Geralf's Stitchworks", title: "The stitcher's patchwork horrors", tier: "common", archetype: "Self-mill skaabs",
    blurb: "Geralf fills his own graveyard to build huge skaabs from it: slow to start, then very large.",
    portrait: { name: "Stitcher Geralf", set: "C14" }, colors: "U", difficulty: 2, life: 16, reward: COMMON, environment: "moor",    deck: deck("Geralf's Stitchworks", [["Island", 14], ["Armored Skaab", 3], ["Screeching Skaab", 2], ["Makeshift Mauler", 2], ["Stitched Drake", 2],
      ["Moon Heron", 2], ["Headless Skaab", 1], ["Forbidden Alchemy", 2], ["Claustrophobia", 1], ["Grasp of Phantoms", 1]]),
  }),
  enemy({
    id: "thalia", name: "Thalia's Cathars", title: "Thraben's monster hunters", tier: "common", archetype: "Humans and spirits",
    blurb: "Small humans and flying spirits; Smite the Monstrous and Fiend Hunter deal with your biggest creature.",
    portrait: { name: "Thalia, Guardian of Thraben", set: "DKA" }, colors: "W", difficulty: 2, life: 16, reward: COMMON, environment: "village",
    deck: deck("Thalia's Cathars", [["Plains", 14], ["Doomed Traveler", 3], ["Chapel Geist", 2], ["Voiceless Spirit", 2], ["Avacynian Priest", 2],
      ["Elder Cathar", 1], ["Slayer of the Wicked", 1], ["Thalia, Guardian of Thraben", 1], ["Fiend Hunter", 1], ["Smite the Monstrous", 1],
      ["Rebuke", 1], ["Bonds of Faith", 1]]),
  }),
  enemy({
    id: "kessig_pack", name: "The Kessig Pack", title: "Werewolves of the haunted woods", tier: "common", archetype: "Werewolf aggression",
    blurb: "Villagers by day, wolves by night: if a turn passes without a spell, they transform into much bigger beasts.",
    portrait: { name: "Mayor of Avabruck", set: "ISD" }, colors: "RG", difficulty: 2, life: 16, reward: COMMON, environment: "forest",    deck: deck("The Kessig Pack", [["Mountain", 7], ["Forest", 7], ["Village Ironsmith", 2], ["Gatstaf Shepherd", 2], ["Reckless Waif", 1],
      ["Darkthicket Wolf", 2], ["Grizzled Outcasts", 1], ["Villagers of Estwald", 2], ["Kessig Wolf", 2], ["Ambush Viper", 1],
      ["Night Revelers", 1], ["Brimstone Volley", 1], ["Moonmist", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "olivia", name: "Olivia Voldaren", title: "Elite · mistress of the Voldaren bloodline", tier: "elite", archetype: "Vampire tribal",
    blurb: "A Vampire court that grows on blood: every creature of yours that dies makes all her Vampires stronger.",
    portrait: { name: "Olivia Voldaren", set: "ISD" }, colors: "BR", difficulty: 4, life: 17, reward: ELITE, signature: VOLDAREN_FEAST, environment: "castle",
    deck: deck("Voldaren Court", [["Swamp", 8], ["Mountain", 6], ["Vampire Interloper", 3], ["Bloodcrazed Neonate", 2], ["Markov Patrician", 2],
      ["Rakish Heir", 1], ["Crossway Vampire", 1], ["Falkenrath Noble", 1], ["Stromkirk Patrol", 1], ["Olivia Voldaren", 1], ["Swamp", 1],
      ["Bloodcrazed Neonate", 1], ["Vampire Interloper", 1], ["Brimstone Volley", 1]]),
  }),
  enemy({
    id: "mikaeus", name: "Mikaeus, the Unhallowed", title: "Elite · the fallen Lunarch", tier: "elite", archetype: "Undying zombies",
    blurb: "Zombies that refuse to stay dead: each one that dies leaves another Zombie behind, and Geralf's Messenger drains you.",
    portrait: { name: "Mikaeus, the Unhallowed", set: "DKA" }, colors: "B", difficulty: 4, life: 17, reward: ELITE, signature: MIKAEUS_BLESSING, environment: "cemetery",
    deck: deck("The Unhallowed", [["Swamp", 14], ["Mikaeus, the Unhallowed", 1], ["Geralf's Messenger", 1], ["Diregraf Ghoul", 3], ["Gravecrawler", 2],
      ["Highborn Ghoul", 2], ["Walking Corpse", 2], ["Ghoulraiser", 1], ["Abattoir Ghoul", 1], ["Walking Corpse", 1], ["Typhoid Rats", 1], ["Dead Weight", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "griselbrand", name: "Griselbrand", title: "Boss · the demon lord unbound", tier: "boss", archetype: "Demons and reanimation",
    blurb: "Demons, hard removal and Unburial Rites. At 10 life his pact begins its second phase: two cards and a creature back from the grave.",
    portrait: { name: "Griselbrand", set: "AVR" }, colors: "B", difficulty: 5, life: 24, reward: BOSS, signature: DEMONLORD_PACT, environment: "cathedral",
    deck: deck("Griselbrand's Pact", [["Swamp", 15], ["Typhoid Rats", 2], ["Walking Corpse", 2], ["Skirsdag Cultist", 1], ["Falkenrath Noble", 1],
      ["Demonic Taskmaster", 1], ["Bloodgift Demon", 1], ["Harvester of Souls", 1], ["Reaper from the Abyss", 1], ["Griselbrand", 1],
      ["Victim of Night", 1], ["Dead Weight", 1], ["Walking Corpse", 1], ["Typhoid Rats", 1], ["Tragic Slip", 1], ["Death Wind", 1], ["Unburial Rites", 2], ["Moan of the Unhallowed", 1]]),
  }),
];

// ---- events -------------------------------------------------------------------------------------------------------
// (the first six; the rest are in innistrad-events.ts)
const text = (n: string) => (cardInfo(n)?.text ?? "").toLowerCase();
const isGraveyardCard = (n: string) => /graveyard|flashback|undying|morbid/.test(text(n));
const isColor = (c: string) => (n: string) => (cardInfo(n)?.colors ?? []).includes(c);
const isCreature = (n: string) => majorType(cardInfo(n)?.type ?? "") === "Creature";
const knowsReanimation = (ctx: EventCtx) => [...ctx.collection.keys()].some((n) => /return target creature card from (a|your) graveyard to the battlefield|put target creature card from a graveyard onto the battlefield/.test(text(n)) || n === "Animate Dead");

const EVENTS: GameEvent[] = [
  {
    id: "haunted_village", planeId: P, category: "exploration", slots: [1], title: "The Haunted Village",
    art: { name: "Moorland Haunt", set: "ISD" },
    text: "Shutters bang in a village where nobody is left alive. Something moves behind the chapel. The houses are full of what the dead left behind, and the dead may still want it.",
    choices: [
      { id: "search", label: "Search the houses", detail: "Lose 4 life. Choose one of three Innistrad cards (uncommon or rare).",
        blocked: (c) => (c.life <= 4 ? "Too dangerous at your life." : null),
        run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [5, 8], title: "What the dead left behind" }); return "Something cold touches your neck in the dark, but the cellars are full of things worth taking."; } },
      { id: "bury", label: "Help bury the dead", detail: "Gain 25 gold and heal 3.",
        run: (c) => { c.gainGold(25); c.heal(3); return "You lay the bodies to rest with silver and salt. A grateful survivor presses coins into your hand."; } },
      { id: "rally", label: "Rally the survivors", detail: "Your deck has 6 or more white cards: choose one of three white cards, and gain 10 gold.",
        showIf: (c) => c.deckColors.W >= 6,
        run: (c) => { c.gainGold(10); c.offerCards({ from: "both", count: 3, power: [4, 7], filter: isColor("W"), title: "The survivors' gift" }); return "The survivors recognise a fellow believer and share what they still have."; } },
      { id: "leave", label: "Walk on", detail: "Nothing happens.", run: () => "You leave the village to its ghosts." },
    ],
  },
  {
    id: "full_moon_hunt", planeId: P, category: "risk", slots: [1, 2], title: "The Full Moon Hunt",
    art: { name: "Moonmist", set: "ISD" },
    text: "Howls rise from the Kessig woods. A pack is hunting tonight, and the hunters of Gavony pay well for every pelt. So do the wolves, in their own way.",
    choices: [
      { id: "hunt", label: "Join the hunt", detail: "Fight The Kessig Pack (12 life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.",
        run: (c) => { c.fight("kessig_pack", { gold: [30, 30], curated: "rare" }, -4); return "You load your crossbow with silver and walk into the woods."; } },
      { id: "silver", label: "Buy silver traps", detail: "Pay 40 gold: gain the relic Moonsilver Charm.",
        blocked: (c) => (c.gold < 40 ? "You need 40 gold." : c.relics.includes("moonsilver_charm") ? "You already have it." : null),
        run: (c) => { c.gainGold(-40); c.gainRelic("moonsilver_charm"); return "The trapper sells you a charm of moon-silver. The wolves will be on your side now."; } },
      { id: "doors", label: "Bar the doors", detail: "Heal 5.", run: (c) => { c.heal(5); return "You spend the night behind a barred door and wake up rested."; } },
    ],
  },
  {
    id: "necromancers_bargain", planeId: P, category: "sacrifice", slots: [1, 2], title: "The Necromancer's Bargain",
    art: { name: "Unburial Rites", set: "ISD" },
    text: "A ghoulcaller waits at the crossroads with a cart of grave-dirt and secrets. \"Everything has a price,\" she says. \"Most of mine are paid in blood.\"",
    choices: [
      { id: "blood", label: "Pay in blood", detail: "Lose 6 life. Choose one of three graveyard cards.",
        blocked: (c) => (c.life <= 6 ? "That would kill you." : null),
        run: (c) => { c.loseLife(6); c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isGraveyardCard, title: "The necromancer's wares" }); return "She cuts your palm and lets the blood drip into an urn. Then she opens the cart."; } },
      { id: "gold", label: "Pay in gold", detail: "Pay 50 gold. Choose one of three graveyard cards.",
        blocked: (c) => (c.gold < 50 ? "You need 50 gold." : null),
        run: (c) => { c.gainGold(-50); c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isGraveyardCard, title: "The necromancer's wares" }); return "She bites the coins and grins with too many teeth."; } },
      { id: "grimoire", label: "Give her a creature", detail: "Give up a creature card from your collection: gain the relic Necromantic Grimoire.",
        showIf: (c) => !c.relics.includes("necromantic_grimoire"),
        blocked: (c) => ([...c.collection.keys()].some(isCreature) ? null : "You have no creature card."),
        run: (c) => { c.gainRelic("necromantic_grimoire"); c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card she takes", only: "creature", mandatory: true }); return "She takes the creature's essence and hands you a book bound in pale leather."; } },
      { id: "colleague", label: "Trade secrets", detail: "You know reanimation (a card in your collection does it): choose one of three graveyard cards for free.",
        showIf: knowsReanimation,
        run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isGraveyardCard, title: "A gift between colleagues" }); return "\"A fellow practitioner!\" She lets you pick from the good shelf."; } },
      { id: "refuse", label: "Refuse", detail: "Nothing happens.", run: () => "You walk on. Behind you, something in the cart scratches at its lid." },
    ],
  },
  {
    id: "suspicious_merchant", planeId: P, category: "shop", slots: [1], title: "The Suspicious Merchant",
    art: { name: "Traveler's Amulet", set: "ISD" },
    text: "A merchant in a too-wide hat has set up shop in a ruined mill. His prices are high and his goods are excellent. He never seems to blink.",
    choices: [
      { id: "browse", label: "Browse his wares", detail: "A shop: five cards, a relic, and he'll take a card off your hands.",
        run: (c) => { c.openShop({ cards: 5, power: [4, 8], relic: true, removal: 25, title: "The merchant's wares" }); return "He spreads his wares on a coffin lid."; } },
      { id: "threaten", label: "Threaten him", detail: "Take a random rare from his stock for free, but he curses you (Graveyard Chill: 2 less life at the start of each duel).", blocked: alreadyCursed,
        run: (c) => { const r = c.cardsWhere((n) => (cardInfo(n)?.rarity === "R" || cardInfo(n)?.rarity === "M") && powerOf(n) >= 6); const pick = r[Math.floor(c.rnd() * r.length)]; if (pick) c.addCards([pick]); c.addCurse("graveyard_chill"); return `He hands over ${pick ?? "nothing"} without a word, and smiles. You feel the cold settle into your bones.`; } },
      { id: "leave", label: "Leave", detail: "Nothing happens.", run: () => "You decide you don't want to know what he really sells." },
    ],
  },
  {
    id: "old_church", planeId: P, category: "healing", slots: [2], title: "The Old Church",
    art: { name: "Gavony Township", set: "ISD" },
    text: "Avacyn's church still stands, though its windows are broken and its priest is long gone. The altar is warm. Below it, the crypt door hangs open.",
    choices: [
      { id: "pray", label: "Pray at the altar", detail: "Heal 10.", run: (c) => { c.heal(10); return "Warm light falls through the broken glass. Your wounds close."; } },
      { id: "cleanse", label: "Cleanse a curse", detail: "Remove a curse and heal 3.",
        showIf: (c) => c.curses.length > 0,
        run: (c) => { const gone = c.removeCurse(); c.heal(3); return `Holy water hisses on your skin. ${gone ?? "The curse"} is gone.`; } },
      { id: "crypt", label: "Search the crypt", detail: "Gain a relic of Innistrad, but its guardian curses you (Graveyard Chill).", blocked: alreadyCursed,
        run: (c) => { const r = c.gainRelic(); c.addCurse("graveyard_chill"); return r ? `Among the bones you find the ${r}. On the way out, the cold follows you.` : "The crypt has been emptied already, but the cold follows you anyway."; } },
    ],
  },
  {
    id: "gravediggers_cart", planeId: P, category: "upgrade", slots: [2], title: "The Gravedigger's Cart",
    art: { name: "Ghoulraiser", set: "ISD" },
    text: "A hunchbacked gravedigger trades in whatever the dead no longer need. He buys, he sells, and for the right card he'll swap it for something better from the cart.",
    choices: [
      { id: "upgrade", label: "Trade up", detail: "Choose a card from your collection: it becomes a stronger card of its colour.",
        run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card to trade up" }); return "He weighs your card in a dirty hand and rummages in the cart."; } },
      { id: "sell", label: "Sell cards", detail: "Remove up to 3 cards from your collection: 12 gold each.",
        run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "He counts out coins with a gravedigger's patience."; } },
      { id: "dig", label: "Dig through the cart", detail: "Choose one of four Innistrad commons or uncommons.",
        run: (c) => { c.offerCards({ from: "plane", count: 4, power: [3, 6], title: "The gravedigger's cart" }); return "Most of it is junk. Not all of it."; } },
    ],
  },
];

export const INNISTRAD: Plane = {
  id: P,
  name: "Innistrad",
  tagline: "A plane of gothic horror",
  description: "Moonlit moors, ruined villages and churches whose wards are failing. Vampires hunt the roads, werewolves the woods, and the dead do not stay buried.",
  themes: ["graveyard", "sacrifice", "vampires", "zombies", "werewolves", "reanimation", "life manipulation"],
  art: { name: "Moorland Haunt", set: "ISD" },
  cardSets: ["ISD", "DKA", "AVR"],
  band: 1,
  steps: ["fight", "event", "choice", "event", "shop", "boss", "bossReward", "next"],
  commonEnemies: COMMONS,
  eliteEnemies: ELITES,
  bosses: BOSSES,
  events: [...EVENTS, ...MORE_EVENTS],
  relicPool: INNISTRAD_RELICS,
  rewards: REWARDS,
  shop: {
    title: "The Last Lantern",
    art: { name: "Nightshade Peddler", set: "AVR" },
    greeting: "\"Last lit window before the demon's door. Buy something. The ones who don't never come back to complain.\"",
    remedy: { name: "Nightshade remedy", text: "Bitter, green, and it works." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...INNISTRAD_RELICS],
  },
  environments: ENVIRONMENTS,
  accent: "#b4304a",
  ambient: "innistrad",
  modifier: CRIMSON_MOON,
  firstFight: { lifeDelta: -4, cutCards: 3 },
};
export const INNISTRAD_EXTRA_RELICS = [...INNISTRAD_ELITE_RELICS, ...GRISELBRAND_RELICS, CRIMSON_MOON, VOLDAREN_FEAST, MIKAEUS_BLESSING, DEMONLORD_PACT, ...INNISTRAD_CURSES];
export { relic as innistradRelic };
