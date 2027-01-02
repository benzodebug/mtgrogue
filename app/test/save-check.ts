// Runs saved before there were acts must still load and go on. Run: node test/save-check.ts
export {};
const m = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) };
const CASES: [string, object, (r: any, R: any) => boolean][] = [
  ["on the way through Zendikar", { planeId: "zendikar", planeNo: 1, visited: ["innistrad", "zendikar"], step: 4, node: { kind: "shop", done: true } }, (r, R) => r.planeId === "zendikar" && R.nextPlanes(r).length === 2 && R.nextPlanes(r).every((id: string) => ["ravnica", "phyrexia", "amonkhet"].includes(id))],
  ["Ravnica came second", { planeId: "ravnica", planeNo: 1, visited: ["innistrad", "ravnica"], step: 4, node: { kind: "shop", done: true } }, (r, R) => R.nextPlanes(r).join() === "phyrexia,amonkhet"],
  ["ended after Innistrad, when it was the only plane", { planeId: "innistrad", planeNo: 0, visited: ["innistrad"], step: 7, node: { kind: "next", done: true }, result: "won" }, (r) => !r.result && r.queue[0]?.destinations.length === 2 && r.queue[0].destinations.every((id: string) => ["zendikar", "ixalan", "tarkir"].includes(id))],
  ["ended after three planes", { planeId: "ravnica", planeNo: 2, visited: ["innistrad", "zendikar", "ravnica"], step: 7, node: { kind: "next", done: true }, result: "won" }, (r) => r.result === "won" && !r.queue.length],
  ["choosing between two old destinations", { planeId: "innistrad", planeNo: 0, visited: ["innistrad"], step: 7, node: { kind: "next", done: true }, queue: [{ kind: "planeSelect", destinations: ["ravnica", "zendikar"] }] }, (r, R) => { R.choosePlane(r, r.queue[0].destinations[0]); return r.planeNo === 1 && R.nextPlanes(r).length >= 1; }],
];
let bad = 0;
for (const [i, [name, part, ok]] of CASES.entries()) {
  m.set("rw.run2", JSON.stringify({ v: 2, charId: "ajani", rng: 5, life: 14, maxLife: 20, gold: 50, collection: [["Savannah Lions", 4]], deck: [["Savannah Lions", 4], ["Plains", 26]], relics: ["hearthward_pendant"], curses: [], seen: [], queue: [], fight: null, result: null, story: [], trail: [], stats: { fights: 3, elites: 1, bosses: 1, cards: 9, gold: 90 }, ...part }));
  const R = await import("../src/run.ts?case=" + i), r = R.run();
  const fine = !!r && ok(r, R);
  console.log(fine ? "ok  " : "FAIL", name);
  if (!fine) bad++;
}
process.exit(bad ? 1 : 0);
