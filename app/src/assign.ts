// Splitting one creature's combat damage among what it fights (trample, several blockers). The engine ends the whole game when it
// gets a split it doesn't allow, so the page works out here what is allowed and never sends anything else (test/trample-check.ts).
interface Ask { blockerIds: string[]; defenderId?: string | null; totalDamage: number; attackerHasDeathtouch?: boolean; attackerId?: string }
interface Body { toughness?: string | number | null; damage?: number | null; keywords?: string[]; counters?: Record<string, number> | null }

export interface Split {
  /** Damage each blocker needs before anything may go through to the player. */
  need: number[];
  /** The suggested damage for each blocker, and what goes through. */
  give: number[];
  through: number;
}

/** shielded: a creature with a regeneration shield (events.ts keeps count of them). */
export function assignmentFor(i: Ask, card: (id: string) => Body | null | undefined, shielded: (id: string) => boolean = () => false): Split {
  const attacker = i.attackerId ? card(i.attackerId) : null, deadly = i.attackerHasDeathtouch || !!attacker?.keywords?.some((k) => /^deathtouch/i.test(k));
  const need = i.blockerIds.map((id) => {
    const c = card(id);
    // nothing gets past a creature that this damage can't kill: that's how the engine counts
    if (!c || shielded(id) || c.keywords?.some((k) => /^(indestructible|protection|prevent)/i.test(k)) || Object.entries(c.counters ?? {}).some(([k, n]) => /shield/i.test(k) && n)) return i.totalDamage + 1;
    return deadly ? 1 : Math.max(1, Number(c.toughness ?? 1) - Number(c.damage ?? 0));
  });
  let left = i.totalDamage;
  const give = need.map((n) => { const g = Math.min(left, n); left -= g; return g; });
  if (left && !i.defenderId && give.length) { give[give.length - 1] += left; left = 0; }
  return { need, give, through: left };
}

/** What's left for the player with this split, or why it can't be. */
export function checkSplit(i: Ask, need: number[], give: number[]): { through: number; short: number } {
  const left = i.totalDamage - give.reduce((a, b) => a + b, 0);
  // the first blocker that doesn't have enough yet, when something is meant to go through
  return { through: left, short: left > 0 && i.defenderId ? give.findIndex((g, n) => g < need[n]) : -1 };
}
