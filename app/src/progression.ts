// Card progression: the run walks through Magic's history. Each plane draws its general rewards from a band of sets
// (plus its own cards, Plane.cardSets). Bands are approximate eras, not a strength measure: strength is powerOf in
// cards.ts, and the reward engine (rewards.ts) picks by power and by the plane's place in the run.
// Bands 0-2 (2 with one set of each block) and the planes' blocks are in src/data/cards.json so far (scripts/fetch-cards.mjs adds sets).
export interface Band {
  id: number;
  name: string;
  sets: string[];
}

export const BANDS: Band[] = [
  { id: 0, name: "Alpha", sets: ["LEA"] }, // starting collections
  { id: 1, name: "Alpha to Ice Age", sets: ["LEA", "ARN", "ATQ", "LEG", "DRK", "FEM", "ICE"] },
  { id: 2, name: "Mirage to Onslaught", sets: ["TMP", "USG", "INV", "ONS"] },
  { id: 3, name: "Mirrodin to Innistrad", sets: [] },
  { id: 4, name: "Later Magic", sets: [] },
];
export const bandSets = (band: number) => {
  // a band without data yet falls back to the newest band that has some
  for (let b = band; b >= 0; b--) if (BANDS[b]?.sets.length) return BANDS[b].sets;
  return BANDS[0].sets;
};

/**
 * How much stronger rewards get as the run goes on: +1 power per plane cleared (planeNo 0 = the first plane), so
 * the player leaves every plane with a stronger collection, and old cards stay useful through relics and synergies.
 */
export const planePowerBonus = (planeNo: number) => planeNo;
