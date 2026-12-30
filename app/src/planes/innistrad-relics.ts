// Innistrad's relics (the user's list of 2026-12-30, adjusted to Magic's rules, plus eight from before). Common and
// uncommon: events and the shop; rare: elites; legendary: the boss; cursed: two events and, cheaply, the shop.
// "Each turn" is ActivationLimit$ 1, "each duel" GameActivationLimit$ 1. How the scripts work: relics.ts.
import type { Relic } from "../relics.ts";
import { always, whenever, trigger, cheaper, drain, gain, token, DIES, ENTERS, UPKEEP, END_STEP, COMBAT, FIRST } from "./plane-kit.ts";

const DREW_TWO = "Mode$ Drawn | ValidCard$ Card.YouCtrl | Number$ 2";
const CAST = "Mode$ SpellCast | ValidActivatingPlayer$ You";
const STRONG = "IsPresent$ Creature.YouCtrl+powerGE4";

export const INNISTRAD_RELICS: Relic[] = [
  // ---- common ----
  { id: "cathars_medallion", name: "Cathar's Medallion", rarity: "C", glyph: "✙", text: "The first time you lose life each turn, you gain 1 life.",
    script: whenever(`Mode$ LifeLost | ValidPlayer$ You | ${FIRST}`, gain(1), "The first time you lose life each turn, you gain 1 life.") },
  { id: "vial_of_vampire_blood", name: "Vial of Vampire Blood", rarity: "C", needs: "gain|lifelink", glyph: "⚗", text: "The first time you gain life each turn, you gain 1 more.",
    script: whenever(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, gain(1), "The first time you gain life each turn, you gain 1 life.") },
  { id: "silvered_crucifix", name: "Silvered Crucifix", rarity: "C", glyph: "✝", text: "Creatures you control get +0/+1 during your opponent's turn.",
    script: always("Creature.YouCtrl", "AddToughness$ 1 | Condition$ NotPlayerTurn", "Creatures you control get +0/+1 during your opponent's turn.") },
  { id: "werewolf_fang", name: "Werewolf Fang", rarity: "C", glyph: "▼", text: "The first creature that enters under your control each duel gets two +1/+1 counters.",
    script: whenever(`${ENTERS} | ValidCard$ Creature.YouCtrl | GameActivationLimit$ 1`, "DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 2", "The first creature that enters under your control each duel gets two +1/+1 counters.") },
  { id: "broken_pocket_watch", name: "Broken Pocket Watch", rarity: "C", glyph: "◷", text: "Whenever you draw your second card each turn, you gain 1 life.",
    script: whenever(DREW_TWO, gain(1), "Whenever you draw your second card each turn, you gain 1 life.") },
  { id: "witchs_herb_pouch", name: "Witch's Herb Pouch", rarity: "C", needs: "#[gb]", glyph: "❧", text: "The first time you cast a green or black spell each turn, you gain 1 life.",
    script: whenever(`${CAST} | ValidCard$ Card.Green,Card.Black | ${FIRST}`, gain(1), "The first time you cast a green or black spell each turn, you gain 1 life.") },
  { id: "hunters_whistle", name: "Hunter's Whistle", rarity: "C", needs: "creature token", glyph: "♪", text: "The first creature token that enters under your control each turn gets a +1/+1 counter.",
    script: whenever(`${ENTERS} | ValidCard$ Creature.token+YouCtrl | ${FIRST}`, "DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 1", "The first creature token that enters under your control each turn gets a +1/+1 counter.") },
  { id: "bell_of_the_last_prayer", name: "Bell of the Last Prayer", rarity: "C", glyph: "♗", text: "The first time a creature you control dies each turn, you gain 1 life.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl | ${FIRST}`, gain(1), "The first time a creature you control dies each turn, you gain 1 life.") },
  // ---- uncommon ----
  { id: "voldaren_signet", name: "Voldaren Signet", rarity: "U", glyph: "❖", text: "Whenever you cast your second spell each turn, this deals 1 damage to your opponent.",
    script: whenever(`${CAST} | ActivatorThisTurnCast$ EQ2`, "DB$ DealDamage | Defined$ Opponent | NumDmg$ 1", "Whenever you cast your second spell each turn, this deals 1 damage to your opponent.") },
  { id: "mirror_of_the_lost", name: "Mirror of the Lost", rarity: "U", glyph: "◯", text: "The first time a creature you control dies each turn, scry 1.",
    script: whenever(`${DIES} | ValidCard$ Creature.YouCtrl | ${FIRST}`, "DB$ Scry | ScryNum$ 1 | Defined$ You", "The first time a creature you control dies each turn, scry 1.") },
  { id: "ravens_quill", name: "Raven's Quill", rarity: "U", needs: "instant|sorcery", glyph: "✒", text: "The first instant or sorcery spell you cast each turn costs {1} less (never less than one mana).",
    script: cheaper("Instant,Sorcery", 1, "The first instant or sorcery spell you cast each turn costs {1} less.", "OnlyFirstSpell$ True | MinMana$ 1") },
  { id: "hunters_bear_trap", name: "Hunter's Bear Trap", rarity: "U", glyph: "⋈", text: "The first creature that attacks you each turn gets -1/-1 until end of turn.",
    script: whenever(`Mode$ Attacks | ValidCard$ Creature.OppCtrl | Attacked$ You | ${FIRST}`, "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ -1 | NumDef$ -1", "The first creature that attacks you each turn gets -1/-1 until end of turn.") },
  { id: "chalice_of_crimson_joy", name: "Chalice of Crimson Joy", rarity: "U", glyph: "♆", text: "The first time each turn creatures you control deal combat damage to your opponent, you gain that much life, up to 3.",
    script: whenever(`Mode$ DamageDoneOnce | CombatDamage$ True | ValidSource$ Creature.YouCtrl | ValidTarget$ Opponent | ${FIRST}`, gain("X"), "The first time each turn creatures you control deal combat damage to your opponent, you gain that much life, up to 3.", ["SVar:X:TriggerCount$DamageAmount/LimitMax.3"]) },
  { id: "idol_of_the_pack", name: "Idol of the Pack", rarity: "U", glyph: "♞", text: "As long as you control three or more creatures, creatures you control get +1/+0.",
    script: always("Creature.YouCtrl", "AddPower$ 1 | IsPresent$ Creature.YouCtrl | PresentCompare$ GE3", "As long as you control three or more creatures, creatures you control get +1/+0.") },
  { id: "hourglass_of_dread", name: "Hourglass of Dread", rarity: "U", glyph: "⧗", text: "At the end of your opponent's turn, if they cast no spell that turn, they lose 1 life.",
    script: whenever("Mode$ Phase | Phase$ End of Turn | ValidPlayer$ Opponent | CheckSVar$ X | SVarCompare$ EQ0", drain(1), "At the end of your opponent's turn, if they cast no spell that turn, they lose 1 life.", ["SVar:X:Count$ThisTurnCast_Card.OppCtrl"]) },
  { id: "grimoire_of_the_unquiet", name: "Grimoire of the Unquiet", rarity: "U", needs: "flashback|cast (it|this card|[\\w' ]+) from your graveyard", glyph: "✠", text: "The first time you cast a spell from your graveyard each turn, draw a card.",
    script: whenever(`${CAST} | ValidCard$ Card.wasCastFromYourGraveyard | ${FIRST}`, "DB$ Draw | Defined$ You | NumCards$ 1", "The first time you cast a spell from your graveyard each turn, draw a card.") },
  { id: "avacyns_feather", name: "Avacyn's Feather", rarity: "U", needs: "#w", glyph: "❃", text: "Whenever you cast your second white spell each turn, create a 1/1 white Spirit with flying.",
    script: whenever(`${CAST} | ValidCard$ Card.White | ActivatorThisTurnCast$ EQ2`, token("w_1_1_spirit_flying"), "Whenever you cast your second white spell each turn, create a 1/1 white Spirit creature token with flying.") },
  // ---- from before ----
  {
    id: "cursed_reliquary", name: "Cursed Reliquary", rarity: "U", needs: "sacrifice (a|an|another|two|x) ", glyph: "⚰",
    text: "Whenever you sacrifice a creature, each opponent loses 1 life and you gain 1 life.",
    script: [
      "T:Mode$ Sacrificed | ValidCard$ Creature.YouCtrl | ValidPlayer$ You | TriggerZones$ Command | Execute$ TrigDrain | TriggerDescription$ Whenever you sacrifice a creature, each opponent loses 1 life and you gain 1 life.",
      "SVar:TrigDrain:DB$ LoseLife | Defined$ Opponent | LifeAmount$ 1 | SubAbility$ DBGain",
      "SVar:DBGain:DB$ GainLife | Defined$ You | LifeAmount$ 1",
    ],
  },
  {
    id: "moonsilver_charm", name: "Moonsilver Charm", rarity: "U", needs: "werewolf|wolf", glyph: "◐",
    text: "Werewolves and Wolves you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Werewolf+YouCtrl,Creature.Wolf+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Werewolves and Wolves you control get +1/+1."],
  },
  {
    id: "gravedust_pouch", name: "Gravedust Pouch", rarity: "U", needs: "zombie", glyph: "☗",
    text: "Zombies you control get +1/+0.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Zombie+YouCtrl | AddPower$ 1 | EffectZone$ Command | Description$ Zombies you control get +1/+0."],
  },
];

/** Every elite victory gives one (never from events or shops). */
export const INNISTRAD_ELITE_RELICS: Relic[] = [
  {
    id: "bloodstained_sigil", name: "Bloodstained Sigil", rarity: "R", tier: "elite", needs: "vampire", glyph: "⚱",
    text: "Vampires you control get +1/+0 and have lifelink.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Vampire+YouCtrl | AddPower$ 1 | AddKeyword$ Lifelink | EffectZone$ Command | Description$ Vampires you control get +1/+0 and have lifelink."],
  },
  {
    id: "necromantic_grimoire", name: "Necromantic Grimoire", rarity: "R", tier: "elite", glyph: "✠",
    text: "At the beginning of your end step, if a creature died this turn, draw a card.",
    script: [
      "T:Mode$ Phase | Phase$ End of Turn | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ GE1 | Execute$ TrigDraw | TriggerDescription$ At the beginning of your end step, if a creature died this turn, draw a card.",
      "SVar:TrigDraw:DB$ Draw | Defined$ You | NumCards$ 1",
      "SVar:X:Count$Morbid.1.0",
    ],
  },
  {
    id: "howlmoon_totem", name: "Howlmoon Totem", rarity: "R", tier: "elite", needs: "transform", glyph: "☽",
    text: "Whenever a creature you control transforms, put a +1/+1 counter on it and you gain 2 life.",
    script: [
      "T:Mode$ Transformed | ValidCard$ Creature.YouCtrl | TriggerZones$ Command | Execute$ TrigGrow | TriggerDescription$ Whenever a creature you control transforms, put a +1/+1 counter on it and you gain 2 life.",
      "SVar:TrigGrow:DB$ PutCounter | Defined$ TriggeredCard | CounterType$ P1P1 | CounterNum$ 1 | SubAbility$ DBGain",
      "SVar:DBGain:DB$ GainLife | Defined$ You | LifeAmount$ 2",
    ],
  },
  {
    id: "cathars_oath", name: "Cathar's Oath", rarity: "R", tier: "elite", needs: "human", glyph: "✙",
    text: "Humans you control get +1/+1.",
    script: ["S:Mode$ Continuous | Affected$ Creature.Human+YouCtrl | AddPower$ 1 | AddToughness$ 1 | EffectZone$ Command | Description$ Humans you control get +1/+1."],
  },
  { id: "crown_of_the_blood_queen", name: "Crown of the Blood Queen", rarity: "R", tier: "elite", needs: "gain|lifelink", glyph: "♛", text: "The first time you gain life each turn, your opponent loses that much life.",
    script: whenever(`Mode$ LifeGained | ValidPlayer$ You | ${FIRST}`, drain("X"), "The first time you gain life each turn, your opponent loses that much life.", ["SVar:X:TriggerCount$LifeAmount"]) },
  { id: "nail_of_the_eternal_grave", name: "Nail of the Eternal Grave", rarity: "R", tier: "elite", glyph: "†", text: "The first time a nontoken creature dies each turn, create a 2/2 black Zombie.",
    script: whenever(`${DIES} | ValidCard$ Creature.nonToken | ${FIRST}`, token("b_2_2_zombie"), "The first time a nontoken creature dies each turn, create a 2/2 black Zombie creature token.") },
  { id: "halo_of_the_blessed", name: "Halo of the Blessed", rarity: "R", tier: "elite", glyph: "◌", text: "At the beginning of your upkeep, if you have 10 or less life, you gain 3 life.",
    script: whenever(`${UPKEEP} | CheckSVar$ X | SVarCompare$ LE10`, gain(3), "At the beginning of your upkeep, if you have 10 or less life, you gain 3 life.", ["SVar:X:Count$YourLifeTotal"]) },
  { id: "claw_of_the_alpha", name: "Claw of the Alpha", rarity: "R", tier: "elite", glyph: "⋔", text: "Whenever a creature you control attacks alone, it gets +3/+0 until end of turn.",
    script: whenever("Mode$ Attacks | ValidCard$ Creature.YouCtrl | Alone$ True", "DB$ Pump | Defined$ TriggeredAttackerLKICopy | NumAtt$ +3", "Whenever a creature you control attacks alone, it gets +3/+0 until end of turn.") },
  { id: "orb_of_forbidden_knowledge", name: "Orb of Forbidden Knowledge", rarity: "R", tier: "elite", glyph: "◉", text: "Whenever you draw your second card each turn, draw another card, then discard a card.",
    script: whenever(DREW_TWO, "DB$ Draw | Defined$ You | NumCards$ 1 | SubAbility$ DBDiscard", "Whenever you draw your second card each turn, draw another card, then discard a card.", ["SVar:DBDiscard:DB$ Discard | Defined$ You | NumCards$ 1 | Mode$ TgtChoose"]) },
  { id: "executioners_axe", name: "Executioner's Axe", rarity: "R", tier: "elite", glyph: "⚔", text: "The first time a creature your opponent controls dies each turn, this deals 2 damage to them.",
    script: whenever(`${DIES} | ValidCard$ Creature.OppCtrl | ${FIRST}`, "DB$ DealDamage | Defined$ Opponent | NumDmg$ 2", "The first time a creature your opponent controls dies each turn, this deals 2 damage to them.") },
  { id: "heart_of_the_ancient_forest", name: "Heart of the Ancient Forest", rarity: "R", tier: "elite", needs: "#power4", glyph: "♣", text: "The first time a creature with power 4 or more enters under your control each turn, create a 1/1 green Wolf.",
    script: whenever(`${ENTERS} | ValidCard$ Creature.YouCtrl+powerGE4 | ${FIRST}`, token("rw_g_1_1_wolf"), "The first time a creature with power 4 or more enters under your control each turn, create a 1/1 green Wolf creature token.") },
  { id: "dagger_of_bloodletting", name: "Dagger of Bloodletting", rarity: "R", tier: "elite", needs: "sacrifice (a|an|another|two|x) ", glyph: "🗡", text: "Whenever you sacrifice a creature, draw a card. This works twice each turn.",
    script: whenever("Mode$ Sacrificed | ValidCard$ Creature.YouCtrl | ValidPlayer$ You | ActivationLimit$ 2", "DB$ Draw | Defined$ You | NumCards$ 1", "Whenever you sacrifice a creature, draw a card. This works twice each turn.") },
];

/** Each helps and hurts: from events and, cheaply, the shop. */
export const INNISTRAD_CURSED_RELICS: Relic[] = [
  { id: "still_beating_heart", name: "The Still-Beating Heart", rarity: "X", glyph: "♥", text: "Creatures you control get +2/+0. If one would die, it is exiled instead.",
    script: [...always("Creature.YouCtrl", "AddPower$ 2", "Creatures you control get +2/+0."),
      "R:Event$ Moved | ActiveZones$ Command | Origin$ Battlefield | Destination$ Graveyard | ValidLKI$ Creature.YouCtrl | ReplaceWith$ Exile | Description$ If a creature you control would die, exile it instead.",
      "SVar:Exile:DB$ ChangeZone | Hidden$ True | Origin$ All | Destination$ Exile | Defined$ ReplacedCard"] },
  { id: "doll_of_forgotten_children", name: "The Doll of Forgotten Children", rarity: "X", glyph: "☻", text: "Whenever a nontoken creature you control dies, create a 1/1 black Spirit. At the beginning of your end step, sacrifice a creature.",
    script: [...whenever(`${DIES} | ValidCard$ Creature.nonToken+YouCtrl`, token("rw_b_1_1_spirit"), "Whenever a nontoken creature you control dies, create a 1/1 black Spirit creature token."),
      ...trigger("TrigSac", END_STEP, "DB$ Sacrifice | Defined$ You | SacValid$ Creature", "At the beginning of your end step, sacrifice a creature.")] },
  { id: "the_mirror_that_lies", name: "The Mirror That Lies", rarity: "X", glyph: "◫", text: "At the beginning of your draw step, draw an extra card. At the beginning of your end step, discard a card at random.",
    script: [...whenever("Mode$ Phase | Phase$ Draw | ValidPlayer$ You", "DB$ Draw | Defined$ You | NumCards$ 1", "At the beginning of your draw step, draw an additional card."),
      ...trigger("TrigLie", END_STEP, "DB$ Discard | Defined$ You | NumCards$ 1 | Mode$ Random", "At the beginning of your end step, discard a card at random.")] },
  { id: "shackles_of_the_damned", name: "Shackles of the Damned", rarity: "X", glyph: "⛓", text: "Creatures you control get +2/+2 and enter tapped.",
    script: [...always("Creature.YouCtrl", "AddPower$ 2 | AddToughness$ 2", "Creatures you control get +2/+2."),
      "R:Event$ Moved | ActiveZones$ Command | ValidCard$ Creature.YouCtrl | Destination$ Battlefield | ReplaceWith$ ETBTapped | ReplacementResult$ Updated | Description$ Creatures you control enter tapped.",
      "SVar:ETBTapped:DB$ Tap | ETB$ True | Defined$ ReplacedCard"] },
  { id: "the_widows_coin", name: "The Widow's Coin", rarity: "X", glyph: "◉", pays: 20, text: "The first time you cast a spell each turn, you earn 2 gold (up to 20 each duel, paid if you win) and lose 1 life.",
    script: whenever(`${CAST} | ${FIRST} | CheckSVar$ Purse | SVarCompare$ LT20`, "DB$ PutCounter | Defined$ Self | CounterType$ GOLD | CounterNum$ 2 | SubAbility$ DBToll", "The first time you cast a spell each turn, you earn 2 gold and lose 1 life.", ["SVar:DBToll:DB$ LoseLife | Defined$ You | LifeAmount$ 1", "SVar:Purse:Count$CardCounters.GOLD"]) },
  { id: "the_unholy_wedding_ring", name: "The Unholy Wedding Ring", rarity: "X", glyph: "○", text: "The first creature spell you cast each turn costs {2} less, and that creature enters tapped.",
    script: [...cheaper("Creature", 2, "The first creature spell you cast each turn costs {2} less.", "OnlyFirstSpell$ True"),
      "R:Event$ Moved | ActiveZones$ Command | ValidCard$ Creature.YouCtrl+wasCast | Destination$ Battlefield | CheckSVar$ X | SVarCompare$ EQ1 | ReplaceWith$ ETBTapped | ReplacementResult$ Updated | Description$ The first creature you cast each turn enters tapped.",
      "SVar:ETBTapped:DB$ Tap | ETB$ True | Defined$ ReplacedCard", "SVar:X:Count$ThisTurnCast_Creature.YouCtrl"] },
];

/** Every boss victory gives one; they shape the rest of the run. */
export const GRISELBRAND_RELICS: Relic[] = [
  {
    id: "helvault_shard", name: "Shard of the Helvault", rarity: "L", tier: "boss", glyph: "◈", maxLife: 5, startLife: 2,
    text: "Your maximum life for the rest of the run is 5 higher, and you start each duel with 2 more life.",
  },
  { id: "avacyns_sword", name: "Avacyn's Sword", rarity: "L", tier: "boss", glyph: "⚔", text: "Attacking creatures you control with power 3 or more are indestructible.",
    script: always("Creature.attacking+powerGE3+YouCtrl", "AddKeyword$ Indestructible", "Attacking creatures you control with power 3 or more have indestructible.") },
  { id: "olivias_blood_chalice", name: "Olivia's Blood Chalice", rarity: "L", tier: "boss", glyph: "♆", text: "The first time your opponent loses life each turn, you gain that much life.",
    script: whenever(`Mode$ LifeLost | ValidPlayer$ Opponent | ${FIRST}`, gain("X"), "The first time your opponent loses life each turn, you gain that much life.", ["SVar:X:TriggerCount$LifeAmount"]) },
  { id: "grimoire_of_griselbrand", name: "Grimoire of Griselbrand", rarity: "L", tier: "boss", glyph: "⛧", text: "At the beginning of your upkeep, you may pay 3 life. If you do, draw two cards.",
    script: whenever(`${UPKEEP} | OptionalDecider$ You`, "AB$ Draw | Cost$ PayLife<3> | Defined$ You | NumCards$ 2", "At the beginning of your upkeep, you may pay 3 life. If you do, draw two cards.") },
  { id: "the_moon_of_innistrad", name: "The Moon of Innistrad", rarity: "L", tier: "boss", glyph: "☾", text: "At the beginning of your upkeep, choose one: draw a card, gain 3 life, or deal 2 damage to your opponent.",
    script: whenever(UPKEEP, "DB$ Charm | Choices$ MoonDraw,MoonLife,MoonBurn | CharmNum$ 1", "At the beginning of your upkeep, choose one: draw a card, gain 3 life, or this deals 2 damage to your opponent.", [
      "SVar:MoonDraw:DB$ Draw | Defined$ You | NumCards$ 1 | SpellDescription$ Draw a card.",
      "SVar:MoonLife:DB$ GainLife | Defined$ You | LifeAmount$ 3 | SpellDescription$ You gain 3 life.",
      "SVar:MoonBurn:DB$ DealDamage | Defined$ Opponent | NumDmg$ 2 | SpellDescription$ This deals 2 damage to your opponent."]) },
  { id: "crown_of_the_first_hunt", name: "Crown of the First Hunt", rarity: "L", tier: "boss", needs: "#power4", glyph: "♚", text: "At the beginning of combat on your turn, if you control a creature with power 4 or more, create a 2/2 green Wolf.",
    script: whenever(`${COMBAT} | ${STRONG}`, token("g_2_2_wolf"), "At the beginning of combat on your turn, if you control a creature with power 4 or more, create a 2/2 green Wolf creature token.") },
  { id: "the_last_reliquary", name: "The Last Reliquary", rarity: "L", tier: "boss", glyph: "⚱", breaks: true, text: "The first time losing life would kill you, your life total becomes 5 instead. Then the reliquary breaks and is gone for the rest of the run.",
    script: ["R:Event$ LifeReduced | ActiveZones$ Command | ValidPlayer$ You | Result$ LT1 | CheckSVar$ Spent | SVarCompare$ EQ0 | ReplaceWith$ Shelter | Description$ The first time losing life would kill you, your life total becomes 5 instead.",
      "SVar:Shelter:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBSpare",
      "SVar:DBSpare:DB$ ReplaceEffect | VarName$ Amount | VarValue$ 0 | SubAbility$ DBFive",
      "SVar:DBFive:DB$ SetLife | Defined$ You | LifeAmount$ 5 | SubAbility$ DBBreak",
      "SVar:DBBreak:DB$ PutCounter | Defined$ Self | CounterType$ CHARGE | CounterNum$ 1",
      "SVar:Spent:Number$0"] },
  { id: "hourglass_of_eternal_night", name: "Hourglass of Eternal Night", rarity: "L", tier: "boss", glyph: "⧗", text: "Once each duel, when you cast your third spell in a turn, take an extra turn after this one.",
    script: whenever(`${CAST} | ActivatorThisTurnCast$ EQ3 | GameActivationLimit$ 1`, "DB$ AddTurn | Defined$ You | NumTurns$ 1", "Once each duel, when you cast your third spell in a turn, take an extra turn after this one.") },
  { id: "staff_of_the_ancient_druid", name: "Staff of the Ancient Druid", rarity: "L", tier: "boss", glyph: "⚚", text: "The first time a land enters under your control each turn, create a 1/1 green Saproling.",
    script: whenever(`${ENTERS} | ValidCard$ Land.YouCtrl | ${FIRST}`, token("g_1_1_saproling"), "The first time a land enters under your control each turn, create a 1/1 green Saproling creature token.") },
  { id: "the_eternal_coffin", name: "The Eternal Coffin", rarity: "L", tier: "boss", glyph: "⚰", text: "At the beginning of your upkeep, return a creature card at random from your graveyard to your hand. If one came back, skip your draw step this turn.",
    script: whenever(`${UPKEEP} | IsPresent$ Creature.YouOwn | PresentZone$ Graveyard`, "DB$ ChangeZone | Origin$ Graveyard | Destination$ Hand | ChangeType$ Creature.YouOwn | ChangeNum$ 1 | Hidden$ True | Mandatory$ True | AtRandom$ True | SubAbility$ DBSkip", "At the beginning of your upkeep, if there is a creature card in your graveyard, return one at random to your hand and skip your draw step this turn.", ["SVar:DBSkip:DB$ SkipPhase | Defined$ You | Step$ Draw | Duration$ EndOfTurn"]) },
];

/** Not found any more (too close to the Nail of the Eternal Grave and the Grimoire of Griselbrand), kept for runs that own them. */
export const INNISTRAD_RETIRED_RELICS: Relic[] = [
  {
    id: "demonlord_ledger", name: "Ledger of the Demonlord", rarity: "L", tier: "boss", glyph: "⛧",
    text: "At the beginning of your upkeep, if you have 10 or more life, you may pay 2 life. If you do, draw a card.",
    script: [
      "T:Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You | TriggerZones$ Command | CheckSVar$ X | SVarCompare$ GE10 | OptionalDecider$ You | Execute$ TrigDraw | TriggerDescription$ At the beginning of your upkeep, if you have 10 or more life, you may pay 2 life. If you do, draw a card.",
      "SVar:TrigDraw:AB$ Draw | Cost$ PayLife<2> | Defined$ You | NumCards$ 1",
      "SVar:X:Count$YourLifeTotal",
    ],
  },
  {
    id: "gravecallers_bell", name: "Gravecaller's Bell", rarity: "L", tier: "boss", glyph: "🔔",
    text: "Whenever a nontoken creature you control dies, create a tapped 2/2 black Zombie creature token.",
    script: [
      "T:Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard | ValidCard$ Creature.nonToken+YouCtrl | TriggerZones$ Command | Execute$ TrigRise | TriggerDescription$ Whenever a nontoken creature you control dies, create a tapped 2/2 black Zombie creature token.",
      "SVar:TrigRise:DB$ Token | TokenAmount$ 1 | TokenScript$ b_2_2_zombie | TokenOwner$ You | TokenTapped$ True",
    ],
  },
];
