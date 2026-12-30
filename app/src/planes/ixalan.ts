// IXALAN, the other second plane: pirates, vampires, merfolk and dinosaurs race for a golden city. Enemy decks are real
// cards of the block (XLN, RIX). Relic, curse, modifier and ability names and all texts are our own (checked, 2026-12-29).
import { IXALAN_CURSED_EVENTS } from "./cursed-events.ts";
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { IXALAN_RELICS as MORE_RELICS, IXALAN_ELITE_RELICS as MORE_ELITE, IXALAN_CURSED_RELICS, GOLDEN_CITY_RELICS } from "./ixalan-relics.ts";
import { IXALAN_EVENTS } from "./ixalan-events.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, always, whenever, cheaper, secondPhase, DIES, ENTERS, token } from "./plane-kit.ts";

const P = "ixalan";
const TREASURE = "c_a_treasure_sac";

const GOLD_FEVER: Relic = {
  id: "gold_fever", name: "Gold Fever", rarity: "S", kind: "plane", glyph: "◈",
  text: "Ixalan: the first time each turn a creature deals combat damage to a player, its controller creates a Treasure (sacrifice it for one mana of any color). You too.",
  script: whenever("Mode$ DamageDone | ValidSource$ Creature | ValidTarget$ Player | CombatDamage$ True | ActivationLimit$ 1", token(TREASURE, 1, "TriggeredSourceController"), "The first time each turn a creature deals combat damage to a player, its controller creates a Treasure token."),
};

export const IXALAN_ELITE_RELICS: Relic[] = [
  ...MORE_ELITE,
  { id: "sunfury_idol", name: "Idol of the Angry Sun", rarity: "R", tier: "elite", glyph: "☀", text: "Creatures you control with power 3 or more get +1/+1.",
    script: always("Creature.YouCtrl+powerGE3", "AddPower$ 1 | AddToughness$ 1", "Creatures you control with power 3 or greater get +1/+1.") },
  { id: "dusk_chalice", name: "Chalice of the Dusk Legion", rarity: "R", tier: "elite", glyph: "♆", text: "Whenever a creature you control deals combat damage to a player, you gain 2 life.",
    script: whenever("Mode$ DamageDone | ValidSource$ Creature.YouCtrl | ValidTarget$ Player | CombatDamage$ True", "DB$ GainLife | Defined$ You | LifeAmount$ 2", "Whenever a creature you control deals combat damage to a player, you gain 2 life.") },
  { id: "powder_keg", name: "The Storm Captain's Keg", rarity: "R", tier: "elite", glyph: "✸", text: "Whenever a creature enters under your control, your opponent loses 1 life.",
    script: whenever(`${ENTERS} | ValidCard$ Creature.YouCtrl`, "DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1", "Whenever a creature enters under your control, your opponent loses 1 life.") },
  { id: "orazca_chart", name: "Chart to the Golden City", rarity: "R", tier: "elite", glyph: "⌖", text: "You may play an additional land on each of your turns. Whenever a land enters under your control, you gain 1 life.",
    script: [...always("You", "AdjustLandPlays$ 1", "You may play an additional land on each of your turns."), ...whenever(`${ENTERS} | ValidCard$ Land.YouCtrl`, "DB$ GainLife | Defined$ You | LifeAmount$ 1", "Whenever a land enters under your control, you gain 1 life.")] },
];

export const AVATAR_RELICS: Relic[] = [
  ...GOLDEN_CITY_RELICS,
  { id: "sun_empire_crown", name: "Crown of the Sun Empire", rarity: "R", tier: "boss", glyph: "♛", text: "Creatures you control get +1/+1.",
    script: always("Creature.YouCtrl", "AddPower$ 1 | AddToughness$ 1", "Creatures you control get +1/+1.") },
  { id: "gilded_hoard", name: "Hoard Under the Temple", rarity: "R", tier: "boss", glyph: "❂", text: "You start each duel with two Treasures. (Sacrifice one: add one mana of any color.)", setup: [token(TREASURE, 2)] },
  { id: "immortal_splinter", name: "Splinter of the Undying Sun", rarity: "R", tier: "boss", glyph: "✺", maxLife: 3, text: "Your maximum life is 3 higher. Creature spells you cast cost {1} less.",
    script: cheaper("Creature", 1, "Creature spells you cast cost {1} less.") },
];

export const IXALAN_RELICS: Relic[] = [
  ...MORE_RELICS,
  { id: "lucky_doubloon", name: "Bent Lucky Doubloon", rarity: "C", glyph: "◎", text: "You start each duel with a Treasure. (Sacrifice it: add one mana of any color.)", setup: [token(TREASURE)] },
  { id: "boarding_axe", name: "Notched Boarding Axe", rarity: "U", glyph: "⚔", text: "Attacking creatures you control get +1/+0.",
    script: always("Creature.attacking+YouCtrl", "AddPower$ 1", "Attacking creatures you control get +1/+0.") },
  { id: "herald_conch", name: "Conch of the River Heralds", rarity: "U", glyph: "◌", needs: "merfolk|\\+1/\\+1 counter", text: "At the beginning of your end step, put a +1/+1 counter on target creature you control that already has one.",
    script: whenever("Mode$ Phase | Phase$ End of Turn | ValidPlayer$ You", "DB$ PutCounter | ValidTgts$ Creature.YouCtrl+counters_GE1_P1P1 | TgtPrompt$ Select target creature you control with a +1/+1 counter | CounterType$ P1P1 | CounterNum$ 1", "At the beginning of your end step, put a +1/+1 counter on target creature you control with a +1/+1 counter on it.") },
];

export const IXALAN_CURSES: Relic[] = [
  { id: "drowned_gold", name: "Gold of the Drowned", rarity: "C", curse: true, glyph: "☠", text: "Curse: your opponent starts each duel with a Treasure. It used to be yours.", setup: [token(TREASURE, 1, "Opponent")] },
];

const DUSK_ROSE: Relic = {
  id: "first_vampire", name: "Gift of the First Vampire", rarity: "S", kind: "signature", glyph: "❦", text: "The first time each turn a creature you control dies, she creates a 1/1 Vampire with lifelink.",
  script: whenever(`${DIES} | ValidCard$ Creature.OppCtrl | ActivationLimit$ 1`, token("w_1_1_vampire_lifelink"), "The first time each turn a creature an opponent controls dies, create a 1/1 white Vampire creature token with lifelink."),
};
const ENRAGED: Relic = {
  id: "storm_in_the_blood", name: "Storm in the Blood", rarity: "S", kind: "signature", glyph: "ϟ", text: "Pain only makes them angrier: whenever one of its creatures is dealt damage and survives, that creature gets a +1/+1 counter.",
  script: whenever("Mode$ DamageDoneOnce | ValidTarget$ Creature.YouCtrl", "DB$ PutCounter | Defined$ TriggeredTargetLKICopy | CounterType$ P1P1 | CounterNum$ 1", "Whenever a creature you control is dealt damage, put a +1/+1 counter on it."),
};
const SUN_ANSWERS: Relic = {
  id: "sun_answers", name: "The Sun Answers", rarity: "S", kind: "signature", glyph: "✹", text: "Second phase: the first time Gishath's side is at 10 life or less, it creates a 3/3 Dinosaur with trample and finds another Dinosaur in its library.",
  script: secondPhase(`${token("g_3_3_dinosaur_trample")} | SubAbility$ DBFind`, "When you're at 10 life or less for the first time, create a 3/3 green Dinosaur with trample, then search your library for a Dinosaur card and put it into your hand.",
    ["SVar:DBFind:DB$ ChangeZone | Origin$ Library | Destination$ Hand | ChangeType$ Creature.Dinosaur+YouOwn | ChangeNum$ 1 | Mandatory$ True"]),
};

const REWARDS: PlaneRewards = {
  types: ["Dinosaur", "Pirate", "Vampire", "Merfolk", "Siren", "Goblin"],
  mechanics: ["treasure", "explore", "raid", "enrage", "ascend", "city's blessing", "dinosaur", "pirate", "vampire", "merfolk"],
  themeWeight: 2.5,
  packs: packs("Ixalan booster", { name: "Unclaimed Territory", set: "XLN" }, "Gold-sealed booster", { name: "Dowsing Dagger", set: "XLN" }),
  curated: CURATED,
  highlights: [
    "Adanto Vanguard", "Territorial Hammerskull", "Bishop's Soldier", "Legion's Landing", "Settle the Wreckage", "Sanguine Sacrament", "Regal Caracal", "Mavren Fein, Dusk Apostle", "Imperial Aerosaur", "Kinjalli's Sunwing", "Trapjaw Tyrant", "Zetalpa, Primal Dawn", "Legion Conquistador", "Martyr of Dusk", "Bishop of Rebirth", "Tocatli Honor Guard", "Goring Ceratops", "Slaughter the Strong",
    "Warkite Marauder", "Siren Stormtamer", "Kopala, Warden of Waves", "Opt", "Chart a Course", "Nezahal, Primal Tide", "River's Rebuke", "Tempest Caller", "Storm Sculptor", "Entrancing Melody", "Silvergill Adept", "Dreamcaller Siren", "Air Elemental", "Waterknot",
    "Ravenous Chupacabra", "Vraska's Contempt", "Kitesail Freebooter", "Ruin Raider", "Tetzimoc, Primal Death", "Vona's Hunger", "Twilight Prophet", "Skymarch Bloodletter", "Bloodcrazed Paladin", "Fathom Fleet Captain", "Gruesome Fate", "Impale", "Dusk Legion Zealot", "Champion of Dusk", "Vicious Conquistador",
    "Captain Lannery Storm", "Rampaging Ferocidon", "Charging Monstrosaur", "Etali, Primal Storm", "Lightning Strike", "Rowdy Crew", "Burning Sun's Avatar", "Rekindling Phoenix", "Fiery Cannonade", "Goblin Trailblazer", "Silverclad Ferocidons", "Tilonalli's Summoner", "Fanatical Firebrand", "Star of Extinction",
    "Carnage Tyrant", "Ripjaw Raptor", "Deeproot Champion", "Jadelight Ranger", "Merfolk Branchwalker", "Drover of the Mighty", "Ghalta, Primal Hunger", "Thunderherd Migration", "Colossal Dreadmaw", "Thrashing Brontodon", "Savage Stomp", "Ranging Raptors", "Wayward Swordtooth", "Deeproot Warrior", "Polyraptor", "Growing Rites of Itlimoc",
    "Regisaur Alpha", "Gishath, Sun's Avatar", "Raging Swordtooth", "Hostage Taker", "Admiral Beckett Brass", "Dire Fleet Captain", "Vona, Butcher of Magan", "Shapers of Nature", "Elenda, the Dusk Rose", "Legion Lieutenant", "Merfolk Mistbinder", "Siegehorn Ceratops", "Raptor Hatchling", "Belligerent Brontodon", "Hadana's Climb", "Kumena, Tyrant of Orazca", "Zacama, Primal Calamity",
    "Vanquisher's Banner", "Pirate's Cutlass", "Treasure Map", "Pillar of Origins", "Gleaming Barrier",
  ],
  boss: {
    gishath: {
      cards: ["Gishath, Sun's Avatar", "Zacama, Primal Calamity", "Regisaur Alpha", "Carnage Tyrant", "Ghalta, Primal Hunger", "Etali, Primal Storm", "Zetalpa, Primal Dawn", "Nezahal, Primal Tide", "Tetzimoc, Primal Death", "Rekindling Phoenix", "Burning Sun's Avatar", "Trapjaw Tyrant", "Goring Ceratops",
        "Ripjaw Raptor", "Polyraptor", "Elenda, the Dusk Rose", "Vona, Butcher of Magan", "Twilight Prophet", "Ravenous Chupacabra", "Champion of Dusk", "Hostage Taker", "Admiral Beckett Brass", "Kopala, Warden of Waves", "Warkite Marauder", "Dreamcaller Siren", "Kumena, Tyrant of Orazca"],
      types: ["Dinosaur", "Vampire", "Pirate", "Merfolk", "Dragon"],
      mechanics: ["dinosaur", "enrage", "trample", "treasure"],
    },
  },
  eliteRelics: IXALAN_ELITE_RELICS,
  bossRelics: { gishath: AVATAR_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  cove: { name: "A cove on the Stormwreck Sea", art: { name: "Fell Flagship", set: "XLN" }, tint: "#1a2a33", fog: 0.4 },
  jungle: { name: "The deep jungle", art: { name: "Rootbound Crag", set: "XLN" }, tint: "#17290f", fog: 0.45 },
  river: { name: "The Great River", art: { name: "Sunpetal Grove", set: "XLN" }, tint: "#102c2a", fog: 0.45 },
  pachatupa: { name: "The gates of Pachatupa", art: { name: "Unclaimed Territory", set: "XLN" }, tint: "#33260f", fog: 0.35 },
  adanto: { name: "Fort Adanto by night", art: { name: "Drowned Catacomb", set: "XLN" }, tint: "#20192b", fog: 0.5 },
  storm: { name: "The plain of the storm", art: { name: "Dragonskull Summit", set: "XLN" }, tint: "#33180f", fog: 0.4 },
  orazca: { name: "The golden city of Orazca", art: { name: "Glacial Fortress", set: "XLN" }, tint: "#332a10", fog: 0.3 },
};

const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "brazen_coalition", name: "The Brazen Coalition", title: "A crew with somebody else's map", tier: "common", archetype: "Pirate raids",
    blurb: "Quick pirates who get better when they've attacked. Don't let the small ones through for free: every hit pays them in gold.",
    portrait: { name: "Captain Lannery Storm", set: "XLN" }, colors: "BR", difficulty: 2, life: 18, reward: COMMON, environment: "cove",
    deck: deck("The Brazen Coalition", [["Swamp", 7], ["Mountain", 7], ["Fathom Fleet Firebrand", 2], ["Rigging Runner", 2], ["Fathom Fleet Cutthroat", 2], ["Dire Fleet Hoarder", 2], ["Deadeye Tormentor", 1], ["Storm Fleet Arsonist", 1],
      ["Headstrong Brute", 1], ["Dire Fleet Captain", 1], ["Captain Lannery Storm", 1], ["Desperate Castaways", 1], ["Kitesail Freebooter", 1], ["Lightning Strike", 1]]),
  }),
  enemy({
    id: "dusk_legion", name: "The Legion of Dusk", title: "Conquistadors with long teeth", tier: "common", archetype: "Vampires and lifelink",
    blurb: "Holy knights who happen to drink blood. They gain life while they fight, so a slow race goes their way.",
    portrait: { name: "Mavren Fein, Dusk Apostle", set: "XLN" }, colors: "WB", difficulty: 3, life: 18, reward: COMMON, environment: "adanto",
    deck: deck("The Legion of Dusk", [["Plains", 7], ["Swamp", 7], ["Skymarch Bloodletter", 2], ["Bishop's Soldier", 2], ["Legion Conquistador", 2], ["Martyr of Dusk", 2], ["Queen's Commission", 1], ["Duskborne Skymarcher", 1],
      ["Adanto Vanguard", 1], ["Inspiring Cleric", 1], ["Vicious Conquistador", 1], ["Paladin of the Bloodstained", 1], ["Mavren Fein, Dusk Apostle", 1], ["Vampire's Zeal", 1]]),
  }),
  enemy({
    id: "river_heralds", name: "The River Heralds", title: "They were here before the map", tier: "common", archetype: "Merfolk and counters",
    blurb: "Merfolk who make each other bigger and slip past your blockers. The longer they stay together, the worse it gets.",
    portrait: { name: "Kumena's Speaker", set: "XLN" }, colors: "GU", difficulty: 3, life: 18, reward: COMMON, environment: "river",
    deck: deck("The River Heralds", [["Forest", 8], ["Island", 6], ["Kumena's Speaker", 2], ["Deeproot Warrior", 2], ["Merfolk Branchwalker", 1], ["Jadecraft Artisan", 1], ["Jade Guardian", 1], ["River Sneak", 1], ["Deeproot Elite", 1],
      ["Tempest Caller", 1], ["Shaper Apprentice", 1], ["Vineshaper Mystic", 1], ["Merfolk Mistbinder", 1], ["Storm Sculptor", 1], ["Silvergill Adept", 1], ["Crashing Tide", 1]]),
  }),
  enemy({
    id: "sun_empire", name: "The Sun Empire Patrol", title: "Knights who ride the wildlife", tier: "common", archetype: "Dinosaurs and riders",
    blurb: "Warriors first, then what they ride. Some of the dinosaurs do more when they're hurt, so kill them in one go or not at all.",
    portrait: { name: "Tilonalli's Knight", set: "XLN" }, colors: "RW", difficulty: 2, life: 18, reward: COMMON, environment: "pachatupa",
    deck: deck("The Sun Empire Patrol", [["Mountain", 7], ["Plains", 7], ["Raptor Companion", 2], ["Nest Robber", 2], ["Territorial Hammerskull", 2], ["Frilled Deathspitter", 1], ["Tilonalli's Knight", 1], ["Raptor Hatchling", 1],
      ["Bellowing Aegisaur", 1], ["Imperial Aerosaur", 1], ["Sun-Crested Pterodon", 1], ["Kinjalli's Caller", 1], ["Charging Monstrosaur", 1], ["Steadfast Armasaur", 1], ["Lightning Strike", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "elenda", name: "Elenda, the Dusk Rose", title: "Elite · the first vampire, awake again", tier: "elite", archetype: "Vampires that multiply",
    blurb: "Whatever you lose, she gains: a creature of yours dies, and a new Vampire stands beside her. Trade only when the trade is really good.",
    portrait: { name: "Elenda, the Dusk Rose", set: "RIX" }, colors: "WB", difficulty: 4, life: 19, reward: ELITE, signature: DUSK_ROSE, environment: "adanto",
    deck: deck("The Dusk Rose", [["Swamp", 8], ["Plains", 7], ["Elenda, the Dusk Rose", 1], ["Skymarch Bloodletter", 2], ["Martyr of Dusk", 2], ["Vicious Conquistador", 1], ["Famished Paladin", 1], ["Vampire Champion", 1], ["Dusk Charger", 1],
      ["Paladin of Atonement", 1], ["Vampire Revenant", 1], ["Bishop of the Bloodstained", 1], ["Legion Lieutenant", 1], ["Moment of Craving", 1], ["Impale", 1]]),
  }),
  enemy({
    id: "etali", name: "Etali, Primal Storm", title: "Elite · weather with teeth", tier: "elite", archetype: "Enraged dinosaurs",
    blurb: "Every wound that doesn't kill makes them stronger. No scratches, then: block with something that finishes the job.",
    portrait: { name: "Etali, Primal Storm", set: "RIX" }, colors: "RG", difficulty: 4, life: 19, reward: ELITE, signature: ENRAGED, environment: "storm",
    deck: deck("The Primal Storm", [["Mountain", 8], ["Forest", 7], ["Etali, Primal Storm", 1], ["Frenzied Raptor", 2], ["Nest Robber", 1], ["Raging Swordtooth", 1], ["Ravenous Daggertooth", 1], ["Ranging Raptors", 1], ["Frilled Deathspitter", 1],
      ["Charging Monstrosaur", 1], ["Ancient Brontodon", 1], ["Grazing Whiptail", 1], ["Drover of the Mighty", 1], ["Thrash of Raptors", 1], ["Otepec Huntmaster", 1], ["Savage Stomp", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "gishath", name: "Gishath, Sun's Avatar", title: "Boss · the sun, on two legs", tier: "boss", archetype: "Dinosaur ramp",
    blurb: "Lands and hatchlings first, then things you can feel coming through the ground. Win early or keep an answer for something huge. At 10 life the sun answers: a Dinosaur at once, and another on its way.",
    portrait: { name: "Gishath, Sun's Avatar", set: "XLN" }, colors: "RGW", difficulty: 5, life: 24, reward: BOSS, signature: SUN_ANSWERS, environment: "orazca",
    deck: deck("The Sun's Avatar", [["Forest", 7], ["Mountain", 5], ["Plains", 4], ["Drover of the Mighty", 2], ["Ranging Raptors", 2], ["Thunderherd Migration", 2], ["Frenzied Raptor", 2], ["Raptor Companion", 1], ["Raging Swordtooth", 1],
      ["Grazing Whiptail", 1], ["Bellowing Aegisaur", 1], ["Territorial Hammerskull", 1], ["Regisaur Alpha", 1], ["Colossal Dreadmaw", 1], ["Burning Sun's Avatar", 1], ["Lightning Strike", 1], ["Gishath, Sun's Avatar", 1]]),
  }),
];

export const IXALAN: Plane = {
  id: P, act: 2, name: "Ixalan", tagline: "Four peoples, one golden city",
  description: "Somewhere in this jungle stands a city made of gold. The pirates have a map, the vampires have a prophecy, the merfolk know where it is and won't say, and the empire has dinosaurs. You have a good pair of boots.",
  themes: ["dinosaurs", "pirates", "vampires", "merfolk", "treasure"],
  art: { name: "Unclaimed Territory", set: "XLN" }, cardSets: ["XLN", "RIX"], band: 2, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: [...IXALAN_EVENTS, ...IXALAN_CURSED_EVENTS], relicPool: IXALAN_RELICS, cursedRelics: IXALAN_CURSED_RELICS, rewards: REWARDS,
  shop: {
    title: "The Quartermaster's Raft", art: { name: "Dire Fleet Hoarder", set: "XLN" },
    greeting: "\"Everything fell off a ship. Some of it while I was pushing. You break it, you've bought it, and you've bought the raft.\"",
    remedy: { name: "Ship's rum", text: "For the wound. Then for you." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...IXALAN_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#3f9e4f", ambient: "ixalan", modifier: GOLD_FEVER, ease: ACT_EASE[2],
};
export const IXALAN_EXTRA_RELICS = [...IXALAN_ELITE_RELICS, ...AVATAR_RELICS, DUSK_ROSE, ENRAGED, SUN_ANSWERS, ...IXALAN_CURSES];
