// Challenge levels: the same run with harder rules, each level on top of the ones before it. Winning at a level opens the next one
// for that character (chronicle.ts keeps who got how far). Solo runs only. Level 0 is the game as it's balanced.
export interface Level { name: string; text: string }
export const LEVELS: Level[] = [
  { name: "Wanderer", text: "The ordinary road. Win the run to open level 1 for this character." },
  { name: "Hardened Foes", text: "Every enemy has 4 more life." },
  { name: "Thin Purse", text: "Duels pay a quarter less gold." },
  { name: "Sharper Blades", text: "Ordinary enemies keep more of their best cards." },
  { name: "No Rest", text: "Beating a boss heals only half of the life you're missing." },
  { name: "Crowned Rivals", text: "Elites and bosses have another 6 life." },
  { name: "Fragile Spark", text: "You start with 16 life instead of 20." },
];
export const MAX_LEVEL = LEVELS.length - 1;

/** What a level changes, as numbers (run.ts). Enemy life is counted as in the planes' files: half of what it is at the table. */
export const levelRules = (level = 0) => ({
  enemyLife: level >= 1 ? 2 : 0,
  gold: level >= 2 ? 0.75 : 1,
  /** How many of the best cards ordinary enemies go without, of those balance.ts takes away. */
  commonCuts: level >= 3 ? 0.5 : 1,
  bossHeals: level >= 4 ? 0.5 : 1,
  rivalLife: level >= 5 ? 3 : 0,
  life: level >= 6 ? 16 : null,
});
