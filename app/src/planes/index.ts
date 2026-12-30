// The multiverse: every plane a run can visit. A run has three acts and crosses one plane in each (Plane.act): the first is
// chosen on the character screen, the next after each boss. Adding a plane = a data file + one line here.
import { registerRelics } from "../relics.ts";
import { INNISTRAD, INNISTRAD_EXTRA_RELICS } from "./innistrad.ts";
import { ZENDIKAR, ZENDIKAR_EXTRA_RELICS } from "./zendikar.ts";
import { RAVNICA, RAVNICA_EXTRA_RELICS } from "./ravnica.ts";
import { THEROS, THEROS_EXTRA_RELICS } from "./theros.ts";
import { IXALAN, IXALAN_EXTRA_RELICS } from "./ixalan.ts";
import { PHYREXIA, PHYREXIA_EXTRA_RELICS } from "./phyrexia.ts";
import type { Plane, Enemy } from "./types.ts";

export const PLANES: Plane[] = [INNISTRAD, THEROS, ZENDIKAR, IXALAN, RAVNICA, PHYREXIA];
export const START_PLANE = INNISTRAD.id;
/** How many planes a run crosses: one per act. */
export const PLANES_PER_RUN = 3;
export const planesOfAct = (act: number) => PLANES.filter((p) => p.act === act);

registerRelics(PLANES.flatMap((p) => [...p.relicPool, ...(p.cursedRelics ?? []), ...p.shop.relics, p.modifier]));
registerRelics(INNISTRAD_EXTRA_RELICS);
registerRelics(ZENDIKAR_EXTRA_RELICS);
registerRelics(RAVNICA_EXTRA_RELICS);
registerRelics(THEROS_EXTRA_RELICS);
registerRelics(IXALAN_EXTRA_RELICS);
registerRelics(PHYREXIA_EXTRA_RELICS);

export const planeById = (id: string) => PLANES.find((p) => p.id === id) ?? null;
export const enemiesOf = (p: Plane): Enemy[] => [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses];
export const enemyById = (id: string): Enemy | null => {
  for (const p of PLANES) { const e = enemiesOf(p).find((x) => x.id === id); if (e) return e; }
  return null;
};
export type { Plane, Enemy } from "./types.ts";
