// Finds how strong each enemy should be: plays duels (tune.ts, Ajani) at changing strengths and homes in on the one that gives the wanted
// win rate. One step easier = one more of its best cards swapped for a plain creature and, every other step, 2 life less at the table.
// Steps count from the numbers in force (plane ease and balance.ts). Every duel's result is kept in the file, and a later call goes on from there.
// Run: node test/fit.ts <file.jsonl> [minutes=20] [workers=13] [enemy ids or common / elite / boss] ; with "report" for minutes it only reads the file
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { PLANES, planesOfAct, enemyById, planeById } = await import("../src/planes/index.ts"), R = await import("../src/run.ts"), { CHARACTERS } = await import("../src/characters.ts");
const GOAL = { common: 0.9, elite: 0.47, boss: 0.47 } as const, MIN = { common: 12, elite: 18, boss: 20 } as const;
const [file, minutes = "20", most = "13", only] = process.argv.slice(2), asked = only?.split(",");
const foes = PLANES.flatMap((p) => [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses]).filter((e) => !asked || asked.includes(e.id) || asked.includes(e.tier));

/** The numbers in force for this enemy, as the plane's first fight or later on. */
function now(id: string, first: boolean) {
  const e = enemyById(id)!, r: any = R.newRun(CHARACTERS[0], 1, e.planeId);
  r.step = first ? 0 : 2;
  const x = R.easeOf(r, e);
  return { life: x.lifeDelta, cut: x.cutCards };
}
const at = (id: string, first: boolean, d: number) => { const n = now(id, first); return { life: d < 0 && n.cut + d < 0 ? n.life - Math.trunc(d / 2) - (n.cut + d) * 0.5 : n.life - Math.trunc(d / 2), cut: Math.max(0, Math.min(14, n.cut + d)) }; };

// what the results so far say: chance to win = 1 / (1 + e^-(a + k d)), all plausible a and k weighed by how well they fit
interface Row { id: string; d: number; won: boolean | null }
const rows: Row[] = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const grid: { a: number; k: number; w: number }[] = [];
for (let a = -7; a <= 7; a += 0.25) for (const k of [0.15, 0.25, 0.35, 0.5, 0.7]) grid.push({ a, k, w: Math.exp(-(a * a) / 18 - (k - 0.35) ** 2 / 0.06) });
function belief(id: string) {
  const mine = rows.filter((r) => r.id === id && r.won !== null);
  const ws = grid.map((g) => mine.reduce((w, r) => { const p = 1 / (1 + Math.exp(-(g.a + g.k * r.d))); return w * (r.won ? p : 1 - p); }, g.w)), all = ws.reduce((x, y) => x + y, 0);
  return { n: mine.length, p: (d: number) => grid.reduce((s, g, i) => s + ws[i] / (1 + Math.exp(-(g.a + g.k * d))), 0) / all };
}
/** The step whose chance is nearest to the goal. */
function best(id: string) {
  const b = belief(id), goal = GOAL[enemyById(id)!.tier];
  let d = 0;
  for (let x = -8; x <= 14; x++) if (Math.abs(b.p(x) - goal) < Math.abs(b.p(d) - goal) - 1e-9) d = x;
  return { d, p: b.p(d), n: b.n };
}

if (minutes !== "report") {
  const tune = path.join(path.dirname(fileURLToPath(import.meta.url)), "tune.ts"), end = Date.now() + Number(minutes) * 60000, workers = Math.min(Number(most), Math.max(1, Math.floor(os.freemem() / 1.1e9)));
  const going = new Map<string, number>(); let seed = 1 + rows.length, no = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (Date.now() < end) {
      // the enemy with the least evidence for its share, and a strength near the one believed right
      const need = foes.map((e) => ({ e, x: (rows.filter((r) => r.id === e.id && r.won !== null).length + 2 * (going.get(e.id) ?? 0)) / MIN[e.tier] })).sort((a, b) => a.x - b.x)[0];
      if (need.x >= 1) return;
      const { e } = need, p = planeById(e.planeId)!, side = planesOfAct(p.act).indexOf(p), via = [1, 2, 3].slice(0, p.act).map((a) => (a === p.act ? p : planesOfAct(a)[side]).id).join(",");
      const s = seed; seed += 2;
      const tried = rows.filter((r) => r.id === e.id).map((r) => r.d), near = Math.max(Math.min(0, ...tried) - 4, Math.min(Math.max(0, ...tried) + 4, best(e.id).d)); // (no leaps on little evidence)
      const d = near + [0, 1, 0, -1][no++ % 4], out = `${file}.${s}.tmp`;
      going.set(e.id, (going.get(e.id) ?? 0) + 1);
      await new Promise<void>((done) => spawn(process.execPath, [tune], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, RW_JOB: `${e.id}:${s}:${s + 1}`, RW_VIA: via, RW_OUT: out, RW_TRY: JSON.stringify({ [e.id]: { first: at(e.id, true, d), later: at(e.id, false, d) } }) } }).on("exit", () => done()));
      going.set(e.id, going.get(e.id)! - 1);
      if (!fs.existsSync(out)) continue;
      for (const l of fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean)) { const r = { ...JSON.parse(l), d }; rows.push(r); fs.appendFileSync(file, JSON.stringify(r) + "\n"); }
      fs.unlinkSync(out);
    }
  }));
}
for (const tier of ["common", "elite", "boss"] as const) for (const e of foes.filter((x) => x.tier === tier)) {
  const b = best(e.id), x = at(e.id, false, b.d), f = at(e.id, true, b.d), mine = rows.filter((r: any) => r.id === e.id);
  const by = [...new Set(mine.map((r) => r.d))].sort((p, q) => p - q).map((d) => { const l = mine.filter((r) => r.d === d && r.won !== null); return `${d}: ${l.filter((r) => r.won).length}/${l.length}`; }).join("  ");
  console.log(`${planeById(e.planeId)!.act} ${tier.padEnd(6)} ${e.id.padEnd(18)} now ${Math.round(100 * belief(e.id).p(0))}% | best step ${String(b.d).padStart(3)} -> ${Math.round(100 * b.p)}%: life ${x.life}, cut ${x.cut}${tier === "common" ? ` (first: ${f.life}, ${f.cut})` : ""} (${R.enemyLife(e, x.life)} life) | ${b.n} duels | ${by}`);
}
console.log(`${rows.length} duels, ${rows.filter((r) => r.won === null).length} not finished`);
process.exit(0);
