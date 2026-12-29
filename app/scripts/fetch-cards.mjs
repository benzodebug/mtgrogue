// One-off data fetch (re-run only when the card data needs refreshing):
//  - src/data/cards.json: every card of the sets below, the fields the deckbuilder, rewards and stats need. A card
//    printed in several of these sets keeps its first printing in SETS order (Alpha first).
//  - public/mana/<SYM>.svg: the mana/rules symbols those cards use, so the page shows them from its own origin
//    (it is cross-origin isolated, see vite.config.ts).
//  - also in cards.json: the characters' own cards (src/ownpacks.ts), from any set, in their oldest regular printing.
//    With --extras only those are fetched and the rest of cards.json stays as it is.
//    With --add=zen,wwk only these sets are fetched; cards already in cards.json keep their printing.
// Source: Scryfall's API (https://scryfall.com/docs/api), which asks for a User-Agent and 50-100 ms between requests.
// Run: node scripts/fetch-cards.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OWN_CARDS } from "../src/ownpacks.ts";

// The sets the game uses (card progression bands live in src/progression.ts):
//  Alpha (starting collections) · Arabian Nights to Ice Age (early rewards) · the Innistrad block (the first plane) ·
//  the Zendikar block (the second) · the first Ravnica block (the third) · Tempest, Urza's Saga, Invasion, Onslaught (general rewards from the second plane on)
//  · the blocks of Theros, Ixalan and New Phyrexia (the alternative planes of acts 1, 2 and 3).
const SETS = ["lea", "arn", "atq", "leg", "drk", "fem", "ice", "isd", "dka", "avr", "zen", "wwk", "roe", "rav", "gpt", "dis", "tmp", "usg", "inv", "ons", "ths", "bng", "jou", "xln", "rix", "som", "mbs", "nph"];

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HEADERS = { "User-Agent": "card-data-script/1.0", Accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  await sleep(120);
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

const entryOf = (c, f, name, set) => ({
    name, set: set.toUpperCase(), num: c.collector_number, rarity: c.rarity[0].toUpperCase(),
    cost: f.mana_cost ?? c.mana_cost ?? "", cmc: c.cmc ?? 0, type: f.type_line ?? c.type_line, text: f.oracle_text ?? c.oracle_text ?? "",
    power: f.power ?? null, toughness: f.toughness ?? null, colors: c.colors ?? f.colors ?? [],
    ...(c.card_faces && c.layout === "transform" ? { back: c.card_faces[1].name, backText: c.card_faces[1].oracle_text ?? "", backType: c.card_faces[1].type_line, backPT: c.card_faces[1].power != null ? `${c.card_faces[1].power}/${c.card_faces[1].toughness}` : null } : {}),
    ...(c.keywords?.length ? { kw: c.keywords } : {}),
});

const byName = new Map();
const add = process.argv.find((a) => a.startsWith("--add="))?.slice(6).split(",");
const extrasOnly = process.argv.includes("--extras");
if (extrasOnly || add) for (const c of JSON.parse(fs.readFileSync(path.join(app, "src/data/cards.json"), "utf8"))) byName.set(c.name, c);
for (const set of extrasOnly ? [] : add ?? SETS) {
  let url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(`set:${set} -is:digital`)}&unique=cards&order=set`;
  let n = 0;
  while (url) {
    const page = await (await get(url)).json();
    for (const c of page.data) {
      // double-faced cards (Innistrad's werewolves): the front face is the card; the back face's name is kept so the
      // table can show it once it transforms
      const f = c.card_faces?.[0] && !c.oracle_text ? c.card_faces[0] : c;
      const name = c.card_faces && c.layout !== "split" ? c.card_faces[0].name : c.name;
      if (byName.has(name)) continue;
      if (c.layout === "token" || c.layout === "emblem" || /^(Basic )?Land — /.test(c.type_line) && /Basic/.test(c.type_line) && set !== "lea") continue;
      byName.set(name, entryOf(c, f, name, set));
      n++;
    }
    url = page.has_more ? page.next_page : null;
  }
  console.log(`${set}: ${n} new cards`);
}
const own = [...new Set(Object.values(OWN_CARDS).flatMap((o) => [...o.signature, ...(o.lands ?? [])].map(([n]) => n).concat(o.pack)))].filter((n) => !byName.has(n));
const missing = new Set(own);
for (let i = 0; i < own.length; i += 12) {
  const q = `(${own.slice(i, i + 12).map((n) => `!"${n}"`).join(" or ")}) game:paper -is:digital -is:promo -is:funny (st:core or st:expansion or st:commander or st:draft_innovation or st:masters or st:planechase or st:starter) prefer:oldest`;
  const page = await (await get(`https://api.scryfall.com/cards/search?q=${encodeURIComponent(q)}&unique=cards`)).json();
  for (const c of page.data) {
    const f = c.card_faces?.[0] && !c.oracle_text ? c.card_faces[0] : c, name = c.card_faces && c.layout !== "split" ? c.card_faces[0].name : c.name;
    if (missing.delete(name)) byName.set(name, entryOf(c, f, name, c.set));
  }
}
console.log(`the characters' own cards: ${own.length - missing.size} new${missing.size ? ", NOT FOUND: " + [...missing].join(", ") : ""}`);
const cards = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
fs.mkdirSync(path.join(app, "src/data"), { recursive: true });
fs.writeFileSync(path.join(app, "src/data/cards.json"), JSON.stringify(cards, null, 0).replace(/\},\{/g, "},\n{") + "\n");
console.log(`cards.json: ${cards.length} cards`);

// symbols used in costs and rules text, plus the five colours and C for the stats
const used = new Set(["W", "U", "B", "R", "G", "C"]);
for (const c of cards) for (const [, s] of `${c.cost} ${c.text} ${c.backText ?? ""}`.matchAll(/\{([^}]+)\}/g)) used.add(s);
const symbology = (await (await get("https://api.scryfall.com/symbology")).json()).data;
fs.mkdirSync(path.join(app, "public/mana"), { recursive: true });
let n = 0;
for (const s of symbology) {
  const sym = s.symbol.slice(1, -1);
  if (!used.has(sym) || !s.svg_uri) continue;
  const file = path.join(app, "public/mana", sym.replace(/\//g, "") + ".svg");
  if (!fs.existsSync(file)) fs.writeFileSync(file, await (await get(s.svg_uri)).text());
  n++;
}
console.log(`mana symbols: ${n} of ${used.size} used (${[...used].join(" ")})`);
