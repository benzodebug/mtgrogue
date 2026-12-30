// Theros's relics (the user's list of 2026-12-30, adjusted to Magic's rules, plus the ten from before). Common and
// uncommon: events and the shop; rare: elites; legendary: the boss; cursed: two events and, cheaply, the shop.
// "Each turn" is ActivationLimit$ 1, "each duel" GameActivationLimit$ 1. How the scripts work: relics.ts.
import type { Relic } from "../relics.ts";
import { always, whenever, trigger, cheaper, gain, token, DIES, ENTERS, UPKEEP, END_STEP, COMBAT, FIRST } from "./plane-kit.ts";

const CAST = "Mode$ SpellCast | ValidActivatingPlayer$ You";
const SCRY = "DB$ Scry | ScryNum$ 1 | Defined$ You";
const DRAW = "DB$ Draw | Defined$ You | NumCards$ 1";
const FROZEN = "KW$ HIDDEN This card doesn't untap during your next untap step. | Duration$ Permanent";
/** A replacement effect that works once each turn: Spent is set when it happens and cleared at the next upkeep. */
const ONCE_A_TURN = ["SVar:Spent:Number$0",
  "T:Mode$ Phase | Phase$ Upkeep | TriggerZones$ Command | Static$ True | Execute$ Refresh | TriggerDescription$ ",
  "SVar:Refresh:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 0",
  "SVar:DBSpend:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1"];

export const THEROS_RELICS: Relic[] = [
  // ---- common ----
  { id: "pilgrims_sandals", name: "Pilgrim's Sandals", rarity: "C", glyph: "∴", text: "The first creature that enters under your control each turn gets +0/+1 until your next turn.",
    script: whenever(`${ENTERS} | ValidCard$ Creature.YouCtrl | ${FIRST}`, "DB$ Pump | Defined$ TriggeredCard | NumDef$ +1 | Duration$ UntilYourNextTurn", "The first creature that enters under your control each turn gets +0/+1 until your next turn.") },
  { id: "bronze_hoplite_shield", name: "Bronze Hoplite Shield", rarity: "C", glyph: "⛨", text: "The first time a creature you control would be dealt damage each turn, prevent 1 of that damage.",
    script: ["R:Event$ DamageDone | ActiveZones$ Command | ValidTarget$ Creature.YouCtrl | CheckSVar$ Spent | SVarCompare$ EQ0 | ReplaceWith$ DBReplace | PreventionEffect$ True | Description$ The first time a creature you control would be dealt damage each turn, prevent 1 of that damage.",
      "SVar:DBReplace:DB$ ReplaceDamage | Amount$ 1 | SubAbility$ DBSpend", ...ONCE_A_TURN] },
  { id: "laurel_of_the_victor", name: "Laurel of the Victor", rarity: "C", glyph: "❦", text: "At end of combat, if a creature you control blocked and is still standing, you gain 1 life.",
    script: whenever("Mode$ Phase | Phase$ EndCombat | IsPresent$ Creature.blocking+YouCtrl", gain(1), "At end of combat, if a creature you control is blocking, you gain 1 life.") },
  { id: "nyx_touched_pebble", name: "Nyx-Touched Pebble", rarity: "C", needs: "enchantment", glyph: "•", text: "The first enchantment spell you cast each turn costs {1} less (never less than one mana).",
    script: cheaper("Enchantment", 1, "The first enchantment spell you cast each turn costs {1} less.", "OnlyFirstSpell$ True | MinMana$ 1") },
  { id: "minotaurs_horn", name: "Minotaur's Horn", rarity: "C", glyph: "∪", text: "The first creature you control that attacks each turn gets +1/+0 until end of turn.",
    script: whenever(`Mode$ Attacks | ValidCard$ Creature.YouCtrl | ${FIRST}`, "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +1", "The first creature you control that attacks each turn gets +1/+0 until end of turn.") },
  { id: "oracles_wax_tablet", name: "Oracle's Wax Tablet", rarity: "C", glyph: "▤", text: "After mulligans, scry 3 before your first turn.", setup: ["DB$ Scry | ScryNum$ 3 | Defined$ You"] },
  { id: "satyrs_wine_flask", name: "Satyr's Wine Flask", rarity: "C", glyph: "⚗", text: "Whenever you cast your second spell each turn, you gain 1 life.",
    script: whenever(`${CAST} | ActivatorThisTurnCast$ EQ2`, gain(1), "Whenever you cast your second spell each turn, you gain 1 life.") },
  { id: "temple_offering_bowl", name: "Temple Offering Bowl", rarity: "C", needs: "gain|lifelink", glyph: "◡", pays: 10, text: "The first time you gain life each turn, you earn 1 gold (up to 10 each duel, paid if you win).",
    script: whenever(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST} | CheckSVar$ Purse | SVarCompare$ LT10`, "DB$ PutCounter | Defined$ Self | CounterType$ GOLD | CounterNum$ 1", "The first time you gain life each turn, you earn 1 gold.", ["SVar:Purse:Count$CardCounters.GOLD"]) },
  // ---- uncommon ----
  { id: "shield_of_the_ageless", name: "Shield of the Ageless", rarity: "U", needs: "enchantment", glyph: "⬡", text: "As long as you control an enchantment, creatures you control get +0/+1.",
    script: always("Creature.YouCtrl", "AddToughness$ 1 | IsPresent$ Enchantment.YouCtrl", "As long as you control an enchantment, creatures you control get +0/+1.") },
  { id: "laurel_crown_of_iroas", name: "Laurel Crown of Iroas", rarity: "U", glyph: "♔", text: "Whenever a creature you control attacks alone, it gets +1/+1 until end of turn.",
    script: whenever("Mode$ Attacks | ValidCard$ Creature.YouCtrl | Alone$ True", "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +1 | NumDef$ +1", "Whenever a creature you control attacks alone, it gets +1/+1 until end of turn.") },
  { id: "amphora_of_divine_favor", name: "Amphora of Divine Favor", rarity: "U", needs: "#multi", glyph: "⚱", text: "The first time you cast a multicolored spell each turn, draw a card, then discard a card.",
    script: whenever(`${CAST} | ValidCard$ Card.MultiColor | ${FIRST}`, `${DRAW} | SubAbility$ DBDiscard`, "The first time you cast a multicolored spell each turn, draw a card, then discard a card.", ["SVar:DBDiscard:DB$ Discard | Defined$ You | NumCards$ 1 | Mode$ TgtChoose"]) },
  { id: "harp_of_the_siren", name: "Harp of the Siren", rarity: "U", glyph: "♫", text: "The first creature that attacks you each turn gets -1/-0 until end of turn.",
    script: whenever(`Mode$ Attacks | ValidCard$ Creature.OppCtrl | Attacked$ You | ${FIRST}`, "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ -1", "The first creature that attacks you each turn gets -1/-0 until end of turn.") },
  { id: "chariot_wheel_of_the_sun", name: "Chariot Wheel of the Sun", rarity: "U", needs: "#[rw]", glyph: "☸", text: "The first time you cast a red or white spell each turn, creatures you control get +1/+0 until end of turn.",
    script: whenever(`${CAST} | ValidCard$ Card.Red,Card.White | ${FIRST}`, "DB$ PumpAll | ValidCards$ Creature.YouCtrl | NumAtt$ +1", "The first time you cast a red or white spell each turn, creatures you control get +1/+0 until end of turn.") },
  { id: "gorgon_scale_pendant", name: "Gorgon-Scale Pendant", rarity: "U", glyph: "◆", text: "The first creature that deals combat damage to you each turn gets a -1/-1 counter.",
    script: whenever(`Mode$ DamageDone | CombatDamage$ True | ValidSource$ Creature | ValidTarget$ You | ${FIRST}`, "DB$ PutCounter | Defined$ TriggeredSourceLKICopy | CounterType$ M1M1 | CounterNum$ 1", "The first creature that deals combat damage to you each turn gets a -1/-1 counter.") },
  { id: "golden_fleece", name: "The Golden Fleece", rarity: "U", glyph: "♈", pays: 20, text: "The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold (up to 20 each duel, paid if you win).",
    script: whenever(`Mode$ DamageDoneOnce | CombatDamage$ True | ValidSource$ Creature.YouCtrl | ValidTarget$ Opponent | ${FIRST} | CheckSVar$ Purse | SVarCompare$ LT20`, "DB$ PutCounter | Defined$ Self | CounterType$ GOLD | CounterNum$ 2", "The first time creatures you control deal combat damage to your opponent each turn, you earn 2 gold.", ["SVar:Purse:Count$CardCounters.GOLD"]) },
  { id: "nyxian_star_map", name: "Nyxian Star Map", rarity: "U", needs: "enchantment", glyph: "✧", text: "Whenever you cast an enchantment spell, scry 1. This works twice each turn.",
    script: whenever(`${CAST} | ValidCard$ Enchantment | ActivationLimit$ 2`, SCRY, "Whenever you cast an enchantment spell, scry 1. This works twice each turn.") },
  { id: "labyrinthine_compass", name: "Labyrinthine Compass", rarity: "U", glyph: "⌖", text: "Once each duel, at the beginning of your upkeep, if your opponent controls more lands than you, put a basic land card from your library into your hand.",
    script: whenever(`${UPKEEP} | CheckSVar$ Behind | SVarCompare$ GE1 | GameActivationLimit$ 1`, "DB$ ChangeZone | Origin$ Library | Destination$ Hand | ChangeType$ Land.Basic | ChangeNum$ 1", "Once each duel, at the beginning of your upkeep, if your opponent controls more lands than you, search your library for a basic land card and put it into your hand.",
      ["SVar:Behind:Count$Valid Land.OppCtrl/Minus.Mine", "SVar:Mine:Count$Valid Land.YouCtrl"]) },
  // ---- from before ----
  { id: "hoplite_greaves", name: "Hand-Me-Down Greaves", rarity: "C", glyph: "⌂", text: "You start each duel with a 1/1 white Soldier.", setup: [token("w_1_1_soldier")] },
  { id: "honeyed_wine", name: "Jar of Honeyed Wine", rarity: "C", glyph: "⚗", startLife: 4, text: "You start each duel with 4 extra life." },
  { id: "weavers_shuttle", name: "The Weaver's Shuttle", rarity: "U", glyph: "⌘", needs: "enchant creature|bestow", text: "Enchanted creatures you control get +1/+1.",
    script: always("Creature.YouCtrl+enchanted", "AddPower$ 1 | AddToughness$ 1", "Enchanted creatures you control get +1/+1.") },
];

export const THEROS_ELITE_RELICS: Relic[] = [
  { id: "akros_spearhead", name: "Spearhead of Akros", rarity: "R", tier: "elite", glyph: "➶", text: "Creatures you control get +1/+0.",
    script: always("Creature.YouCtrl", "AddPower$ 1", "Creatures you control get +1/+0.") },
  { id: "meletis_aegis", name: "Aegis of Meletis", rarity: "R", tier: "elite", glyph: "⛨", text: "Creatures you control get +0/+2.",
    script: always("Creature.YouCtrl", "AddToughness$ 2", "Creatures you control get +0/+2.") },
  { id: "oracles_tripod", name: "The Oracle's Tripod", rarity: "R", tier: "elite", glyph: "⚱", text: "At the beginning of your upkeep, scry 1. Whenever you cast an enchantment spell, draw a card.",
    script: [...whenever(`${CAST} | ValidCard$ Enchantment`, DRAW, "Whenever you cast an enchantment spell, draw a card."),
      ...trigger("TrigScry", UPKEEP, SCRY, "At the beginning of your upkeep, scry 1.")] },
  { id: "ferrymans_coin", name: "The Ferryman's Coin", rarity: "R", tier: "elite", glyph: "◉", text: "Whenever a creature you control dies, you gain 2 life.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl`, gain(2), "Whenever a creature you control dies, you gain 2 life.") },
  { id: "spear_of_the_first_hero", name: "Spear of the First Hero", rarity: "R", tier: "elite", needs: "aura|equipment|bestow", glyph: "➹", text: "Whenever an enchanted or equipped creature you control attacks, it gets +2/+0 until end of turn.",
    script: whenever("Mode$ Attacks | ValidCard$ Creature.YouCtrl+enchanted,Creature.YouCtrl+equipped", "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +2", "Whenever an enchanted or equipped creature you control attacks, it gets +2/+0 until end of turn.") },
  { id: "mask_of_the_returned_king", name: "Mask of the Returned King", rarity: "R", tier: "elite", needs: "from your graveyard|undying|persist|dredge", glyph: "☥", text: "The first time a creature card leaves your graveyard each turn, create a 1/1 white Spirit with flying.",
    script: whenever(`Mode$ ChangesZone | Origin$ Graveyard | Destination$ Any | ValidCard$ Creature.YouOwn | ${FIRST}`, token("w_1_1_spirit_flying"), "The first time a creature card leaves your graveyard each turn, create a 1/1 white Spirit creature token with flying.") },
  { id: "mirror_of_the_fates", name: "Mirror of the Fates", rarity: "R", tier: "elite", glyph: "◯", text: "At the beginning of your first upkeep each duel, look at the top three cards of your library, put one into your hand and the rest on the bottom.",
    script: whenever(`${UPKEEP} | GameActivationLimit$ 1`, "DB$ Dig | DigNum$ 3 | ChangeNum$ 1", "At the beginning of your first upkeep, look at the top three cards of your library. Put one of them into your hand and the rest on the bottom of your library in any order.") },
  { id: "hydras_living_scale", name: "Hydra's Living Scale", rarity: "R", tier: "elite", needs: "\\+1/\\+1 counter", glyph: "ψ", text: "Whenever a creature you control with a +1/+1 counter attacks, it gets +1/+1 until end of turn.",
    script: whenever("Mode$ Attacks | ValidCard$ Creature.YouCtrl+counters_GE1_P1P1", "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +1 | NumDef$ +1", "Whenever a creature you control with a +1/+1 counter on it attacks, it gets +1/+1 until end of turn.") },
  { id: "crown_of_the_polis", name: "Crown of the Polis", rarity: "R", tier: "elite", glyph: "♕", text: "At the beginning of your upkeep, if you control three or more creatures, draw a card. This works three times each duel.",
    script: whenever(`${UPKEEP} | IsPresent$ Creature.YouCtrl | PresentCompare$ GE3 | GameActivationLimit$ 3`, DRAW, "At the beginning of your upkeep, if you control three or more creatures, draw a card. This works three times each duel.") },
  { id: "bow_of_the_huntress", name: "Bow of the Huntress", rarity: "R", tier: "elite", glyph: "➳", text: "The first time a creature you control deals combat damage to a creature each turn, this deals 1 damage to your opponent.",
    script: whenever(`Mode$ DamageDone | CombatDamage$ True | ValidSource$ Creature.YouCtrl | ValidTarget$ Creature.OppCtrl | ${FIRST}`, "DB$ DealDamage | Defined$ Opponent | NumDmg$ 1", "The first time a creature you control deals combat damage to a creature each turn, this deals 1 damage to your opponent.") },
  { id: "oracles_golden_eye", name: "Oracle's Golden Eye", rarity: "R", tier: "elite", glyph: "◎", text: "At the beginning of your upkeep, scry 1, then reveal the top card of your library. If it's a land card, put it into your hand.",
    script: whenever(UPKEEP, `${SCRY} | SubAbility$ DBDig`, "At the beginning of your upkeep, scry 1, then reveal the top card of your library. If it's a land card, put it into your hand.",
      ["SVar:DBDig:DB$ Dig | DigNum$ 1 | Reveal$ True | ChangeNum$ All | ChangeValid$ Land | DestinationZone2$ Library | LibraryPosition2$ 0"]) },
  { id: "chained_titans_link", name: "Chained Titan's Link", rarity: "R", tier: "elite", glyph: "⛓", text: "The first time a creature your opponent controls becomes tapped each turn, it doesn't untap during their next untap step.",
    script: whenever(`Mode$ Taps | ValidCard$ Creature.OppCtrl | ${FIRST}`, `DB$ Pump | Defined$ TriggeredCard | ${FROZEN}`, "The first time a creature your opponent controls becomes tapped each turn, it doesn't untap during its controller's next untap step.") },
];

/** Each helps and hurts: from events and, cheaply, the shop. */
export const THEROS_CURSED_RELICS: Relic[] = [
  { id: "crown_of_hubris", name: "Crown of Hubris", rarity: "X", glyph: "♚", text: "Creatures you control get +2/+0. Creatures your opponent controls get +0/+1.",
    script: [...always("Creature.YouCtrl", "AddPower$ 2", "Creatures you control get +2/+0."), ...always("Creature.OppCtrl", "AddToughness$ 1", "Creatures your opponent controls get +0/+1.")] },
  { id: "thread_of_the_fates", name: "Thread of the Fates", rarity: "X", glyph: "∿", text: "At the beginning of your upkeep, scry 3 and you lose 1 life.",
    script: whenever(UPKEEP, "DB$ Scry | ScryNum$ 3 | Defined$ You | SubAbility$ DBCut", "At the beginning of your upkeep, scry 3 and you lose 1 life.", ["SVar:DBCut:DB$ LoseLife | Defined$ You | LifeAmount$ 1"]) },
  { id: "stone_of_sisyphus", name: "Stone of Sisyphus", rarity: "X", glyph: "⬤", text: "The first spell you cast each turn costs {2} less. At the beginning of your end step, return a nonland permanent you control to its owner's hand.",
    script: [...cheaper("Card", 2, "The first spell you cast each turn costs {2} less.", "OnlyFirstSpell$ True"),
      ...whenever(`${END_STEP} | IsPresent$ Permanent.nonLand+YouCtrl`, "DB$ ChangeZone | Hidden$ True | Origin$ Battlefield | Destination$ Hand | ChangeType$ Permanent.nonLand+YouCtrl | ChangeNum$ 1 | Mandatory$ True", "At the beginning of your end step, return a nonland permanent you control to its owner's hand.")] },
  { id: "sirens_silver_comb", name: "Siren's Silver Comb", rarity: "X", glyph: "⩎", text: "At the beginning of combat on your turn, tap target creature your opponent controls. At the beginning of your end step, if you have three or more cards in hand, discard a card.",
    script: [...whenever(COMBAT, "DB$ Tap | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls", "At the beginning of combat on your turn, tap target creature an opponent controls."),
      ...trigger("TrigVain", `${END_STEP} | CheckSVar$ Held | SVarCompare$ GE3`, "DB$ Discard | Defined$ You | NumCards$ 1 | Mode$ TgtChoose", "At the beginning of your end step, if you have three or more cards in hand, discard a card."), "SVar:Held:Count$InYourHand"] },
  { id: "midas_tarnished_ring", name: "Midas' Tarnished Ring", rarity: "X", glyph: "◍", goldFactor: 1.5, fewerCards: 1, text: "Duels you win pay half again as much gold. Card rewards offer you one card fewer to choose from." },
  { id: "mask_of_the_false_god", name: "Mask of the False God", rarity: "X", glyph: "☻", text: "Creatures you control get +2/+2. Creature spells you cast cost {1} more.",
    script: [...always("Creature.YouCtrl", "AddPower$ 2 | AddToughness$ 2", "Creatures you control get +2/+2."),
      "S:Mode$ RaiseCost | ValidCard$ Creature | Type$ Spell | Activator$ You | Amount$ 1 | EffectZone$ Command | Description$ Creature spells you cast cost {1} more."] },
];

export const REVEL_RELICS: Relic[] = [
  { id: "revel_mask", name: "Mask of the Last Revel", rarity: "L", tier: "boss", glyph: "☻", text: "At the beginning of combat on your turn, target creature you control gets +2/+2 until end of turn.",
    script: whenever(COMBAT, "DB$ Pump | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | NumAtt$ +2 | NumDef$ +2", "At the beginning of combat on your turn, target creature you control gets +2/+2 until end of turn.") },
  { id: "satyr_pipes", name: "Pipes of the Old Satyr", rarity: "L", tier: "boss", glyph: "♫", text: "You start each duel with a 2/2 Satyr with haste.",
    setup: [token("rg_2_2_satyr_haste")] },
  { id: "nyx_mantle", name: "Mantle Woven from Nyx", rarity: "L", tier: "boss", glyph: "✧", maxLife: 5, text: "Your maximum life is 5 higher. Enchantment spells you cast cost {1} less.",
    script: cheaper("Enchantment", 1, "Enchantment spells you cast cost {1} less.") },
  { id: "aegis_of_the_dawn", name: "Aegis of the Dawn", rarity: "L", tier: "boss", glyph: "☀", text: "The first time a creature you control would be destroyed each turn, it is indestructible until end of turn instead.",
    script: ["R:Event$ Destroy | ActiveZones$ Command | ValidCard$ Creature.YouCtrl | CheckSVar$ Spent | SVarCompare$ EQ0 | ReplaceWith$ DBSave | Description$ The first time a creature you control would be destroyed each turn, it gains indestructible until end of turn instead.",
      "SVar:DBSave:DB$ Pump | Defined$ ReplacedCard | KW$ Indestructible | SubAbility$ DBSpend", ...ONCE_A_TURN] },
  { id: "trident_of_the_deep", name: "Trident of the Deep", rarity: "L", tier: "boss", needs: "#u", glyph: "Ψ", text: "Whenever you cast a blue spell, tap up to one target creature your opponent controls. Whenever you cast your second blue spell each turn, draw a card.",
    script: [...whenever(`${CAST} | ValidCard$ Card.Blue`, "DB$ Tap | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls | TargetMin$ 0 | TargetMax$ 1", "Whenever you cast a blue spell, tap up to one target creature an opponent controls."),
      ...trigger("TrigTide", `${CAST} | ValidCard$ Card.Blue | ActivatorThisTurnCast$ EQ2`, DRAW, "Whenever you cast your second blue spell each turn, draw a card.")] },
  { id: "helm_of_the_unconquered", name: "Helm of the Unconquered", rarity: "L", tier: "boss", glyph: "⛑", text: "At the beginning of combat on your turn, target creature you control gets +2/+2 and trample until end of turn.",
    script: whenever(COMBAT, "DB$ Pump | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | NumAtt$ +2 | NumDef$ +2 | KW$ Trample", "At the beginning of combat on your turn, target creature you control gets +2/+2 and gains trample until end of turn.") },
  { id: "nyxian_constellation", name: "Nyxian Constellation", rarity: "L", tier: "boss", needs: "enchantment", glyph: "✦", text: "Enchantment spells you cast cost {1} less. Whenever you cast an enchantment spell, create a 1/1 colorless Spirit enchantment creature.",
    script: [...cheaper("Enchantment", 1, "Enchantment spells you cast cost {1} less."), ...whenever(`${CAST} | ValidCard$ Enchantment`, token("rw_c_1_1_e_spirit"), "Whenever you cast an enchantment spell, create a 1/1 colorless Spirit enchantment creature token.")] },
  { id: "lyre_of_the_golden_age", name: "Lyre of the Golden Age", rarity: "L", tier: "boss", needs: "instant|flash\\b", glyph: "♬", text: "The first time you cast a spell during each opponent's turn, draw a card.",
    script: whenever(`${CAST} | OpponentTurn$ True | ${FIRST}`, DRAW, "The first time you cast a spell during each opponent's turn, draw a card.") },
  { id: "labyrinth_of_the_minotaur_king", name: "Labyrinth of the Minotaur King", rarity: "L", tier: "boss", glyph: "▦", text: "At the beginning of combat on your turn, tap target creature your opponent controls. If you control a creature with power 4 or more, it doesn't untap during their next untap step.",
    script: whenever(COMBAT, "DB$ Tap | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls | SubAbility$ DBLost", "At the beginning of combat on your turn, tap target creature an opponent controls. If you control a creature with power 4 or more, that creature doesn't untap during its controller's next untap step.",
      [`SVar:DBLost:DB$ Pump | Defined$ Targeted | ${FROZEN} | ConditionPresent$ Creature.YouCtrl+powerGE4`]) },
  { id: "mantle_of_the_returned_hero", name: "Mantle of the Returned Hero", rarity: "L", tier: "boss", glyph: "♜", text: "The first time a creature you control dies each turn, you may return target creature card with lesser mana value from your graveyard to your hand.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl | ${FIRST}`, "DB$ ChangeZone | Origin$ Graveyard | Destination$ Hand | ValidTgts$ Creature.YouOwn+cmcLTX | TgtPrompt$ Select target creature card with lesser mana value | TargetMin$ 0 | TargetMax$ 1", "The first time a creature you control dies each turn, return up to one target creature card with lesser mana value from your graveyard to your hand.",
      ["SVar:X:TriggeredCardLKICopy$CardManaCost"]) },
  { id: "the_twelvefold_offering", name: "The Twelvefold Offering", rarity: "L", tier: "boss", glyph: "⁂", text: "The first spell you cast each turn costs {2} less.",
    script: cheaper("Card", 2, "The first spell you cast each turn costs {2} less.", "OnlyFirstSpell$ True") },
  { id: "kruphixs_endless_horizon", name: "Kruphix's Endless Horizon", rarity: "L", tier: "boss", glyph: "∞", text: "You have no maximum hand size. At the beginning of your end step, if you have five or more cards in hand, draw a card.",
    script: ["S:Mode$ Continuous | Affected$ You | SetMaxHandSize$ Unlimited | EffectZone$ Command | Description$ You have no maximum hand size.",
      ...whenever(`${END_STEP} | CheckSVar$ Held | SVarCompare$ GE5`, DRAW, "At the beginning of your end step, if you have five or more cards in hand, draw a card.", ["SVar:Held:Count$InYourHand"])] },
];
