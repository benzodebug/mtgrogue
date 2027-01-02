// The other boss of each of the first six planes (user, 2027-01-02: every plane has at least two, and the map draws one): who it is, its deck,
// the cards and relics it leaves behind, and where it's fought. index.ts puts them into their planes. Signatures, relics and texts are our own;
// every signature threatens something each turn, never a one-time surprise.
import type { Enemy, BossCards, Environment } from "./types.ts";
import type { Relic } from "../relics.ts";
import { deck, BOSS, CAST, COMBAT, DIES, DRAW, END_STEP, ENTERS, FIRST, LAND, UPKEEP, burn, drain, gain, token } from "./plane-kit.ts";
import { relic, special, aura, when, less, PLUS, YOURS, ONE_MANA, pumpOne, growOne, pumpAll, tapOne } from "./craft-kit.ts";

export interface SecondBoss { enemy: Enemy; signature: Relic; cards: BossCards; relics: Relic[]; places: Record<string, Environment> }

const SAVED = `DB$ ChangeZone | Origin$ Graveyard | Destination$ Hand | ValidTgts$ Creature.YouOwn+cmcLE2 | TgtPrompt$ Select target creature card with mana value 2 or less | TargetMin$ 0 | TargetMax$ 1`;

// ---- Innistrad ----
const GOLDNIGHT = special("signature", "goldnight_blade", "The Blade Comes Down Twice", "⚔", "At the beginning of combat on her turn, one of her creatures gets +1/+0 and first strike until end of turn.",
  [when("At the beginning of combat on your turn, target creature you control gets +1/+0 and gains first strike until end of turn.", COMBAT, pumpOne(1, 0, "First Strike"))]);
// ---- Theros ----
const LAST_BREATH = special("signature", "borrowed_breath", "Borrowed Breath", "☥", "Everybody pays him in the end, and he's started early: at the beginning of his upkeep, you lose 1 life and he gains 1 life.",
  [when("At the beginning of your upkeep, each opponent loses 1 life and you gain 1 life.", UPKEEP, `${drain(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]);
// ---- Zendikar ----
const TIDE = special("signature", "eight_arms", "Eight Arms, No Waiting", "∞", "Something reaches out of the water: at the beginning of combat on his turn, one of your creatures gets tapped.",
  [when("At the beginning of combat on your turn, tap target creature an opponent controls.", COMBAT, tapOne)]);
// ---- Ixalan ----
const RIVER_OBEYS = special("signature", "river_obeys", "The River Obeys", "≋", "The longer he rules, the worse it gets: at the beginning of his upkeep, one of his creatures gets a +1/+1 counter.",
  [when("At the beginning of your upkeep, put a +1/+1 counter on target creature you control.", UPKEEP, growOne())]);
// ---- Ravnica ----
const ROT_FARM = special("signature", "rot_farm", "The Rot Farm Provides", "♣", "Down here, everything grows back: at the beginning of her upkeep, she creates a 1/1 Saproling.",
  [when("At the beginning of your upkeep, create a 1/1 green Saproling creature token.", UPKEEP, token("g_1_1_saproling"))]);
// ---- New Phyrexia ----
const NEVER_COOLS = special("signature", "never_cools", "The Furnace Never Cools", "♨", "There's always another one climbing out: at the beginning of his upkeep, he creates a 1/1 Goblin.",
  [when("At the beginning of your upkeep, create a 1/1 red Goblin creature token.", UPKEEP, token("r_1_1_goblin"))]);

const boss = (e: Omit<Enemy, "tier" | "difficulty" | "reward" | "signature">, signature: Relic): Enemy => ({ ...e, tier: "boss", difficulty: 5, reward: BOSS, signature });

export const SECOND_BOSSES: Record<string, SecondBoss> = {
  innistrad: {
    signature: GOLDNIGHT,
    enemy: boss({
      id: "gisela", planeId: "innistrad", name: "Gisela, Blade of Goldnight", title: "Boss · an angel who has run out of patience", archetype: "Humans below, angels above",
      blurb: "Her cathars keep you busy on the ground until the angels arrive. Every turn one of her creatures strikes first and harder, so count twice before you block.",
      portrait: { name: "Gisela, Blade of Goldnight", set: "AVR" }, colors: "RW", life: 14, environment: "goldnight",
      deck: deck("The Goldnight Host", [["Plains", 9], ["Mountain", 7], ["Chapel Geist", 2], ["Voiceless Spirit", 2], ["Elder Cathar", 1], ["Cathedral Sanctifier", 1], ["Kruin Striker", 1], ["Riot Ringleader", 1], ["Village Bell-Ringer", 1],
        ["Moonlight Geist", 1], ["Somberwald Vigilante", 1], ["Fiend Hunter", 1], ["Emancipation Angel", 1], ["Seraph of Dawn", 1], ["Goldnight Commander", 1], ["Voice of the Provinces", 1], ["Goldnight Redeemer", 1], ["Pillar of Flame", 1],
        ["Rebuke", 1], ["Gisela, Blade of Goldnight", 1]]),
    }, GOLDNIGHT),
    cards: {
      cards: ["Gisela, Blade of Goldnight", "Bruna, Light of Alabaster", "Sigarda, Host of Herons", "Angel of Jubilation", "Angelic Overseer", "Angel of Flight Alabaster", "Restoration Angel", "Herald of War", "Champion of the Parish", "Silverblade Paladin",
        "Hellrider", "Markov Blademaster", "Stromkirk Noble", "Balefire Dragon", "Zealous Conscripts", "Mayor of Avabruck", "Wolfir Silverheart", "Champion of Lambholt", "Geist of Saint Traft", "Tamiyo, the Moon Sage", "Bloodline Keeper", "Bloodgift Demon", "Falkenrath Aristocrat", "Olivia Voldaren"],
      types: ["Angel", "Human", "Spirit", "Dragon"], mechanics: ["first strike", "double strike", "flying", "humans? you control"],
    },
    relics: [
      relic("L", "giselas_second_edge", "Gisela's Second Edge", "⚔", [aura("Creatures you control get +1/+0 and have first strike.", YOURS, `${PLUS(1, 0)} | AddKeyword$ First Strike`)]),
      relic("L", "goldnight_wing", "Wing of the Goldnight Host", "⌒", [aura("Creatures you control with flying get +1/+1 and have vigilance.", "Creature.withFlying+YouCtrl", `${PLUS(1)} | AddKeyword$ Vigilance`)], { needs: "flying" }),
      relic("L", "last_judgment_scales", "Scales of the Last Judgment", "⚖", [when("At the beginning of your upkeep, your opponent loses 1 life and you gain 1 life.", UPKEEP, `${drain(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]),
      relic("L", "last_cathars_standard", "Standard of the Last Cathars", "⚑", [aura("Humans you control get +1/+1.", "Creature.Human+YouCtrl", PLUS(1)),
        when("The first time you cast a Human spell each turn, create a 1/1 white Human.", `${CAST} | ValidCard$ Human | ${FIRST}`, token("w_1_1_human"))], { needs: "human" }),
    ],
    places: { goldnight: { name: "The ruined nave of Goldnight", art: { name: "Seraph Sanctuary", set: "AVR" }, tint: "#33280f", fog: 0.35 } },
  },
  theros: {
    signature: LAST_BREATH,
    enemy: boss({
      id: "erebos", planeId: "theros", name: "Erebos, God of the Dead", title: "Boss · everyone's last landlord", archetype: "The Returned, and a slow drain",
      blurb: "He isn't in a hurry, and that's the problem: every turn a little of your life becomes his. Don't let it become a long evening.",
      portrait: { name: "Erebos, God of the Dead", set: "THS" }, colors: "B", life: 12, environment: "underworld",
      deck: deck("The Court of the Dead", [["Swamp", 16], ["Returned Phalanx", 2], ["Felhide Minotaur", 2], ["Blood-Toll Harpy", 2], ["Asphodel Wanderer", 1], ["Pharika's Chosen", 1], ["Servant of Tymaret", 1], ["Baleful Eidolon", 1], ["Returned Centaur", 1],
        ["Erebos's Emissary", 1], ["Insatiable Harpy", 1], ["Gray Merchant of Asphodel", 1], ["Keepsake Gorgon", 1], ["Loathsome Catoblepas", 1], ["Forsaken Drifters", 1], ["Nyxborn Eidolon", 1], ["Lash of the Whip", 1], ["Erebos, God of the Dead", 1]]),
    }, LAST_BREATH),
    cards: {
      cards: ["Erebos, God of the Dead", "Heliod, God of the Sun", "Thassa, God of the Sea", "Purphoros, God of the Forge", "Nylea, God of the Hunt", "Athreos, God of Passage", "Pharika, God of Affliction", "Phenax, God of Deception", "Gray Merchant of Asphodel", "Abhorrent Overlord",
        "Whip of Erebos", "Hero's Downfall", "Master of the Feast", "Herald of Torment", "Doomwake Giant", "Elspeth, Sun's Champion", "Ashen Rider", "Celestial Archon", "Prognostic Sphinx", "Master of Waves", "Stormbreath Dragon", "Courser of Kruphix", "Arbor Colossus", "Nighthowler"],
      types: ["God", "Zombie", "Demon", "Archon", "Sphinx"], mechanics: ["graveyard", "lose \\d+ life", "devotion", "lifelink"],
    },
    relics: [
      relic("L", "undying_lash", "The Undying Lash", "∿", [aura("Creatures you control have lifelink.", YOURS, "AddKeyword$ Lifelink")]),
      relic("L", "deep_road_obol", "Obol of the Deep Road", "◉", [when("The first time a creature you control dies each turn, draw a card.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, DRAW)]),
      relic("L", "gate_of_the_nameless", "Gate of the Nameless", "∩", [when("At the beginning of your upkeep, you may return target creature card with mana value 2 or less from your graveyard to your hand.", UPKEEP, SAVED)]),
      relic("L", "nameless_gold_mask", "Gold Mask of the Nameless", "☻", [less("Black spells you cast cost {1} less (never less than one mana).", "Card.Black", 1, ONE_MANA)], { needs: "#b", setup: [token("b_2_2_zombie")], text: "You start each duel with a 2/2 Zombie. Black spells you cast cost {1} less (never less than one mana)." }),
    ],
    places: { underworld: { name: "The far bank of the last river", art: { name: "Temple of Silence", set: "THS" }, tint: "#17151f", fog: 0.55 } },
  },
  zendikar: {
    signature: TIDE,
    enemy: boss({
      id: "lorthos", planeId: "zendikar", name: "Lorthos, the Tidemaker", title: "Boss · the reason for high tide", archetype: "Fliers, and something enormous",
      blurb: "Small things in the air, big things below, and every turn an arm comes out of the sea and holds one of your creatures down. Don't leave your defence to a single blocker.",
      portrait: { name: "Lorthos, the Tidemaker", set: "ZEN" }, colors: "U", life: 24, environment: "trench",
      deck: deck("The Tidemaker", [["Island", 17], ["Kraken Hatchling", 2], ["Welkin Tern", 2], ["Calcite Snapper", 2], ["Windrider Eel", 2], ["Sea Gate Oracle", 1], ["Umara Raptor", 1], ["Merfolk Skyscout", 1], ["Voyager Drake", 1], ["Sky Ruin Drake", 1],
        ["Frostwind Invoker", 1], ["Surrakar Banisher", 1], ["Shoal Serpent", 1], ["Sphinx of Jwar Isle", 1], ["Into the Roil", 1], ["Narcolepsy", 1], ["Lorthos, the Tidemaker", 1]]),
    }, TIDE),
    cards: {
      cards: ["Lorthos, the Tidemaker", "Sphinx of Jwar Isle", "Sphinx of Magosi", "Sphinx of Lost Truths", "Roil Elemental", "Goliath Sphinx", "Coralhelm Commander", "Jace, the Mind Sculptor", "Kozilek, Butcher of Truth", "Emrakul, the Aeons Torn", "Iona, Shield of Emeria", "Transcendent Master",
        "Felidar Sovereign", "Linvala, Keeper of Silence", "Bloodghast", "Drana, Kalastria Bloodchief", "Nirkana Revenant", "Malakir Bloodwitch", "Hellkite Charger", "Kargan Dragonlord", "Avenger of Zendikar", "Rampaging Baloths", "Vengevine", "Gigantiform", "Obsidian Fireheart"],
      types: ["Octopus", "Serpent", "Sphinx", "Leviathan", "Kraken"], mechanics: ["tap ", "landfall", "flying", "draw a card"],
    },
    relics: [
      relic("L", "tidemakers_sucker", "A Sucker the Size of a Shield", "◍", [when("At the beginning of combat on your turn, tap target creature your opponent controls.", COMBAT, tapOne)]),
      relic("L", "pearl_of_the_trench", "Pearl of the Trench", "○", [less("Creature spells with mana value 5 or more cost you {2} less.", "Creature.cmcGE5", 2)], { needs: "#big" }),
      relic("L", "drowned_library_lens", "Lens from the Drowned Library", "◎", [when("Whenever you cast your second spell each turn, draw a card.", `${CAST} | ActivatorThisTurnCast$ EQ2`, DRAW)]),
      relic("L", "barnacled_throne", "The Barnacled Throne", "♜", [aura("Creatures you control get +0/+1 and have hexproof.", YOURS, `${PLUS(0, 1)} | AddKeyword$ Hexproof`)]),
    ],
    places: { trench: { name: "Above the trench", art: { name: "Halimar Depths", set: "WWK" }, tint: "#0d2533", fog: 0.5 } },
  },
  ixalan: {
    signature: RIVER_OBEYS,
    enemy: boss({
      id: "kumena", planeId: "ixalan", name: "Kumena, Tyrant of Orazca", title: "Boss · he got there first", archetype: "Merfolk that keep growing",
      blurb: "He found the golden city and locked the door behind him. Each turn one of his merfolk gets bigger for good, so the small ones today are the big ones on Thursday.",
      portrait: { name: "Kumena, Tyrant of Orazca", set: "RIX" }, colors: "GU", life: 24, environment: "flooded_gate",
      deck: deck("The Tyrant's Court", [["Forest", 8], ["Island", 8], ["Kumena's Speaker", 2], ["Silvergill Adept", 2], ["Jungleborn Pioneer", 2], ["Merfolk Mistbinder", 1], ["Deeproot Warrior", 1], ["River Sneak", 1], ["Shaper Apprentice", 1], ["Jade Bearer", 1],
        ["Deeproot Elite", 1], ["Merfolk Branchwalker", 1], ["Vineshaper Mystic", 1], ["Swift Warden", 1], ["Shapers of Nature", 1], ["Jade Guardian", 1], ["Tempest Caller", 1], ["Storm Sculptor", 1], ["Kumena, Tyrant of Orazca", 1]]),
    }, RIVER_OBEYS),
    cards: {
      cards: ["Kumena, Tyrant of Orazca", "Tishana, Voice of Thunder", "Kopala, Warden of Waves", "Nezahal, Primal Tide", "Herald of Secret Streams", "Deeproot Champion", "Jadelight Ranger", "Hadana's Climb", "Shapers of Nature", "Carnage Tyrant", "Ghalta, Primal Hunger", "Seafloor Oracle",
        "Zetalpa, Primal Dawn", "Trapjaw Tyrant", "Bishop of Rebirth", "Regal Caracal", "Tetzimoc, Primal Death", "Twilight Prophet", "Ravenous Chupacabra", "Etali, Primal Storm", "Rekindling Phoenix", "Captain Lannery Storm", "Elenda, the Dusk Rose", "Hostage Taker"],
      types: ["Merfolk", "Elemental", "Dinosaur"], mechanics: ["merfolk", "\\+1/\\+1 counter", "explore", "can't be blocked"],
    },
    relics: [
      relic("L", "river_tyrants_crown", "Crown of the River Tyrant", "♛", [when("At the beginning of your end step, put a +1/+1 counter on target creature you control.", END_STEP, growOne())]),
      relic("L", "tyrants_jade_trident", "The Tyrant's Jade Trident", "Ψ", [aura("Creatures you control with a +1/+1 counter get +1/+1 and have trample.", "Creature.YouCtrl+counters_GE1_P1P1", `${PLUS(1)} | AddKeyword$ Trample`)], { needs: "\\+1/\\+1 counter" }),
      relic("L", "uphill_river", "A River That Runs Uphill", "≋", [aura("You may play an additional land on each of your turns.", "You", "AdjustLandPlays$ 1"),
        when("The first time a land enters under your control each turn, you gain 2 life.", `${LAND} | ${FIRST}`, gain(2))]),
      relic("L", "map_drawn_by_water", "Map Drawn by the Water", "▤", [when("At the beginning of your upkeep, look at the top two cards of your library. Put one into your hand and the other on the bottom. This works three times each duel.", `${UPKEEP} | GameActivationLimit$ 3`, "DB$ Dig | DigNum$ 2 | ChangeNum$ 1")]),
    ],
    places: { flooded_gate: { name: "The flooded gate of Orazca", art: { name: "Hinterland Harbor", set: "ISD" }, tint: "#0f2f2a", fog: 0.4 } },
  },
  ravnica: {
    signature: ROT_FARM,
    enemy: boss({
      id: "savra", planeId: "ravnica", name: "Savra, Queen of the Golgari", title: "Boss · she feeds the city, don't ask what", archetype: "The undergrowth, and what it digests",
      blurb: "Nothing she loses is really gone, and a new little something sprouts every turn. Clear the board when you can, not one weed at a time.",
      portrait: { name: "Savra, Queen of the Golgari", set: "RAV" }, colors: "BG", life: 24, environment: "svogthos",
      deck: deck("The Queen's Undergrowth", [["Swamp", 8], ["Forest", 8], ["Shambling Shell", 2], ["Golgari Guildmage", 1], ["Dryad Sophisticate", 1], ["Transluminant", 1], ["Stinkweed Imp", 1], ["Golgari Brownscale", 1], ["Carven Caryatid", 1], ["Civic Wayfinder", 1],
        ["Keening Banshee", 1], ["Greater Mossdog", 1], ["Savra, Queen of the Golgari", 1], ["Golgari Rotwurm", 1], ["Grave-Shell Scarab", 1], ["Vulturous Zombie", 1], ["Bramble Elemental", 1], ["Siege Wurm", 1], ["Last Gasp", 1], ["Putrefy", 1]]),
    }, ROT_FARM),
    cards: {
      cards: ["Savra, Queen of the Golgari", "Sisters of Stone Death", "Golgari Grave-Troll", "Grave-Shell Scarab", "Vulturous Zombie", "Gleancrawler", "Dark Confidant", "Skeletal Vampire", "Doubling Season", "Putrefy", "Protean Hulk", "Helldozer", "Glare of Subdual", "Chorus of the Conclave",
        "Loxodon Hierarch", "Angel of Despair", "Ghost Council of Orzhova", "Razia, Boros Archangel", "Lightning Helix", "Burning-Tree Shaman", "Rumbling Slum", "Simic Sky Swallower", "Tidespout Tyrant", "Rakdos the Defiler", "Momir Vig, Simic Visionary", "Cloudstone Curio"],
      types: ["Zombie", "Plant", "Fungus", "Insect", "Elf", "Saproling"], mechanics: ["dredge", "graveyard", "saproling", "sacrifice"],
    },
    relics: [
      relic("L", "queens_casket", "The Queen's Casket", "⚰", [when("The first time a creature you control dies each turn, your opponent sacrifices a creature. This works three times each duel.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST} | GameActivationLimit$ 3`, "DB$ Sacrifice | Defined$ Opponent | SacValid$ Creature")]),
      relic("L", "devkarin_spore_crown", "Spore Crown of the Devkarin", "♔", [when("At the beginning of your upkeep, create a 1/1 green Saproling. This works four times each duel.", `${UPKEEP} | GameActivationLimit$ 4`, token("g_1_1_saproling"))]),
      relic("L", "undercity_root", "Root of the Undercity", "ψ", [aura("Black creatures you control get +1/+1.", "Creature.Black+YouCtrl", PLUS(1)), aura("Green creatures you control get +1/+1.", "Creature.Green+YouCtrl", PLUS(1))], { needs: "#[bg]" }),
      relic("L", "compost_of_kings", "Compost of Kings", "♣", [when("Whenever a creature you control dies, your opponent loses 1 life and you gain 1 life.", `${DIES} | ValidCard$ ${YOURS}`, `${drain(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]),
    ],
    places: { svogthos: { name: "The steps of the old cathedral, below", art: { name: "Svogthos, the Restless Tomb", set: "RAV" }, tint: "#1a2414", fog: 0.5 } },
  },
  phyrexia: {
    signature: NEVER_COOLS,
    enemy: boss({
      id: "urabrask", planeId: "phyrexia", name: "Urabrask the Hidden", title: "Boss · the praetor who would rather be left alone", archetype: "Everything attacks at once",
      blurb: "He doesn't preach and he doesn't wait. What arrives attacks at once, and every turn another goblin climbs out of the furnace. Keep blockers standing.",
      portrait: { name: "Urabrask the Hidden", set: "NPH" }, colors: "R", life: 25, environment: "great_furnace",
      deck: deck("The Quiet Furnace", [["Mountain", 16], ["Furnace Scamp", 2], ["Vulshok Heartstoker", 2], ["Ogre Resister", 2], ["Vulshok Refugee", 1], ["Koth's Courier", 1], ["Priest of Urabrask", 1], ["Blisterstick Shaman", 1], ["Razor Swine", 1],
        ["Blade-Tribe Berserkers", 1], ["Tormentor Exarch", 1], ["Scoria Elemental", 1], ["Kuldotha Ringleader", 1], ["Flameborn Viron", 1], ["Gnathosaur", 1], ["Flameborn Hellion", 1], ["Burn the Impure", 1], ["Urabrask the Hidden", 1]]),
    }, NEVER_COOLS),
    cards: {
      cards: ["Urabrask the Hidden", "Jin-Gitaxias, Core Augur", "Elesh Norn, Grand Cenobite", "Sheoldred, Whispering One", "Vorinclex, Voice of Hunger", "Hero of Oxid Ridge", "Koth of the Hammer", "Moltensteel Dragon", "Hoard-Smelter Dragon", "Slagstorm", "Chancellor of the Forge", "Kuldotha Phoenix",
        "Phyrexian Obliterator", "Massacre Wurm", "Skinrender", "Consecrated Sphinx", "Thrummingbird", "Blue Sun's Zenith", "Hero of Bladehold", "Mirran Crusader", "Sunblast Angel", "Thrun, the Last Troll", "Putrefax", "Green Sun's Zenith", "Wurmcoil Engine", "Steel Hellkite", "Sword of War and Peace"],
      types: ["Goblin", "Dragon", "Ogre", "Praetor", "Elemental"], mechanics: ["haste", "deals? \\d+ damage", "metalcraft", "attacks"],
    },
    relics: [
      relic("L", "stubborn_furnace_heart", "A Furnace Heart That Won't Stop", "❤", [aura("Creatures you control get +1/+0 and have haste.", YOURS, `${PLUS(1, 0)} | AddKeyword$ Haste`)]),
      relic("L", "scorched_praetor_plate", "Scorched Praetor's Plate", "⛨", [when("Whenever a creature enters under your opponent's control, this deals 1 damage to them.", `${ENTERS} | ValidCard$ Creature.OppCtrl`, burn(1))]),
      relic("L", "slag_crown", "Crown of Cooling Slag", "♚", [when("Whenever you cast an instant or sorcery spell, this deals 2 damage to your opponent.", `${CAST} | ValidCard$ Instant,Sorcery`, burn(2))], { needs: "instant|sorcery" }),
      relic("L", "hidden_praetors_spark", "The Hidden Praetor's Spark", "✷", [less("The first spell you cast each turn costs {1} less (never less than one mana).", "Card", 1, `OnlyFirstSpell$ True | ${ONE_MANA}`),
        when("Whenever you cast your second spell each turn, creatures you control get +1/+1 until end of turn.", `${CAST} | ActivatorThisTurnCast$ EQ2`, pumpAll(1, 1))]),
    ],
    places: { great_furnace: { name: "The mouth of the Great Furnace", art: { name: "Blackcleave Cliffs", set: "SOM" }, tint: "#3a160a", fog: 0.4 } },
  },
};
