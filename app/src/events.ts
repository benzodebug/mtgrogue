// Game events for the presentation: what happened between two engine views, as a list of plain events.
// The engine (Forge) has already decided everything; this only reads its before and after states, so sound and
// animation follow the rules result and can never change it. Pure: no DOM, testable in Node (test/events-check.ts).
import type { GameViewDto, CardView } from "@manabrew/protocol";

export type GameEvent =
  | { kind: "draw"; player: string; card: string }
  | { kind: "land"; player: string; card: string }
  | { kind: "cast"; player: string; stackId: string; name: string; fromHand: string | null; ability: boolean }
  | { kind: "resolve"; stackId: string; name: string; countered: boolean }
  | { kind: "summon"; player: string; card: string; from: "stack" | "hand" | "other" }
  | { kind: "attack"; player: string; cards: string[] }
  | { kind: "block"; player: string; blocker: string; attacker: string }
  | { kind: "damage"; card: string; amount: number }
  | { kind: "die"; card: string; to: "graveyard" | "exile" | "hand" | "library" | "other"; token: boolean }
  | { kind: "tap"; card: string; land: boolean }
  | { kind: "transform"; card: string }
  | { kind: "counters"; card: string; delta: number }
  | { kind: "life"; player: string; delta: number };

type Visible = Extract<CardView, { visibility: "visible" }>;
const visible = (c: CardView): c is Visible => c.visibility === "visible";

function where(v: GameViewDto) {
  const m = new Map<string, { zone: string; owner: string; card: CardView }>();
  for (const z of v.zones) for (const c of z.cards) m.set(c.id, { zone: z.zone, owner: z.ownerId, card: c });
  return m;
}
const counterSum = (c: Visible) => Object.values(c.counters ?? {}).reduce((a, n) => a + n, 0);

/** Everything that changed from prev to next, in a sensible order for showing it. */
export function diffEvents(prev: GameViewDto, next: GameViewDto): GameEvent[] {
  const out: GameEvent[] = [];
  const a = where(prev), b = where(next);
  const prevStack = new Set(prev.stack.map((s) => s.id)), nextStack = new Set(next.stack.map((s) => s.id));
  const onField = (m: typeof a, id: string) => m.get(id)?.zone === "battlefield";

  // cards drawn: into a hand from the library
  for (const [id, now] of b) {
    if (now.zone !== "hand") continue;
    const was = a.get(id);
    if (was && was.zone === "library") out.push({ kind: "draw", player: now.owner, card: id });
    else if (!was && prev.turn > 0) out.push({ kind: "draw", player: now.owner, card: id }); // hidden library cards get new ids
  }
  // spells and abilities put on the stack
  for (const s of next.stack) {
    if (prevStack.has(s.id)) continue;
    const src = a.get(s.sourceId);
    const fromHand = src?.zone === "hand" ? s.sourceId : null;
    const ability = onField(a, s.sourceId) || onField(b, s.sourceId);
    out.push({ kind: "cast", player: s.controllerId, stackId: s.id, name: s.identity.name, fromHand, ability });
  }
  // stack items gone: resolved, or countered (a counterspell that resolved and targeted it)
  const counteredIds = new Set(prev.stack.filter((s) => !nextStack.has(s.id) && /counter target/i.test(s.text ?? "")).flatMap((s) => s.targets.filter((t) => t.kind === "spell").map((t) => t.id)));
  for (const s of prev.stack) if (!nextStack.has(s.id) && !s.isCasting) out.push({ kind: "resolve", stackId: s.id, name: s.identity.name, countered: counteredIds.has(s.id) });

  // permanents arriving
  for (const [id, now] of b) {
    if (now.zone !== "battlefield" || onField(a, id) || !visible(now.card)) continue;
    const was = a.get(id);
    if (now.card.types.includes("Land") && was?.zone === "hand") { out.push({ kind: "land", player: now.card.controllerId, card: id }); continue; }
    const from = prev.stack.some((s) => s.sourceId === id) || was?.zone === "stack" ? "stack" : was?.zone === "hand" ? "hand" : "other";
    out.push({ kind: "summon", player: now.card.controllerId, card: id, from });
  }

  // combat: attackers declared, blocks declared
  const attackersNow = [...b.values()].filter((x) => x.zone === "battlefield" && visible(x.card) && x.card.isAttacking && !(a.get(x.card.id)?.card as Visible | undefined)?.isAttacking);
  if (attackersNow.length) out.push({ kind: "attack", player: (attackersNow[0].card as Visible).controllerId, cards: attackersNow.map((x) => x.card.id) });
  const blocksBefore = new Set(prev.combatAssignments.map((c) => `${c.blockerId}>${c.attackerId}`));
  for (const c of next.combatAssignments) {
    if (blocksBefore.has(`${c.blockerId}>${c.attackerId}`)) continue;
    const bl = b.get(c.blockerId)?.card;
    out.push({ kind: "block", player: bl && visible(bl) ? bl.controllerId : "", blocker: c.blockerId, attacker: c.attackerId });
  }

  // changes to permanents that stayed
  for (const [id, now] of b) {
    if (now.zone !== "battlefield" || !onField(a, id) || !visible(now.card)) continue;
    const old = a.get(id)!.card;
    if (!visible(old)) continue;
    const d = (now.card.damage ?? 0) - (old.damage ?? 0);
    if (d > 0) out.push({ kind: "damage", card: id, amount: d });
    if (now.card.tapped && !old.tapped) out.push({ kind: "tap", card: id, land: now.card.types.includes("Land") });
    if (now.card.isTransformed !== old.isTransformed) out.push({ kind: "transform", card: id });
    const dc = counterSum(now.card) - counterSum(old);
    if (dc) out.push({ kind: "counters", card: id, delta: dc });
  }

  // permanents leaving
  for (const [id, was] of a) {
    if (was.zone !== "battlefield" || onField(b, id)) continue;
    const now = b.get(id);
    const to = !now ? "other" : now.zone === "graveyard" ? "graveyard" : now.zone === "exile" ? "exile" : now.zone === "hand" ? "hand" : now.zone === "library" ? "library" : "other";
    const token = visible(was.card) && !!was.card.identity.isToken;
    out.push({ kind: "die", card: id, to: token && !now ? "graveyard" : to, token });
  }

  // life totals
  for (const p of next.players) {
    const old = prev.players.find((x) => x.id === p.id);
    if (old && old.life !== p.life) out.push({ kind: "life", player: p.id, delta: p.life - old.life });
  }
  return out;
}

/**
 * Does a creature deal its combat damage in this damage step? First strike: only in the first one; double strike: in
 * both; everyone else: only in the regular one.
 */
export function strikesIn(keywords: string[], step: "first" | "regular"): boolean {
  const has = (re: RegExp) => (keywords ?? []).some((k) => re.test(k.trim()));
  if (has(/^double strike$/i)) return true;
  return has(/^first strike$/i) === (step === "first");
}

/**
 * Regeneration shields: Forge's view doesn't show them, so they're counted from what resolves. A shield starts when a
 * "Regenerate …" ability resolves; it's used up when the creature is regenerated (tapped and taken out of combat); all
 * of them end with the turn. Changes `shields` (card id -> how many).
 */
export function trackShields(shields: Map<string, number>, prev: GameViewDto, next: GameViewDto) {
  if (next.turn !== prev.turn || next.gameId !== prev.gameId) return shields.clear();
  const a = where(prev), b = where(next);
  const still = new Set(next.stack.map((s) => s.id));
  const newSources = new Set(next.stack.filter((s) => !prev.stack.some((x) => x.id === s.id)).map((s) => s.sourceId));
  const blocking = (v: GameViewDto, id: string) => v.combatAssignments.some((c) => c.blockerId === id);
  for (const [id, n] of [...shields]) {
    const was = a.get(id), now = b.get(id);
    if (now?.zone !== "battlefield" || !visible(now.card) || !was || !visible(was.card)) { shields.delete(id); continue; }
    const pulledOut = /Damage$/.test(next.step) && now.card.tapped && ((was.card.isAttacking && !now.card.isAttacking) || (blocking(prev, id) && !blocking(next, id)));
    const tappedByIt = now.card.tapped && !was.card.tapped && !now.card.isAttacking && !newSources.has(id) && prev.stack.length > next.stack.length;
    if (pulledOut || tappedByIt) { if (n > 1) shields.set(id, n - 1); else shields.delete(id); }
  }
  for (const s of prev.stack) {
    if (still.has(s.id) || s.isCasting || !/\bRegenerate /.test(s.text ?? "")) continue;
    const src = a.get(s.sourceId)?.card;
    const id = s.targets.find((t) => t.kind === "card")?.id ?? (src && visible(src) && src.attachedTo) ?? s.sourceId;
    const target = id || s.sourceId;
    if (b.get(target)?.zone === "battlefield") shields.set(target, (shields.get(target) ?? 0) + 1);
  }
}

/** Abilities other permanents give this one ("Other Zombies have "{B}: Regenerate…"."): its own text doesn't list them. */
export function grantedAbilities(c: Visible, field: Visible[]): { text: string; from: string }[] {
  const out: { text: string; from: string }[] = [];
  const kinds = [...c.types, ...c.subtypes].map((t) => t.toLowerCase());
  for (const g of field) {
    for (const [, who, ability] of (g.text ?? "").matchAll(/([^.\n"]*?)\b(?:have|has)\b[^."]*"([^"]+)"/g)) {
      const w = who.toLowerCase();
      if (/enchanted|equipped/.test(w)) { if (g.attachedTo === c.id) out.push({ text: ability, from: g.identity.name }); continue; }
      if (/\bother\b/.test(w) && g.id === c.id) continue;
      if (/you control/.test(w) && g.controllerId !== c.controllerId) continue;
      const words = w.match(/[a-z]+/g) ?? [];
      const named = words.map((x) => x.replace(/ves$/, "f").replace(/s$/, "")).filter((x) => !["other", "all", "each", "creature", "you", "control", "permanent", "token"].includes(x));
      if (named.length ? named.every((x) => kinds.includes(x)) : /creature/.test(w) && kinds.includes("creature")) out.push({ text: ability, from: g.identity.name });
    }
  }
  return out;
}

/** Keyword badges for a permanent: a short glyph and the word (icons never rely on colour alone). */
export const KEYWORD_ICONS: [RegExp, string, string][] = [
  [/^flying$/i, "🪶", "Flying"],
  [/^trample$/i, "⇶", "Trample"],
  [/^first strike$/i, "⚔", "First strike"],
  [/^double strike$/i, "⚔⚔", "Double strike"],
  [/^deathtouch$/i, "☠", "Deathtouch"],
  [/^lifelink$/i, "♥", "Lifelink"],
  [/^vigilance$/i, "👁", "Vigilance"],
  [/^haste$/i, "»", "Haste"],
  [/^reach$/i, "↟", "Reach"],
  [/^menace$/i, "⚠", "Menace"],
  [/^defender$/i, "⛨", "Defender"],
  [/^hexproof/i, "◇", "Hexproof"],
  [/^shroud$/i, "◆", "Shroud"],
  [/^indestructible$/i, "⬢", "Indestructible"],
  [/^flash$/i, "ϟ", "Flash"],
  [/^undying$/i, "↺", "Undying"],
  [/^persist$/i, "↻", "Persist"],
  [/^(protection|pro) /i, "✧", "Protection"],
  [/landwalk$|walk$/i, "⇢", "Landwalk"],
  [/^intimidate$|^fear$/i, "☾", "Evasion"],
  [/^regenerat/i, "✚", "Regeneration"],
];
export function keywordBadges(keywords: string[]): { glyph: string; label: string; full: string }[] {
  const out: { glyph: string; label: string; full: string }[] = [];
  const seen = new Set<string>();
  for (const k of keywords ?? []) {
    const hit = KEYWORD_ICONS.find(([re]) => re.test(k.trim()));
    if (!hit || seen.has(hit[2])) continue;
    seen.add(hit[2]);
    out.push({ glyph: hit[1], label: hit[2], full: k });
  }
  return out;
}
