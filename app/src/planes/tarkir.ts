// TARKIR, a third second plane: five clans at war with each other, and dragons above them all. Enemy decks are real cards of the block (KTK,
// FRF, DTK). Relic, curse, rule and ability names and all texts are our own.
import { TARKIR_EVENTS } from "./tarkir-events.ts";
import type { Plane, Enemy, PlaneRewards, Environment } from "./types.ts";
import { TARKIR_RELICS, TARKIR_ELITE_RELICS, TARKIR_CURSED_RELICS, ATARKA_RELICS, OJUTAI_RELICS } from "./tarkir-relics.ts";
import { RELICS, type Relic } from "../relics.ts";
import { deck, COMMON, ELITE, BOSS, STEPS, ACT_EASE, CURATED, packs, token, ATTACKER, COMBAT, FIRST, UPKEEP } from "./plane-kit.ts";
import { special, when, pumpOne } from "./craft-kit.ts";

const P = "tarkir";

const WAR_CRY = special("plane", "war_cry", "Everyone Charges", "⚔", "Tarkir: nobody here likes to go second. The first creature a player attacks with each turn gets +1/+1 until end of turn. Yours too.",
  [when("The first creature you control that attacks each turn gets +1/+1 until end of turn.", `Mode$ Attacks | ValidCard$ Creature.YouCtrl | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1 | NumDef$ +1`)], { everySeat: true });
export const TARKIR_CURSES: Relic[] = [
  special("curse", "blood_price", "A Price on Your Head", "⌖", "Curse: somebody has paid for a guard to be there first. Your opponent starts each duel with a 1/1 Warrior.", [], { setup: [token("w_1_1_warrior", 1, "Opponent")] }),
];
const NO_ONE_WALKS = special("signature", "no_one_walks", "Nobody Walks, Everybody Rides", "⚑", "The horde never comes alone: the first time each turn one of his creatures attacks, a 1/1 Warrior rides in with it.",
  [when("The first time each turn a creature you control attacks, create a 1/1 white Warrior creature token that's tapped and attacking.", `Mode$ Attacks | ValidCard$ Creature.YouCtrl | ${FIRST}`, `${token("w_1_1_warrior")} | TokenTapped$ True | TokenAttacking$ True`)]);
const PIT = special("signature", "pit_is_never_empty", "The Pit Is Never Empty", "☠", "At the beginning of her upkeep the top card of her library goes into her graveyard, and if it's a creature, a 2/2 Zombie climbs out.",
  [when("At the beginning of your upkeep, mill a card. If a creature card was milled this way, create a 2/2 black Zombie creature token.", UPKEEP, "DB$ Mill | Defined$ You | NumCards$ 1 | RememberMilled$ True | SubAbility$ DBRise",
    [`SVar:DBRise:${token("b_2_2_zombie")} | ConditionDefined$ Remembered | ConditionPresent$ Creature | SubAbility$ DBForget`, "SVar:DBForget:DB$ Cleanup | ClearRemembered$ True"])]);
const HUNGRY = special("signature", "tribute_of_meat", "Tribute of Meat", "♨", "She's always hungry, and you're standing closest: at the beginning of her upkeep, she burns one of your creatures for 1 damage.",
  [when("At the beginning of your upkeep, this deals 1 damage to target creature an opponent controls.", UPKEEP, "DB$ DealDamage | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls | NumDmg$ 1")]);
const LESSON = special("signature", "lesson_from_above", "A Lesson from Above", "⌒", "He teaches by demonstration: at the beginning of combat on his turn, one of his creatures gets +1/+1 and flying until end of turn.",
  [when("At the beginning of combat on your turn, target creature you control gets +1/+1 and gains flying until end of turn.", COMBAT, pumpOne(1, 1, "Flying"))]);

const REWARDS: PlaneRewards = {
  types: ["Dragon", "Warrior", "Monk", "Shaman", "Naga", "Snake", "Orc", "Djinn", "Bear"],
  mechanics: ["raid", "morph", "manifest", "prowess", "delve", "outlast", "ferocious", "dash", "exploit", "bolster", "formidable", "rebound", "megamorph", "dragon", "\\+1/\\+1 counter"],
  themeWeight: 2.5,
  packs: packs("Tarkir booster", { name: "Scoured Barrens", set: "KTK" }, "Scale-bound booster", { name: "Haven of the Spirit Dragon", set: "DTK" }),
  curated: CURATED,
  highlights: [
    "Seeker of the Way", "Monastery Mentor", "Wingmate Roc", "High Sentinels of Arashin", "Abzan Falconer", "Mardu Hordechief", "Ainok Bond-Kin", "Secure the Wastes", "Valorous Stance", "Silkwrap", "Soulfire Grand Master", "Sunscorch Regent", "Citadel Siege", "Master of Pearls", "Abzan Battle Priest", "Hidden Dragonslayer", "End Hostilities", "Arashin Foremost",
    "Mantis Rider", "Icefall Regent", "Stratus Dancer", "Shorecrasher Elemental", "Treasure Cruise", "Dig Through Time", "Mistfire Weaver", "Jeskai Elder", "Thousand Winds", "Pearl Lake Ancient", "Monastery Siege", "Torrent Elemental", "Shu Yun, the Silent Tempest", "Silumgar Sorcerer", "Ojutai's Command", "Reality Shift", "Anticipate",
    "Bloodsoaked Champion", "Gurmag Angler", "Tasigur, the Golden Fang", "Murderous Cut", "Brutal Hordechief", "Ultimate Price", "Silumgar Assassin", "Grim Haruspex", "Rakshasa Deathdealer", "Deathbringer Regent", "Blood-Chin Fanatic", "Mardu Strike Leader", "Archfiend of Depravity", "Sidisi, Undead Vizier", "Risen Executioner", "Crux of Fate", "Rakshasa Gravecaller", "Reckless Imp",
    "Monastery Swiftspear", "Goblin Heelcutter", "Zurgo Bellstriker", "Thunderbreak Regent", "Roast", "Alesha, Who Smiles at Death", "Flamewake Phoenix", "Ashcloud Phoenix", "Hordeling Outburst", "Shaman of the Great Hunt", "Sarkhan, the Dragonspeaker", "Draconic Roar", "Wild Slash", "War-Name Aspirant", "Dragon Whisperer", "Outpost Siege", "Crater's Claws", "Mardu Heart-Piercer",
    "Heir of the Wilds", "Den Protector", "Deathmist Raptor", "Warden of the First Tree", "Rattleclaw Mystic", "Savage Punch", "Surrak, the Hunt Caller", "Yasova Dragonclaw", "Hooded Hydra", "Whisperwood Elemental", "Collected Company", "Shaman of Forgotten Ways", "Temur War Shaman", "Avatar of the Resolute", "Temur Sabertooth", "Hardened Scales", "Foe-Razer Regent", "Epic Confrontation",
    "Siege Rhino", "Anafenza, the Foremost", "Savage Knuckleblade", "Butcher of the Horde", "Sidisi, Brood Tyrant", "Zurgo Helmsmasher", "Surrak Dragonclaw", "Chief of the Edge", "Kolaghan's Command", "Dragonlord Ojutai", "Dragonlord Atarka", "Dragonlord Silumgar", "Dragonlord Dromoka", "Dragonlord Kolaghan", "Dromoka's Command", "Ghostfire Blade", "Hero's Blade",
  ],
  boss: {
    atarka: {
      cards: ["Dragonlord Atarka", "Atarka, World Render", "Savage Ventmaw", "Harbinger of the Hunt", "Thunderbreak Regent", "Foe-Razer Regent", "Surrak, the Hunt Caller", "Surrak Dragonclaw", "Shaman of the Great Hunt", "Whisperwood Elemental", "Temur War Shaman", "Stormwing Dragon", "Dragonlord Kolaghan", "Deathbringer Regent", "Sunscorch Regent",
        "Dragonlord Dromoka", "Dromoka, the Eternal", "Wingmate Roc", "Icefall Regent", "Dragonlord Silumgar", "Archfiend of Depravity", "Butcher of the Horde", "Savage Knuckleblade", "Torrent Elemental", "Siege Rhino"],
      types: ["Dragon", "Beast", "Bear"], mechanics: ["dragon", "formidable", "ferocious", "trample"],
    },
    ojutai: {
      cards: ["Dragonlord Ojutai", "Ojutai, Soul of Winter", "Pristine Skywise", "Ojutai Exemplars", "Monastery Mentor", "Soulfire Grand Master", "Mantis Rider", "Narset, Enlightened Master", "Shu Yun, the Silent Tempest", "Icefall Regent", "Stratus Dancer", "High Sentinels of Arashin", "Sage of the Inward Eye", "Dragonlord's Prerogative", "Sunscorch Regent",
        "Dragonlord Silumgar", "Necromaster Dragon", "Tasigur, the Golden Fang", "Brutal Hordechief", "Alesha, Who Smiles at Death", "Flamewake Phoenix", "Dragon-Style Twins", "Warden of the First Tree", "Den Protector", "Dragonlord Dromoka"],
      types: ["Dragon", "Monk", "Djinn", "Bird"], mechanics: ["prowess", "rebound", "flying", "noncreature"],
    },
  },
  eliteRelics: TARKIR_ELITE_RELICS,
  bossRelics: { atarka: ATARKA_RELICS, ojutai: OJUTAI_RELICS },
};

const ENVIRONMENTS: Record<string, Environment> = {
  sands: { name: "The Shifting Wastes", art: { name: "Sandsteppe Citadel", set: "KTK" }, tint: "#332812", fog: 0.35 },
  monastery: { name: "The monastery on the river", art: { name: "Mystic Monastery", set: "KTK" }, tint: "#132a36", fog: 0.35 },
  tundra: { name: "The Qal Sisma mountains", art: { name: "Frontier Bivouac", set: "KTK" }, tint: "#1b2c2e", fog: 0.4 },
  steppe: { name: "The steppe, at a gallop", art: { name: "Wind-Scarred Crag", set: "KTK" }, tint: "#35200f", fog: 0.35 },
  outpost: { name: "The wingthrone", art: { name: "Nomad Outpost", set: "KTK" }, tint: "#33150f", fog: 0.4 },
  palace: { name: "The palace over the pit", art: { name: "Opulent Palace", set: "KTK" }, tint: "#172a1c", fog: 0.5 },
  ayagor: { name: "The bowl where the tribute is brought", art: { name: "Rugged Highlands", set: "KTK" }, tint: "#36190d", fog: 0.4 },
  sanctuary: { name: "The sanctuary above the clouds", art: { name: "Tranquil Cove", set: "KTK" }, tint: "#14263b", fog: 0.4 },
};
const enemy = (e: Omit<Enemy, "planeId">): Enemy => ({ ...e, planeId: P });

const COMMONS: Enemy[] = [
  enemy({
    id: "abzan_houses", name: "A House of the Abzan", title: "Family first, and family lasts", tier: "common", archetype: "Counters and patience",
    blurb: "They don't hurry. They dig in, grow a little every turn and never leave anyone behind. Hit them before they've finished getting comfortable.",
    portrait: { name: "Abzan Falconer", set: "KTK" }, colors: "WG", difficulty: 3, life: 18, reward: COMMON, environment: "sands",
    deck: deck("A House of the Abzan", [["Plains", 7], ["Forest", 7], ["Ainok Bond-Kin", 2], ["Anafenza, Kin-Tree Spirit", 1], ["Guardian Shield-Bearer", 1], ["Abzan Falconer", 1], ["Dromoka Captain", 1], ["Tuskguard Captain", 1], ["Sandsteppe Outcast", 1],
      ["Abzan Beastmaster", 1], ["Abzan Battle Priest", 1], ["Salt Road Patrol", 1], ["Salt Road Ambushers", 1], ["Abzan Kin-Guard", 1], ["Champion of Arashin", 1], ["Elite Scaleguard", 1], ["Dragonscale Boon", 1]]),
  }),
  enemy({
    id: "jeskai_way", name: "Students of the Jeskai", title: "They bow before they hit you", tier: "common", archetype: "Monks and quick tricks",
    blurb: "They look harmless until they cast something, and then all of them are suddenly a size bigger. Block as if they always had one more card. They do.",
    portrait: { name: "Jeskai Student", set: "KTK" }, colors: "WU", difficulty: 2, life: 18, reward: COMMON, environment: "monastery",
    deck: deck("Students of the Jeskai", [["Plains", 7], ["Island", 7], ["Jeskai Student", 2], ["Jeskai Windscout", 2], ["Seeker of the Way", 1], ["Jeskai Elder", 1], ["Elusive Spellfist", 1], ["Wandering Champion", 1], ["Monastery Flock", 1],
      ["Student of Ojutai", 1], ["Lotus-Eye Mystics", 1], ["Mistfire Adept", 1], ["Lotus Path Djinn", 1], ["Whirlwind Adept", 1], ["Defiant Strike", 1], ["Force Away", 1]]),
  }),
  enemy({
    id: "temur_frontier", name: "Hunters of the Temur", title: "The bear is not a pet", tier: "common", archetype: "Big things, early",
    blurb: "Few words, large animals. They only need a handful of creatures because each of them is bigger than yours. Gang up on them.",
    portrait: { name: "Heir of the Wilds", set: "KTK" }, colors: "GR", difficulty: 3, life: 18, reward: COMMON, environment: "tundra",
    deck: deck("Hunters of the Temur", [["Forest", 7], ["Mountain", 7], ["Alpine Grizzly", 2], ["Frontier Mastodon", 2], ["Heir of the Wilds", 1], ["Temur Charger", 1], ["Smoke Teller", 1], ["Atarka Beastbreaker", 1], ["Yasova Dragonclaw", 1],
      ["Screamreach Brawler", 1], ["Summit Prowler", 1], ["Longshot Squad", 1], ["Hungering Yeti", 1], ["Feral Krushok", 1], ["Savage Punch", 1], ["Bring Low", 1]]),
  }),
  enemy({
    id: "kolaghan_riders", name: "Riders of the Storm", title: "Gone again before the thunder", tier: "common", archetype: "Dash in, dash out",
    blurb: "They attack the moment they arrive and are often gone again by the evening. Always leave somebody at home, even when their side of the table is empty.",
    portrait: { name: "Goblin Heelcutter", set: "FRF" }, colors: "BR", difficulty: 2, life: 18, reward: COMMON, environment: "steppe",
    deck: deck("Riders of the Storm", [["Swamp", 7], ["Mountain", 7], ["Mardu Scout", 2], ["Alesha's Vanguard", 2], ["Lightning Berserker", 1], ["Mardu Skullhunter", 1], ["Valley Dasher", 1], ["Kolaghan Skirmisher", 1], ["Kolaghan Aspirant", 1],
      ["Reckless Imp", 1], ["Ambuscade Shaman", 1], ["Goblin Heelcutter", 1], ["Warbringer", 1], ["Vaultbreaker", 1], ["Sprinting Warbrute", 1], ["Twin Bolt", 1]]),
  }),
];

const ELITES: Enemy[] = [
  enemy({
    id: "zurgo", name: "Zurgo Helmsmasher", title: "Elite · khan of the Mardu, loudly", tier: "elite", archetype: "The horde at full speed",
    blurb: "He must attack, and so he does, and every charge brings another rider you hadn't counted. Keep more blockers than he has horses.",
    portrait: { name: "Zurgo Helmsmasher", set: "KTK" }, colors: "RWB", difficulty: 4, life: 19, reward: ELITE, signature: NO_ONE_WALKS, environment: "outpost",
    deck: deck("The Helmsmasher's Horde", [["Mountain", 5], ["Swamp", 4], ["Plains", 4], ["Nomad Outpost", 2], ["Mardu Hateblade", 1], ["Bloodsoaked Champion", 1], ["War-Name Aspirant", 1], ["Chief of the Edge", 1], ["Mardu Hordechief", 1], ["Mardu Warshrieker", 1],
      ["Mardu Heart-Piercer", 1], ["Timely Hordemate", 1], ["Mardu Roughrider", 1], ["Zurgo Helmsmasher", 1], ["Krumar Bond-Kin", 1], ["Canyon Lurkers", 1], ["Ponyback Brigade", 1], ["Hordeling Outburst", 1], ["Mardu Charm", 1]]),
  }),
  enemy({
    id: "sidisi", name: "Sidisi, Brood Tyrant", title: "Elite · khan of the Sultai, and of everyone who was", tier: "elite", archetype: "The dead do the work",
    blurb: "Her own library is her burial pit, and every other turn something climbs out of it. She'll run out of cards long before you'd like her to, so don't wait for that.",
    portrait: { name: "Sidisi, Brood Tyrant", set: "KTK" }, colors: "BGU", difficulty: 4, life: 19, reward: ELITE, signature: PIT, environment: "palace",
    deck: deck("The Brood Tyrant", [["Swamp", 6], ["Forest", 5], ["Island", 3], ["Opulent Palace", 2], ["Sultai Emissary", 1], ["Wetland Sambar", 1], ["Sultai Skullkeeper", 1], ["Sibsig Icebreakers", 1], ["Sidisi, Brood Tyrant", 1], ["Sultai Flayer", 1], ["Archers of Qarsi", 1],
      ["Ukud Cobra", 1], ["Sultai Soothsayer", 1], ["Kheru Dreadmaw", 1], ["Rotting Mastodon", 1], ["Hooting Mandrills", 1], ["Abomination of Gudul", 1], ["Shambling Attendants", 1], ["Throttle", 1]]),
  }),
];

const BOSSES: Enemy[] = [
  enemy({
    id: "atarka", name: "Dragonlord Atarka", title: "Boss · she isn't angry, she's hungry", tier: "boss", archetype: "Dragons, and breakfast",
    blurb: "A few small hunters to feed her, and then dragons. Every turn she snacks on one of your creatures, so the little ones won't last. You'll want to be finished before she lands.",
    portrait: { name: "Dragonlord Atarka", set: "DTK" }, colors: "RG", difficulty: 5, life: 24, reward: BOSS, signature: HUNGRY, environment: "ayagor",
    deck: deck("The Tribute", [["Forest", 9], ["Mountain", 8], ["Rattleclaw Mystic", 2], ["Whisperer of the Wilds", 2], ["Atarka Beastbreaker", 1], ["Dragon-Scarred Bear", 1], ["Colossodon Yearling", 1], ["Longshot Squad", 1], ["Atarka Pummeler", 1],
      ["Stampeding Elk Herd", 1], ["Thunderbreak Regent", 1], ["Harbinger of the Hunt", 1], ["Lightning Shrieker", 1], ["Savage Ventmaw", 1], ["Shockmaw Dragon", 1], ["Destructor Dragon", 1], ["Draconic Roar", 1], ["Epic Confrontation", 1], ["Dragonlord Atarka", 1]]),
  }),
  enemy({
    id: "ojutai", name: "Dragonlord Ojutai", title: "Boss · he's correcting your stance", tier: "boss", archetype: "Everything flies, eventually",
    blurb: "Patient fliers, patient monks, and a very patient dragon. Every turn he lifts one of his own over your blockers. Don't count on the ground holding.",
    portrait: { name: "Dragonlord Ojutai", set: "DTK" }, colors: "WU", difficulty: 5, life: 24, reward: BOSS, signature: LESSON, environment: "sanctuary",
    deck: deck("The Great Teacher", [["Island", 9], ["Plains", 8], ["Palace Familiar", 2], ["Territorial Roc", 2], ["Jeskai Windscout", 1], ["Orator of Ojutai", 1], ["Zephyr Scribe", 1], ["Updraft Elemental", 1], ["Aven Sunstriker", 1], ["Student of Ojutai", 1],
      ["Ojutai Interceptor", 1], ["Dragonlord Ojutai", 1], ["Icefall Regent", 1], ["Belltoll Dragon", 1], ["Mindscour Dragon", 1], ["Wardscale Dragon", 1], ["Shieldhide Dragon", 1], ["Cunning Breezedancer", 1], ["Silkwrap", 1], ["Ojutai's Breath", 1]]),
  }),
];

export const TARKIR: Plane = {
  id: P, act: 2, name: "Tarkir", tagline: "Five clans, and something above them",
  description: "The steppe belongs to whoever is riding across it. Five khans have been settling the matter for a thousand years. The dragons settled it once already, and they're a little surprised that anyone's still asking.",
  themes: ["clans", "warriors", "monks", "dragons", "morph"],
  art: { name: "Wind-Scarred Crag", set: "KTK" }, cardSets: ["KTK", "FRF", "DTK"], band: 2, steps: STEPS,
  commonEnemies: COMMONS, eliteEnemies: ELITES, bosses: BOSSES, events: TARKIR_EVENTS, relicPool: TARKIR_RELICS, cursedRelics: TARKIR_CURSED_RELICS, rewards: REWARDS,
  shop: {
    title: "The Caravan of the Salt Road", art: { name: "Salt Road Patrol", set: "KTK" },
    greeting: "\"I sell to all five clans, so all five leave me alone. Don't ask what the dragons pay. Look at it, if you like. Don't touch it, it's still warm.\"",
    remedy: { name: "Salt and a bandage", text: "The bandage is for afterwards." },
    relics: [RELICS.sunrise_tonic, RELICS.watchtower_bell, RELICS.empty_hand_idol, RELICS.surveyors_stake, ...TARKIR_RELICS],
  },
  environments: ENVIRONMENTS, accent: "#c4622d", ambient: "tarkir", modifier: WAR_CRY, ease: ACT_EASE[2],
};
export const TARKIR_EXTRA_RELICS = [...new Set([...TARKIR_ELITE_RELICS, ...ATARKA_RELICS, ...OJUTAI_RELICS, NO_ONE_WALKS, PIT, HUNGRY, LESSON, ...TARKIR_CURSES])];
