// Auto-pay: which land to tap next. Forge's own auto-pay rates each mana ability by itself, so a dual land with two
// abilities ("{T}: Add {W}", "{T}: Add {U}") counts as a basic and is tapped when it came down first. This one plans the whole
// payment: it taps what is least flexible, and among equals keeps the colours the rest of the hand asks for.
// It only handles plain costs and sources that just tap; for everything else it returns null and Forge pays.
type Mana = { color: string; amount: number };
export interface PayInput { manaCost: string; actions: any[] }
export interface PayTable {
  /** Mana already floating. */
  pool: Record<string, number | undefined>;
  /** The permanent behind a source. */
  card(id: string): { creature: boolean; text: string } | null;
  /** The mana costs of the other cards in hand. */
  hand: string[];
}

const COLORS = "WUBRG";
const symbols = (cost: string) => [...cost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1].toUpperCase());

interface Option { id: string; mana: string[]; penalty: number }
interface Source { options: Option[]; colors: string[]; weight: number }

function sourcesOf(input: PayInput, table: PayTable): Source[] {
  const byCard = new Map<string, Option[]>();
  for (const a of input.actions) {
    // no produced mana: convoke, or a choice we can't foresee; another cost than {T}: sacrifice, mana, life
    if (a.type !== "activateManaAbility" || !a.producedMana?.length || !/^\s*\{?T\}?\s*$/i.test(a.cost ?? "")) continue;
    const mana = (a.producedMana as Mana[]).flatMap((m) => Array<string>(m.amount).fill(m.color));
    const hurts = mana.some((c) => c !== "C") && /damage to you|depletion counter|doesn't untap/i.test(table.card(a.cardId)?.text ?? "");
    byCard.set(a.cardId, [...(byCard.get(a.cardId) ?? []), { id: a.id, mana, penalty: hurts ? 500 : 0 }]);
  }
  const list = [...byCard].map(([id, options]) => ({ id, options, colors: [...new Set(options.flatMap((o) => o.mana))].filter((c) => c !== "C") }));
  const wanted = (c: string) => table.hand.reduce((n, cost) => n + symbols(cost).filter((s) => s.split("/").includes(c)).length, 0);
  // how much a colour is missed: what the hand asks of it against the sources that make it (0 to 1)
  const missed = Object.fromEntries([...COLORS].map((c) => {
    const w = wanted(c), have = list.filter((s) => s.colors.includes(c)).length;
    return [c, w ? w / (w + have) : 0];
  }));
  return list.map(({ id, options, colors }) => ({
    options, colors,
    weight: colors.length * 100 + Math.max(0, ...colors.map((c) => missed[c])) * 90 + (table.card(id)?.creature ? 10000 : 0),
  }));
}

/** The action to take next, or null: let Forge pay. */
export function nextTap(input: PayInput, table: PayTable): string | null {
  let generic = 0;
  const needs: string[] = []; // each coloured symbol: the colours that pay it
  for (const s of symbols(input.manaCost)) {
    if (/^\d+$/.test(s)) generic += Number(s);
    else if (/^[WUBRGC](\/[WUBRG])?$/.test(s)) needs.push(s.replace("/", ""));
    else return null; // Phyrexian, {2/W}, snow, X
  }
  if (!generic && !needs.length) return null;
  const sources = sourcesOf(input, table);
  if (new Set(sources.map((s) => `${s.colors.join("")}|${s.weight}|${s.options.map((o) => o.mana.join("")).join()}`)).size < 2) return null; // all alike
  const kinds = [...new Set(needs)];
  type State = { left: number[]; cost: number; first: string | null };
  const key = (left: number[]) => left.join();
  let states = new Map<string, State>();
  const start = [...kinds.map((k) => needs.filter((n) => n === k).length), generic];
  states.set(key(start), { left: start, cost: 0, first: null });
  /** Every way to put this mana on what is still to pay. */
  const spend = (left: number[], mana: string[]): number[][] => {
    let out = [left];
    for (const c of mana) {
      const next = new Map<string, number[]>();
      for (const l of out) {
        const fits = l.map((n, i) => i).filter((i) => l[i] > 0 && (i === kinds.length || kinds[i].includes(c)));
        if (!fits.length) next.set(key(l), l); // mana left over
        for (const i of fits) { const m = [...l]; m[i]--; next.set(key(m), m); }
      }
      out = [...next.values()];
    }
    return out;
  };
  const floating = Object.entries(table.pool).flatMap(([c, n]) => Array<string>(n ?? 0).fill(c));
  states = new Map(spend(start, floating).map((l) => [key(l), { left: l, cost: 0, first: null }]));
  for (const s of sources) {
    const next = new Map(states); // not tapped
    for (const st of states.values()) for (const o of s.options) for (const left of spend(st.left, o.mana)) {
      const spare = o.mana.length - (st.left.reduce((a, b) => a + b, 0) - left.reduce((a, b) => a + b, 0));
      const cost = st.cost + s.weight + o.penalty + spare * 60 + 1, k = key(left), old = next.get(k);
      if (!old || cost < old.cost) next.set(k, { left, cost, first: st.first ?? o.id });
    }
    states = next;
  }
  return states.get(key(start.map(() => 0)))?.first ?? null;
}
