// What outlives a run: past runs, how far each character got on the challenge levels, and feats. A feat unlocks a card sleeve, never a
// character or anything that makes a run easier (all characters are open from the start: the user's decision). Kept in this browser.
import { CHARACTERS } from "./characters.ts";
import { isBasic } from "./cards.ts";
import { PLANES, enemyById } from "./planes/index.ts";
import { MAX_LEVEL } from "./challenge.ts";
import type { Run } from "./run.ts";

const KEY = "rw.chronicle", KEEP = 50;

export interface RunRecord {
  at: number;
  char: string;
  level: number;
  /** With a friend. */
  co: boolean;
  /** The day, when it was a daily run. */
  daily?: string;
  end: "won" | "lost" | "left";
  /** The last line of its story ("Fell to Gisa's Ghoulhorde on Innistrad."). */
  last: string;
  planes: string[];
  life: number;
  stats: Run["stats"];
  relics: string[];
  deck: [string, number][];
}
export interface Chronicle {
  v: 1;
  /** Newest first. */
  runs: RunRecord[];
  /** All runs ever, also those no longer listed. */
  played: number;
  won: number;
  /** The highest challenge level open to each character. */
  open: Record<string, number>;
  /** Characters that have won a run; planes whose boss fell; every card ever owned. */
  winners: string[];
  planes: string[];
  cards: string[];
  /** Bests of a single run. */
  most: { elites: number; duels: number; relics: number; level: number };
  feats: Record<string, number>;
  /** The first try at each daily run. */
  days: Record<string, { char: string; end: RunRecord["end"]; duels: number; bosses: number }>;
  sleeve: string | null;
}
const empty = (): Chronicle => ({ v: 1, runs: [], played: 0, won: 0, open: {}, winners: [], planes: [], cards: [], most: { elites: 0, duels: 0, relics: 0, level: -1 }, feats: {}, days: {}, sleeve: null });

export interface Feat { id: string; name: string; text: string; goal: number; have: (c: Chronicle) => number; /** The sleeve it unlocks: this enemy's picture. */ sleeve: string }
export const FEATS: Feat[] = [
  { id: "first_crown", name: "First Crown", text: "Beat a plane's boss.", goal: 1, have: (c) => c.planes.length, sleeve: "griselbrand" },
  { id: "three_worlds", name: "Three Worlds Deep", text: "Win a run.", goal: 1, have: (c) => c.won, sleeve: "ulamog" },
  { id: "off_the_road", name: "Off the Safe Road", text: "Beat three elites in one run.", goal: 3, have: (c) => c.most.elites, sleeve: "olivia" },
  { id: "long_hunt", name: "The Long Hunt", text: "Win eleven duels in one run.", goal: 11, have: (c) => c.most.duels, sleeve: "omnath" },
  { id: "hoard", name: "A Dragon's Hoard", text: "Hold twelve relics in one run.", goal: 12, have: (c) => c.most.relics, sleeve: "sheoldred" },
  { id: "pilgrim", name: "Pilgrim of Every Plane", text: "Beat a boss on every plane, in as many runs as it takes.", goal: PLANES.length, have: (c) => c.planes.length, sleeve: "gishath" },
  { id: "many_faces", name: "Many Faces", text: "Win a run with three different characters.", goal: 3, have: (c) => c.winners.length, sleeve: "elenda" },
  { id: "collector", name: "The Collector", text: "Own 250 different cards, counted over all your runs.", goal: 250, have: (c) => c.cards.length, sleeve: "niv_mizzet" },
  { id: "rising", name: "Rising Stakes", text: "Win a run at challenge level 1 or higher.", goal: 1, have: (c) => (c.most.level >= 1 ? 1 : 0), sleeve: "xenagos" },
  { id: "dawns", name: "Seven Dawns", text: "Play the daily run on seven different days.", goal: 7, have: (c) => Object.keys(c.days).length, sleeve: "vorinclex" },
  { id: "summit", name: "The Summit", text: `Win a run at challenge level ${MAX_LEVEL}.`, goal: 1, have: (c) => (c.most.level >= MAX_LEVEL ? 1 : 0), sleeve: "elesh_norn" },
];
export const sleeveArt = (f: Feat) => enemyById(f.sleeve)!.portrait;

let now: Chronicle | null = null;
export function chronicle(): Chronicle {
  if (now) return now;
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null"), e = empty();
    now = c?.v === 1 ? { ...e, ...c, most: { ...e.most, ...c.most } } : e;
  } catch { now = empty(); }
  return now!;
}
function keep() { try { localStorage.setItem(KEY, JSON.stringify(chronicle())); } catch { /* no room: the run itself matters more */ } }

/** The highest level this character may start at. */
export const openLevel = (charId: string) => Math.min(MAX_LEVEL, chronicle().open[charId] ?? 0);

export function wearSleeve(id: string | null) { const c = chronicle(); if (id && !c.feats[id]) return; c.sleeve = id; keep(); }
export const sleeve = () => FEATS.find((f) => f.id === chronicle().sleeve && chronicle().feats[f.id]) ?? null;

/** A run is over (once per run): into the chronicle. What it opened is written into the run, for its last screen. */
export function record(r: Run, left = false) {
  if (r.news) return;
  const c = chronicle(), won = r.result === "won", level = r.level ?? 0;
  const add = (list: string[], more: string[]) => { const s = new Set(list); for (const m of more) s.add(m); return [...s]; };
  r.news = { level: null, feats: [] };
  c.runs.unshift({
    at: Date.now(), char: r.charId, level, co: !!r.co, ...(r.daily ? { daily: r.daily } : {}), end: left ? "left" : won ? "won" : "lost", last: left ? "Abandoned." : r.story[r.story.length - 1] ?? "",
    planes: [...r.visited], life: r.life, stats: { ...r.stats }, relics: [...r.relics], deck: r.deck.map(([n, k]) => [n, k]),
  });
  c.runs.length = Math.min(c.runs.length, KEEP);
  c.played++;
  if (r.daily) c.days[r.daily] ??= { char: r.charId, end: left ? "left" : won ? "won" : "lost", duels: r.stats.fights, bosses: r.stats.bosses };
  c.planes = add(c.planes, r.visited.slice(0, r.stats.bosses));
  c.cards = add(c.cards, r.collection.map(([n]) => n).filter((n) => !isBasic(n)));
  c.most = { elites: Math.max(c.most.elites, r.stats.elites), duels: Math.max(c.most.duels, r.stats.fights), relics: Math.max(c.most.relics, r.relics.length), level: won ? Math.max(c.most.level, level) : c.most.level };
  if (won) {
    c.won++;
    c.winners = add(c.winners, [r.charId]);
    if (!r.co && level >= openLevel(r.charId) && level < MAX_LEVEL) { c.open[r.charId] = level + 1; r.news.level = level + 1; }
  }
  for (const f of FEATS) if (!c.feats[f.id] && f.have(c) >= f.goal) { c.feats[f.id] = Date.now(); r.news.feats.push(f.id); }
  keep();
}
/** The daily run: the same character, first plane and starting packs for everybody on that day (by the player's own clock). */
export function daily(at = new Date()) {
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  let h = 2166136261;
  for (const c of "roguewalker " + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const mix = (n: number) => { let t = (h + n * 0x6d2b79f5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
  const heroes = CHARACTERS.filter((c) => c.playable && !c.retired), starts = PLANES.filter((p) => p.act === 1);
  return { day, seed: mix(3), char: heroes[mix(1) % heroes.length], plane: starts[mix(2) % starts.length] };
}
export const nameOf = (charId: string) => CHARACTERS.find((c) => c.id === charId)?.name ?? charId;
/** For tests: read it again from the browser's storage. */
export const forget = () => { now = null; };
