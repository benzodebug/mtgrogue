// The multiverse: every plane the run can visit. A run starts on START_PLANE; after a plane's boss the player
// chooses the next destination among planes not visited yet (built so far: Innistrad, Zendikar, Ravnica; Theros,
// Ixalan and New Phyrexia are planned, PLAN.md). Adding a plane = a data file + one line here.
import { registerRelics } from "../relics.ts";
import { INNISTRAD, INNISTRAD_EXTRA_RELICS } from "./innistrad.ts";
import { ZENDIKAR, ZENDIKAR_EXTRA_RELICS } from "./zendikar.ts";
import { RAVNICA, RAVNICA_EXTRA_RELICS } from "./ravnica.ts";
import type { Plane, Enemy } from "./types.ts";

export const PLANES: Plane[] = [INNISTRAD, ZENDIKAR, RAVNICA];
export const START_PLANE = INNISTRAD.id;
/** How many planes a full run crosses before the final boss (the run ends after the last plane built so far). */
export const PLANES_PER_RUN = 6;

registerRelics(PLANES.flatMap((p) => [...p.relicPool, ...p.shop.relics, p.modifier]));
registerRelics(INNISTRAD_EXTRA_RELICS);
registerRelics(ZENDIKAR_EXTRA_RELICS);
registerRelics(RAVNICA_EXTRA_RELICS);

export const planeById = (id: string) => PLANES.find((p) => p.id === id) ?? null;
export const enemiesOf = (p: Plane): Enemy[] => [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses];
export const enemyById = (id: string): Enemy | null => {
  for (const p of PLANES) { const e = enemiesOf(p).find((x) => x.id === id); if (e) return e; }
  return null;
};
export type { Plane, Enemy } from "./types.ts";
