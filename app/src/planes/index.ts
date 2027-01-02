// The multiverse: every plane a run can visit. A run has three acts and crosses one plane in each (Plane.act): the first is
// chosen on the character screen, the next after each boss. Adding a plane = a data file + one line here.
import { registerRelics } from "../relics.ts";
import { INNISTRAD, INNISTRAD_EXTRA_RELICS } from "./innistrad.ts";
import { ZENDIKAR, ZENDIKAR_EXTRA_RELICS } from "./zendikar.ts";
import { RAVNICA, RAVNICA_EXTRA_RELICS } from "./ravnica.ts";
import { THEROS, THEROS_EXTRA_RELICS } from "./theros.ts";
import { IXALAN, IXALAN_EXTRA_RELICS } from "./ixalan.ts";
import { PHYREXIA, PHYREXIA_EXTRA_RELICS } from "./phyrexia.ts";
import { LORWYN, LORWYN_EXTRA_RELICS } from "./lorwyn.ts";
import { TARKIR, TARKIR_EXTRA_RELICS } from "./tarkir.ts";
import { AMONKHET, AMONKHET_EXTRA_RELICS } from "./amonkhet.ts";
import { SECOND_BOSSES } from "./second-bosses.ts";
import { PLAYED_EVENTS } from "./played-events.ts";
import type { Plane, Enemy } from "./types.ts";

export const PLANES: Plane[] = [INNISTRAD, THEROS, LORWYN, ZENDIKAR, IXALAN, TARKIR, RAVNICA, PHYREXIA, AMONKHET];
// The six older planes get their second boss here; the newer ones bring both themselves.
for (const p of PLANES) {
  const b = SECOND_BOSSES[p.id];
  if (!b) continue;
  p.bosses.push(b.enemy);
  p.rewards.boss[b.enemy.id] = b.cards;
  p.rewards.bossRelics[b.enemy.id] = b.relics;
  Object.assign(p.environments, b.places);
  registerRelics([b.signature, ...b.relics]);
}
for (const p of PLANES) p.events = [...p.events, ...PLAYED_EVENTS(p)];
export const START_PLANE = INNISTRAD.id;
/** How many planes a run crosses: one per act. */
export const PLANES_PER_RUN = 3;
export const planesOfAct = (act: number) => PLANES.filter((p) => p.act === act);
/** How many planes of an act the player chooses from. */
export const PLANES_OFFERED = 2;
/** The planes of the act that this run is offered: some of them, always the same ones for the same key. */
export function offeredPlanes(act: number, key: string, not: string[] = []): Plane[] {
  const all = planesOfAct(act).filter((p) => !not.includes(p.id));
  const rank = (id: string) => { let h = 2166136261; for (const c of `${key} ${act} ${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
  const drawn = [...all].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, PLANES_OFFERED);
  return all.filter((p) => drawn.includes(p));
}

registerRelics(PLANES.flatMap((p) => [...p.relicPool, ...(p.cursedRelics ?? []), ...p.shop.relics, p.modifier]));
registerRelics(INNISTRAD_EXTRA_RELICS);
registerRelics(ZENDIKAR_EXTRA_RELICS);
registerRelics(RAVNICA_EXTRA_RELICS);
registerRelics(THEROS_EXTRA_RELICS);
registerRelics(IXALAN_EXTRA_RELICS);
registerRelics(PHYREXIA_EXTRA_RELICS);
registerRelics(LORWYN_EXTRA_RELICS);
registerRelics(TARKIR_EXTRA_RELICS);
registerRelics(AMONKHET_EXTRA_RELICS);

export const planeById = (id: string) => PLANES.find((p) => p.id === id) ?? null;
export const enemiesOf = (p: Plane): Enemy[] => [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses];
export const enemyById = (id: string): Enemy | null => {
  for (const p of PLANES) { const e = enemiesOf(p).find((x) => x.id === id); if (e) return e; }
  return null;
};
export type { Plane, Enemy } from "./types.ts";
