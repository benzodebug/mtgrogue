// Lorwyn's relics: small, old and a little mischievous. Common and uncommon: events and the shop; rare: elites; legendary: the bosses; cursed:
// two events and, cheaply, the shop. Names and texts are our own. How they're written: craft-kit.ts.
import type { Relic } from "../relics.ts";
import { ALONE, ATTACKER, CAST, COMBAT, DBDISCARD, DIES, DRAW, END_STEP, ENTERS, FIRST, HIT, LAND, LOOT, UPKEEP, burn, dearer, drain, earn, gain, scry, token } from "./plane-kit.ts";
import { relic, aura, when, less, raw, PLUS, YOURS, ONE_MANA, pumpOne, growOne, pumpAll } from "./craft-kit.ts";

const ATTACKS = `Mode$ Attacks | ValidCard$ ${YOURS}`;

export const LORWYN_RELICS: Relic[] = [
  // ---- common ----
  relic("C", "clachan_lantern", "Lantern of the Clachan", "☼", [], { setup: [scry(3)], text: "After mulligans, scry 3 before your first turn." }),
  relic("C", "stolen_pie_tin", "Stolen Pie Tin", "◡", [], { startLife: 4, text: "You start each duel with 4 extra life. There's still some pie in it." }),
  relic("C", "burr_covered_cloak", "Burr-Covered Cloak", "⌂", [when("The first creature that attacks you each turn gets -1/-0 until end of turn.", `Mode$ Attacks | ValidCard$ Creature.OppCtrl | Attacked$ You | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ -1`)]),
  relic("C", "river_pebble_necklace", "River-Pebble Necklace", "∘", [when("Whenever you cast your second spell each turn, scry 1.", `${CAST} | ActivatorThisTurnCast$ EQ2`, scry(1))]),
  relic("C", "harvest_fair_ribbon", "Harvest Fair Ribbon", "❀", [raw("The first time a creature enters under your control each turn, you earn 1 gold (up to 10 each duel, paid if you win).", earn(`${ENTERS} | ValidCard$ ${YOURS} | ${FIRST}`, 1, 10, "The first time a creature enters under your control each turn, you earn 1 gold."))], { pays: 10 }),
  relic("C", "acorn_cap_helmet", "Acorn-Cap Helmet", "⛑", [when("The first creature that enters under your control each turn gets +1/+1 until end of turn.", `${ENTERS} | ValidCard$ ${YOURS} | ${FIRST}`, "DB$ Pump | Defined$ TriggeredCard | NumAtt$ +1 | NumDef$ +1")]),
  relic("C", "mushroom_ring_stone", "Stone from a Mushroom Ring", "•", [when("The first time a land enters under your control each turn, you gain 1 life.", `${LAND} | ${FIRST}`, gain(1))]),
  relic("C", "bent_flute", "Bent Tin Flute", "♪", [when("The first creature you control that attacks each turn gets +1/+0 until end of turn.", `${ATTACKS} | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1`)]),
  // ---- uncommon ----
  relic("U", "family_quilt", "The Family Quilt", "▦", [aura("As long as you control three or more creatures, creatures you control get +0/+1.", YOURS, `${PLUS(0, 1)} | IsPresent$ ${YOURS} | PresentCompare$ GE3`)]),
  relic("U", "gilt_leaf_hairpin", "Gilt-Leaf Hairpin", "♠", [aura("Elves you control get +1/+1.", "Creature.Elf+YouCtrl", PLUS(1))], { needs: "\\belf\\b|\\belves\\b" }),
  relic("U", "warren_slingshot", "Warren Slingshot", "⋎", [when("The first time a creature you control dies each turn, this deals 1 damage to your opponent.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, burn(1))]),
  relic("U", "meadow_signpost", "Meadow Signpost", "⌖", [when("The first time a land enters under your control each turn, draw a card, then discard a card.", `${LAND} | ${FIRST}`, LOOT, [DBDISCARD])]),
  relic("U", "silvergill_bell", "Silvergill Bell", "♫", [when("Whenever you cast your second spell each turn, you gain 2 life.", `${CAST} | ActivatorThisTurnCast$ EQ2`, gain(2))]),
  relic("U", "giants_button", "A Giant's Button", "◉", [when("The first creature you control with power 4 or more that attacks each turn gets +1/+1 and trample until end of turn.", `${ATTACKS}+powerGE4 | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1 | NumDef$ +1 | KW$ Trample`)], { needs: "#power4" }),
  relic("U", "thistledown_wings", "Thistledown Wings", "⌒", [when("Whenever a creature you control attacks alone, it gets +1/+0 and flying until end of turn.", ALONE, `DB$ Pump | ${ATTACKER} | NumAtt$ +1 | KW$ Flying`)]),
  relic("U", "lucky_clover_press", "Press Full of Clovers", "♣", [raw("The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold (up to 20 each duel, paid if you win).", earn(`${HIT} | ${FIRST}`, 2, 20, "The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold."))], { pays: 20 }),
  relic("U", "changeling_clay", "Lump of Changeling Clay", "◐", [], { setup: [token("rw_c_1_1_shapeshifter")], text: "You start each duel with a 1/1 Shapeshifter that has every creature type." }),
];

export const LORWYN_ELITE_RELICS: Relic[] = [
  relic("R", "perfect_crown", "The Perfect Crown", "♕", [aura("Creatures you control get +1/+0.", YOURS, PLUS(1, 0)), when("At the beginning of your upkeep, scry 1.", UPKEEP, scry(1))]),
  relic("R", "pilgrims_ember", "The Pilgrim's Ember", "♨", [when("The first time you cast a spell each turn, this deals 1 damage to your opponent.", `${CAST} | ${FIRST}`, burn(1))]),
  relic("R", "moonglove_vial", "Vial of Moonglove", "⚗", [when("The first creature you control that attacks each turn gains deathtouch until end of turn.", `${ATTACKS} | ${FIRST}`, `DB$ Pump | ${ATTACKER} | KW$ Deathtouch`), aura("Attacking creatures you control get +1/+0.", "Creature.attacking+YouCtrl", PLUS(1, 0))]),
  relic("R", "cenns_horn", "The Cenn's Horn", "∪", [when("At the beginning of combat on your turn, if you control three or more creatures, they get +1/+1 until end of turn.", `${COMBAT} | IsPresent$ ${YOURS} | PresentCompare$ GE3`, pumpAll(1, 1))]),
  relic("R", "merrow_lanes_chart", "Chart of the Dark Meanders", "≈", [when("Whenever you cast your second spell each turn, draw a card, then discard a card.", `${CAST} | ActivatorThisTurnCast$ EQ2`, LOOT, [DBDISCARD]), aura("You have no maximum hand size.", "You", "SetMaxHandSize$ Unlimited")]),
  relic("R", "aunties_ladle", "Auntie's Second-Best Ladle", "⌡", [when("The first time a nontoken creature you control dies each turn, create a 1/1 black Goblin Rogue. This works four times each duel.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl | ${FIRST} | GameActivationLimit$ 4`, token("b_1_1_goblin_rogue"))]),
  relic("R", "rising_root", "A Root That Walked", "ψ", [aura("Creatures you control get +0/+2.", YOURS, PLUS(0, 2))]),
  relic("R", "kinship_knot", "The Kinship Knot", "⌘", [aura("Creature tokens you control get +1/+1.", "Creature.token+YouCtrl", PLUS(1)), when("At the beginning of your first upkeep, create a 1/1 white Kithkin Soldier.", `${UPKEEP} | GameActivationLimit$ 1`, token("w_1_1_kithkin_soldier"))]),
];

/** Each helps and hurts. */
export const LORWYN_CURSED_RELICS: Relic[] = [
  relic("X", "borrowed_dream", "Somebody Else's Dream", "☾", [when("At the beginning of your upkeep, draw a card and you lose 2 life.", UPKEEP, `${DRAW} | SubAbility$ DBWake`, ["SVar:DBWake:DB$ LoseLife | Defined$ You | LifeAmount$ 2"])]),
  relic("X", "mirror_of_flaws", "The Mirror of Flaws", "◯", [aura("Creatures you control get +1/+1.", YOURS, PLUS(1)), raw("Creature spells you cast cost {1} more.", dearer("Creature", 1, "Creature spells you cast cost {1} more."))]),
  relic("X", "boggart_stew", "Eternal Boggart Stew", "◍", [when("At the beginning of your upkeep, create a 1/1 black Goblin Rogue, then discard a card.", UPKEEP, `${token("b_1_1_goblin_rogue")} | SubAbility$ DBDiscard`, [DBDISCARD])]),
  relic("X", "fairy_contract", "The Small Print", "✒", [less("The first spell you cast each turn costs {2} less (never less than one mana).", "Card", 2, `OnlyFirstSpell$ True | ${ONE_MANA}`)], { startLife: -6, text: "The first spell you cast each turn costs {2} less (never less than one mana). You start each duel with 6 less life." }),
  relic("X", "ever_burning_candle", "The Ever-Burning Candle", "♰", [when("At the beginning of each player's upkeep, this deals 1 damage to that player.", "Mode$ Phase | Phase$ Upkeep | ValidPlayer$ Player", "DB$ DealDamage | Defined$ TriggeredPlayer | NumDmg$ 1"), aura("Attacking creatures you control get +1/+0.", "Creature.attacking+YouCtrl", PLUS(1, 0))]),
  relic("X", "thorn_ring", "Ring of Briar Thorns", "○", [aura("Creatures you control get +2/+0 and can't block.", YOURS, `${PLUS(2, 0)} | AddHiddenKeyword$ CARDNAME can't block.`)]),
];

const SHARED: Relic[] = [
  relic("R", "midsummer_garland", "Garland of Endless Midsummer", "❁", [less("Creature spells you cast cost {1} less (never less than one mana).", "Creature", 1, ONE_MANA)], { tier: "boss", maxLife: 3, text: "Your maximum life is 3 higher. Creature spells you cast cost {1} less (never less than one mana)." }),
  relic("R", "great_hoof_cast", "Cast of a Great Hoof", "∩", [aura("Creatures you control get +1/+1.", YOURS, PLUS(1))], { tier: "boss" }),
];
export const SIEGE_TOWER_RELICS: Relic[] = [
  relic("L", "siege_towers_heartwood", "Heartwood of the Siege Tower", "♜", [aura("Creatures you control get +1/+3.", YOURS, PLUS(1, 3))]),
  relic("L", "elders_slow_blessing", "The Elder's Slow Blessing", "❦", [when("At the beginning of your end step, put a +1/+1 counter on target creature you control.", END_STEP, growOne())]),
  relic("L", "murmuring_seed", "The Murmuring Seed", "◆", [aura("You may play an additional land on each of your turns.", "You", "AdjustLandPlays$ 1"), when("Whenever a land enters under your control, target creature you control gets +1/+1 until end of turn.", LAND, pumpOne(1, 1))]),
  relic("L", "bark_that_remembers", "Bark That Remembers", "▩", [when("Whenever you cast a creature spell with mana value 4 or more, draw a card.", `${CAST} | ValidCard$ Creature.cmcGE4`, DRAW)]),
  relic("L", "first_grove_crown", "Crown of the First Grove", "♛", [when("At the beginning of combat on your turn, target creature you control gets +2/+2 and trample until end of turn.", COMBAT, pumpOne(2, 2, "Trample"))]),
  ...SHARED,
];
export const CLIQUE_RELICS: Relic[] = [
  relic("L", "three_little_daggers", "Three Little Daggers", "†", [when("The first time creatures you control deal combat damage to your opponent each turn, draw a card.", `${HIT} | ${FIRST}`, DRAW)]),
  relic("L", "queens_night_veil", "Night Veil of the Faerie Queen", "☽", [aura("Creatures you control with power 2 or less have flying.", "Creature.YouCtrl+powerLE2", "AddKeyword$ Flying")]),
  relic("L", "pocketful_of_secrets", "A Pocketful of Secrets", "✉", [when("At the beginning of your upkeep, scry 2.", UPKEEP, scry(2)), when("Whenever you draw your second card each turn, your opponent loses 2 life.", "Mode$ Drawn | ValidCard$ Card.YouCtrl | Number$ 2", drain(2))]),
  relic("L", "blossom_of_bad_dreams", "Blossom of Bad Dreams", "✿", [when("At the beginning of your upkeep, create a 1/1 black Faerie Rogue with flying. This works three times each duel.", `${UPKEEP} | GameActivationLimit$ 3`, token("b_1_1_faerie_rogue_flying"))]),
  ...SHARED,
];
