// Small helpers the planes' events share: which cards to offer, why a choice is blocked, fair coins.
import type { EventCtx } from "./types.ts";
import { cardInfo, majorType } from "../cards.ts";

const kind = (n: string) => majorType(cardInfo(n)?.type ?? "");
export const isCreature = (n: string) => kind(n) === "Creature";
export const isSpell = (n: string) => /Instant|Sorcery/.test(cardInfo(n)?.type ?? "");
export const isRare = (n: string) => ["R", "M"].includes(cardInfo(n)?.rarity ?? "");
export const textOf = (n: string) => (cardInfo(n)?.text ?? "").toLowerCase();
/** Cards in the colours the deck is built on (5+ cards of them). */
export const mine = (c: EventCtx, also: (n: string) => boolean = () => true) => (n: string) => {
  const cols = cardInfo(n)?.colors ?? [];
  return cols.length > 0 && cols.every((x) => c.deckColors[x] >= 5) && also(n);
};
export const evenOdds = (c: EventCtx) => c.rnd() < 0.5;
export const tooWeak = (n: number) => (c: EventCtx) => (c.life <= n ? "Too dangerous at your life." : null);
export const needGold = (n: number) => (c: EventCtx) => (c.gold < n ? `You need ${n} gold.` : null);
export const noCreature = (c: EventCtx) => ([...c.collection.keys()].some(isCreature) ? null : "You have no creature card.");
