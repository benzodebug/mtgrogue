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
export const cheaper = (what: string, by: number, says: string) => [`S:Mode$ ReduceCost | ValidCard$ ${what} | Type$ Spell | Activator$ You | Amount$ ${by} | EffectZone$ Command | Description$ ${says}`];
/** A boss's second phase: once, the first time it's at 10 life or less. Spent is set first, so two hits at once don't set it off twice. */
export const secondPhase = (effect: string, says: string, more: string[] = []) => [
  `T:Mode$ LifeLost | ValidPlayer$ You | TriggerZones$ Command | LifeTotal$ You | LifeAmount$ LE10 | CheckSVar$ Spent | SVarCompare$ EQ0 | Execute$ TrigPhase | TriggerDescription$ ${says}`,
  "SVar:TrigPhase:DB$ StoreSVar | SVar$ Spent | Type$ Number | Expression$ 1 | SubAbility$ DBPhase",
  `SVar:DBPhase:${effect}`, ...more, "SVar:Spent:Number$0"];
export const DIES = "Mode$ ChangesZone | Origin$ Battlefield | Destination$ Graveyard";
export const ENTERS = "Mode$ ChangesZone | Origin$ Any | Destination$ Battlefield";
export const token = (script: string, n = 1, owner = "You") => `DB$ Token | TokenAmount$ ${n} | TokenScript$ ${script} | TokenOwner$ ${owner}`;
