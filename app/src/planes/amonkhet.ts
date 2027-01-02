// AMONKHET, a third third plane: a shining city in a desert, five trials, and a god-pharaoh who's due back any hour. Enemy decks are real
// cards of the block (AKH, HOU). Relic, curse, rule and ability names and all texts are our own.
import { AMONKHET_EVENTS } from "./amonkhet-events.ts";
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { AMONKHET_RELICS, AMONKHET_ELITE_RELICS, AMONKHET_CURSED_RELICS, SCARAB_RELICS, LOCUST_RELICS } from "./amonkhet-relics.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, token, COMBAT, DIES, END_STEP, FIRST, UPKEEP, burn, drain } from "./plane-kit.ts";
import { special, when, pumpOne } from "./craft-kit.ts";

const P = "amonkhet";

const WRAPPED = special("plane", "wrapped_and_sent_back", "Wrapped and Sent Back", "☥", "Amonkhet: the dead are needed. The first time each turn a nontoken creature a player controls dies, they get a 1/1 white Zombie, up to three times each duel. Yours too.",
  [when("The first time each turn a nontoken creature you control dies, create a 1/1 white Zombie creature token. This works three times each duel.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl | ${FIRST} | GameActivationLimit$ 3`, token("rw_w_1_1_zombie"))], { everySeat: true });
export const AMONKHET_CURSES: Relic[] = [
  special("curse", "sand_in_the_lungs", "Sand in the Lungs", "∴", "Curse: you start each duel with 2 less life.", [], { maxLife: -2 }),
];
const FERVOUR = special("signature", "no_standing_still", "No Standing Still", "♨", "The god of zeal can't bear a pause: at the beginning of each of her end steps, you take 1 damage.",
  [when("At the beginning of your end step, this deals 1 damage to your opponent.", END_STEP, burn(1))]);
const STRENGTH = special("signature", "only_the_strong", "Only the Strong", "⩕", "The god of strength picks a champion: at the beginning of combat on his turn, one of his creatures gets +2/+0 and trample until end of turn.",
  [when("At the beginning of combat on your turn, target creature you control gets +2/+0 and gains trample until end of turn.", COMBAT, pumpOne(2, 0, "Trample"))]);
const PROCESSION = special("signature", "every_grave_a_door", "Every Grave a Door", "⚇", "The dead come when he counts them: at the beginning of his upkeep, if he controls a Zombie, you lose 1 life and he scries 1.",
  [when("At the beginning of your upkeep, if you control a Zombie, your opponent loses 1 life and you scry 1.", `${UPKEEP} | IsPresent$ Zombie.YouCtrl`, `${drain(1)} | SubAbility$ DBScry`, ["SVar:DBScry:DB$ Scry | Defined$ You | ScryNum$ 1"])]);
const SWARM = special("signature", "sky_goes_dark", "The Sky Goes Dark", "∿", "It starts with one: at the beginning of its upkeep, a 1/1 Insect with flying and haste hatches.",
  [when("At the beginning of your upkeep, create a 1/1 blue and red Insect creature token with flying and haste.", UPKEEP, token("ur_1_1_insect_flying_haste"))]);

const REWARDS: PlaneRewards = {
  types: ["Zombie", "Cat", "Minotaur", "Naga", "Snake", "Jackal", "Warrior", "God", "Insect"],
  mechanics: ["embalm", "eternalize", "exert", "cycling", "aftermath", "afflict", "-1/-1 counter", "desert", "cartouche", "trial", "discard"],
  themeWeight: 2.5,
  packs: packs("Amonkhet booster", { name: "Irrigated Farmland", set: "AKH" }, "Gilded booster", { name: "Endless Sands", set: "HOU" }),
  curated: CURATED,
  highlights: [
    "Adorned Pouncer", "Glory-Bound Initiate", "Oketra the True", "Gideon of the Trials", "Angel of Sanctions", "Steward of Solidarity", "Cast Out", "Regal Caracal", "Oketra's Monument", "Sunscourge Champion", "Dusk // Dawn", "Gust Walker", "Trueheart Twins", "Crested Sunmare", "Angel of Condemnation", "Anointed Procession", "Trial of Solidarity", "Approach of the Second Sun",
    "Curator of Mysteries", "Glyph Keeper", "Champion of Wits", "Censor", "Essence Scatter", "Kefnet the Mindful", "Cryptic Serpent", "Unesh, Criosphinx Sovereign", "Trial of Knowledge", "Angler Drake", "Hieroglyphic Illumination", "Supreme Will", "As Foretold", "Riddleform", "Fraying Sanity", "Nimble Obstructionist", "Vizier of Many Faces",
    "Dread Wanderer", "Lord of the Accursed", "Never // Return", "Bontu the Glorified", "Plague Belcher", "Liliana, Death's Majesty", "Trial of Ambition", "Ammit Eternal", "Razaketh, the Foulblooded", "Archfiend of Ifnir", "Bone Picker", "Liliana's Mastery", "Doomfall", "Razaketh's Rite", "Final Reward", "Cruel Reality", "Torment of Hailfire", "Festering Mummy",
    "Hazoret the Fervent", "Glorybringer", "Soul-Scar Mage", "Earthshaker Khenra", "Ahn-Crop Crasher", "Bloodrage Brawler", "Abrade", "Magma Spray", "Harsh Mentor", "Combat Celebrant", "Insult // Injury", "Sweltering Suns", "Hour of Devastation", "Trial of Zeal", "Hazoret's Undying Fury", "Khenra Charioteer", "Cut // Ribbons", "Chandra's Defeat",
    "Rhonas the Indomitable", "Channeler Initiate", "Vizier of Remedies", "Honored Hydra", "Prowling Serpopard", "Ramunap Excavator", "Resilient Khenra", "Ramunap Hydra", "Hour of Promise", "Harvest Season", "Trial of Strength", "Rhonas's Monument", "Pride Sovereign", "Greater Sandwurm", "Exemplar of Strength", "Uncage the Menagerie", "Hooded Brawler", "Vizier of the Menagerie",
    "Hapatra, Vizier of Poisons", "The Scarab God", "The Locust God", "The Scorpion God", "Samut, Voice of Dissent", "Nissa, Steward of Elements", "Temmet, Vizier of Naktamun", "Honored Crop-Captain", "Neheb, the Worthy", "Neheb, the Eternal", "Hour of Glory", "Bounty of the Luxa", "God-Pharaoh's Gift", "Throne of the God-Pharaoh", "Hollow One", "Pyramid of the Pantheon",
  ],
  boss: {
    scarab: {
      cards: ["The Scarab God", "Liliana's Mastery", "Lord of the Accursed", "Plague Belcher", "Dread Wanderer", "Ammit Eternal", "Archfiend of Ifnir", "Razaketh, the Foulblooded", "Liliana, Death's Majesty", "Bontu the Glorified", "Torment of Hailfire", "Champion of Wits", "Vizier of Many Faces", "Kefnet the Mindful", "Cryptic Serpent",
        "Angel of Sanctions", "Crested Sunmare", "Adorned Pouncer", "Sunscourge Champion", "Glorybringer", "Neheb, the Eternal", "Earthshaker Khenra", "Honored Hydra", "Resilient Khenra", "Rhonas the Indomitable"],
      types: ["Zombie", "God"], mechanics: ["graveyard", "eternalize", "embalm", "scry"],
    },
    locust: {
      cards: ["The Locust God", "Curator of Mysteries", "Glyph Keeper", "Champion of Wits", "Nimble Obstructionist", "As Foretold", "Glorybringer", "Hazoret the Fervent", "Combat Celebrant", "Soul-Scar Mage", "Insult // Injury", "Neheb, the Eternal", "Hour of Devastation", "Kefnet the Mindful", "Unesh, Criosphinx Sovereign",
        "Angel of Condemnation", "Oketra the True", "Regal Caracal", "Anointed Procession", "Archfiend of Ifnir", "Dread Wanderer", "Bontu the Glorified", "Ramunap Hydra", "Pride Sovereign", "Vizier of the Menagerie"],
      types: ["Insect", "Drake", "God"], mechanics: ["draw", "cycling", "flying", "haste"],
    },
  },
  eliteRelics: AMONKHET_ELITE_RELICS,
  bossRelics: { scarab: SCARAB_RELICS, locust: LOCUST_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  farmland: { name: "The fields along the river", art: { name: "Irrigated Farmland", set: "AKH" }, tint: "#25301a", fog: 0.25 },
  arena: { name: "The arena of the last trial", art: { name: "Canyon Slough", set: "AKH" }, tint: "#331a12", fog: 0.35 },
  monuments: { name: "The serpent's garden", art: { name: "Sheltered Thicket", set: "AKH" }, tint: "#1c2c18", fog: 0.35 },
  training: { name: "The training grounds", art: { name: "Sunscorched Desert", set: "AKH" }, tint: "#3a2c12", fog: 0.25 },
  zeal: { name: "The temple of zeal", art: { name: "Ramunap Ruins", set: "HOU" }, tint: "#3a170c", fog: 0.35 },
  oasis: { name: "Beyond the Hekma", art: { name: "Hashep Oasis", set: "HOU" }, tint: "#1d2c20", fog: 0.35 },
  necropolis: { name: "The necropolis, with the doors open", art: { name: "Ifnir Deadlands", set: "HOU" }, tint: "#1d1a2c", fog: 0.55 },
  darkness: { name: "Noon, and no light", art: { name: "Ipnu Rivulet", set: "HOU" }, tint: "#14243a", fog: 0.5 },
};
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "anointed", name: "The Anointed", title: "They've been serving dinner for three hundred years", tier: "common", archetype: "Dies twice",
    blurb: "Polite, silent and wrapped in linen. Most of them come back once after you've beaten them, in better shape than before. Save something for the second round.",
    portrait: { name: "Anointer Priest", set: "AKH" }, colors: "WU", difficulty: 2, life: 18, reward: COMMON, environment: "farmland",
    deck: deck("The Anointed", [["Plains", 8], ["Island", 7], ["Sacred Cat", 2], ["Tah-Crop Skirmisher", 2], ["Binding Mummy", 2], ["Anointer Priest", 1], ["Fan Bearer", 1], ["Temmet, Vizier of Naktamun", 1], ["Unwavering Initiate", 1],
      ["Aven Initiate", 1], ["Labyrinth Guardian", 1], ["Trueheart Duelist", 1], ["Those Who Serve", 1], ["Aven Wind Guide", 1], ["Oketra's Attendant", 1]]),
  }),
  enemy({
    id: "nehebs_herd", name: "Neheb's Herd", title: "Nothing in hand, everything on the table", tier: "common", archetype: "Minotaurs with no patience",
    blurb: "They throw their own cards away to hit you sooner. Survive the first four turns and they'll have nothing left. Those are four long turns, though.",
    portrait: { name: "Neheb, the Worthy", set: "AKH" }, colors: "BR", difficulty: 3, life: 18, reward: COMMON, environment: "arena",
    deck: deck("Neheb's Herd", [["Swamp", 7], ["Mountain", 8], ["Cursed Minotaur", 2], ["Emberhorn Minotaur", 2], ["Bloodrage Brawler", 1], ["Burning-Fist Minotaur", 1], ["Ahn-Crop Crasher", 1], ["Minotaur Sureshot", 1], ["Grisly Survivor", 1],
      ["Pitiless Vizier", 1], ["Marauding Boneslasher", 1], ["Merciless Javelineer", 1], ["Neheb, the Worthy", 1], ["Frontline Devastator", 1], ["Nef-Crop Entangler", 1], ["Open Fire", 1]]),
  }),
  enemy({
    id: "hapatras_nest", name: "Hapatra's Nest", title: "She'd like you to hold something for her", tier: "common", archetype: "Snakes and withering",
    blurb: "Your creatures get smaller and hers get more numerous. Everything here is either poisonous or married to something poisonous. Don't let it turn into a long evening.",
    portrait: { name: "Hapatra, Vizier of Poisons", set: "AKH" }, colors: "BG", difficulty: 3, life: 18, reward: COMMON, environment: "monuments",
    deck: deck("Hapatra's Nest", [["Swamp", 7], ["Forest", 8], ["Harrier Naga", 2], ["Festering Mummy", 1], ["Hapatra, Vizier of Poisons", 1], ["Naga Vitalist", 1], ["Exemplar of Strength", 1], ["Dune Beetle", 1], ["Ornery Kudu", 1],
      ["Hooded Brawler", 1], ["Sidewinder Naga", 1], ["Crocodile of the Crossing", 1], ["Soulstinger", 1], ["Obelisk Spider", 1], ["Quarry Hauler", 1], ["Decimator Beetle", 1], ["Splendid Agony", 1]]),
  }),
  enemy({
    id: "tah_crop", name: "The Tah Crop", title: "They've trained for this since they were four", tier: "common", archetype: "All out, every turn",
    blurb: "They exert themselves, hit far too hard and then have to sit a turn out. That turn is yours. Use it.",
    portrait: { name: "Tah-Crop Elite", set: "AKH" }, colors: "RW", difficulty: 3, life: 18, reward: COMMON, environment: "training",
    deck: deck("The Tah Crop", [["Plains", 8], ["Mountain", 7], ["Oketra's Avenger", 2], ["Bloodlust Inciter", 1], ["Gust Walker", 1], ["Glory-Bound Initiate", 1], ["Nef-Crop Entangler", 1], ["Honored Crop-Captain", 1], ["Steward of Solidarity", 1], ["Firebrand Archer", 1],
      ["Devoted Crop-Mate", 1], ["Resolute Survivors", 1], ["Rhet-Crop Spearmaster", 1], ["Tah-Crop Elite", 1], ["Trueheart Twins", 1], ["Djeru, With Eyes Open", 1], ["Electrify", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "hazoret", name: "Hazoret the Fervent", title: "Elite · a god, and she runs here", tier: "elite", archetype: "An empty hand and a burning spear",
    blurb: "She can't be killed in the usual way, and she wakes up once her hand is empty. Her temple burns you a little every turn until then. Race her or stall her, but decide early.",
    portrait: { name: "Hazoret the Fervent", set: "AKH" }, colors: "R", difficulty: 5, life: 20, reward: ELITE, signature: FERVOUR, environment: "zeal",
    deck: deck("The Trial of Zeal", [["Mountain", 16], ["Defiant Khenra", 2], ["Bloodlust Inciter", 1], ["Nimble-Blade Khenra", 1], ["Khenra Scrapper", 1], ["Thresher Lizard", 1], ["Firebrand Archer", 1], ["Earthshaker Khenra", 1], ["Hyena Pack", 1], ["Emberhorn Minotaur", 1],
      ["Fervent Paincaster", 1], ["Manticore of the Gauntlet", 1], ["Open Fire", 1], ["Puncturing Blow", 1], ["Hazoret the Fervent", 1]]),
  }),
  enemy({
    id: "rhonas", name: "Rhonas the Indomitable", title: "Elite · a god, and he isn't impressed", tier: "elite", archetype: "Strength, and then more of it",
    blurb: "He only fights beside the strong, so take out the big ones and he has to stand and watch. One of his creatures hits much harder every turn. Chump-blocking doesn't help: it tramples.",
    portrait: { name: "Rhonas the Indomitable", set: "AKH" }, colors: "G", difficulty: 5, life: 20, reward: ELITE, signature: STRENGTH, environment: "oasis",
    deck: deck("The Trial of Strength", [["Forest", 16], ["Oashra Cultivator", 1], ["Naga Vitalist", 1], ["Exemplar of Strength", 1], ["Feral Prowler", 1], ["Ornery Kudu", 1], ["Defiant Greatmaw", 1], ["Harrier Naga", 1], ["Crocodile of the Crossing", 1], ["Tenacious Hunter", 1],
      ["Quarry Hauler", 1], ["Colossapede", 1], ["Rampaging Hippo", 1], ["Scaled Behemoth", 1], ["Initiate's Companion", 1], ["Ambuscade", 1], ["Rhonas the Indomitable", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "scarab", name: "The Scarab God", title: "Boss · he's come to collect everyone", tier: "boss", archetype: "The dead of a whole city",
    blurb: "Zombies, and then your own creatures back as zombies. Killing him only sends him home for a turn. Nothing in this duel stays buried, so go for the one thing that does: his life total.",
    portrait: { name: "The Scarab God", set: "HOU" }, colors: "UB", difficulty: 5, life: 25, reward: BOSS, signature: PROCESSION, environment: "necropolis",
    deck: deck("The Hour of Eternity", [["Swamp", 10], ["Island", 7], ["Khenra Eternal", 2], ["Dread Wanderer", 1], ["Festering Mummy", 1], ["Tattered Mummy", 1], ["Lord of the Accursed", 1], ["Blighted Bat", 1], ["Accursed Horde", 1], ["Marauding Boneslasher", 1],
      ["Moaning Wall", 1], ["Merciless Eternal", 1], ["Spellweaver Eternal", 1], ["Eternal of Harsh Truths", 1], ["Carrion Screecher", 1], ["Plague Belcher", 1], ["Lurching Rotbeast", 1], ["Cursed Minotaur", 1], ["Liliana's Mastery", 1],
      ["Final Reward", 1], ["Unquenchable Thirst", 1], ["The Scarab God", 1]]),
  }),
  enemy({
    id: "locust", name: "The Locust God", title: "Boss · that isn't a cloud", tier: "boss", archetype: "One insect at a time",
    blurb: "A new insect every turn, and each of them flies and is in a hurry. It starts as a nuisance and ends as the weather. Bring something that blocks in the air, or be quick.",
    portrait: { name: "The Locust God", set: "HOU" }, colors: "UR", difficulty: 5, life: 25, reward: BOSS, signature: SWARM, environment: "darkness",
    deck: deck("The Hour of Promise", [["Island", 8], ["Mountain", 9], ["Aerial Guide", 2], ["Seeker of Insight", 1], ["Khenra Scrapper", 1], ["Thresher Lizard", 1], ["Firebrand Archer", 1], ["Enigma Drake", 1], ["Hekma Sentinels", 1], ["Curator of Mysteries", 1],
      ["Shimmerscale Drake", 1], ["Angler Drake", 1], ["Hyena Pack", 1], ["Minotaur Sureshot", 1], ["Bloodwater Entity", 1], ["Ominous Sphinx", 1], ["Glyph Keeper", 1], ["Zenith Seeker", 1], ["Open Fire", 1], ["Electrify", 1], ["The Locust God", 1]]),
  }),
];

export const AMONKHET: Plane = {
  id: P, act: 3, name: "Amonkhet", tagline: "Everything is prepared for your death",
  description: "One white city under a shimmering dome, and desert as far as the dead can walk. Here everyone is young, everyone is fit, and everyone's looking forward to dying properly. There are two suns, and the smaller one has nearly reached the horns on the horizon.",
  themes: ["gods", "mummies", "exert", "trials", "deserts"],
  art: { name: "Oketra's Monument", set: "AKH" }, cardSets: ["AKH", "HOU"], band: 2, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: AMONKHET_EVENTS, relicPool: AMONKHET_RELICS, cursedRelics: AMONKHET_CURSED_RELICS, rewards: REWARDS,
  shop: {
    title: "The Storehouse of Grave Goods", art: { name: "Anointer Priest", set: "AKH" },
    greeting: "\"These were buried with people who turned out not to need them,\" says the vizier. \"They got up again. Prices are on the jars. Please don't open the jars.\"",
    remedy: { name: "Honey and river water", text: "The honey is three thousand years old. It's still good. Honey always is." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...AMONKHET_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#d9a441", ambient: "amonkhet", modifier: WRAPPED, ease: ACT_EASE[3],
};
export const AMONKHET_EXTRA_RELICS = [...new Set([...AMONKHET_ELITE_RELICS, ...SCARAB_RELICS, ...LOCUST_RELICS, FERVOUR, STRENGTH, PROCESSION, SWARM, ...AMONKHET_CURSES])];
