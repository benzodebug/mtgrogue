// A plane's map in a solo run: rows of spots from the left edge to the boss, with roads that part and meet again. Drawn anew for every plane
// of every run; the player sees all of it from the start and picks the way spot by spot (run.ts mapChoices, chooseSpot). No DOM, no run state.
//   row 0 ordinary fights · the camp (last row before the boss): quiet spots, always a shop and a rest among them · the rows between: anything
// Every way meets an elite, whichever road is taken (user, 2027-01-02), but when it comes differs from road to road, and some ways have two.
// So every way has two duels before the boss, and up to four or five for those who look for them.
export type SpotKind = "fight" | "elite" | "event" | "rest" | "train" | "shop" | "treasure" | "mystery" | "boss";
export interface Spot {
  kind: SpotKind;
  /** 0 (top) to LANES - 1. */
  lane: number;
  /** Where the roads from here lead: places in the next row. */
  to: number[];
  enemyId?: string;
  eventId?: string;
  /** "mystery": what it turned out to be. */
  found?: SpotKind;
}
export interface PlaneMap {
  rows: Spot[][];
  /** The spot taken in each row so far. */
  at: number[];
}
export const LANES = 5;
const CAMP = 5, BOSS = 6;
/** The rows where an elite can stand. */
const ELITE_ROWS = [2, 3, 4];
/** What the free spots hold, and how often. */
const ODDS: [SpotKind, number][] = [["event", 40], ["mystery", 14], ["fight", 24], ["train", 9], ["rest", 7], ["shop", 6]];
/** Spots that aren't worth having early in a plane. */
const LATER = new Set<SpotKind>(["rest", "shop"]);
const isFight = (k: SpotKind) => k === "fight" || k === "elite";

export interface MapNeeds { commons: string[]; elites: string[]; boss: string; /** Events for the first and the second half of the plane, best first. */ events: [string[], string[]] }

type Rnd = () => number;
const int = (rnd: Rnd, n: number) => Math.floor(rnd() * n);
const shuffled = <T,>(xs: T[], rnd: Rnd) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The bare roads: a few walks from left to right that may share spots but never cross. Every row has two spots or more. */
function roads(rnd: Rnd): Spot[][] {
  for (;;) {
    // "twin": two halves that only meet at the boss, so the first step decides the most
    const twin = rnd() < 0.25, walks = 4 + int(rnd, 3), starts = shuffled([0, 1, 2, 3, 4], rnd), links: Set<string>[] = Array.from({ length: CAMP }, () => new Set());
    const lanes: Set<number>[] = Array.from({ length: BOSS }, () => new Set());
    const near = (lane: number) => [lane - 1, lane, lane + 1].filter((x) => x >= 0 && x < LANES);
    const free = (row: number, from: number, to: number) => ![...links[row]].some((l) => { const [a, b] = l.split(">").map(Number); return (a < from && b > to) || (a > from && b < to); });
    for (let w = 0; w < walks; w++) {
      let lane = w < 3 ? starts[w] : int(rnd, LANES);
      if (twin && lane === 2) lane = rnd() < 0.5 ? 1 : 3;
      lanes[0].add(lane);
      for (let row = 0; row < CAMP; row++) {
        const can = near(lane).filter((x) => !(twin && x === 2) && free(row, lane, x));
        const next = can[int(rnd, can.length)];
        links[row].add(`${lane}>${next}`); lanes[row + 1].add(next); lane = next;
      }
    }
    // most spots with a single way on get a second one
    for (let row = 0; row < CAMP; row++) for (const lane of shuffled([...lanes[row]], rnd)) {
      const more = [...lanes[row + 1]].filter((x) => Math.abs(x - lane) <= 2 && !(twin && (x < 2) !== (lane < 2)) && !links[row].has(`${lane}>${x}`) && free(row, lane, x)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane));
      if (more.length && rnd() < 0.9 && [...links[row]].filter((l) => l.startsWith(`${lane}>`)).length < 2) links[row].add(`${lane}>${more[0]}`);
    }
    if (lanes.some((s) => s.size < 2) || lanes[0].size > 4) continue;
    // somewhere there must be something to decide after the start
    const order = lanes.map((s) => [...s].sort((a, b) => a - b));
    const rows = order.map((row, i) => row.map((lane): Spot => ({ kind: "event", lane, to: i === CAMP ? [0] : order[i + 1].flatMap((x, j) => (links[i].has(`${lane}>${x}`) ? [j] : [])) })));
    if (rows.slice(0, CAMP).filter((row) => row.some((s) => s.to.length > 1)).length < 3) continue;
    return rows;
  }
}

/** The elites: as few as it takes to meet one on every way, in more than one row, and now and then one more. */
function placeElites(rows: Spot[][], rnd: Rnd) {
  const can = ELITE_ROWS.flatMap((y) => rows[y].map((s, i) => ({ s, y, i })));
  const around = (y: number, i: number): boolean => rows[y][i].kind !== "elite" && (y === CAMP || rows[y][i].to.some((j) => around(y + 1, j)));
  const covered = () => !rows[0].some((_, i) => around(0, i));
  const running = () => can.some(({ s, y }) => s.kind === "elite" && y < CAMP && s.to.some((j) => rows[y + 1][j].kind === "elite"));
  for (let tries = 0; ; tries++) {
    for (const c of can) c.s.kind = rnd() < 0.6 ? "elite" : "event";
    if (!covered()) continue;
    const extra = rnd() < 0.35 ? 1 : 0, spare: typeof can = [];
    for (const c of shuffled(can.filter((x) => x.s.kind === "elite"), rnd)) { c.s.kind = "event"; if (covered()) spare.push(c); else c.s.kind = "elite"; }
    for (const c of spare.slice(0, extra)) { c.s.kind = "elite"; if (running()) c.s.kind = "event"; }
    if (running()) continue;
    if (tries > 60 || new Set(can.filter((c) => c.s.kind === "elite").map((c) => c.y)).size > 1) return;
  }
}

/** A map for the plane; drawn again when a way meets the same enemy twice running. */
export function makeMap(rnd: Rnd, needs: MapNeeds): PlaneMap {
  for (let tries = 0; ; tries++) {
    const m = draw(rnd, needs);
    const twice = (y: number, i: number, last?: string): boolean => { const s = m.rows[y][i]; return (!!s.enemyId && s.enemyId === last) || s.to.some((j) => twice(y + 1, j, s.enemyId ?? last)); };
    if (tries > 200 || !m.rows[0].some((_, i) => twice(0, i))) return m;
  }
}
function draw(rnd: Rnd, needs: MapNeeds): PlaneMap {
  const rows = roads(rnd);
  const parents = (row: number, i: number) => (row ? rows[row - 1].filter((s) => s.to.includes(i)) : []);
  // ---- what each spot is
  placeElites(rows, rnd);
  rows.forEach((row, y) => {
    if (y === 0) { for (const s of row) s.kind = "fight"; return; }
    if (y === CAMP) {
      const kinds = shuffled<SpotKind>(["shop", "rest", ...shuffled<SpotKind>(["train", "event", "shop", "rest"], rnd)].slice(0, row.length) as SpotKind[], rnd);
      row.forEach((s, i) => { s.kind = kinds[i]; });
      return;
    }
    row.forEach((s, i) => {
      if (s.kind === "elite") return;
      const from = parents(y, i), beside = new Set(from.flatMap((p) => p.to.filter((j) => j < i).map((j) => row[j].kind)));
      const fits = (k: SpotKind) => !(LATER.has(k) && y < 2)
        && !(k !== "event" && from.some((p) => p.kind === k)) // never the same twice in a row, but events
        && !(isFight(k) && from.some((p) => isFight(p.kind) && p.to.length < 2)) // no duel after a duel without another road
        && !(isFight(k) && s.to.every((j) => rows[y + 1][j].kind === "elite")) && !(y === CAMP - 1 && k === "shop") && !(k !== "event" && beside.has(k));
      const open = ODDS.filter(([k]) => fits(k)), all = open.reduce((n, [, w]) => n + w, 0);
      let roll = rnd() * all;
      s.kind = open.find(([, w]) => (roll -= w) < 0)?.[0] ?? "event";
    });
  });
  // most maps have a treasure, behind an elite where the roads allow it
  if (rnd() < 0.7) {
    const spots = rows.flatMap((row, y) => (y && y !== CAMP ? row.flatMap((s, i) => (s.kind === "elite" ? [] : [{ s, guarded: parents(y, i).every((p) => p.kind === "elite") }])) : []));
    const best = spots.filter((x) => x.guarded), from = best.length ? best : spots;
    from[int(rnd, from.length)].s.kind = "treasure";
  }
  // ---- who and what waits there: on one way nobody twice while there are others, and no event twice on a map
  const met = new Map<Spot, Set<string>>(), events = needs.events.map((x) => [...x]), used = new Set<string>();
  rows.forEach((row, y) => {
    const here = new Set<string>();
    row.forEach((s, i) => {
      const from = parents(y, i), before = new Set(from.flatMap((p) => [...met.get(p)!]));
      if (isFight(s.kind)) {
        const all = shuffled(s.kind === "elite" ? needs.elites : needs.commons, rnd);
        s.enemyId = all.find((e) => !before.has(e) && !here.has(e)) ?? all.find((e) => !here.has(e) && !from.some((p) => p.enemyId === e)) ?? all.find((e) => !before.has(e)) ?? all.find((e) => !from.some((p) => p.enemyId === e)) ?? all[0];
        here.add(s.enemyId); before.add(s.enemyId);
      } else if (s.kind === "event") {
        const ev = events[y < 3 ? 0 : 1].find((e) => !used.has(e));
        if (ev) { s.eventId = ev; used.add(ev); } else s.kind = "mystery";
      }
      met.set(s, before);
    });
  });
  rows.push([{ kind: "boss", lane: 2, to: [], enemyId: needs.boss }]);
  return { rows, at: [] };
}
