// LORWYN, a third first plane: a storybook land of endless summer where every people keeps to its own, and keeps score. Enemy decks are real
// cards of the block (LRW, MOR). Relic, curse, rule and ability names and all texts are our own.
import { LORWYN_EVENTS } from "./lorwyn-events.ts";
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { LORWYN_RELICS, LORWYN_ELITE_RELICS, LORWYN_CURSED_RELICS, SIEGE_TOWER_RELICS, CLIQUE_RELICS } from "./lorwyn-relics.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, scry, token, UPKEEP, HIT, FIRST, DRAW } from "./plane-kit.ts";
import { special, aura, when } from "./craft-kit.ts";

const P = "lorwyn";

const SMALL_WAGER = special("plane", "small_wager", "A Small Wager", "â§", "Lorwyn: everybody here likes to know what's coming. At the beginning of each player's upkeep, that player scries 1. You too.",
  [when("At the beginning of your upkeep, scry 1.", UPKEEP, scry(1))], { everySeat: true });
export const LORWYN_CURSES: Relic[] = [
  special("curse", "glamer_sickness", "Glamer-Sick", "â˜„", "Curse: you start each duel with 3 life less, and everything smells faintly of violets.", [], { startLife: -3 }),
];
const GILDED_HUNT = special("signature", "gilded_hunt", "The Hunt Needs More Hunters", "â™ ", "Every hit brings the next: the first time each turn his creatures deal combat damage to you, he creates a 1/1 Elf Warrior.",
  [when("The first time each turn creatures you control deal combat damage to an opponent, create a 1/1 green Elf Warrior creature token.", `${HIT} | ${FIRST}`, token("g_1_1_elf_warrior"))]);
const WALKING_FIRE = special("signature", "walking_fire", "Fire Doesn't Queue", "â™¨", "Her Elementals have haste, and every attacking one burns a little hotter: +1/+0.",
  [aura("Elementals you control have haste.", "Creature.Elemental+YouCtrl", "AddKeyword$ Haste"), aura("Attacking Elementals you control get +1/+0.", "Creature.Elemental+attacking+YouCtrl", "AddPower$ 1")]);
const GROUND_SHAKES = special("signature", "ground_shakes", "The Ground Shakes First", "â©š", "You can't stand straight while he walks: the first time each turn one of his creatures attacks, one of your creatures can't block this turn.",
  [when("The first time each turn a creature you control attacks, target creature an opponent controls can't block this turn.", `Mode$ Attacks | ValidCard$ Creature.YouCtrl | ${FIRST}`, "DB$ Pump | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls | KW$ HIDDEN CARDNAME can't block. | IsCurse$ True")]);
const LITTLE_THEFTS = special("signature", "little_thefts", "Three Little Thefts", "âœ§", "They take something every time: the first time each turn their creatures deal combat damage to you, they draw a card.",
  [when("The first time each turn creatures you control deal combat damage to an opponent, draw a card.", `${HIT} | ${FIRST}`, DRAW)]);

const REWARDS: PlaneRewards = {
  types: ["Kithkin", "Merfolk", "Goblin", "Elf", "Faerie", "Giant", "Treefolk", "Elemental", "Shapeshifter"],
  mechanics: ["changeling", "champion", "evoke", "clash", "kinship", "reinforce", "prowl", "kithkin", "merfolk", "goblin", "elf", "elves", "faerie", "giant", "treefolk", "elemental"],
  themeWeight: 2.5,
  packs: packs("Lorwyn booster", { name: "Windbrisk Heights", set: "LRW" }, "Dawn-dewed booster", { name: "Primal Beyond", set: "MOR" }),
  curated: CURATED,
  highlights: [
    "Knight of Meadowgrain", "Wizened Cenn", "Goldmeadow Stalwart", "Thoughtweft Trio", "Cloudgoat Ranger", "Galepowder Mage", "Mirror Entity", "Ajani Goldmane", "Oblivion Ring", "Kinsbaile Cavalier", "Preeminent Captain", "Reveillark", "Stonehewer Giant", "Militia's Pride", "Brigid, Hero of Kinsbaile", "Austere Command", "Purity",
    "Mulldrifter", "Vendilion Clique", "Cryptic Command", "Merrow Reejerey", "Sower of Temptation", "Mistbind Clique", "Pestermite", "Spellstutter Sprite", "Scion of Oona", "Ponder", "Sygg, River Guide", "Surgespanner", "Silvergill Douser", "Wanderwine Prophets", "Supreme Exemplar", "Aethersnipe", "Grimoire Thief",
    "Bitterblossom", "Shriekmaw", "Nameless Inversion", "Oona's Prowler", "Profane Command", "Mad Auntie", "Warren Pilferers", "Earwig Squad", "Stinkdrinker Bandit", "Marsh Flitter", "Liliana Vess", "Scarblade Elite", "Boggart Mob", "Maralen of the Mornsong", "Weed Strangle", "Knucklebone Witch", "Dread", "Eyeblight's Ending", "Stenchskipper",
    "Ashling the Pilgrim", "Incandescent Soulstoke", "Lash Out", "Tarfire", "Countryside Crusher", "Taurean Mauler", "Nova Chaser", "Sunrise Sovereign", "Vengeful Firebrand", "Hostility", "Chandra Nalaar", "Mudbutton Torchrunner", "Inner-Flame Acolyte", "Spitebellows", "Shared Animosity", "Changeling Berserker", "Thundercloud Shaman", "Lightning Crafter",
    "Imperious Perfect", "Wren's Run Vanquisher", "Garruk Wildspeaker", "Chameleon Colossus", "Cloudthresher", "Briarhorn", "Bramblewood Paragon", "Wren's Run Packmaster", "Lys Alana Huntmaster", "Masked Admirers", "Jagged-Scar Archers", "Timber Protector", "Leaf-Crowned Elder", "Unstoppable Ash", "Vigor", "Wolf-Skull Shaman", "Immaculate Magistrate", "Dauntless Dourbark",
    "Doran, the Siege Tower", "Horde of Notions", "Nath of the Gilt-Leaf", "Gaddock Teeg", "Wort, Boggart Auntie", "Brion Stoutarm", "Wydwen, the Biting Gale", "Obsidian Battle-Axe", "Door of Destinies", "Thornbite Staff", "Runed Stalactite",
  ],
  boss: {
    doran: {
      cards: ["Doran, the Siege Tower", "Timber Protector", "Leaf-Crowned Elder", "Unstoppable Ash", "Dauntless Dourbark", "Chameleon Colossus", "Vigor", "Purity", "Reveillark", "Indomitable Ancients", "Battletide Alchemist", "Stonehewer Giant", "Brion Stoutarm", "Sunrise Sovereign", "Countryside Crusher", "Hamletback Goliath",
        "Cairn Wanderer", "Fendeep Summoner", "Dread", "Nath of the Gilt-Leaf", "Guile", "Supreme Exemplar", "Aethersnipe", "Mulldrifter", "Horde of Notions"],
      types: ["Treefolk", "Giant", "Elemental"], mechanics: ["treefolk", "toughness", "giant"],
    },
    vendilion: {
      cards: ["Vendilion Clique", "Mistbind Clique", "Sower of Temptation", "Scion of Oona", "Wydwen, the Biting Gale", "Bitterblossom", "Cryptic Command", "Oona's Prowler", "Notorious Throng", "Pestermite", "Maralen of the Mornsong", "Profane Command", "Shriekmaw", "Stenchskipper", "Mirror Entity", "Galepowder Mage",
        "Preeminent Captain", "Ashling the Pilgrim", "Taurean Mauler", "Incandescent Soulstoke", "Lightning Crafter", "Cloudthresher", "Garruk Wildspeaker", "Wren's Run Packmaster", "Masked Admirers"],
      types: ["Faerie", "Rogue", "Shapeshifter"], mechanics: ["faerie", "flash", "flying", "prowl"],
    },
  },
  eliteRelics: LORWYN_ELITE_RELICS,
  bossRelics: { doran: SIEGE_TOWER_RELICS, vendilion: CLIQUE_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  meadow: { name: "Goldmeadow at noon", art: { name: "Rustic Clachan", set: "MOR" }, tint: "#2f3312", fog: 0.25 },
  wanderwine: { name: "The banks of the Wanderwine", art: { name: "Wanderwine Hub", set: "LRW" }, tint: "#10302f", fog: 0.35 },
  warren: { name: "Auntie's warren", art: { name: "Auntie's Hovel", set: "LRW" }, tint: "#2b1d12", fog: 0.45 },
  heights: { name: "The giants' bed", art: { name: "Ancient Amphitheater", set: "LRW" }, tint: "#33280f", fog: 0.3 },
  gilt_leaf: { name: "The Gilt-Leaf Wood", art: { name: "Gilt-Leaf Palace", set: "LRW" }, tint: "#1b2c12", fog: 0.35 },
  crag: { name: "The road up the burning mountain", art: { name: "Vivid Crag", set: "LRW" }, tint: "#381a0c", fog: 0.35 },
  murmuring: { name: "The Murmuring Bosk", art: { name: "Murmuring Bosk", set: "MOR" }, tint: "#172914", fog: 0.45 },
  glen: { name: "A glen that wasn't here yesterday", art: { name: "Secluded Glen", set: "LRW" }, tint: "#1b1a35", fog: 0.45 },
};
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "goldmeadow", name: "The Goldmeadow Militia", title: "Small, neighbourly, and armed", tier: "common", archetype: "Kithkin in numbers",
    blurb: "One kithkin is a nuisance, four are an army: they make each other stronger. Thin them out early, before they've all arrived.",
    portrait: { name: "Wizened Cenn", set: "LRW" }, colors: "W", difficulty: 2, life: 16, reward: COMMON, environment: "meadow",
    deck: deck("The Goldmeadow Militia", [["Plains", 14], ["Goldmeadow Stalwart", 2], ["Kinsbaile Skirmisher", 2], ["Kithkin Healer", 2], ["Knight of Meadowgrain", 1], ["Kithkin Greatheart", 1], ["Ballyrush Banneret", 1], ["Burrenton Bombardier", 1],
      ["Kithkin Zephyrnaut", 1], ["Springjack Knight", 1], ["Order of the Golden Cricket", 1], ["Plover Knights", 1], ["Cloudgoat Ranger", 1], ["Surge of Thoughtweft", 1]]),
  }),
  enemy({
    id: "merrow_school", name: "The Wanderbrine School", title: "The river has opinions", tier: "common", archetype: "Merfolk tricks",
    blurb: "They tap your blockers, slip past the rest and come back for more. Not one of them is big, so make them fight on dry land.",
    portrait: { name: "Merrow Reejerey", set: "LRW" }, colors: "WU", difficulty: 2, life: 16, reward: COMMON, environment: "wanderwine",
    deck: deck("The Wanderbrine School", [["Island", 8], ["Plains", 6], ["Deeptread Merrow", 2], ["Stonybrook Schoolmaster", 2], ["Silvergill Douser", 1], ["Stonybrook Angler", 1], ["Judge of Currents", 1], ["Streambed Aquitects", 1], ["Merrow Reejerey", 1],
      ["Paperfin Rascal", 1], ["Harpoon Sniper", 1], ["Merrow Harbinger", 1], ["Veteran of the Depths", 1], ["Inkfathom Divers", 1], ["Wellgabber Apothecary", 1], ["Sygg, River Guide", 1]]),
  }),
  enemy({
    id: "aunties_warren", name: "Auntie Wort's Warren", title: "They were only going to look", tier: "common", archetype: "Boggart mischief",
    blurb: "A great many boggarts with very little plan. They trade themselves for your good creatures without a second thought, mostly because there wasn't a first.",
    portrait: { name: "Wort, Boggart Auntie", set: "LRW" }, colors: "BR", difficulty: 2, life: 16, reward: COMMON, environment: "warren",
    deck: deck("Auntie's Warren", [["Swamp", 7], ["Mountain", 7], ["Exiled Boggart", 2], ["Adder-Staff Boggart", 2], ["Mudbutton Clanger", 1], ["Facevaulter", 1], ["Boggart Sprite-Chaser", 1], ["Mudbutton Torchrunner", 1], ["Squeaking Pie Sneak", 1],
      ["Boggart Loggers", 1], ["Spiderwig Boggart", 1], ["Caterwauling Boggart", 1], ["Quill-Slinger Boggart", 1], ["Squeaking Pie Grubfellows", 1], ["Wort, Boggart Auntie", 1], ["Tarfire", 1]]),
  }),
  enemy({
    id: "big_brothers", name: "Brion's Big Brothers", title: "Woken up too early", tier: "common", archetype: "Giants",
    blurb: "Slow to start and hard to stop. You have a few quiet turns at the beginning: use them, because nothing about the later ones is quiet.",
    portrait: { name: "Brion Stoutarm", set: "LRW" }, colors: "RW", difficulty: 3, life: 16, reward: COMMON, environment: "heights",
    deck: deck("The Big Brothers", [["Plains", 8], ["Mountain", 7], ["Blind-Spot Giant", 2], ["Hillcomber Giant", 2], ["Fire-Belly Changeling", 2], ["Avian Changeling", 1], ["Lowland Oaf", 1], ["Changeling Sentinel", 1], ["War-Spike Changeling", 1],
      ["Brion Stoutarm", 1], ["Wandering Graybeard", 1], ["Axegrinder Giant", 1], ["Lairwatch Giant", 1], ["Crush Underfoot", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "nath", name: "Nath of the Gilt-Leaf", title: "Elite Â· he finds you unsightly", tier: "elite", archetype: "An elf hunt that grows",
    blurb: "His hunters are quick and get along far too well, and each time one of them hits you, another joins. Block early, even if it hurts.",
    portrait: { name: "Nath of the Gilt-Leaf", set: "LRW" }, colors: "BG", difficulty: 4, life: 17, reward: ELITE, signature: GILDED_HUNT, environment: "gilt_leaf",
    deck: deck("The Gilded Hunt", [["Forest", 8], ["Swamp", 7], ["Leaf Gilder", 1], ["Wren's Run Vanquisher", 1], ["Bramblewood Paragon", 1], ["Scarred Vinebreeder", 1], ["Imperious Perfect", 1], ["Lys Alana Bowmaster", 1], ["Winnower Patrol", 2],
      ["Jagged-Scar Archers", 1], ["Lys Alana Huntmaster", 1], ["Moonglove Winnower", 1], ["Nath's Elite", 1], ["Nath of the Gilt-Leaf", 1], ["Eyeblight's Ending", 1], ["Elvish Promenade", 1]]),
  }),
  enemy({
    id: "ashling", name: "Ashling the Pilgrim", title: "Elite Â· she walks, and things catch fire", tier: "elite", archetype: "Elementals in a hurry",
    blurb: "Everything she brings attacks at once and hits harder than it looks. Keep something back to block with, and don't let her stand there and grow.",
    portrait: { name: "Ashling the Pilgrim", set: "LRW" }, colors: "R", difficulty: 4, life: 17, reward: ELITE, signature: WALKING_FIRE, environment: "crag",
    deck: deck("The Pilgrim's Flame", [["Mountain", 16], ["Flamekin Brawler", 1], ["Flamekin Bladewhirl", 1], ["Ashling the Pilgrim", 1], ["Soulbright Flamekin", 2], ["Sunflare Shaman", 1], ["Inner-Flame Acolyte", 1], ["Seething Pathblazer", 1], ["Inner-Flame Igniter", 1],
      ["Ceaseless Searblades", 1], ["Vengeful Firebrand", 1], ["Ingot Chewer", 1], ["Spitebellows", 1], ["Lash Out", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "doran", name: "Doran, the Siege Tower", title: "Boss Â· the oldest grudge in the forest", tier: "boss", archetype: "Treefolk who hit with their trunks",
    blurb: "Around him, everyone fights with their toughness instead of their strength, so that harmless wall isn't harmless. And when he walks, one of your creatures always loses its footing.",
    portrait: { name: "Doran, the Siege Tower", set: "LRW" }, colors: "WBG", difficulty: 5, life: 14, reward: BOSS, signature: GROUND_SHAKES, environment: "murmuring",
    deck: deck("The Siege Tower", [["Forest", 7], ["Swamp", 5], ["Plains", 4], ["Treefolk Harbinger", 1], ["Bosk Banneret", 2], ["Battlewand Oak", 1], ["Black Poplar Shaman", 1], ["Doran, the Siege Tower", 1], ["Oaken Brawler", 2], ["Indomitable Ancients", 1],
      ["Cloudcrown Oak", 1], ["Bog-Strider Ash", 1], ["Ambassador Oak", 1], ["Dauntless Dourbark", 1], ["Sentry Oak", 1], ["Timber Protector", 1], ["Everbark Shaman", 1], ["Weed-Pruner Poplar", 1], ["Seedguide Ash", 1], ["Lignify", 1]]),
  }),
  enemy({
    id: "vendilion", name: "The Vendilion Clique", title: "Boss Â· three of them, and you'll only see two", tier: "boss", archetype: "Faeries on the wing",
    blurb: "Tiny, quick, and nearly all of them fly. Every time they get through they pick your pocket and draw a card. You need something that reaches the air, or you need to be faster.",
    portrait: { name: "Vendilion Clique", set: "MOR" }, colors: "UB", difficulty: 5, life: 14, reward: BOSS, signature: LITTLE_THEFTS, environment: "glen",
    deck: deck("The Clique", [["Island", 8], ["Swamp", 8], ["Nightshade Stinger", 2], ["Dewdrop Spy", 2], ["Spellstutter Sprite", 1], ["Nectar Faerie", 1], ["Oona's Blackguard", 1], ["Oona's Prowler", 1], ["Pestermite", 1], ["Thieving Sprite", 1], ["Scion of Oona", 1],
      ["Vendilion Clique", 1], ["Dreamspoiler Witches", 1], ["Sentinels of Glen Elendra", 1], ["Latchkey Faerie", 1], ["Faerie Harbinger", 1], ["Wydwen, the Biting Gale", 1], ["Nightshade Schemers", 1], ["Nameless Inversion", 1]]),
  }),
];

export const LORWYN: Plane = {
  id: P, act: 1, name: "Lorwyn", tagline: "Endless summer, endless quarrels",
  description: "It never gets dark here, the bread is good, and everyone is part of a family. Yours isn't one of them. The elves find you ugly, the faeries find you interesting, and the trees have been talking about you since this morning.",
  themes: ["kithkin", "merfolk", "boggarts", "elves", "faeries", "giants"],
  art: { name: "Vivid Meadow", set: "LRW" }, cardSets: ["LRW", "MOR"], band: 1, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: LORWYN_EVENTS, relicPool: LORWYN_RELICS, cursedRelics: LORWYN_CURSED_RELICS, rewards: REWARDS,
  shop: {
    title: "The Cart That's Always Just Leaving", art: { name: "Kithkin Healer", set: "LRW" },
    greeting: "\"Everything's fresh, nothing's stolen, and the goat isn't for sale. The goat is family. Well, the goat's for sale a little.\"",
    remedy: { name: "Meadow honey", text: "On bread, or straight on the wound." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...LORWYN_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#8fae3a", ambient: "lorwyn", modifier: SMALL_WAGER, ease: ACT_EASE[1],
};
export const LORWYN_EXTRA_RELICS = [...new Set([...LORWYN_ELITE_RELICS, ...SIEGE_TOWER_RELICS, ...CLIQUE_RELICS, GILDED_HUNT, WALKING_FIRE, GROUND_SHAKES, LITTLE_THEFTS, ...LORWYN_CURSES])];
