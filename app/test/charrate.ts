// Win rate per character: the test player (bot.ts) plays the same number of duels with every character, a third of them in each act,
// by turns on both planes of the act and on the normal and the elite road. A duel belongs to a run (winrate.ts plays it: life, packs and
// relics carry over until the boss falls or the run is lost); acts 2 and 3 start with a run whose earlier planes were walked through.
// Every character gets the same seeds. Can be stopped and started again: finished runs are in the out file and aren't played twice.
// Run: node test/charrate.ts <out.jsonl> [duels per character=1000] [workers=8]      node test/charrate.ts <out.jsonl> report [duels]
// Stops early when a file <out.jsonl>.stop exists. Keeps 3 GB of memory free. Takes hours.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHARACTERS } from "../src/characters.ts";
import { PLANES } from "../src/planes/index.ts";

const [out, how = "1000", w = "8"] = process.argv.slice(2), report = how === "report", per = Number(report ? process.argv[4] ?? 1000 : how), workers = Number(w);
const chars = CHARACTERS.filter((c) => c.playable).map((c) => c.id), quota = [0, 1, 2].map((i) => Math.floor(per / 3) + (i < per % 3 ? 1 : 0));
type Job = { ch: string; act: number; no: number };
type Row = Job & { via: string; route: string; seed: number; plane: string; end: string; fights: any[] };
const key = (j: Job) => `${j.ch}|${j.act}|${j.no}`;
const rows: Row[] = fs.existsSync(out) ? fs.readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const duels = (r: Row) => r.fights.filter((f) => f.won !== null).length;
/** Four kinds of run by turns: either plane of each act, normal or elite road. */
const kind = (no: number) => ({ route: no % 2 ? "elite" : "normal", via: [1, 2, 3].map((a) => { const p = PLANES.filter((x) => x.act === a); return p[Math.floor(no / 2) % p.length].id; }).join() });

if (!report) {
  const done = new Set(rows.map(key)), flying = new Map<string, Job>(), dead = new Map<string, number>(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "rw-rate-"));
  const t0 = Date.now(), before = rows.reduce((n, r) => n + duels(r), 0);
  const next = (): Job | null => {
    let best: Job | null = null, least = 1;
    for (const ch of chars) for (let act = 1; act <= 3; act++) {
      const have = rows.filter((r) => r.ch === ch && r.act === act), going = [...flying.values()].filter((j) => j.ch === ch && j.act === act).length;
      const share = (have.reduce((n, r) => n + duels(r), 0) + going * 2.5) / quota[act - 1];
      if (share < least) { least = share; let no = 0; while (done.has(key({ ch, act, no })) || flying.has(key({ ch, act, no })) || (dead.get(key({ ch, act, no })) ?? 0) > 1) no++; best = { ch, act, no }; }
    }
    return best;
  };
  const play = (j: Job) => new Promise<void>((res) => {
    const k = kind(j.no), tmp = path.join(dir, key(j).replace(/\|/g, "-") + ".jsonl"), seed = 1000 * j.act + j.no + 1;
    const p = spawn(process.execPath, [fileURLToPath(new URL("winrate.ts", import.meta.url))], { stdio: "ignore", env: { ...process.env, RW_JOB: `${seed}-${seed}`, RW_OUT: tmp, RW_CHAR: j.ch, RW_PLANE: String(j.act), RW_VIA: k.via, RW_ROUTE: k.route } });
    try { os.setPriority(p.pid!, process.env.RW_LOW ? os.constants.priority.PRIORITY_LOW : os.constants.priority.PRIORITY_NORMAL); } catch {}
    const late = setTimeout(() => p.kill(), 20 * 60000);
    p.on("exit", () => {
      clearTimeout(late);
      flying.delete(key(j));
      const text = fs.existsSync(tmp) ? fs.readFileSync(tmp, "utf8").trim() : "";
      if (!text) { dead.set(key(j), (dead.get(key(j)) ?? 0) + 1); fs.appendFileSync(out + ".log", `no result: ${key(j)}\n`); return res(); }
      const r = JSON.parse(text), row: Row = { ...j, ...k, seed, plane: r.plane, end: r.end, fights: r.fights };
      rows.push(row); done.add(key(j)); fs.appendFileSync(out, JSON.stringify(row) + "\n"); fs.unlinkSync(tmp);
      res();
    });
  });
  const beat = () => { const n = rows.reduce((a, r) => a + duels(r), 0), min = (Date.now() - t0) / 60000; fs.writeFileSync(out + ".progress", `${n} of ${per * chars.length} duels, ${min.toFixed(1)} min, ${((n - before) / min).toFixed(1)} duels a minute, ${flying.size} at once, ${(os.freemem() / 1e9).toFixed(1)} GB free, failed ${[...dead.values()].reduce((a, b) => a + b, 0)}, unfinished ${rows.filter((r) => !/cleared|lost/.test(r.end)).length}\n`); };
  const timer = setInterval(beat, 15000);
  await Promise.all(Array.from({ length: workers }, async (_, i) => {
    await new Promise((r) => setTimeout(r, i * 1500));
    for (;;) {
      if (fs.existsSync(out + ".stop")) return;
      if (flying.size && os.freemem() < 3e9) { await new Promise((r) => setTimeout(r, 5000)); continue; }
      const j = next();
      if (!j) return;
      flying.set(key(j), j);
      await play(j);
    }
  }));
  clearInterval(timer); beat();
}

// ---- report: the first duels of each character and act, in the order of the seeds ----
type F = { ch: string; act: number; plane: string; route: string; tier: string; foe: string; won: boolean };
const list: F[] = [], short: string[] = [];
let open = 0;
for (const ch of chars) for (let act = 1; act <= 3; act++) {
  let n = 0;
  for (const r of rows.filter((x) => x.ch === ch && x.act === act).sort((a, b) => a.no - b.no)) for (const f of r.fights) {
    if (n >= quota[act - 1]) break;
    if (f.won === null) { open++; continue; }
    n++; list.push({ ch, act, plane: r.plane, route: r.route, tier: f.stage === "boss" ? "boss" : f.stage === "elite" ? "elite" : "normal", foe: f.foe, won: f.won });
  }
  if (n < quota[act - 1]) short.push(`${ch} act ${act}: ${n}`);
}
const cell = (fs: F[]) => { const n = fs.length, k = fs.filter((f) => f.won).length, p = k / (n || 1); return n ? `${(100 * p).toFixed(1)}% (${k}/${n}, ±${(196 * Math.sqrt(p * (1 - p) / n)).toFixed(1)})` : "-"; };
const show = (title: string, of: (f: F) => string, cols: [string, (f: F) => boolean][]) => {
  console.log(`\n${title}\t${cols.map((c) => c[0]).join("\t")}`);
  const m = new Map<string, F[]>();
  for (const f of list) m.set(of(f), [...(m.get(of(f)) ?? []), f]);
  for (const [k, v] of [...m].sort((a, b) => b[1].filter((f) => f.won).length / b[1].length - a[1].filter((f) => f.won).length / a[1].length)) console.log([k, ...cols.map((c) => cell(v.filter(c[1])))].join("\t"));
};
const tiers: [string, (f: F) => boolean][] = [["all", () => true], ["normal", (f) => f.tier === "normal"], ["elite", (f) => f.tier === "elite"], ["boss", (f) => f.tier === "boss"]];
console.log(`${list.length} duels counted; ${open} not finished and left out; ${short.length ? "too few: " + short.join(", ") : "every character and act is complete"}`);
show("character", (f) => f.ch, [...tiers, ...[1, 2, 3].map((a) => [`act ${a}`, (f: F) => f.act === a] as [string, (f: F) => boolean])]);
show("act", (f) => String(f.act), tiers);
show("plane", (f) => f.plane, tiers);
show("enemy", (f) => `${f.act} ${f.tier} ${f.foe}`, [["all", () => true]]);
const runs = rows.filter((r) => /cleared|lost/.test(r.end));
console.log("\nplanes cleared, by act and road: " + [1, 2, 3].flatMap((a) => ["normal", "elite"].map((x) => { const l = runs.filter((r) => r.act === a && r.route === x); return `act ${a} ${x} ${l.filter((r) => r.end === "cleared").length}/${l.length}`; })).join(", "));
process.exit(0);
