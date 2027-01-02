// Tarkir's relics: what five clans carry into battle, and what the dragons dropped on them. Common and uncommon: events and the shop; rare:
// elites; legendary: the bosses; cursed: two events and, cheaply, the shop. Names and texts are our own. How they're written: craft-kit.ts.
import type { Relic } from "../relics.ts";
import { ATTACKER, CAST, COMBAT, DBDISCARD, DIES, DRAW, END_STEP, ENTERS, FIRST, HIT, LAND, LOOT, UPKEEP, burn, choose, dearer, drain, earn, gain, scry, token } from "./plane-kit.ts";
import { relic, aura, when, less, raw, PLUS, YOURS, ONE_MANA, pumpOne, growOne, pumpAll } from "./craft-kit.ts";

const ATTACKS = `Mode$ Attacks | ValidCard$ ${YOURS}`;
const SPELL = "ValidCard$ Card.nonCreature";
const COUNTED = "Creature.YouCtrl+counters_GE1_P1P1";

export const TARKIR_RELICS: Relic[] = [
  // ---- common ----
  relic("C", "steppe_prayer_flag", "Steppe Prayer Flag", "⚐", [], { setup: [scry(3)], text: "After mulligans, scry 3 before your first turn." }),
  relic("C", "yak_butter_tea", "Flask of Yak-Butter Tea", "⚗", [when("At the beginning of your first upkeep, you gain 5 life.", `${UPKEEP} | GameActivationLimit$ 1`, gain(5))]),
  relic("C", "horsehair_whip", "Horsehair Whip", "∿", [when("The first creature you control that attacks each turn gets +1/+0 until end of turn.", `${ATTACKS} | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1`)]),
  relic("C", "monks_begging_bowl", "Monk's Begging Bowl", "◡", [raw("The first time you cast a noncreature spell each turn, you earn 1 gold (up to 10 each duel, paid if you win).", earn(`${CAST} | ${SPELL} | ${FIRST}`, 1, 10, "The first time you cast a noncreature spell each turn, you earn 1 gold."))], { pays: 10 }),
  relic("C", "amber_kin_token", "Amber with a Name in It", "◆", [when("The first time a creature you control dies each turn, you gain 1 life.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, gain(1))]),
  relic("C", "snowshoe_pair", "One and a Half Snowshoes", "∥", [when("The first time a land enters under your control each turn, scry 1.", `${LAND} | ${FIRST}`, scry(1))]),
  relic("C", "chipped_dragon_scale", "Chipped Dragon Scale", "⬡", [when("The first creature that attacks you each turn gets -1/-0 until end of turn.", `Mode$ Attacks | ValidCard$ Creature.OppCtrl | Attacked$ You | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ -1`)]),
  relic("C", "goblin_war_rattle", "Goblin War Rattle", "♪", [], { setup: [token("r_1_1_goblin")], text: "You start each duel with a 1/1 red Goblin. It brought the rattle." }),
  // ---- uncommon ----
  relic("U", "outriders_saddle", "Outrider's Saddle", "∩", [when("The first time a creature enters under your control each turn, it gains haste until end of turn.", `${ENTERS} | ValidCard$ ${YOURS} | ${FIRST}`, "DB$ Pump | Defined$ TriggeredCard | KW$ Haste")]),
  relic("U", "river_hand_wraps", "River-Style Hand Wraps", "≈", [when("Whenever you cast a noncreature spell, creatures you control get +1/+0 until end of turn. This works once each turn.", `${CAST} | ${SPELL} | ${FIRST}`, pumpAll(1))], { needs: "instant|sorcery" }),
  relic("U", "house_war_drum", "War Drum of a Fallen House", "◍", [aura("Creatures you control with a +1/+1 counter get +0/+1 and have vigilance.", COUNTED, `${PLUS(0, 1)} | AddKeyword$ Vigilance`)], { needs: "\\+1/\\+1 counter" }),
  relic("U", "bear_claw_necklace", "Bear-Claw Necklace", "⩕", [aura("Creatures you control with power 4 or more get +1/+1.", "Creature.YouCtrl+powerGE4", PLUS(1))], { needs: "#power4" }),
  relic("U", "crocodile_ledger", "The Crocodile Ledger", "✒", [when("The first time a creature you control dies each turn, draw a card, then discard a card.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, LOOT, [DBDISCARD])]),
  relic("U", "captured_banner", "Five Captured Banners", "⚑", [when("At the beginning of combat on your turn, target creature you control gets +1/+0 until end of turn.", COMBAT, pumpOne(1, 0))]),
  relic("U", "raiders_tally_stick", "Raider's Tally Stick", "∕", [raw("The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold (up to 20 each duel, paid if you win).", earn(`${HIT} | ${FIRST}`, 2, 20, "The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold."))], { pays: 20 }),
  relic("U", "whisperers_drum", "Ghostfire Lantern", "☼", [when("Whenever you cast your second spell each turn, this deals 1 damage to your opponent and you gain 1 life.", `${CAST} | ActivatorThisTurnCast$ EQ2`, `${burn(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]),
  relic("U", "three_clan_knot", "Knot of Three Clans", "⌘", [when("The first time you cast a multicolored spell each turn, scry 2.", `${CAST} | ValidCard$ Card.MultiColor | ${FIRST}`, scry(2))], { needs: "#multi" }),
];

export const TARKIR_ELITE_RELICS: Relic[] = [
  relic("R", "khans_second_sword", "The Khan's Second Sword", "⚔", [aura("Attacking creatures you control get +2/+0.", "Creature.attacking+YouCtrl", PLUS(2, 0))]),
  relic("R", "pit_crown", "Crown from the Necropolis", "♚", [when("At the beginning of your upkeep, if three or more creature cards are in your graveyard, draw a card.", `${UPKEEP} | IsPresent$ Creature.YouOwn | PresentZone$ Graveyard | PresentCompare$ GE3`, DRAW)]),
  relic("R", "ancestor_tree_branch", "Branch of the Kin-Tree", "ψ", [when("The first creature that enters under your control each turn gets a +1/+1 counter.", `${ENTERS} | ValidCard$ ${YOURS} | ${FIRST}`, "DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 1")]),
  relic("R", "silent_bell", "The Bell Nobody Rings", "∪", [less("The first noncreature spell you cast each turn costs {1} less (never less than one mana).", "Card.nonCreature", 1, `OnlyFirstSpell$ True | ${ONE_MANA}`), when("Whenever you cast your second spell each turn, draw a card.", `${CAST} | ActivatorThisTurnCast$ EQ2`, DRAW)]),
  relic("R", "mammoth_horn", "Horn of the Last Mammoth", "⋒", [aura("Creatures you control with power 4 or more have trample and get +1/+1.", "Creature.YouCtrl+powerGE4", `${PLUS(1)} | AddKeyword$ Trample`), when("At the beginning of your first upkeep, you gain 4 life.", `${UPKEEP} | GameActivationLimit$ 1`, gain(4))]),
  relic("R", "horde_ember_pot", "Ember Pot of the Horde", "♨", [when("Whenever one or more creatures you control attack, this deals 1 damage to your opponent.", "Mode$ AttackersDeclared | AttackingPlayer$ You", burn(1))]),
  relic("R", "morph_mask", "A Face to Put On", "☻", [aura("Creatures you control get +1/+1 as long as you control two or fewer creatures.", YOURS, `${PLUS(1)} | IsPresent$ ${YOURS} | PresentCompare$ LE2`), when("At the beginning of your upkeep, scry 1.", UPKEEP, scry(1))]),
  relic("R", "dragon_tooth_gate", "Gate of Dragon Teeth", "∧", [aura("Creatures you control get +0/+1.", YOURS, PLUS(0, 1)), when("Whenever a creature attacks you, this deals 1 damage to that creature.", "Mode$ Attacks | ValidCard$ Creature.OppCtrl | Attacked$ You", "DB$ DealDamage | Defined$ TriggeredAttackerLKICopy | NumDmg$ 1")]),
];

/** Each helps and hurts. */
export const TARKIR_CURSED_RELICS: Relic[] = [
  relic("X", "oath_of_conquest", "The Oath of No Retreat", "†", [aura("Creatures you control get +2/+1.", YOURS, PLUS(2, 1)), raw("Creatures you control attack each combat if able.", ["S:Mode$ MustAttack | ValidCreature$ Creature.YouCtrl | EffectZone$ Command | Description$ Creatures you control attack each combat if able."])]),
  relic("X", "rakshasa_bargain", "A Rakshasa's Bargain", "✒", [when("At the beginning of your upkeep, draw a card.", UPKEEP, DRAW), raw("Spells you cast cost {1} more.", dearer("Card", 1, "Spells you cast cost {1} more."))]),
  relic("X", "unburied_khan", "Skull of the Unburied Khan", "☠", [when("Whenever a nontoken creature you control dies, create a 2/2 black Zombie.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl`, token("b_2_2_zombie"))], { maxLife: -4, text: "Whenever a nontoken creature you control dies, create a 2/2 black Zombie. Your maximum life is 4 lower." }),
  relic("X", "storm_caught_kite", "Kite Caught in the Storm", "⋄", [aura("Creatures you control have flying.", YOURS, "AddKeyword$ Flying"), aura("Creatures you control get -0/-1.", YOURS, "AddToughness$ -1")]),
  relic("X", "frozen_heart_of_the_tundra", "Frozen Heart of the Tundra", "❄", [aura("Creatures you control get +2/+2.", YOURS, PLUS(2)),
    raw("Creatures you control enter tapped.", ["R:Event$ Moved | ActiveZones$ Command | ValidCard$ Creature.YouCtrl | Destination$ Battlefield | ReplaceWith$ ETBTapped | ReplacementResult$ Updated | Description$ Creatures you control enter tapped.", "SVar:ETBTapped:DB$ Tap | ETB$ True | Defined$ ReplacedCard"])]),
  relic("X", "dragon_egg_in_a_sack", "Dragon Egg in a Sack", "⬮", [when("At the beginning of your upkeep, you lose 1 life.", `${UPKEEP}`, "DB$ LoseLife | Defined$ You | LifeAmount$ 1"), when("At the beginning of your fourth upkeep, it hatches: create a 4/4 red Dragon with flying.", `${UPKEEP} | CheckSVar$ TurnNo | SVarCompare$ EQ4`, token("r_4_4_dragon_flying"), ["SVar:TurnNo:Count$YourTurns"])]),
];

const SHARED: Relic[] = [
  relic("R", "ugins_fallen_rune", "Rune from the Frozen Canyon", "⌬", [less("Spells you cast cost {1} less (never less than one mana).", "Card", 1, ONE_MANA)], { tier: "boss" }),
  relic("R", "scaled_mantle", "Mantle of Shed Scales", "⛨", [aura("Creatures you control get +1/+1.", YOURS, PLUS(1))], { tier: "boss", maxLife: 3, text: "Your maximum life is 3 higher. Creatures you control get +1/+1." }),
];
export const ATARKA_RELICS: Relic[] = [
  relic("L", "world_eaters_tooth", "Tooth That Ate a Village", "▼", [aura("Creatures you control get +2/+0 and have trample.", YOURS, `${PLUS(2, 0)} | AddKeyword$ Trample`)]),
  relic("L", "first_fire", "The First Fire of the Hunt", "✹", [when("At the beginning of combat on your turn, target creature you control gets +3/+0 and haste until end of turn.", COMBAT, pumpOne(3, 0, "Haste"))]),
  relic("L", "tribute_cauldron", "Tribute Cauldron", "◍", [when("Whenever you cast a creature spell with mana value 4 or more, you gain 2 life and your opponent loses 2 life.", `${CAST} | ValidCard$ Creature.cmcGE4`, `${drain(2)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(2)}`])]),
  relic("L", "brood_nest", "A Warm Place in the Brood Nest", "⊚", [], { setup: [token("r_2_2_dragon_flying_firebreathing")], text: "You start each duel with a 2/2 red Dragon with flying and \"{R}: This creature gets +1/+0 until end of turn.\"" }),
  ...SHARED,
];
export const OJUTAI_RELICS: Relic[] = [
  relic("L", "great_teachers_bell", "The Great Teacher's Bell", "♫", [when("The first time you cast a noncreature spell each turn, draw a card, then discard a card.", `${CAST} | ${SPELL} | ${FIRST}`, LOOT, [DBDISCARD]), when("Whenever you cast a noncreature spell, target creature you control gets +1/+1 until end of turn.", `${CAST} | ${SPELL}`, pumpOne(1, 1))], { needs: "instant|sorcery|enchantment" }),
  relic("L", "stair_to_the_cloud", "Stair to the Cloud", "⌒", [aura("Creatures you control with flying get +1/+1 and have hexproof.", "Creature.withFlying+YouCtrl", `${PLUS(1)} | AddKeyword$ Hexproof`)], { needs: "flying" }),
  relic("L", "one_question", "Permission to Ask One Question", "?", [raw("At the beginning of your upkeep, choose one: scry 3; you gain 2 life; or draw a card, then discard a card.",
    choose(UPKEEP, [["Look", scry(3), "Scry 3."], ["Rest", gain(2), "You gain 2 life."], ["Learn", LOOT, "Draw a card, then discard a card."]], "At the beginning of your upkeep, choose one: scry 3; you gain 2 life; or draw a card, then discard a card.", [DBDISCARD]))]),
  relic("L", "patient_mountain", "The Patient Mountain", "▲", [when("At the beginning of your end step, put a +1/+1 counter on target creature you control.", END_STEP, growOne()), aura("Creatures you control have vigilance.", YOURS, "AddKeyword$ Vigilance")]),
  ...SHARED,
];
