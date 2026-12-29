// Looks up where every card's and token's picture is on Scryfall, once, for everybody: src/data/images.json. Without it
// each new visitor's browser has to ask for hundreds of cards, which Scryfall slows down (HTTP 429).
//   { "Name|SET": "<picture id>", ... }   tokens: "Name|SET|#num"; a "+" at the end: it has a back picture as well.
// Only what's missing is looked up (--all: everything again). Run after fetch-cards / fetch-tokens: node scripts/fetch-images.mjs
import fs from "node:fs";
import { CHARACTERS } from "../src/characters.ts";
import { RELIC_ART } from "../src/relicart.ts";

const FILE = "src/data/images.json";
const old = fs.existsSync(FILE) && !process.argv.includes("--all") ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
const read = (f) => { const d = JSON.parse(fs.readFileSync(f, "utf8")); return Array.isArray(d) ? d : d.cards ?? d.tokens ?? Object.values(d); };
const jobs = [
  ...CHARACTERS.map(({ portrait: p }) => ({ key: `${p.name}|${p.set}`, ask: { name: p.name, set: p.set.toLowerCase() } })),
  ...Object.values(RELIC_ART).map((p) => ({ key: `${p.name}|${p.set}`, ask: { name: p.name, set: p.set.toLowerCase() } })),
  // (a split card, "Hit // Run", isn't found by its full name: ask by its number)
  ...read("src/data/cards.json").map((c) => ({ key: `${c.name}|${c.set}`, ask: c.name.includes(" // ") ? { set: c.set.toLowerCase(), collector_number: String(c.num) } : { name: c.name, set: c.set.toLowerCase() } })),
  ...read("src/data/tokens.json").map((t) => ({ key: `${t.name}|${t.set}|#${t.num}`, ask: { set: t.set.toLowerCase(), collector_number: String(t.num) } })),
];
const out = {}, todo = [];
jobs.splice(0, jobs.length, ...new Map(jobs.map((j) => [j.key, j])).values());
for (const j of jobs) if (old[j.key]) out[j.key] = old[j.key]; else todo.push(j);
console.log(`${jobs.length} pictures, ${todo.length} to look up`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (id) => JSON.stringify(Object.keys(id).sort().map((k) => [k, String(id[k]).toLowerCase()]));
for (let i = 0; i < todo.length; i += 75) {
  const batch = todo.slice(i, i + 75);
  let res;
  for (let t = 0; ; t++) {
    res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "card-image-script/1.0" }, body: JSON.stringify({ identifiers: batch.map((j) => j.ask) }) });
    if (res.status !== 429 || t > 5) break;
    await sleep(5000 * (t + 1));
  }
  if (!res.ok) throw new Error("Scryfall: HTTP " + res.status);
  const data = await res.json(), gone = new Set((data.not_found ?? []).map(same));
  const found = batch.filter((j) => !gone.has(same(j.ask)));
  if (found.length !== data.data.length) throw new Error("the answer doesn't line up with the question");
  found.forEach((j, k) => {
    const c = data.data[k], url = c.image_uris?.normal ?? c.card_faces?.[0]?.image_uris?.normal;
    const m = url?.match(/^https:\/\/cards\.scryfall\.io\/normal\/front\/(.)\/(.)\/([0-9a-f-]{36})\.jpg/);
    if (m && m[3][0] === m[1] && m[3][1] === m[2]) out[j.key] = m[3] + (!c.image_uris && c.card_faces?.[1]?.image_uris ? "+" : "");
  });
  await sleep(600); // Scryfall allows two of these a second
}
const missing = jobs.filter((j) => !out[j.key]).map((j) => j.key);
fs.writeFileSync(FILE, "{\n" + Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n") + "\n}\n");
console.log(`images.json: ${Object.keys(out).length} pictures, ${(fs.statSync(FILE).size / 1024).toFixed(0)} KB; not found: ${missing.join(", ") || "none"}`);
