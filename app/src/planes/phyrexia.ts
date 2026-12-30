// NEW PHYREXIA, the other last plane: a metal world, conquered and "improved". Enemy decks are real cards of the Scars of
// Mirrodin block (SOM, MBS, NPH). Relic, curse, modifier and ability names and all texts are our own (checked, 2026-12-29).
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { PHYREXIA_EVENTS } from "./phyrexia-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, always, whenever, cheaper, DIES, token } from "./plane-kit.ts";

const P = "phyrexia";
const MYR = "c_1_1_a_myr";

const NOTHING_WASTED: Relic = {
  id: "nothing_wasted", name: "Nothing Is Wasted", rarity: "S", kind: "plane", glyph: "⚙",
  text: "New Phyrexia: the first time each turn one of a player's nontoken creatures dies, that player creates a 1/1 Myr out of what's left (you too).",
  everySeat: true,
  script: whenever(`${DIES} | ValidCard$ Creature.!token+YouCtrl | ActivationLimit$ 1`, token(MYR), "The first time each turn a nontoken creature you control dies, create a 1/1 colorless Myr artifact creature token."),
};

export const PHYREXIA_ELITE_RELICS: Relic[] = [
  { id: "splicers_rig", name: "The Splicer's Rig", rarity: "R", tier: "elite", glyph: "⚒", text: "Artifact creatures you control get +2/+2.",
    script: always("Creature.Artifact+YouCtrl", "AddPower$ 2 | AddToughness$ 2", "Artifact creatures you control get +2/+2.") },
  { id: "glistening_vial", name: "Vial of Glistening Oil", rarity: "R", tier: "elite", glyph: "⚗", text: "Whenever a creature you control deals combat damage to a player, that player gets a poison counter. (Ten poison counters and they lose.)",
    script: whenever("Mode$ DamageDone | ValidSource$ Creature.YouCtrl | ValidTarget$ Player.Opponent | CombatDamage$ True", "DB$ Poison | Defined$ TriggeredTarget | Num$ 1", "Whenever a creature you control deals combat damage to a player, that player gets a poison counter.") },
  { id: "praetors_shackle", name: "Shackle of the Praetors", rarity: "R", tier: "elite", glyph: "⛓", text: "Creatures your opponent controls get -1/-0.",
    script: always("Creature.OppCtrl", "AddPower$ -1", "Creatures your opponents control get -1/-0.") },
  { id: "core_furnace", name: "Ember of the Furnace Layer", rarity: "R", tier: "elite", glyph: "♨", text: "Whenever you cast a spell, your opponent loses 1 life.",
    script: whenever("Mode$ SpellCast | ValidActivatingPlayer$ You | ValidCard$ Card", "DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1", "Whenever you cast a spell, your opponent loses 1 life.") },
];

export const CENOBITE_RELICS: Relic[] = [
  { id: "grafted_halo", name: "The Grafted Halo", rarity: "R", tier: "boss", glyph: "☼", maxLife: 5, text: "Your maximum life is 5 higher. Creatures you control get +1/+1.",
    script: always("Creature.YouCtrl", "AddPower$ 1 | AddToughness$ 1", "Creatures you control get +1/+1.") },
  { id: "obedience_collar", name: "Collar of Perfect Obedience", rarity: "R", tier: "boss", glyph: "◯", text: "Creatures your opponent controls enter tapped.",
    script: ["R:Event$ Moved | ActiveZones$ Command | ValidCard$ Creature.OppCtrl | Destination$ Battlefield | ReplaceWith$ ETBTapped | ReplacementResult$ Updated | Description$ Creatures your opponents control enter tapped.", "SVar:ETBTapped:DB$ Tap | ETB$ True | Defined$ ReplacedCard"] },
  { id: "compleation_engine", name: "Engine of Improvement", rarity: "R", tier: "boss", glyph: "⚛", text: "Spells you cast cost {1} less.", script: cheaper("Card", 1, "Spells you cast cost {1} less.") },
];

export const PHYREXIA_RELICS: Relic[] = [
  { id: "pocket_myr", name: "A Myr for Your Pocket", rarity: "C", glyph: "ʘ", text: "You start each duel with a 1/1 Myr.", setup: [token(MYR)] },
  { id: "salvage_magnet", name: "The Salvager's Magnet", rarity: "U", glyph: "∩", needs: "\\bartifact\\b", text: "Whenever an artifact enters under your control, you gain 2 life.",
    script: whenever("Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield | ValidCard$ Artifact.YouCtrl", "DB$ GainLife | Defined$ You | LifeAmount$ 2", "Whenever an artifact enters under your control, you gain 2 life.") },
  { id: "resistance_banner", name: "Banner of the Last Mirrans", rarity: "U", glyph: "⚑", text: "Creatures you control have menace. (They can't be blocked except by two or more creatures.)",
    script: always("Creature.YouCtrl", "AddKeyword$ Menace", "Creatures you control have menace.") },
];

export const PHYREXIA_CURSES: Relic[] = [
  { id: "drop_of_oil", name: "A Single Drop of Oil", rarity: "C", curse: true, glyph: "●", startLife: -3, text: "Curse: you start each duel with 3 life less. It's probably nothing." },
];

const WHISPERS: Relic = {
  id: "whispers_below", name: "Whispers from Below", rarity: "S", kind: "signature", glyph: "☊", text: "Your dead work for her: the first time each turn a creature you control dies, she creates a 2/2 Zombie.",
  script: whenever(`${DIES} | ValidCard$ Creature.OppCtrl | ActivationLimit$ 1`, token("b_2_2_zombie"), "The first time each turn a creature an opponent controls dies, create a 2/2 black Zombie creature token."),
};
const HUNGER: Relic = {
  id: "endless_hunger", name: "The Strong Eat First", rarity: "S", kind: "signature", glyph: "Ψ", text: "Nothing goes unused: whenever one of his creatures dies, another one gets two +1/+1 counters.",
  script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl`, "DB$ PutCounter | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | CounterType$ P1P1 | CounterNum$ 2", "Whenever a creature you control dies, put two +1/+1 counters on target creature you control."),
};
// A threat every turn, never a one-time surprise.
const PERFECTION: Relic = {
  id: "perfection_arrives", name: "Perfection Has No Room for You", rarity: "S", kind: "signature", glyph: "✹", text: "She corrects you a little every day: at the beginning of her upkeep, one of your creatures gets a -1/-1 counter.",
  script: whenever("Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You", "DB$ PutCounter | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls | CounterType$ M1M1 | CounterNum$ 1 | IsCurse$ True", "At the beginning of your upkeep, put a -1/-1 counter on target creature an opponent controls."),
};

const REWARDS: PlaneRewards = {
  types: ["Myr", "Golem", "Phyrexian", "Praetor", "Horror", "Construct", "Artifact"],
  mechanics: ["infect", "poison", "proliferate", "metalcraft", "artifact", "imprint", "living weapon", "battle cry", "\\{./p\\}", "-1/-1 counter"],
  themeWeight: 2.5,
  packs: packs("Scars booster", { name: "Glimmerpost", set: "SOM" }, "Compleated booster", { name: "Phyrexia's Core", set: "NPH" }),
  curated: CURATED,
  highlights: [
    "Porcelain Legionnaire", "Blade Splicer", "Hero of Bladehold", "Mirran Crusader", "Leonin Skyhunter", "Puresteel Paladin", "Elesh Norn, Grand Cenobite", "Sunblast Angel", "Indomitable Archangel", "Kemba, Kha Regent", "Glint Hawk", "Accorder Paladin", "Master Splicer", "Dispatch", "Revoke Existence", "Victory's Herald", "Phyrexian Rebirth",
    "Consecrated Sphinx", "Deceiver Exarch", "Phyrexian Metamorph", "Grand Architect", "Spire Monitor", "Jin-Gitaxias, Core Augur", "Trinket Mage", "Treasure Mage", "Vedalken Certarch", "Lumengrid Drake", "Mental Misstep", "Preordain", "Tezzeret's Gambit", "Sky-Eel School", "Chained Throatseeker", "Phyrexian Ingester",
    "Skinrender", "Vault Skirge", "Phyrexian Obliterator", "Go for the Throat", "Dismember", "Massacre Wurm", "Phyrexian Crusader", "Geth, Lord of the Vault", "Sheoldred, Whispering One", "Skithiryx, the Blight Dragon", "Plague Stinger", "Phyrexian Vatmother", "Entomber Exarch", "Grim Affliction", "Bleak Coven Vampires", "Hand of the Praetors", "Dread Statuary",
    "Galvanic Blast", "Kuldotha Phoenix", "Hero of Oxid Ridge", "Hoard-Smelter Dragon", "Goblin Wardriver", "Koth's Courier", "Slagstorm", "Urabrask the Hidden", "Moltensteel Dragon", "Chandra's Phoenix", "Embersmith", "Arc Trail", "Oxidda Scrapmelter", "Tormentor Exarch", "Slash Panther", "Volt Charge", "Kiln Walker",
    "Fangren Marauder", "Thrun, the Last Troll", "Ezuri, Renegade Leader", "Beast Within", "Phyrexian Swarmlord", "Putrefax", "Cystbearer", "Blight Mamba", "Vorinclex, Voice of Hunger", "Viridian Emissary", "Molder Beast", "Green Sun's Zenith", "Phyrexian Hydra", "Birthing Pod", "Tangle Angler", "Brutalizer Exarch", "Viridian Corrupter",
    "Wurmcoil Engine", "Precursor Golem", "Steel Hellkite", "Batterskull", "Myr Battlesphere", "Sword of Feast and Famine", "Perilous Myr", "Palladium Myr", "Myr Galvanizer", "Chrome Steed", "Contagion Clasp", "Pristine Talisman", "Lashwrithe", "Phyrexian Revoker", "Etched Champion", "Memnite", "Glissa, the Traitor", "Venser's Journal", "Hex Parasite",
  ],
  boss: {
    elesh_norn: {
      cards: ["Elesh Norn, Grand Cenobite", "Sheoldred, Whispering One", "Vorinclex, Voice of Hunger", "Urabrask the Hidden", "Jin-Gitaxias, Core Augur", "Wurmcoil Engine", "Batterskull", "Myr Battlesphere", "Steel Hellkite", "Massacre Wurm", "Consecrated Sphinx", "Hero of Bladehold", "Sunblast Angel",
        "Phyrexian Obliterator", "Skithiryx, the Blight Dragon", "Moltensteel Dragon", "Hoard-Smelter Dragon", "Thrun, the Last Troll", "Phyrexian Hydra", "Precursor Golem"],
      types: ["Praetor", "Golem", "Angel", "Dragon", "Sphinx", "Wurm"],
      mechanics: ["infect", "artifact creature", "proliferate", "-1/-1"],
    },
  },
  eliteRelics: PHYREXIA_ELITE_RELICS,
  bossRelics: { elesh_norn: CENOBITE_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  camp: { name: "The last Mirran camp", art: { name: "Copperline Gorge", set: "SOM" }, tint: "#33241a", fog: 0.4 },
  tangle: { name: "The rotting Tangle", art: { name: "Blackcleave Cliffs", set: "SOM" }, tint: "#1a2914", fog: 0.5 },
  myr_field: { name: "A field of idle Myr", art: { name: "Glimmerpost", set: "SOM" }, tint: "#1c2733", fog: 0.4 },
  furnace: { name: "The Furnace Layer", art: { name: "Phyrexia's Core", set: "NPH" }, tint: "#38160d", fog: 0.35 },
  dross: { name: "The Dross Pits", art: { name: "Darkslick Shores", set: "SOM" }, tint: "#17191f", fog: 0.5 },
  hunter_maze: { name: "The Hunter Maze", art: { name: "Razorverge Thicket", set: "SOM" }, tint: "#15291c", fog: 0.45 },
  basilica: { name: "The Fair Basilica", art: { name: "Seachrome Coast", set: "SOM" }, tint: "#33302a", fog: 0.3 },
};

const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "mirran_resistance", name: "The Mirran Resistance", title: "They trust nobody any more", tier: "common", archetype: "Fast metal soldiers",
    blurb: "The last free people of this world, and they think you're one of the machines. They attack together and hit much harder that way.",
    portrait: { name: "Mirran Crusader", set: "MBS" }, colors: "RW", difficulty: 3, life: 18, reward: COMMON, environment: "camp",
    deck: deck("The Mirran Resistance", [["Plains", 7], ["Mountain", 7], ["Accorder Paladin", 2], ["Koth's Courier", 2], ["Goblin Wardriver", 2], ["Auriok Edgewright", 1], ["Leonin Skyhunter", 1], ["Hero of Oxid Ridge", 1], ["Ardent Recruit", 1],
      ["Embersmith", 1], ["Blisterstick Shaman", 1], ["Mirran Crusader", 1], ["Spiraling Duelist", 1], ["Signal Pest", 1], ["Galvanic Blast", 1]]),
  }),
  enemy({
    id: "infectors", name: "The Glistening Swarm", title: "Don't let it touch you", tier: "common", archetype: "Poison",
    blurb: "They don't care about your life. Their hits give you poison counters instead, and the tenth one kills you. Block, even if it costs you a creature.",
    portrait: { name: "Plague Stinger", set: "SOM" }, colors: "BG", difficulty: 3, life: 18, reward: COMMON, environment: "tangle",
    deck: deck("The Glistening Swarm", [["Swamp", 7], ["Forest", 7], ["Plague Stinger", 2], ["Cystbearer", 2], ["Blight Mamba", 2], ["Contagious Nim", 2], ["Ichorclaw Myr", 1], ["Blackcleave Goblin", 1], ["Rot Wolf", 1], ["Tel-Jilad Fallen", 1],
      ["Flesh-Eater Imp", 1], ["Tangle Angler", 1], ["Grim Affliction", 1], ["Virulent Wound", 1]]),
  }),
  enemy({
    id: "lost_myr", name: "The Masterless Myr", title: "Still following old orders", tier: "common", archetype: "Artifact machines",
    blurb: "Small machines that make mana for bigger machines. Nobody has told them the war is over. Break the little ones and the big ones come late.",
    portrait: { name: "Myr Galvanizer", set: "SOM" }, colors: "U", difficulty: 2, life: 18, reward: COMMON, environment: "myr_field",
    deck: deck("The Masterless Myr", [["Island", 13], ["Silver Myr", 2], ["Myr Galvanizer", 2], ["Alloy Myr", 2], ["Perilous Myr", 2], ["Lumengrid Drake", 2], ["Vedalken Certarch", 1], ["Palladium Myr", 1], ["Chrome Steed", 1], ["Darksteel Sentinel", 1],
      ["Rusted Relic", 1], ["Vault Skyward", 1], ["Neurok Invisimancer", 1]]),
  }),
  enemy({
    id: "furnace_crew", name: "The Furnace Crew", title: "Work never stops down here", tier: "common", archetype: "Red aggression",
    blurb: "Hard hitters who mostly forget to defend themselves. Survive the first rush and hit back.",
    portrait: { name: "Tormentor Exarch", set: "NPH" }, colors: "R", difficulty: 3, life: 18, reward: COMMON, environment: "furnace",
    deck: deck("The Furnace Crew", [["Mountain", 14], ["Furnace Scamp", 2], ["Flameborn Viron", 2], ["Blade-Tribe Berserkers", 2], ["Slash Panther", 1], ["Ogre Menial", 1], ["Oxidda Scrapmelter", 1], ["Tormentor Exarch", 1], ["Bloodshot Trainee", 1],
      ["Ogre Resister", 1], ["Kuldotha Ringleader", 1], ["Moltensteel Dragon", 1], ["Fallen Ferromancer", 1], ["Goblin Gaveleer", 1], ["Volt Charge", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "sheoldred", name: "Sheoldred, Whispering One", title: "Elite · praetor of the Dross Pits", tier: "elite", archetype: "Your dead, her army",
    blurb: "When one of your creatures dies, it gets up again on her side. Make her lose creatures without losing your own, and finish it before she arrives in person.",
    portrait: { name: "Sheoldred, Whispering One", set: "NPH" }, colors: "B", difficulty: 5, life: 20, reward: ELITE, signature: WHISPERS, environment: "dross",
    deck: deck("The Dross Pits", [["Swamp", 16], ["Sheoldred, Whispering One", 1], ["Phyrexian Rager", 2], ["Fume Spitter", 2], ["Vault Skirge", 2], ["Moriok Reaver", 1], ["Bleak Coven Vampires", 1], ["Nested Ghoul", 1], ["Entomber Exarch", 1], ["Skinrender", 1],
      ["Dementia Bat", 1], ["Painsmith", 1], ["Go for the Throat", 1]]),
  }),
  enemy({
    id: "vorinclex", name: "Vorinclex, Voice of Hunger", title: "Elite · praetor of the Hunter Maze", tier: "elite", archetype: "Feeding beasts",
    blurb: "His beasts eat their own fallen and grow. Kill the biggest one last, or better, not at all: go around it.",
    portrait: { name: "Vorinclex, Voice of Hunger", set: "NPH" }, colors: "G", difficulty: 5, life: 20, reward: ELITE, signature: HUNGER, environment: "hunter_maze",
    deck: deck("The Hunter Maze", [["Forest", 17], ["Vorinclex, Voice of Hunger", 1], ["Copperhorn Scout", 2], ["Alpha Tyrranax", 2], ["Viridian Emissary", 2], ["Molder Beast", 1], ["Fangren Marauder", 1], ["Ezuri's Archers", 1], ["Bellowing Tanglewurm", 1],
      ["Glissa's Courier", 1], ["Brutalizer Exarch", 1], ["Thundering Tanadon", 1], ["Maul Splicer", 1], ["Carapace Forger", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "elesh_norn", name: "Elesh Norn, Grand Cenobite", title: "Boss · mother of machines", tier: "boss", archetype: "Golems and fliers",
    blurb: "She means well, which is the worst part. If she herself arrives, everything small on your side dies, so be ahead by then. Until then she wears you down: every turn one of your creatures gets a -1/-1 counter.",
    portrait: { name: "Elesh Norn, Grand Cenobite", set: "NPH" }, colors: "W", difficulty: 5, life: 25, reward: BOSS, signature: PERFECTION, environment: "basilica",
    deck: deck("The Fair Basilica", [["Plains", 17], ["Porcelain Legionnaire", 2], ["Loxodon Convert", 2], ["Kemba's Skyguard", 2], ["Blade Splicer", 1], ["Master Splicer", 1], ["Sensor Splicer", 1], ["Suture Priest", 1], ["Blinding Souleater", 1],
      ["Cathedral Membrane", 1], ["Auriok Sunchaser", 1], ["Sunspear Shikari", 1], ["Victory's Herald", 1], ["Phyrexian Hulk", 1], ["Arrest", 1], ["Elesh Norn, Grand Cenobite", 1]]),
  }),
];

export const PHYREXIA: Plane = {
  id: P, act: 3, name: "New Phyrexia", tagline: "All will be one",
  description: "This was a world of living metal under five suns. Then a drop of oil fell on it. Now the forests rust, the seas think, and everything here has been improved except the people, who are next.",
  themes: ["artifacts", "poison", "golems", "praetors", "machines"],
  art: { name: "Phyrexia's Core", set: "NPH" }, cardSets: ["SOM", "MBS", "NPH"], band: 2, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: PHYREXIA_EVENTS, relicPool: PHYREXIA_RELICS, rewards: REWARDS,
  shop: {
    title: "The Scrap Trader", art: { name: "Trinket Mage", set: "SOM" },
    greeting: "\"Quickly. Nothing here is infected, I licked it all myself. That was a joke. Please buy something.\"",
    remedy: { name: "Clean bandages", text: "The rarest thing on this world." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...PHYREXIA_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#a9b4b8", ambient: "phyrexia", modifier: NOTHING_WASTED, ease: ACT_EASE[3],
};
export const PHYREXIA_EXTRA_RELICS = [...PHYREXIA_ELITE_RELICS, ...CENOBITE_RELICS, WHISPERS, HUNGER, PERFECTION, ...PHYREXIA_CURSES];
