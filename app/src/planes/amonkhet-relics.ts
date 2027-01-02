// Amonkhet's relics: grave goods, trial prizes, and what the sand gives back. Common and uncommon: events and the shop; rare: elites; legendary:
// the bosses; cursed: two events and, cheaply, the shop. Names and texts are our own. How they're written: craft-kit.ts.
import type { Relic } from "../relics.ts";
import { ATTACKER, CAST, COMBAT, DBDISCARD, DIES, DRAW, END_STEP, ENTERS, FIRST, HIT, LAND, LOOT, UPKEEP, burn, choose, dearer, drain, earn, gain, scry, token } from "./plane-kit.ts";
import { relic, aura, when, less, raw, PLUS, YOURS, ONE_MANA, pumpOne, growOne, pumpAll } from "./craft-kit.ts";

const SPELL = "ValidCard$ Card.nonCreature";
const ATTACKS = `Mode$ Attacks | ValidCard$ ${YOURS}`;

export const AMONKHET_RELICS: Relic[] = [
  // ---- common ----
  relic("C", "linen_roll", "Roll of Good Linen", "◎", [when("The first time a creature you control dies each turn, you gain 1 life.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, gain(1))]),
  relic("C", "clay_hippo", "Small Clay Hippo", "☻", [when("At the beginning of your first upkeep, you gain 5 life.", `${UPKEEP} | GameActivationLimit$ 1`, gain(5))]),
  relic("C", "date_basket", "Basket of Dates", "◒", [], { maxLife: 3, text: "Your maximum life is 3 higher." }),
  relic("C", "two_sun_dial", "Dial for Two Suns", "☼", [], { setup: [scry(3)], text: "After mulligans, scry 3 before your first turn." }),
  relic("C", "training_khopesh", "Blunt Training Khopesh", "⚔", [when("The first creature you control that attacks each turn gets +1/+0 until end of turn.", `${ATTACKS} | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1`)]),
  relic("C", "embalmers_spoon", "Embalmer's Long Spoon", "∫", [when("At the beginning of your end step, mill a card.", END_STEP, "DB$ Mill | Defined$ You | NumCards$ 1"), when("The first time a creature you control dies each turn, scry 1.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, scry(1))]),
  relic("C", "river_reed_flute", "River Reed Flute", "♪", [when("The first time a land enters under your control each turn, scry 1.", `${LAND} | ${FIRST}`, scry(1))]),
  relic("C", "temple_cat", "Cat with a Gold Earring", "⩊", [], { setup: [token("w_1_1_cat_lifelink")], text: "You start each duel with a 1/1 white Cat with lifelink. It was here before the temple." }),
  // ---- uncommon ----
  relic("U", "half_a_cartouche", "Half a Cartouche", "▯", [when("At the beginning of combat on your turn, target creature you control gets +1/+1 until end of turn.", COMBAT, pumpOne(1, 1))]),
  relic("U", "scorpion_in_glass", "Scorpion in a Glass", "ϟ", [when("Whenever a creature an opponent controls dies, you gain 1 life and your opponent loses 1 life.", `${DIES} | ValidCard$ Creature.OppCtrl`, `${drain(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]),
  relic("U", "canopic_set", "Canopic Jars, One Missing", "⚱", [when("The first time a creature you control dies each turn, draw a card, then discard a card.", `${DIES} | ValidCard$ ${YOURS} | ${FIRST}`, LOOT, [DBDISCARD])]),
  relic("U", "sandal_of_haste", "The Left Sandal", "∩", [when("The first time a creature enters under your control each turn, it gains haste until end of turn.", `${ENTERS} | ValidCard$ ${YOURS} | ${FIRST}`, "DB$ Pump | Defined$ TriggeredCard | KW$ Haste")]),
  relic("U", "vizier_tablet", "A Vizier's Wax Tablet", "✎", [when("Whenever you cast your second spell each turn, draw a card.", `${CAST} | ActivatorThisTurnCast$ EQ2`, DRAW)]),
  relic("U", "golden_mask", "Mask of Somebody Important", "☥", [aura("Creature tokens you control get +1/+1.", "Creature.token+YouCtrl", PLUS(1))], { needs: "create|embalm|eternalize|token" }),
  relic("U", "grave_robbers_rope", "Grave Robber's Rope", "⌇", [raw("The first time a creature dies each turn, you earn 2 gold (up to 20 each duel, paid if you win).", earn(`${DIES} | ValidCard$ Creature | ${FIRST}`, 2, 20, "The first time a creature dies each turn, you earn 2 gold."))], { pays: 20 }),
  relic("U", "last_lotus_petals", "Petals of the Last Lotus", "✿", [when("The first time a land enters under your control each turn, you gain 1 life.", `${LAND} | ${FIRST}`, gain(1)), when("At the beginning of your fifth upkeep, draw two cards.", `${UPKEEP} | CheckSVar$ TurnNo | SVarCompare$ EQ5`, "DB$ Draw | Defined$ You | NumCards$ 2", ["SVar:TurnNo:Count$YourTurns"])]),
  relic("U", "obelisk_splinter", "Splinter of an Obelisk", "△", [aura("Creatures you control with power 4 or more get +1/+1.", "Creature.YouCtrl+powerGE4", PLUS(1))], { needs: "#power4" }),
];

export const AMONKHET_ELITE_RELICS: Relic[] = [
  relic("R", "trial_of_five_crowns", "Crown for Five Trials", "♛", [when("At the beginning of your end step, put a +1/+1 counter on target creature you control.", END_STEP, growOne())]),
  relic("R", "spear_with_two_points", "Spear with Two Points", "↕", [when("Whenever you cast a noncreature spell, this deals 1 damage to your opponent.", `${CAST} | ${SPELL}`, burn(1)), when("The first creature you control that attacks each turn gets +1/+0 until end of turn.", `${ATTACKS} | ${FIRST}`, `DB$ Pump | ${ATTACKER} | NumAtt$ +1`)]),
  relic("R", "serpent_staff", "Staff That Used to Be a Snake", "§", [aura("Creatures you control with power 4 or more get +1/+1 and have trample.", "Creature.YouCtrl+powerGE4", `${PLUS(1)} | AddKeyword$ Trample`), when("At the beginning of your end step, if you control a creature with power 4 or more, you gain 1 life.", `${END_STEP} | IsPresent$ Creature.YouCtrl+powerGE4`, gain(1))]),
  relic("R", "lintel_of_the_gate", "Lintel of the Gate", "Π", [aura("Creatures you control get +0/+2.", YOURS, PLUS(0, 2)), aura("Creatures you control have vigilance.", YOURS, "AddKeyword$ Vigilance")]),
  relic("R", "second_sarcophagus", "The Spare Sarcophagus", "▭", [when("The first time each turn a nontoken creature you control dies, create a 1/1 white Zombie.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl | ${FIRST}`, token("rw_w_1_1_zombie"))]),
  relic("R", "ibis_feather_pen", "Ibis Feather Pen", "✒", [less("The first noncreature spell you cast each turn costs {1} less (never less than one mana).", "Card.nonCreature", 1, `OnlyFirstSpell$ True | ${ONE_MANA}`), when("At the beginning of your upkeep, scry 1.", UPKEEP, scry(1))]),
  relic("R", "sun_chariot_wheel", "Wheel of the Sun Chariot", "✺", [when("At the beginning of combat on your turn, creatures you control get +1/+0 until end of turn.", COMBAT, pumpAll(1)), when("At the beginning of your first upkeep, you gain 3 life.", `${UPKEEP} | GameActivationLimit$ 1`, gain(3))]),
  relic("R", "heart_scales", "Scales for Weighing Hearts", "⚖", [raw("At the beginning of your upkeep, choose one: you gain 2 life; your opponent loses 1 life; or scry 2.",
    choose(UPKEEP, [["Feather", gain(2), "You gain 2 life."], ["Heart", drain(1), "Your opponent loses 1 life."], ["Needle", scry(2), "Scry 2."]], "At the beginning of your upkeep, choose one: you gain 2 life; your opponent loses 1 life; or scry 2."))]),
];

/** Each helps and hurts. */
export const AMONKHET_CURSED_RELICS: Relic[] = [
  relic("X", "pharaohs_invitation", "The God-Pharaoh's Invitation", "✉", [when("At the beginning of your upkeep, draw a card.", UPKEEP, DRAW), when("At the beginning of your end step, you lose 1 life.", END_STEP, "DB$ LoseLife | Defined$ You | LifeAmount$ 1")]),
  relic("X", "lazotep_gauntlet", "Gauntlet of Blue Stone", "◈", [aura("Creatures you control get +2/+2.", YOURS, PLUS(2))], { maxLife: -6, text: "Creatures you control get +2/+2. Your maximum life is 6 lower." }),
  relic("X", "curse_of_dust", "A Mouthful of Dust", "∴", [less("Creature spells you cast cost {1} less (never less than one mana).", "Creature", 1, ONE_MANA), raw("Noncreature spells you cast cost {1} more.", dearer("Card.nonCreature", 1, "Noncreature spells you cast cost {1} more."))]),
  relic("X", "unfinished_tomb", "Key to an Unfinished Tomb", "⚿", [when("Whenever a nontoken creature you control dies, create a 1/1 white Zombie.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl`, token("rw_w_1_1_zombie")), aura("Nontoken creatures you control get -1/-0.", "Creature.nonToken+YouCtrl", "AddPower$ -1")]),
  relic("X", "hour_candle", "Candle for the Last Hour", "♰", [aura("Creatures you control get +1/+0 and have haste.", YOURS, `${PLUS(1, 0)} | AddKeyword$ Haste`), when("At the beginning of your upkeep, you lose 1 life if you control a creature.", `${UPKEEP} | IsPresent$ ${YOURS}`, "DB$ LoseLife | Defined$ You | LifeAmount$ 1")]),
  relic("X", "locust_jar", "Jar That Hums", "⍟", [when("At the beginning of your third upkeep, create two 1/1 blue and red Insects with flying and haste.", `${UPKEEP} | CheckSVar$ TurnNo | SVarCompare$ EQ3`, `DB$ Token | TokenScript$ ur_1_1_insect_flying_haste | TokenAmount$ 2 | TokenOwner$ You`, ["SVar:TurnNo:Count$YourTurns"])], { maxLife: -4, text: "At the beginning of your third upkeep, create two 1/1 blue and red Insects with flying and haste. Your maximum life is 4 lower." }),
];

const SHARED: Relic[] = [
  relic("R", "horn_from_the_horizon", "A Piece of the Horizon", "⌓", [less("Spells you cast cost {1} less (never less than one mana).", "Card", 1, ONE_MANA)], { tier: "boss" }),
  relic("R", "second_sun", "A Little of the Second Sun", "☀", [aura("Creatures you control get +1/+1.", YOURS, PLUS(1))], { tier: "boss", maxLife: 3, text: "Your maximum life is 3 higher. Creatures you control get +1/+1." }),
];
export const SCARAB_RELICS: Relic[] = [
  relic("L", "scarab_brooch", "Brooch That Crawls", "⚇", [when("At the beginning of your upkeep, if you control a Zombie, your opponent loses 1 life and you scry 1.", `${UPKEEP} | IsPresent$ Zombie.YouCtrl`, `${drain(1)} | SubAbility$ DBScry`, ["SVar:DBScry:DB$ Scry | Defined$ You | ScryNum$ 1"]), when("The first time each turn a nontoken creature you control dies, create a 2/2 black Zombie.", `${DIES} | ValidCard$ Creature.nonToken+YouCtrl | ${FIRST}`, token("b_2_2_zombie"))]),
  relic("L", "blue_stone_skin", "Skin of Blue Stone", "⛨", [aura("Creatures you control get +1/+1 and have menace.", YOURS, `${PLUS(1)} | AddKeyword$ Menace`)]),
  relic("L", "book_of_everyone", "The Book of Everyone", "▤", [when("Whenever a creature dies, you gain 1 life and your opponent loses 1 life.", `${DIES} | ValidCard$ Creature`, `${drain(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`])]),
  relic("L", "army_in_a_wall", "Painted Army", "⚑", [], { setup: [token("b_2_2_zombie")], text: "You start each duel with a 2/2 black Zombie. It was painted on a wall, and it's glad to be out." }),
  ...SHARED,
];
export const LOCUST_RELICS: Relic[] = [
  relic("L", "swarm_horn", "Horn Full of Wings", "∿", [when("At the beginning of every other upkeep of yours, starting with the first, create a 1/1 blue and red Insect with flying and haste.", `${UPKEEP} | CheckSVar$ TurnNo | SVarCompare$ EQ1`, token("ur_1_1_insect_flying_haste"), ["SVar:TurnNo:Count$YourTurns/Mod.2"])]),
  relic("L", "sky_gone_dark", "The Hour the Sky Went Dark", "◐", [aura("Creatures you control with flying get +1/+1.", "Creature.withFlying+YouCtrl", PLUS(1)), when("At the beginning of combat on your turn, target creature you control gains flying until end of turn.", COMBAT, pumpOne(0, 0, "Flying"))]),
  relic("L", "empty_granary", "Key to an Empty Granary", "⚿", [when("Whenever you draw your second card each turn, this deals 1 damage to your opponent and you gain 1 life.", "Mode$ Drawn | ValidCard$ Card.YouCtrl | Number$ 2", `${burn(1)} | SubAbility$ DBGain`, [`SVar:DBGain:${gain(1)}`]), when("At the beginning of your upkeep, draw a card, then discard a card.", UPKEEP, LOOT, [DBDISCARD])]),
  relic("L", "amber_wings", "Wings in Amber", "❖", [when("The first time creatures you control deal combat damage to your opponent each turn, draw a card.", `${HIT} | ${FIRST}`, DRAW)]),
  ...SHARED,
];
