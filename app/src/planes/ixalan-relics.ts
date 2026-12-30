// Ixalan's relics (the user's list of 2026-12-30, adjusted to Magic's rules, plus the ten from before). Common and
// uncommon: events and the shop; rare: elites; legendary: the boss; cursed: two events and, cheaply, the shop.
// How the scripts work: relics.ts and plane-kit.ts.
import type { Relic } from "../relics.ts";
import { always, whenever, trigger, cheaper, dearer, earn, choose, gain, drain, scry, token, DRAW, LOOT, DBDISCARD, CAST, LAND, ENTERS, UPKEEP, FIRST, ATTACKER, HIT } from "./plane-kit.ts";

const NO_FREE = "MinMana$ 1";
const TREASURE = `${ENTERS} | ValidCard$ Treasure.token+YouCtrl`;
const hit = (who: string) => `Mode$ DamageDoneOnce | CombatDamage$ True | ValidSource$ Creature.${who}+YouCtrl | ValidTarget$ Opponent`;
const PLUS_ONE = "AddPower$ 1 | AddToughness$ 1";

export const IXALAN_RELICS: Relic[] = [
  // ---- common ----
  { id: "sun_blessed_compass", name: "Sun-Blessed Compass", rarity: "C", glyph: "✥", text: "After mulligans, scry 3 before your first turn.", setup: [scry(3)] },
  { id: "pirates_lucky_coin", name: "Pirate's Lucky Coin", rarity: "C", glyph: "◉", pays: 10, text: "The first time creatures you control deal combat damage to your opponent each turn, you earn 1 gold (up to 10 each duel, paid if you win).",
    script: earn(`${HIT} | ${FIRST}`, 1, 10, "The first time creatures you control deal combat damage to your opponent each turn, you earn 1 gold.") },
  { id: "raptor_hide_bracers", name: "Raptor-Hide Bracers", rarity: "C", glyph: "∪", text: "The first creature you control that attacks each turn gets +1/+0 until end of turn.",
    script: whenever(`Mode$ Attacks | ValidCard$ Creature.YouCtrl | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1`, "The first creature you control that attacks each turn gets +1/+0 until end of turn.") },
  { id: "river_heralds_totem", name: "River Herald's Totem", rarity: "C", needs: "#[ug]", glyph: "≈", text: "The first time you cast a blue or green creature spell each turn, you gain 1 life.",
    script: whenever(`${CAST} | ValidCard$ Creature.Blue,Creature.Green | ${FIRST}`, gain(1), "The first time you cast a blue or green creature spell each turn, you gain 1 life.") },
  { id: "legions_war_banner", name: "Legion's War Banner", rarity: "C", glyph: "⚑", text: "As long as you control two or more creatures, creatures you control get +0/+1.",
    script: always("Creature.YouCtrl", "AddToughness$ 1 | IsPresent$ Creature.YouCtrl | PresentCompare$ GE2", "As long as you control two or more creatures, creatures you control get +0/+1.") },
  { id: "treasure_hunters_satchel", name: "Treasure Hunter's Satchel", rarity: "C", needs: "treasure", glyph: "⌻", pays: 10, text: "The first time a Treasure enters under your control each turn, you earn 1 gold (up to 10 each duel, paid if you win).",
    script: earn(`${TREASURE} | ${FIRST}`, 1, 10, "The first time a Treasure enters under your control each turn, you earn 1 gold.") },
  { id: "dinosaur_tooth", name: "Dinosaur Tooth", rarity: "C", needs: "#power4", glyph: "▼", text: "The first creature you control with power 4 or more that attacks each turn gets +1/+1 until end of turn.",
    script: whenever(`Mode$ Attacks | ValidCard$ Creature.YouCtrl+powerGE4 | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1 | NumDef$ +1`, "The first creature you control with power 4 or more that attacks each turn gets +1/+1 until end of turn.") },
  { id: "map_to_the_golden_city", name: "Map to the Golden City", rarity: "C", glyph: "▤", text: "The first time a land enters under your control each turn, scry 1.",
    script: whenever(`${LAND} | ${FIRST}`, scry(1), "The first time a land enters under your control each turn, scry 1.") },
  // ---- uncommon ----
  { id: "captains_cutlass", name: "Captain's Cutlass", rarity: "U", needs: "pirate", glyph: "⚔", text: "Attacking Pirates you control get +1/+0.",
    script: always("Creature.Pirate+attacking+YouCtrl", "AddPower$ 1", "Attacking Pirates you control get +1/+0.") },
  { id: "sun_empire_war_drum", name: "Sun Empire War Drum", rarity: "U", needs: "dinosaur", glyph: "◍", text: "As long as a Dinosaur you control is attacking, attacking creatures you control get +1/+0.",
    script: always("Creature.attacking+YouCtrl", "AddPower$ 1 | IsPresent$ Dinosaur.attacking+YouCtrl", "As long as a Dinosaur you control is attacking, attacking creatures you control get +1/+0.") },
  { id: "river_heralds_pearl", name: "River Herald's Pearl", rarity: "U", needs: "merfolk", glyph: "○", text: "Whenever you cast a Merfolk spell, scry 1. This works twice each turn.",
    script: whenever(`${CAST} | ValidCard$ Merfolk | ActivationLimit$ 2`, scry(1), "Whenever you cast a Merfolk spell, scry 1. This works twice each turn.") },
  { id: "legions_sun_disk", name: "Legion's Sun Disk", rarity: "U", needs: "#w", glyph: "☀", text: "The first time you cast a white spell each turn, you gain 1 life and create a 1/1 white Soldier. This works three times each duel.",
    script: whenever(`${CAST} | ValidCard$ Card.White | ${FIRST} | GameActivationLimit$ 3`, `${gain(1)} | SubAbility$ DBSoldier`, "The first time you cast a white spell each turn, you gain 1 life and create a 1/1 white Soldier creature token. This works three times each duel.", [`SVar:DBSoldier:${token("w_1_1_soldier")}`]) },
  { id: "pirates_spyglass", name: "Pirate's Spyglass", rarity: "U", glyph: "⌖", text: "At the beginning of your opponent's upkeep, scry 1.",
    script: whenever("Mode$ Phase | Phase$ Upkeep | ValidPlayer$ Opponent", scry(1), "At the beginning of your opponent's upkeep, scry 1.") },
  { id: "golden_idol_of_orazca", name: "Golden Idol of Orazca", rarity: "U", needs: "treasure", glyph: "♜", pays: 20, text: "The first time a Treasure enters under your control each turn, you earn 2 gold (up to 20 each duel, paid if you win).",
    script: earn(`${TREASURE} | ${FIRST}`, 2, 20, "The first time a Treasure enters under your control each turn, you earn 2 gold.") },
  { id: "raptors_hunting_horn", name: "Raptor's Hunting Horn", rarity: "U", needs: "#power4", glyph: "♬", text: "Creatures you control with power 4 or more have trample.",
    script: always("Creature.YouCtrl+powerGE4", "AddKeyword$ Trample", "Creatures you control with power 4 or more have trample.") },
  { id: "vampires_blood_signet", name: "Vampire's Blood Signet", rarity: "U", needs: "gain|lifelink", glyph: "❖", text: "The first time you gain life each turn, your opponent loses 1 life.",
    script: whenever(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, drain(1), "The first time you gain life each turn, your opponent loses 1 life.") },
  { id: "mapmakers_tools", name: "Mapmaker's Tools", rarity: "U", glyph: "✎", text: "The first time a land enters under your control each turn, draw a card, then discard a card.",
    script: whenever(`${LAND} | ${FIRST}`, LOOT, "The first time a land enters under your control each turn, draw a card, then discard a card.", [DBDISCARD]) },
];

export const IXALAN_ELITE_RELICS: Relic[] = [
  { id: "immortal_suns_fragment", name: "The Immortal Sun's Fragment", rarity: "R", tier: "elite", glyph: "✸", text: "Creatures you control get +1/+1. The first noncreature spell you cast each turn costs {1} less (never less than one mana).",
    script: [...always("Creature.YouCtrl", PLUS_ONE, "Creatures you control get +1/+1."), ...cheaper("Card.nonCreature", 1, "The first noncreature spell you cast each turn costs {1} less.", `OnlyFirstSpell$ True | ${NO_FREE}`)] },
  { id: "gilded_compass_of_orazca", name: "Gilded Compass of Orazca", rarity: "R", tier: "elite", needs: "treasure", glyph: "✥", text: "The first time a Treasure enters under your control each turn, scry 1 and you gain 1 life.",
    script: whenever(`${TREASURE} | ${FIRST}`, `${scry(1)} | SubAbility$ DBGain`, "The first time a Treasure enters under your control each turn, scry 1 and you gain 1 life.", [`SVar:DBGain:${gain(1)}`]) },
  { id: "pterodon_saddle", name: "Pterodon Saddle", rarity: "R", tier: "elite", needs: "flying", glyph: "⌒", text: "Whenever a creature you control with flying attacks, it gets +2/+0 until end of turn.",
    script: whenever("Mode$ Attacks | ValidCard$ Creature.withFlying+YouCtrl", `DB$ Pump | ${ATTACKER} | NumAtt$ +2`, "Whenever a creature you control with flying attacks, it gets +2/+0 until end of turn.") },
  { id: "golden_city_map", name: "Golden City Map", rarity: "R", tier: "elite", needs: "artifact|treasure", glyph: "▧", text: "At the beginning of your upkeep, if you control an artifact, draw a card, then discard a card.",
    script: whenever(`${UPKEEP} | IsPresent$ Artifact.YouCtrl`, LOOT, "At the beginning of your upkeep, if you control an artifact, draw a card, then discard a card.", [DBDISCARD]) },
  { id: "trophy_of_the_sun_empire", name: "Trophy of the Sun Empire", rarity: "R", tier: "elite", needs: "dinosaur", glyph: "♛", text: "The first time Dinosaurs you control deal combat damage to your opponent each turn, create a Treasure.",
    script: whenever(`${hit("Dinosaur")} | ${FIRST}`, token("c_a_treasure_sac"), "The first time Dinosaurs you control deal combat damage to your opponent each turn, create a Treasure token.") },
  { id: "river_heralds_banner", name: "River Herald's Banner", rarity: "R", tier: "elite", needs: "merfolk", glyph: "⚐", text: "Merfolk you control get +1/+1. Whenever you cast your second Merfolk spell each turn, draw a card.",
    script: [...always("Creature.Merfolk+YouCtrl", PLUS_ONE, "Merfolk you control get +1/+1."), ...whenever(`${CAST} | ValidCard$ Merfolk | ActivatorThisTurnCast$ EQ2`, DRAW, "Whenever you cast your second Merfolk spell each turn, draw a card.")] },
  { id: "pirate_kings_spyglass", name: "Pirate King's Spyglass", rarity: "R", tier: "elite", needs: "pirate", glyph: "⌕", text: "The first time Pirates you control deal combat damage to your opponent each turn, draw a card.",
    script: whenever(`${hit("Pirate")} | ${FIRST}`, DRAW, "The first time Pirates you control deal combat damage to your opponent each turn, draw a card.") },
  { id: "blood_sun_reliquary", name: "Blood Sun Reliquary", rarity: "R", tier: "elite", needs: "gain|lifelink", glyph: "⚱", text: "The first time you gain life each turn, create a 1/1 white Vampire with lifelink.",
    script: whenever(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, token("w_1_1_vampire_lifelink"), "The first time you gain life each turn, create a 1/1 white Vampire creature token with lifelink.") },
];

export const IXALAN_CURSED_RELICS: Relic[] = [
  { id: "greedy_captains_hoard", name: "The Greedy Captain's Hoard", rarity: "X", glyph: "◉", goldFactor: 1.5, startLife: -4, text: "Duels you win pay half again as much gold. You start each duel with 4 less life." },
  { id: "idol_of_the_drowned_city", name: "Idol of the Drowned City", rarity: "X", needs: "artifact", glyph: "♆", text: "Artifact spells you cast cost {2} less (never less than one mana). Creature spells you cast cost {1} more.",
    script: [...cheaper("Artifact", 2, "Artifact spells you cast cost {2} less.", NO_FREE), ...dearer("Creature", 1, "Creature spells you cast cost {1} more.")] },
  { id: "sunken_treasure_map", name: "The Sunken Treasure Map", rarity: "X", glyph: "▩", text: "At the beginning of your upkeep, look at the top two cards of your library. Put one into your graveyard and the other back on top. (Mind your library: without cards to draw you lose.)",
    script: whenever(UPKEEP, "DB$ Dig | DigNum$ 2 | ChangeNum$ 1 | DestinationZone$ Graveyard | DestinationZone2$ Library | LibraryPosition2$ 0", "At the beginning of your upkeep, look at the top two cards of your library. Put one into your graveyard and the other back on top.") },
  { id: "raptors_jealous_totem", name: "Raptor's Jealous Totem", rarity: "X", glyph: "⩕", text: "Creatures you control with power 4 or more get +2/+0. Creatures you control with power 3 or less get -1/-0.",
    script: [...always("Creature.YouCtrl+powerGE4", "AddPower$ 2", "Creatures you control with power 4 or more get +2/+0."), ...always("Creature.YouCtrl+powerLE3", "AddPower$ -1", "Creatures you control with power 3 or less get -1/-0.")] },
  { id: "false_golden_idol", name: "The False Golden Idol", rarity: "X", needs: "treasure", glyph: "♟", pays: 30, text: "Whenever a Treasure enters under your control, you earn 3 gold (up to 30 each duel, paid if you win). Treasures you control can't be used for mana.",
    script: [...earn(TREASURE, 3, 30, "Whenever a Treasure enters under your control, you earn 3 gold."),
      "S:Mode$ CantBeActivated | ValidCard$ Treasure.YouCtrl | ValidSA$ Activated.ManaAbility | EffectZone$ Command | Description$ Mana abilities of Treasures you control can't be activated."] },
  { id: "conquistadors_heavy_armor", name: "Conquistador's Heavy Armor", rarity: "X", glyph: "⛨", text: "Creatures you control get +2/+2 and enter tapped.",
    script: [...always("Creature.YouCtrl", "AddPower$ 2 | AddToughness$ 2", "Creatures you control get +2/+2."),
      "R:Event$ Moved | ActiveZones$ Command | ValidCard$ Creature.YouCtrl | Destination$ Battlefield | ReplaceWith$ ETBTapped | ReplacementResult$ Updated | Description$ Creatures you control enter tapped.",
      "SVar:ETBTapped:DB$ Tap | ETB$ True | Defined$ ReplacedCard"] },
];

export const GOLDEN_CITY_RELICS: Relic[] = [
  { id: "sun_above_orazca", name: "The Sun Above Orazca", rarity: "L", tier: "boss", glyph: "☀", text: "Creatures you control get +1/+1. The first spell you cast each turn costs {1} less (never less than one mana).",
    script: [...always("Creature.YouCtrl", PLUS_ONE, "Creatures you control get +1/+1."), ...cheaper("Card", 1, "The first spell you cast each turn costs {1} less.", `OnlyFirstSpell$ True | ${NO_FREE}`)] },
  { id: "primal_amulet_of_the_sun_empire", name: "Primal Amulet of the Sun Empire", rarity: "L", tier: "boss", needs: "#big", glyph: "✪", text: "Whenever you cast a creature spell with mana value 5 or more, create a 3/3 green Dinosaur with trample.",
    script: whenever(`${CAST} | ValidCard$ Creature.cmcGE5`, token("g_3_3_dinosaur_trample"), "Whenever you cast a creature spell with mana value 5 or more, create a 3/3 green Dinosaur creature token with trample.") },
  { id: "azors_golden_compass", name: "Azor's Golden Compass", rarity: "L", tier: "boss", glyph: "✦", pays: 30, text: "At the beginning of your upkeep, choose one: gain 3 life; earn 3 gold (up to 30 each duel, paid if you win); or draw a card, then discard a card.",
    script: choose(UPKEEP, [["Life", gain(3), "You gain 3 life."], ["Gold", "DB$ PutCounter | Defined$ Self | CounterType$ GOLD | CounterNum$ 3", "You earn 3 gold."], ["Loot", LOOT, "Draw a card, then discard a card."]],
      "At the beginning of your upkeep, choose one: gain 3 life; earn 3 gold; or draw a card, then discard a card.", [DBDISCARD]) },
  { id: "pirate_admirals_standard", name: "The Pirate Admiral's Standard", rarity: "L", tier: "boss", needs: "pirate", glyph: "☠", pays: 20, text: "Pirates you control get +1/+1 and have menace. The first time they deal combat damage to your opponent each turn, you earn 2 gold (up to 20 each duel, paid if you win).",
    script: [...always("Creature.Pirate+YouCtrl", `${PLUS_ONE} | AddKeyword$ Menace`, "Pirates you control get +1/+1 and have menace."), ...earn(`${hit("Pirate")} | ${FIRST}`, 2, 20, "The first time Pirates you control deal combat damage to your opponent each turn, you earn 2 gold.")] },
  { id: "kumenas_sacred_pearl", name: "Kumena's Sacred Pearl", rarity: "L", tier: "boss", needs: "merfolk", glyph: "◯", text: "Merfolk you control get +1/+1 and have hexproof. Whenever you cast a Merfolk spell, scry 1.",
    script: [...always("Creature.Merfolk+YouCtrl", `${PLUS_ONE} | AddKeyword$ Hexproof`, "Merfolk you control get +1/+1 and have hexproof."), ...whenever(`${CAST} | ValidCard$ Merfolk`, scry(1), "Whenever you cast a Merfolk spell, scry 1.")] },
  { id: "gishaths_fang", name: "Gishath's Fang", rarity: "L", tier: "boss", needs: "dinosaur", glyph: "▾", text: "Dinosaurs you control get +2/+0. The first time a Dinosaur you control attacks each turn, create a 1/1 green Dinosaur that's tapped and attacking.",
    script: [...always("Creature.Dinosaur+YouCtrl", "AddPower$ 2", "Dinosaurs you control get +2/+0."), ...whenever(`Mode$ Attacks | ValidCard$ Creature.Dinosaur+YouCtrl | ${FIRST}`, `${token("rw_g_1_1_dinosaur")} | TokenTapped$ True | TokenAttacking$ True`, "The first time a Dinosaur you control attacks each turn, create a 1/1 green Dinosaur creature token that's tapped and attacking.")] },
  { id: "golden_city_of_orazca", name: "Orazca, City of Gold", rarity: "L", tier: "boss", glyph: "♜", pays: 20, text: "At the beginning of your upkeep, you earn 2 gold (up to 20 each duel, paid if you win). The first time a Treasure enters under your control each turn, draw a card.",
    script: [...earn(UPKEEP, 2, 20, "At the beginning of your upkeep, you earn 2 gold."), ...trigger("TrigCity", `${TREASURE} | ${FIRST}`, DRAW, "The first time a Treasure enters under your control each turn, draw a card.")] },
  { id: "vonas_blood_chalice", name: "Vona's Blood Chalice", rarity: "L", tier: "boss", needs: "gain|lifelink", glyph: "♆", pays: 20, text: "The first time you gain life each turn, your opponent loses 1 life and you earn 2 gold (up to 20 each duel, paid if you win).",
    script: [...earn(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, 2, 20, "The first time you gain life each turn, you earn 2 gold."), ...trigger("TrigVona", `Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, drain(1), "The first time you gain life each turn, your opponent loses 1 life.")] },
  { id: "lost_citys_heart", name: "The Lost City's Heart", rarity: "L", tier: "boss", glyph: "❤", text: "The first time a land enters under your control each turn, choose one: create a Treasure, create a 1/1 colorless Golem, or scry 2.",
    script: choose(`${LAND} | ${FIRST}`, [["Treasure", token("c_a_treasure_sac"), "Create a Treasure token."], ["Golem", token("rw_c_1_1_a_golem"), "Create a 1/1 colorless Golem artifact creature token."], ["Scry", scry(2), "Scry 2."]],
      "The first time a land enters under your control each turn, choose one: create a Treasure token; create a 1/1 colorless Golem artifact creature token; or scry 2.") },
];
