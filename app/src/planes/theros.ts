// THEROS, the other first plane: heroes, monsters, and gods who watch both. Enemy decks are real Theros-block cards (THS,
// BNG, JOU). Relic, curse, modifier and ability names and all texts are our own (checked against Scryfall, 2026-12-29).
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { THEROS_EVENTS } from "./theros-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, always, whenever, cheaper, secondPhase, DIES, token } from "./plane-kit.ts";

const P = "theros";

const LONE_HERO: Relic = {
  id: "lone_hero", name: "Glory of the Lone Hero", rarity: "S", kind: "plane", glyph: "✦",
  text: "Theros: whenever a creature attacks alone, it gets +1/+1 until end of turn (yours too).",
  script: [
    "T:Mode$ Attacks | ValidCard$ Creature | Alone$ True | TriggerZones$ Command | Static$ True | Execute$ TrigGlory | TriggerDescription$ Whenever a creature attacks alone, it gets +1/+1 until end of turn.",
    "SVar:TrigGlory:DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +1 | NumDef$ +1",
  ],
};

export const THEROS_ELITE_RELICS: Relic[] = [
  { id: "akros_spearhead", name: "Spearhead of Akros", rarity: "R", tier: "elite", glyph: "➶", text: "Creatures you control get +1/+0.",
    script: always("Creature.YouCtrl", "AddPower$ 1", "Creatures you control get +1/+0.") },
  { id: "meletis_aegis", name: "Aegis of Meletis", rarity: "R", tier: "elite", glyph: "⛨", text: "Creatures you control get +0/+2.",
    script: always("Creature.YouCtrl", "AddToughness$ 2", "Creatures you control get +0/+2.") },
  { id: "oracles_tripod", name: "The Oracle's Tripod", rarity: "R", tier: "elite", glyph: "⚱", text: "At the beginning of your upkeep, scry 1. Whenever you cast an enchantment spell, draw a card.",
    script: [...whenever("Mode$ SpellCast | ValidCard$ Enchantment | ValidActivatingPlayer$ You", "DB$ Draw | Defined$ You | NumCards$ 1", "Whenever you cast an enchantment spell, draw a card."),
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigScry | TriggerDescription$ At the beginning of your upkeep, scry 1.",
      "SVar:TrigScry:DB$ Scry | ScryNum$ 1 | Defined$ You"] },
  { id: "ferrymans_coin", name: "The Ferryman's Coin", rarity: "R", tier: "elite", glyph: "◉", text: "Whenever a creature you control dies, you gain 2 life.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl`, "DB$ GainLife | Defined$ You | LifeAmount$ 2", "Whenever a creature you control dies, you gain 2 life.") },
];

export const REVEL_RELICS: Relic[] = [
  { id: "revel_mask", name: "Mask of the Last Revel", rarity: "R", tier: "boss", glyph: "☻", text: "At the beginning of combat on your turn, target creature you control gets +2/+2 until end of turn.",
    script: whenever("Mode$ Phase | Phase$ BeginCombat | ValidPlayer$ You", "DB$ Pump | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | NumAtt$ +2 | NumDef$ +2", "At the beginning of combat on your turn, target creature you control gets +2/+2 until end of turn.") },
  { id: "satyr_pipes", name: "Pipes of the Old Satyr", rarity: "R", tier: "boss", glyph: "♫", text: "You start each duel with a 2/2 Satyr with haste.",
    setup: [token("rg_2_2_satyr_haste")] },
  { id: "nyx_mantle", name: "Mantle Woven from Nyx", rarity: "R", tier: "boss", glyph: "✧", maxLife: 5, text: "Your maximum life is 5 higher. Enchantment spells you cast cost {1} less.",
    script: cheaper("Enchantment", 1, "Enchantment spells you cast cost {1} less.") },
];

export const THEROS_RELICS: Relic[] = [
  { id: "hoplite_greaves", name: "Hand-Me-Down Greaves", rarity: "C", glyph: "⌂", text: "You start each duel with a 1/1 white Soldier.", setup: [token("w_1_1_soldier")] },
  { id: "honeyed_wine", name: "Jar of Honeyed Wine", rarity: "C", glyph: "⚗", startLife: 4, text: "You start each duel with 4 extra life." },
  { id: "weavers_shuttle", name: "The Weaver's Shuttle", rarity: "U", glyph: "⌘", needs: "enchant creature|bestow", text: "Enchanted creatures you control get +1/+1.",
    script: always("Creature.YouCtrl+enchanted", "AddPower$ 1 | AddToughness$ 1", "Enchanted creatures you control get +1/+1.") },
];

export const THEROS_CURSES: Relic[] = [
  { id: "ferrymans_due", name: "The Ferryman's Due", rarity: "C", curse: true, glyph: "☠", text: "Curse: whenever a creature you control dies, you lose 1 life.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl`, "DB$ LoseLife | Defined$ You | LifeAmount$ 1", "Whenever a creature you control dies, you lose 1 life.") },
];

const STONE_GAZE: Relic = {
  id: "stone_gaze", name: "Turned to Stone", rarity: "S", kind: "signature", glyph: "◈", text: "Don't meet her eyes: at the beginning of her upkeep, she taps one of your creatures.",
  script: whenever("Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You", "DB$ Tap | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls", "At the beginning of your upkeep, tap target creature an opponent controls."),
};
const TWO_HEADS: Relic = {
  id: "two_more_heads", name: "Two More Heads", rarity: "S", kind: "signature", glyph: "ψ", text: "Cut one off and see what happens: the first time each turn its side loses life, one of its creatures gets a +1/+1 counter.",
  script: whenever("Mode$ LifeLost | ValidPlayer$ You | ActivationLimit$ 1", "DB$ PutCounter | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | CounterType$ P1P1 | CounterNum$ 1", "Whenever you lose life for the first time each turn, put a +1/+1 counter on target creature you control."),
};
const LAST_REVEL: Relic = {
  id: "last_revel", name: "The Revel Turns Wild", rarity: "S", kind: "signature", glyph: "✹", text: "Second phase: the first time Xenagos is at 10 life or less, a 2/2 Satyr with haste joins the party.",
  script: secondPhase(token("rg_2_2_satyr_haste"), "When you're at 10 life or less for the first time, create a 2/2 red and green Satyr creature token with haste."),
};

const REWARDS: PlaneRewards = {
  types: ["Soldier", "Minotaur", "Satyr", "Centaur", "Merfolk", "Siren", "Hydra", "God", "Gorgon", "Hero"],
  mechanics: ["heroic", "bestow", "devotion", "monstro", "scry", "constellation", "enchantment", "strive", "inspired", "tribute"],
  themeWeight: 2.5,
  packs: packs("Theros booster", { name: "Temple of Triumph", set: "THS" }, "Nyx-sealed booster", { name: "Nykthos, Shrine to Nyx", set: "THS" }),
  curated: CURATED,
  highlights: [
    "Favored Hoplite", "Phalanx Leader", "Fabled Hero", "Hopeful Eidolon", "Celestial Archon", "Wingsteed Rider","Heliod, God of the Sun", "Banishing Light", "Brimaz, King of Oreskos", "Hero of Iroas", "Archetype of Courage", "Eagle of the Watch", "Soldier of the Pantheon", "Gods Willing", "Akroan Skyguard", "Eidolon of Countless Battles", "Dictate of Heliod", "Launch the Fleet",
    "Vaporkin", "Nimbus Naiad", "Thassa, God of the Sea", "Master of Waves", "Omenspeaker", "Prognostic Sphinx", "Voyage's End", "Kiora's Follower", "Dissolve", "Thassa's Emissary", "Hypnotic Siren", "Wavecrash Triton", "Horizon Scholar", "Sigiled Starfish", "Prescient Chimera",
    "Gray Merchant of Asphodel", "Nighthowler", "Erebos, God of the Dead", "Agent of the Fates", "Hero's Downfall", "Bile Blight", "Herald of Torment", "Baleful Eidolon", "Tormented Hero", "Abhorrent Overlord", "Cavern Lampad", "Master of the Feast", "Brain Maggot", "Doomwake Giant", "Drown in Sorrow",
    "Lightning Strike", "Magma Jet", "Stormbreath Dragon", "Purphoros, God of the Forge", "Fanatic of Mogis", "Arena Athlete", "Akroan Crusader", "Rageblood Shaman", "Anger of the Gods", "Everflame Eidolon", "Fall of the Hammer", "Satyr Firedancer", "Eidolon of the Great Revel", "Labyrinth Champion", "Spawn of Thraxes",
    "Polukranos, World Eater", "Nylea, God of the Hunt", "Boon Satyr", "Nessian Asp", "Nessian Courser", "Leafcrown Dryad", "Sylvan Caryatid", "Courser of Kruphix", "Arbor Colossus", "Nemesis of Mortals", "Eidolon of Blossoms", "Staunch-Hearted Warrior", "Hydra Broodmaster", "Raised by Wolves", "Reverent Hunter",
    "Xenagos, God of Revels", "Fleecemane Lion", "Anax and Cymede", "Battlewise Hoplite", "Underworld Cerberus", "Ashen Rider", "Prophet of Kruphix", "Medomai the Ageless", "Reaper of the Wilds", "Polis Crusher", "Fanatic of Xenagos", "Ragemonger", "Whip of Erebos", "Spear of Heliod", "Bident of Thassa", "Hammer of Purphoros", "Bow of Nylea", "Godsend",
  ],
  boss: {
    xenagos: {
      cards: ["Xenagos, God of Revels", "Heliod, God of the Sun", "Thassa, God of the Sea", "Erebos, God of the Dead", "Purphoros, God of the Forge", "Nylea, God of the Hunt", "Iroas, God of Victory", "Keranos, God of Storms", "Pharika, God of Affliction",
        "Celestial Archon", "Brimaz, King of Oreskos", "Master of Waves", "Prognostic Sphinx", "Gray Merchant of Asphodel", "Abhorrent Overlord", "Master of the Feast", "Stormbreath Dragon", "Spawn of Thraxes", "Fanatic of Mogis", "Polukranos, World Eater", "Hydra Broodmaster", "Boon Satyr", "Nessian Asp"],
      types: ["God", "Satyr", "Hydra", "Dragon", "Archon", "Sphinx", "Demon"],
      mechanics: ["devotion", "bestow", "haste", "monstro"],
    },
  },
  eliteRelics: THEROS_ELITE_RELICS,
  bossRelics: { xenagos: REVEL_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  akros: { name: "The walls of Akros", art: { name: "Temple of Triumph", set: "THS" }, tint: "#33251a", fog: 0.35 },
  shoals: { name: "The Siren Shoals", art: { name: "Temple of Mystery", set: "THS" }, tint: "#122a33", fog: 0.45 },
  labyrinth: { name: "The labyrinth of Skophos", art: { name: "Temple of Malice", set: "BNG" }, tint: "#331712", fog: 0.45 },
  nessian: { name: "The Nessian Wood", art: { name: "Temple of Abandon", set: "THS" }, tint: "#1a2a16", fog: 0.45 },
  gorgon: { name: "The garden of statues", art: { name: "Temple of Deceit", set: "THS" }, tint: "#1d1f2b", fog: 0.5 },
  hydra_pool: { name: "The hydra's pool", art: { name: "Temple of Plenty", set: "BNG" }, tint: "#16291f", fog: 0.45 },
  nyx: { name: "The revel at the edge of Nyx", art: { name: "Nykthos, Shrine to Nyx", set: "THS" }, tint: "#241a38", fog: 0.35 },
};

const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "akros_phalanx", name: "The Akroan Phalanx", title: "Heroes in training", tier: "common", archetype: "Heroic soldiers",
    blurb: "Small soldiers who grow whenever a friend casts something on them. Deal with them while they're still ordinary.",
    portrait: { name: "Phalanx Leader", set: "THS" }, colors: "RW", difficulty: 2, life: 16, reward: COMMON, environment: "akros",
    deck: deck("The Akroan Phalanx", [["Plains", 7], ["Mountain", 7], ["Akroan Skyguard", 2], ["Favored Hoplite", 2], ["Akroan Crusader", 2], ["Traveling Philosopher", 2], ["Arena Athlete", 1], ["Phalanx Leader", 1],
      ["Hopeful Eidolon", 1], ["Cavalry Pegasus", 1], ["Setessan Griffin", 1], ["Coordinated Assault", 1], ["Gods Willing", 1], ["Lightning Strike", 1]]),
  }),
  enemy({
    id: "siren_shoals", name: "The Siren Shoals", title: "Songs over deep water", tier: "common", archetype: "Fliers and tides",
    blurb: "Light creatures in the air and heavy ones in the water. Keep something back that can block a flier.",
    portrait: { name: "Siren of the Fanged Coast", set: "BNG" }, colors: "U", difficulty: 2, life: 16, reward: COMMON, environment: "shoals",
    deck: deck("The Siren Shoals", [["Island", 14], ["Vaporkin", 3], ["Nimbus Naiad", 2], ["Coastline Chimera", 2], ["Omenspeaker", 2], ["Crackling Triton", 2], ["Benthic Giant", 1], ["Siren of the Fanged Coast", 1],
      ["Nyxborn Triton", 1], ["Griptide", 1], ["Voyage's End", 1]]),
  }),
  enemy({
    id: "mogis_herd", name: "The Herd of Mogis", title: "Minotaurs with one idea", tier: "common", archetype: "Minotaur aggression",
    blurb: "They attack. Then they attack again. Most of them block badly or not at all, so a good counterattack ends it quickly.",
    portrait: { name: "Rageblood Shaman", set: "THS" }, colors: "BR", difficulty: 2, life: 16, reward: COMMON, environment: "labyrinth",
    deck: deck("The Herd of Mogis", [["Swamp", 7], ["Mountain", 7], ["Felhide Minotaur", 3], ["Deathbellow Raider", 2], ["Kragma Butcher", 2], ["Minotaur Skullcleaver", 2], ["Felhide Brawler", 2], ["Kragma Warcaller", 1],
      ["Fanatic of Mogis", 1], ["Rageblood Shaman", 1], ["Lash of the Whip", 1], ["Lightning Strike", 1]]),
  }),
  enemy({
    id: "nylea_hunt", name: "Nylea's Hunt", title: "The wood is hunting back", tier: "common", archetype: "Centaurs and beasts",
    blurb: "Honest creatures that get bigger the longer you wait. Start fast, before the large ones arrive.",
    portrait: { name: "Nessian Courser", set: "THS" }, colors: "G", difficulty: 1, life: 16, reward: COMMON, environment: "nessian",
    deck: deck("Nylea's Hunt", [["Forest", 14], ["Nessian Courser", 3], ["Leafcrown Dryad", 2], ["Voyaging Satyr", 2], ["Nyxborn Wolf", 2], ["Sedge Scorpion", 2], ["Nessian Asp", 1], ["Vulpine Goliath", 1], ["Nylea's Disciple", 1],
      ["Swordwise Centaur", 1], ["Time to Feed", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "hythonia", name: "Hythonia the Cruel", title: "Elite · the garden is full of statues", tier: "elite", archetype: "Gorgon control",
    blurb: "Every turn one of your creatures freezes under her stare, usually the one you wanted to block with. Bring more than one good creature.",
    portrait: { name: "Hythonia the Cruel", set: "THS" }, colors: "B", difficulty: 4, life: 17, reward: ELITE, signature: STONE_GAZE, environment: "gorgon",
    deck: deck("The Garden of Statues", [["Swamp", 15], ["Hythonia the Cruel", 1], ["Baleful Eidolon", 2], ["Felhide Minotaur", 2], ["Returned Phalanx", 2], ["Fleshmad Steed", 2], ["Insatiable Harpy", 1], ["Cavern Lampad", 1],
      ["Disciple of Phenax", 1], ["Returned Centaur", 1], ["Blood-Toll Harpy", 1], ["Lash of the Whip", 1]]),
  }),
  enemy({
    id: "polukranos", name: "Polukranos, World Eater", title: "Elite · fifty heads and rising", tier: "elite", archetype: "Monstrous hydra",
    blurb: "Hurting it makes it angry, and angry makes it bigger. A few heavy blows work better than many small ones.",
    portrait: { name: "Polukranos, World Eater", set: "THS" }, colors: "G", difficulty: 4, life: 17, reward: ELITE, signature: TWO_HEADS, environment: "hydra_pool",
    deck: deck("The World Eater", [["Forest", 15], ["Polukranos, World Eater", 1], ["Voyaging Satyr", 2], ["Nessian Courser", 2], ["Leafcrown Dryad", 2], ["Sedge Scorpion", 2], ["Nessian Asp", 1], ["Nemesis of Mortals", 1],
      ["Vulpine Goliath", 1], ["Karametra's Acolyte", 1], ["Swordwise Centaur", 1], ["Savage Surge", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "xenagos", name: "Xenagos, God of Revels", title: "Boss · the satyr who crashed the pantheon", tier: "boss", archetype: "Satyrs and haste",
    blurb: "He wasn't invited among the gods and came anyway. His guests hit hard the moment they arrive. At 10 life the party gets out of hand: another Satyr, straight at you.",
    portrait: { name: "Xenagos, God of Revels", set: "BNG" }, colors: "RG", difficulty: 5, life: 12, reward: BOSS, signature: LAST_REVEL, environment: "nyx",
    deck: deck("The Endless Revel", [["Forest", 9], ["Mountain", 9], ["Satyr Rambler", 2], ["Nessian Courser", 1], ["Borderland Minotaur", 1], ["Voyaging Satyr", 2], ["Satyr Wayfinder", 1], ["Nyxborn Rollicker", 1],
      ["Impetuous Sunchaser", 1], ["Pheres-Band Centaurs", 1], ["Pheres-Band Raiders", 1], ["Lightning Strike", 1], ["Xenagos, God of Revels", 1]]),
  }),
];

export const THEROS: Plane = {
  id: P, act: 1, name: "Theros", tagline: "Heroes, monsters, and gods who watch both",
  description: "White cities above a dark blue sea, and a night sky in which the gods can be seen walking about. They grant favours, take offence, and place bets. A hero is anyone who's still standing afterwards.",
  themes: ["heroes", "enchantments", "gods", "monsters", "combat"],
  art: { name: "Nykthos, Shrine to Nyx", set: "THS" }, cardSets: ["THS", "BNG", "JOU"], band: 1, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: THEROS_EVENTS, relicPool: THEROS_RELICS, rewards: REWARDS,
  shop: {
    title: "The Harbour Stall", art: { name: "Traveling Philosopher", set: "THS" },
    greeting: "\"What is a price, really? A question. And what is a good question worth? In your case, about forty gold.\"",
    remedy: { name: "Olive balm", text: "Blessed by a god, though he can't say which." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...THEROS_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#c9a13b", ambient: "theros", modifier: LONE_HERO, ease: ACT_EASE[1],
};
export const THEROS_EXTRA_RELICS = [...THEROS_ELITE_RELICS, ...REVEL_RELICS, STONE_GAZE, TWO_HEADS, LAST_REVEL, ...THEROS_CURSES];
