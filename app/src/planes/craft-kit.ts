// A shorter way to write relics and events for the planes added since 2027-01-02. What the player reads and what the engine is told come from
// one place, so they can't drift apart. How the scripts work: relics.ts and plane-kit.ts.
import type { Relic } from "../relics.ts";
import type { EventCtx, EventChoice, GameEvent, EventCategory, RewardConfig } from "./types.ts";
import { setOf } from "../cards.ts";
import { always, whenever, trigger, cheaper } from "./plane-kit.ts";
import { evenOdds, mine, needGold, noCreature, tooWeak } from "./event-kit.ts";

// ---- relics ----
type Part = (i: number) => { says: string; lines: string[] };
const TIER = { C: {}, U: {}, R: { tier: "elite" }, L: { tier: "boss" }, X: {} } as const;
/** A relic from its parts; its text is the parts' texts, unless `more.text` says it better. */
export function relic(rarity: keyof typeof TIER, id: string, name: string, glyph: string, parts: Part[], more: Partial<Relic> = {}): Relic {
  const made = parts.map((p, i) => p(i));
  const script = made.flatMap((m) => m.lines);
  return { id, name, rarity, glyph, ...TIER[rarity], text: made.map((m) => m.says).join(" "), ...(script.length ? { script } : {}), ...more } as Relic;
}
/** A signature, a plane's rule or a curse: the same, with a text of its own. */
export const special = (kind: "signature" | "plane" | "curse", id: string, name: string, glyph: string, text: string, parts: Part[], more: Partial<Relic> = {}): Relic =>
  ({ ...relic("C", id, name, glyph, parts), rarity: kind === "curse" ? "C" : "S", ...(kind === "curse" ? { curse: true } : { kind }), text, ...more }) as Relic;
/** "Creature.YouCtrl" gets "AddPower$ 1". */
export const aura = (says: string, who: string, what: string): Part => () => ({ says, lines: always(who, what, says) });
/** When something happens: an effect. `more`: further SVars it needs. */
export const when = (says: string, event: string, effect: string, more: string[] = []): Part => (i) => ({ says, lines: [...(i ? trigger("TrigPart" + i, event, effect, says) : whenever(event, effect, says)), ...more] });
export const less = (says: string, what: string, by: number, only = ""): Part => () => ({ says, lines: cheaper(what, by, says, only) });
export const raw = (says: string, lines: string[]): Part => () => ({ says, lines });
export const ONE_MANA = "MinMana$ 1";
export const PLUS = (p: number, t = p) => [p ? `AddPower$ ${p}` : "", t ? `AddToughness$ ${t}` : ""].filter(Boolean).join(" | ");
export const YOURS = "Creature.YouCtrl";
export const pumpOne = (p: number, t: number, kw = "") => `DB$ Pump | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | NumAtt$ +${p} | NumDef$ +${t}${kw ? ` | KW$ ${kw}` : ""}`;
export const growOne = (n = 1) => `DB$ PutCounter | ValidTgts$ Creature.YouCtrl | TgtPrompt$ Select target creature you control | CounterType$ P1P1 | CounterNum$ ${n}`;
export const pumpAll = (p: number, t = 0) => `DB$ PumpAll | ValidCards$ Creature.YouCtrl${p ? ` | NumAtt$ +${p}` : ""}${t ? ` | NumDef$ +${t}` : ""}`;
export const tapOne = "DB$ Tap | ValidTgts$ Creature.OppCtrl | TgtPrompt$ Select target creature an opponent controls";

// ---- events ----
/** One thing a choice costs or gives: `says` as a sentence of its own, `or` inside "Even odds: …, or …". */
export interface Fx { says: string; or: string; go: (c: EventCtx) => void; blocked?: (c: EventCtx) => string | null }
type Choice = Omit<EventChoice, "id">;
const all = (fx: Fx[]) => (c: EventCtx) => { for (const f of fx) { const no = f.blocked?.(c); if (no) return no; } return null; };
const fx = (says: string, or: string, go: Fx["go"], blocked?: Fx["blocked"]): Fx => ({ says, or, go, blocked });

export const heal = (n: number) => fx(`Heal ${n}.`, `heal ${n}`, (c) => c.heal(n));
export const gold = (n: number) => fx(`Gain ${n} gold.`, `${n} gold`, (c) => c.gainGold(n));
export const pay = (n: number) => fx(`Pay ${n} gold.`, `pay ${n} gold`, (c) => c.gainGold(-n), needGold(n));
export const hurt = (n: number) => fx(`Lose ${n} life.`, `lose ${n} life`, (c) => c.loseLife(n), tooWeak(n));
export const sturdy = (n: number) => fx(`${n} more maximum life.`, `${n} more maximum life`, (c) => c.gainMaxLife(n));
export const copy = (title: string) => fx("Choose a card from your collection: gain two more copies of it.", "two copies of one of your cards", (c) => c.pickFromCollection({ purpose: "duplicate", count: 1, title }));
export const better = (title: string) => fx("Choose a card from your collection: it becomes a stronger card of its colour.", "one of your cards becomes a stronger one", (c) => c.pickFromCollection({ purpose: "upgrade", count: 1, title }));
export const drop = (n: number, title: string) => fx(`Remove up to ${n} card${n > 1 ? "s" : ""} from your collection.`, `remove up to ${n} cards`, (c) => c.pickFromCollection({ purpose: "remove", count: n, title }));
export const sell = (n: number, each: number, title: string) => fx(`Remove up to ${n} cards from your collection: ${each} gold each.`, `sell up to ${n} cards`, (c) => c.pickFromCollection({ purpose: "sell", count: n, goldEach: each, title }));
export const giveCreature = (title: string) => fx("Give up a creature card from your collection.", "give up a creature card", (c) => c.pickFromCollection({ purpose: "remove", count: 1, title, only: "creature", mandatory: true }), noCreature);
/** `what`: "creatures in your colours", "rares in your colours"… */
export const pick = (what: string, title: string, power: [number, number], filter?: (n: string) => boolean, from: "plane" | "band" | "both" = "plane", anyColour = false, count = 3) =>
  fx(`Choose one of ${count === 3 ? "three" : "four"} ${what}.`, `choose one of ${count === 3 ? "three" : "four"} ${what}`, (c) => c.offerCards({ from, count, power, filter: anyColour ? filter : mine(c, filter), title }));
export const relicOf = (plane: string) => fx(`Gain a relic of ${plane}.`, `a relic of ${plane}`, (c) => { if (!c.gainRelic()) c.gainGold(40); });
export const pack = (name: string, tier: "normal" | "elite", title: string) => fx(`Open ${name}.`, name, (c) => c.openBooster(tier, title));
export const cursed = (id: string, name: string, no: string) => fx(`(Curse: ${name}.)`, `a curse (${name})`, (c) => c.addCurse(id), (c) => (c.curses.includes(id) ? no : null));
export const uncurse = fx("Remove a curse.", "remove a curse", (c) => void c.removeCurse());
export const onward = (id: string) => fx("The way leads on.", "the way leads on", (c) => c.nextStage(id));

/** Costs first, then what it gives; the detail line writes itself. */
export const does = (label: string, what: Fx[], says: string, more: Partial<Choice> = {}): Choice => ({ label, detail: what.map((f) => f.says).join(" "), blocked: all(what), run: (c) => { for (const f of what) f.go(c); return says; }, ...more });
/** Even odds, after the cost. The bad side's life has to be there, or it can't be chosen. */
export const coin = (label: string, cost: Fx[], good: Fx[], won: string, bad: Fx[], lost: string): Choice => ({
  label, detail: `${cost.map((f) => f.says + " ").join("")}Even odds: ${good.map((f) => f.or).join(" and ")}, or ${bad.length ? bad.map((f) => f.or).join(" and ") : "nothing"}.`, blocked: all([...cost, ...bad]),
  run: (c) => { for (const f of cost) f.go(c); const ok = evenOdds(c); for (const f of ok ? good : bad) f.go(c); return ok ? won : lost; },
});
/** One of three, equally likely. */
export const wheel = (label: string, cost: Fx[], three: [Fx, string][]): Choice => ({
  label, detail: `${cost.map((f) => f.says + " ").join("")}One of these, equally likely: ${three.slice(0, -1).map(([f]) => f.or).join(", ")}, or ${three[three.length - 1][0].or}.`, blocked: all([...cost, ...three.map(([f]) => f)]),
  run: (c) => { for (const f of cost) f.go(c); const [f, says] = three[Math.floor(c.rnd() * three.length)]; f.go(c); return says; },
});
/** A duel: LIFE in the detail is filled in by the run. */
export const duel = (label: string, id: string, name: string, lifeDelta: number, won: string, reward: RewardConfig, says: string): Choice => ({
  label, detail: `Fight ${name} (LIFE life). Win: ${won}. Lose: the run ends.`, foe: { id, life: lifeDelta }, run: (c) => { c.fight(id, reward, lifeDelta); return says; },
});
export const withCurse = { showIf: (c: EventCtx) => c.curses.length > 0 };
/** slots: 1 the first half of a plane, 2 the second; none: a later stage of another event. The picture is a card of the plane. */
export const eventsOf = (planeId: string) => (id: string, category: EventCategory, slots: (1 | 2)[], title: string, art: string, text: string, choices: Choice[]): GameEvent => ({
  id, planeId, category, slots, title, art: { name: art, set: setOf(art) }, text, choices: choices.map((c, i) => ({ id: "way" + (i + 1), ...c })),
});
