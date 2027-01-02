// One-off data fetch: src/data/tokens.json, the token pictures the table shows (Zombies, Spirits, Wolvesâ€¦).
//  - every token of the planes' blocks (every plane built; a token can have several pictures: ISD has three Zombies);
//  - for the older sets, which had no printed tokens, the tokens Scryfall links to their cards, in the oldest printing.
// Only which printing to show is stored; the pictures load like every other card's (src/cardimg.ts).
// Run after fetch-cards.mjs: node scripts/fetch-tokens.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BLOCK = ["tisd", "tdka", "tavr", "tzen", "twwk", "troe", "trav", "tgpt", "tdis", "tths", "tbng", "tjou", "txln", "trix", "tsom", "tmbs", "tnph", "tlrw", "tmor", "tktk", "tfrf", "tdtk", "takh", "thou"];
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HEADERS = { "User-Agent": "card-data-script/1.0", Accept: "application/json", "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(route, body, tries = 0) {
  await sleep(200);
  const r = await fetch("https://api.scryfall.com" + route, { headers: HEADERS, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  if (r.status === 404) return { data: [] };
  if (r.status === 429 && tries < 6) { await sleep(1000 * (Number(r.headers.get("retry-after")) || 2 ** tries) + 500); return api(route, body, tries + 1); }
  if (!r.ok) throw new Error(`${route}: HTTP ${r.status}`);
  return r.json();
}
const search = (q, more = "") => api(`/cards/search?q=${encodeURIComponent(q)}&unique=prints&include_extras=true${more}`);

const out = [];
const keyOf = (t) => `${t.name}|${t.pt}|${t.colors}`;
const entry = (c) => ({ name: c.name, pt: c.power != null ? `${c.power}/${c.toughness}` : "", colors: (c.colors ?? []).join(""), set: c.set.toUpperCase(), num: c.collector_number });
const usable = (c) => c.layout === "token" && /^Token/.test(c.type_line) && c.image_uris;

for (const set of BLOCK) for (const c of (await search(`set:${set}`)).data) if (usable(c)) out.push(entry(c));

const cards = JSON.parse(fs.readFileSync(path.join(app, "src/data/cards.json"), "utf8"));
const makers = cards.filter((c) => /\btokens?\b/i.test(`${c.text} ${c.backText ?? ""}`));
const linked = new Map(); // token id -> the cards that make it
for (let i = 0; i < makers.length; i += 75) {
  const page = await api("/cards/collection", { identifiers: makers.slice(i, i + 75).map((c) => ({ set: c.set.toLowerCase(), collector_number: c.num })) });
  for (const c of page.data) for (const p of c.all_parts ?? []) if (p.component === "token") linked.set(p.id, [...(linked.get(p.id) ?? []), c.name]);
}
const have = new Set(out.map(keyOf));
const ids = [...linked.keys()];
for (let i = 0; i < ids.length; i += 75) {
  for (const c of (await api("/cards/collection", { identifiers: ids.slice(i, i + 75).map((id) => ({ id })) })).data) {
    const f = c.card_faces?.[0] ?? c;
    const t = { name: f.name, pt: f.power != null ? `${f.power}/${f.toughness}` : "", colors: (f.colors ?? c.colors ?? []).join("") };
    if (have.has(keyOf(t))) continue;
    have.add(keyOf(t));
    const prints = (await search(`!"${t.name}" t:token game:paper`, "&order=released&dir=asc")).data.filter((x) => usable(x) && keyOf(entry(x)) === keyOf(t));
    const best = prints[0] ?? (usable(c) ? c : null);
    if (best) out.push(entry(best));
    else console.log(`no picture for ${keyOf(t)} (${linked.get(c.id)?.join(", ")})`);
  }
}
out.sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(path.join(app, "src/data/tokens.json"), JSON.stringify(out).replace(/\},\{/g, "},\n{") + "\n");
console.log(`tokens.json: ${out.length} pictures of ${new Set(out.map(keyOf)).size} tokens`);
const unlinked = makers.filter((m) => ![...linked.values()].flat().includes(m.name)).map((m) => m.name);
console.log("cards that mention tokens without a linked one:", unlinked.join(", ") || "none");
console.log(out.map((t) => `${keyOf(t)} ${t.set}#${t.num}`).join("\n"));
