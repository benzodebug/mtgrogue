// What the plane files share: deck lists, the usual rewards, and the relic scripts that come up again and again.
import type { RewardConfig, PlaneRewards, PackConfig, StepKind, Ease, Tier } from "./types.ts";
import type { Decklist } from "../decks.ts";
import { setOf } from "../cards.ts";

export const deck = (name: string, cards: [string, number][]): Decklist => ({ name, cards: cards.map(([n, count]) => ({ name: n, count, setCode: setOf(n) })) });

export const COMMON: RewardConfig = { gold: [20, 28], pack: "normal", curated: "normal" };
export const ELITE: RewardConfig = { gold: [45, 58], pack: "elite", curated: "elite", relic: "elite" };
export const BOSS: RewardConfig = { gold: [90, 110] };
export const STEPS: StepKind[] = ["fight", "event", "choice", "event", "shop", "boss", "bossReward", "next"];

/** How much easier the enemies of an act are than their full decks (Plane.ease): the normal fights, which should be won about 90% of
 *  the time. Elites and bosses play their full decks and should be won about half the time (user, 2026-12-29). */
export const ACT_EASE: Record<1 | 2 | 3, Record<"first" | Tier, Ease>> = {
  1: { first: { lifeDelta: -6, cutCards: 5 }, common: { lifeDelta: -4, cutCards: 4 }, elite: { lifeDelta: -4, cutCards: 0 }, boss: { lifeDelta: 0, cutCards: 0 } },
  2: { first: { lifeDelta: -3, cutCards: 3 }, common: { lifeDelta: -2, cutCards: 2 }, elite: { lifeDelta: -2, cutCards: 0 }, boss: { lifeDelta: -4, cutCards: 0 } },
  3: { first: { lifeDelta: -2, cutCards: 2 }, common: { lifeDelta: -1, cutCards: 1 }, elite: { lifeDelta: -1, cutCards: 0 }, boss: { lifeDelta: -2, cutCards: 0 } },
};

type Art = { name: string; set: string };
export const packs = (normal: string, art: Art, elite: string, eliteArt: Art): { normal: PackConfig; elite: PackConfig } => ({
  normal: { name: normal, art, blurb: "5 cards · commons and uncommons", slots: [{ count: 3, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }] },
  elite: { name: elite, art: eliteArt, blurb: "7 cards · one rare or mythic slot", slots: [{ count: 4, rarity: { C: 1 } }, { count: 2, rarity: { U: 1 } }, { count: 1, rarity: { R: 0.65, M: 0.2, U: 0.15 } }] },
});
export const CURATED: PlaneRewards["curated"] = {
  normal: { title: "Choose a card", count: 3, power: [5, 7], rarities: ["C", "U", "R"], highlightWeight: 5 },
  elite: { title: "Choose a prize", count: 3, power: [6, 9], rarities: ["U", "R", "M"], highlightWeight: 5 },
  rare: { title: "Choose a rare", count: 3, power: [6, 8], rarities: ["R", "M"], highlightWeight: 4 },
};

// ---- Forge scripts (relics.ts says how they work) ----
/** A static ability of the command zone: "Creature.YouCtrl", "AddPower$ 1", text. */
export const always = (who: string, what: string, says: string) => [`S:Mode$ Continuous | Affected$ ${who} | ${what} | EffectZone$ Command | Description$ ${says}`];
/** A triggered ability: when (Forge's trigger parameters), what it does (an effect string), text; more SVars after it. */
export const whenever = (when: string, effect: string, says: string, more: string[] = []) => [
  `T:${when} | TriggerZones$ Command | Execute$ TrigIt | TriggerDescription$ ${says}`, `SVar:TrigIt:${effect}`, ...more];
/** A second triggered ability on the same relic, under its own name. */
export const trigger = (id: string, when: string, effect: string, says: string) => [`T:${when} | TriggerZones$ Command | Execute$ ${id} | TriggerDescription$ ${says}`, `SVar:${id}:${effect}`];
export const cheaper = (what: string, by: number, says: string, only = "") => [`S:Mode$ ReduceCost | ValidCard$ ${what} | Type$ Spell | Activator$ You | Amount$ ${by}${only ? ` | ${only}` : ""} | EffectZone$ Command | Description$ ${says}`];
/** A boss's second phase: once, the first time it's at 10 life or less. Spent is set first, so two hits at once don't set it off twice. */
export const secondPhase = (effect: string, says: string, more: string[] = []) => [
  `T:Mode$ LifeLost | ValidPlayer$ You | TriggerZones$ Command | LifeTotal$ You | LifeAmount$ LE10 | CheckSVar$ Spent | SVarCompare$ EQ0 | Execute$ TrigPhase | TriggerDescription$ ${says}`,
  "SVar:TrigPhase:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBPhase",
  `SVar:DBPhase:${effect}`, ...more, "SVar:Spent:Number$0"];
export const DIES = "Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard";
export const ENTERS = "Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield";
export const UPKEEP = "Mode$ Phase | Phase$ Upkeep | ValidPlayer$ You";
export const COMBAT = "Mode$ Phase | Phase$ BeginCombat | ValidPlayer$ You";
export const END_STEP = "Mode$ Phase | Phase$ End of Turn | ValidPlayer$ You";
/** Only the first time each turn. */
export const FIRST = "ActivationLimit$ 1";
export const gain = (n: number | string) => `DB$ GainLife | Defined$ You | LifeAmount$ ${n}`;
export const drain = (n: number | string) => `DB$ LoseLife | Defined$ Opponent | LifeAmount$ ${n}`;
export const burn = (n: number) => `DB$ DealDamage | Defined$ Opponent | NumDmg$ ${n}`;
export const scry = (n: number) => `DB$ Scry | ScryNum$ ${n} | Defined$ You`;
export const DRAW = "DB$ Draw | Defined$ You | NumCards$ 1";
/** Draw a card, then discard a card: the effect, and the SVar it needs. */
export const LOOT = `${DRAW} | SubAbility$ DBDiscard`;
export const DBDISCARD = "SVar:DBDiscard:DB$ Discard | Defined$ You | NumCards$ 1 | Mode$ TgtChoose";
export const CAST = "Mode$ SpellCast | ValidActivatingPlayer$ You";
export const LAND = `${ENTERS} | ValidCard$ Land.YouCtrl`;
export const DREW_TWO = "Mode$ Drawn | ValidCard$ Card.YouCtrl | Number$ 2";
export const ALONE = "Mode$ Attacks | ValidCard$ Creature.YouCtrl | Alone$ True";
/** The creature whose attack set it off. */
export const ATTACKER = "Defined$ TriggeredAttackerLKICopy";
/** Creatures of yours deal combat damage to the opponent (all at once: one trigger). */
export const HIT = "Mode$ DamageDoneOnce | CombatDamage$ True | ValidSource$ Creature.YouCtrl | ValidTarget$ Opponent";
export const dearer = (what: string, by: number, says: string, only = "") => [`S:Mode$ RaiseCost | ValidCard$ ${what} | Type$ Spell | Activator$ You | Amount$ ${by}${only ? ` | ${only}` : ""} | EffectZone$ Command | Description$ ${says}`];
/** Gold earned in a duel: GOLD counters on the relic itself, up to `cap` (Relic.pays; run.ts pays them out after a win). */
export const earn = (when: string, n: number, cap: number, says: string) => [
  `T:${when} | CheckSVar$ Purse | SVarCompare$ LT${cap} | TriggerZones$ Command | Execute$ TrigEarn | TriggerDescription$ ${says}`,
  `SVar:TrigEarn:DB$ PutCounter | Defined$ Self | CounterType$ GOLD | CounterNum$ ${n}`, "SVar:Purse:Count$CardCounters.GOLD"];
/** "Choose one": each option has a name (for the script), an effect and its text. */
export const choose = (when: string, options: [string, string, string][], says: string, more: string[] = []) => whenever(when,
  `DB$ Charm | Choices$ ${options.map(([id]) => "Pick" + id).join(",")} | CharmNum$ 1`, says, [...options.map(([id, effect, text]) => `SVar:Pick${id}:${effect} | SpellDescription$ ${text}`), ...more]);
export const token = (script: string, n = 1, owner = "You") => `DB$ Token | TokenAmount$ ${n} | TokenScript$ ${script} | TokenOwner$ ${owner}`;
