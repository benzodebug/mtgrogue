// The collection & deck screen: build your active deck from the cards you own this run. Left: your collection as a
// card grid (click adds a copy to the deck, right-click takes one out). Right: the deck list, the free basic lands,
// and the deck's stats. Taking a card out of the deck never removes it from the collection.
// Rules, stats and mana-symbol rendering are ported from Babam/mtg-site/deckbuilder.html (see cards.ts); the
// layout is new and small. Changes are saved as you go; Done needs a legal deck (at least minDeck cards).
import { imageByName } from "./cardimg.ts";
import {
  cardInfo, majorType, isBasic, cantAdd, copiesLeft, deckStats, suggestLands, total, powerOf,
  BASICS, COLORS, COLOR_NAMES, MAX_COPIES, RARITY_NAMES, type CardCounts, type MajorType,
} from "./cards.ts";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** What the screen edits: the run's collection and active deck (or anything with the same shape). */
export interface DeckSource {
  title: string;
  deckName: string;
  color: string; // for the theme and "Suggest lands" when the deck has no spells
  pool: CardCounts;
  deck: CardCounts;
  /** The "Suggested deck" button: a deck made from the whole collection. */
  starter: CardCounts | null;
  minDeck: number;
  doneLabel: string;
  /** Cards added to the collection since the screen was last opened (marked "new"). */
  fresh?: Set<string>;
  save(deck: CardCounts): void;
  onDone(): void;
}

/** "{2}{G}{G}" -> mana symbol images (public/mana, fetched by scripts/fetch-cards.mjs). From the site's manaNodes. */
export function manaHtml(str: string): string {
  return esc(str).replace(/\{([^}]+)\}/g, (_, s: string) => `<img class="ms" src="${import.meta.env.BASE_URL}mana/${encodeURIComponent(s.replace(/\//g, ""))}.svg" alt="{${s}}">`);
}

type Filter = "all" | "out" | "creature" | "spell" | "artifact" | "land";
const FILTERS: [Filter, string][] = [["all", "All"], ["out", "Not in deck"], ["creature", "Creatures"], ["spell", "Spells"], ["artifact", "Artifacts"], ["land", "Lands"]];
const TYPE_ORDER: MajorType[] = ["Creature", "Artifact", "Enchantment", "Instant", "Sorcery", "Land", "Other"];

function matches(name: string, f: Filter, q: string) {
  const c = cardInfo(name);
  if (!c) return false;
  const t = majorType(c.type);
  if (f === "creature" && t !== "Creature") return false;
  if (f === "spell" && !["Instant", "Sorcery", "Enchantment"].includes(t)) return false;
  if (f === "artifact" && t !== "Artifact") return false;
  if (f === "land" && t !== "Land") return false;
  return !q || `${c.name} ${c.type} ${c.text}`.toLowerCase().includes(q);
}
function byTypeCostName(a: string, b: string) {
  const ca = cardInfo(a), cb = cardInfo(b);
  const ta = TYPE_ORDER.indexOf(majorType(ca?.type ?? "")), tb = TYPE_ORDER.indexOf(majorType(cb?.type ?? ""));
  return ta - tb || (ca?.cmc ?? 0) - (cb?.cmc ?? 0) || a.localeCompare(b);
}

const sameCounts = (a: CardCounts, b: CardCounts) => a.size === b.size && [...a].every(([n, c]) => b.get(n) === c);

export class DeckScreen {
  src: DeckSource | null = null;
  pool: CardCounts = new Map();
  deck: CardCounts = new Map();
  filter: Filter = "all";
  query = "";

  constructor(
    private el: HTMLElement,
    private hooks: { toast: (msg: string) => void },
  ) {
    el.addEventListener("click", (e) => this.click(e));
    el.addEventListener("contextmenu", (e) => {
      const add = (e.target as HTMLElement).closest<HTMLElement>("[data-add]");
      if (!add) return;
      e.preventDefault();
      this.remove(add.dataset.add!);
    });
    el.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id !== "dbSearch") return;
      this.query = t.value.trim().toLowerCase();
      this.renderPool();
    });
    el.addEventListener("mousemove", (e) => this.float(e));
    el.addEventListener("mouseleave", () => this.float(null));
  }

  open(src: DeckSource) {
    this.src = src;
    this.pool = new Map(src.pool);
    this.deck = new Map(src.deck);
    this.query = "";
    this.render();
  }

  private change(fn: () => void) {
    fn();
    for (const [n, c] of this.deck) if (c <= 0) this.deck.delete(n);
    this.src?.save(this.deck);
    this.render();
  }
  add(name: string) {
    const why = cantAdd(this.pool, this.deck, name);
    if (why) return this.hooks.toast(why);
    this.change(() => this.deck.set(name, (this.deck.get(name) ?? 0) + 1));
  }
  remove(name: string) {
    if (!this.deck.get(name)) return;
    this.change(() => this.deck.set(name, this.deck.get(name)! - 1));
  }

  private click(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const add = t.closest<HTMLElement>("[data-add]");
    if (add) return this.add(add.dataset.add!);
    const rm = t.closest<HTMLElement>("[data-remove]");
    if (rm) return this.remove(rm.dataset.remove!);
    const f = t.closest<HTMLElement>("[data-filter]");
    if (f) { this.filter = f.dataset.filter as Filter; return this.render(); }
    const d = t.closest<HTMLElement>("[data-db]")?.dataset.db;
    const src = this.src;
    if (!d || !src) return;
    if (d === "lands") {
      const lands = suggestLands(this.deck, src.minDeck, src.color);
      return this.change(() => { for (const b of BASICS) this.deck.set(b.name, lands.get(b.name) ?? 0); });
    }
    if (d === "reset" && src.starter) {
      if (!confirm("Replace your deck with the suggested one? All your cards stay in your collection.")) return;
      const starter = src.starter;
      return this.change(() => { this.deck = new Map(starter); });
    }
    if (d === "done") {
      const n = total(this.deck);
      if (n < src.minDeck) return this.hooks.toast(`Your deck needs at least ${src.minDeck} cards (it has ${n}). "Suggest lands" can fill it up with basics.`);
      return src.onDone();
    }
  }

  /** A big picture of the card under the mouse, next to the cursor; a double-faced card shows both its sides. */
  private float(e: MouseEvent | null) {
    const box = this.el.querySelector<HTMLElement>(".db-float");
    if (!box) return;
    const nameEl = e && (e.target as HTMLElement).closest<HTMLElement>("[data-name]");
    const name = nameEl?.dataset.name;
    if (!e || !name) { box.hidden = true; box.dataset.name = ""; return; }
    const c = cardInfo(name);
    if (box.dataset.name !== name) {
      box.dataset.name = name;
      const face = (nm: string, cost = "", type = "", text = "", pt = "") => {
        const url = imageByName(nm);
        return `<div class="db-face">${url ? `<img src="${esc(url)}" alt="${esc(nm)}">`
          : `<div class="db-float-text"><b>${esc(nm)}</b> ${manaHtml(cost)}<br><small>${esc(type)}</small><p>${manaHtml(text)}</p>${esc(pt)}</div>`}</div>`;
      };
      box.innerHTML = `<div class="db-faces">${face(name, c?.cost, c?.type, c?.text)}${c?.back ? face(c.back, "", c.backType, c.backText, c.backPT ?? "") : ""}</div>
        <div class="db-float-cap">${esc([name + (c?.back ? ` ⟲ ${c.back}` : ""), RARITY_NAMES[c?.rarity ?? ""], c?.set, isBasic(name) ? "" : `power ${powerOf(name)}`].filter(Boolean).join(" · "))}</div>`;
    }
    box.hidden = false;
    const W = c?.back ? 508 : 250, H = 379, pad = 18;
    const x = Math.max(8, e.clientX + pad + W > innerWidth ? e.clientX - pad - W : e.clientX + pad);
    const y = Math.min(Math.max(8, e.clientY - H / 2), innerHeight - H - 8);
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
  }

  render() {
    const src = this.src;
    if (!src) return;
    const n = total(this.deck);
    const ok = n >= src.minDeck;
    const owned = total(this.pool), kinds = this.pool.size;
    const outOfDeck = [...this.pool].reduce((a, [nm, c]) => a + Math.max(0, c - (this.deck.get(nm) ?? 0)), 0);
    this.el.innerHTML = `
      <div class="db c-${esc(src.color)}">
        <header class="db-head">
          <div class="db-title"><span class="tag">${esc(src.title)}</span><h2>${esc(src.deckName)}</h2></div>
          <div class="db-count ${ok ? "ok" : "short"}"><b>${n}</b><span>cards in deck · minimum ${src.minDeck}</span></div>
          <div class="db-count coll"><b>${owned}</b><span>cards in your collection (${kinds} different) · ${outOfDeck} not in the deck</span></div>
          <div class="db-actions">
            ${src.starter ? `<button class="btn" data-db="reset" ${sameCounts(src.starter, this.deck) ? "disabled" : ""} title="The game's idea of the best deck from your collection">Suggested deck</button>` : ""}
            <button class="btn primary" data-db="done">${esc(src.doneLabel)}</button>
          </div>
        </header>
        <div class="db-main">
          <section class="db-pool">
            <div class="db-filters">
              <div class="seg">${FILTERS.map(([f, label]) => `<button class="${this.filter === f ? "on" : ""}" data-filter="${f}">${label}</button>`).join("")}</div>
              <input id="dbSearch" type="search" placeholder="Search name or rules text" value="${esc(this.query)}">
              <span class="hint">Your collection · click a card to put it in the deck · right-click takes it out (it stays in your collection)</span>
            </div>
            <div class="db-grid" id="dbGrid"></div>
          </section>
          <aside class="db-side">
            ${this.statsHtml()}
            ${this.landsHtml()}
            <div class="db-list">${this.listHtml()}</div>
          </aside>
        </div>
        <div class="db-float" hidden></div>
      </div>`;
    this.renderPool();
  }

  private renderPool() {
    const grid = this.el.querySelector("#dbGrid");
    if (!grid) return;
    const names = [...this.pool.keys()].filter((nm) => matches(nm, this.filter, this.query)).sort(byTypeCostName);
    const fresh = this.src?.fresh ?? new Set<string>();
    const shown = names.filter((nm) => this.filter !== "out" || (this.deck.get(nm) ?? 0) < Math.min(this.pool.get(nm)!, MAX_COPIES));
    grid.innerHTML = shown.length ? shown.map((name) => {
      const owned = this.pool.get(name)!, inDeck = this.deck.get(name) ?? 0, left = copiesLeft(this.pool, this.deck, name);
      const url = imageByName(name), c = cardInfo(name);
      const face = url ? `<img src="${esc(url)}" alt="${esc(name)}">` : `<span class="db-txt"><b>${esc(name)}</b>${manaHtml(c?.cost ?? "")}<small>${esc(c?.type)}</small></span>`;
      const pips = Array.from({ length: Math.min(owned, MAX_COPIES) }, (_, i) => `<i class="${i < inDeck ? "in" : ""}"></i>`).join("");
      const ownText = owned > MAX_COPIES ? ` · own ${owned}` : "";
      return `<div class="db-card ${left ? "" : "spent"} ${inDeck ? "has" : ""}" data-add="${esc(name)}" data-name="${esc(name)}">
          <div class="card" style="--w:132px">${face}</div>
          ${fresh.has(name) ? `<b class="db-new">New</b>` : ""}
          <div class="db-own"><span class="pips">${pips}</span><span>${left ? `${inDeck}/${Math.min(owned, MAX_COPIES)} in deck` : inDeck === 1 ? "in deck" : `all ${inDeck} in deck`}${ownText}</span></div>
        </div>`;
    }).join("") : `<p class="hint">No cards match.</p>`;
  }

  private statsHtml() {
    const s = deckStats(this.deck);
    const max = Math.max(1, ...s.curve);
    const sym = (c: string) => `<img class="ms" src="${import.meta.env.BASE_URL}mana/${c}.svg" alt="${COLOR_NAMES[c]}">`;
    return `<div class="db-stats">
      <div><span class="tag">Mana curve</span><div class="bars">${s.curve.map((v, i) => `
        <div class="bar-col" title="${v} card${v === 1 ? "" : "s"} with mana value ${i === 7 ? "7+" : i}"><span>${v || ""}</span><i style="height:${(v / max) * 100}%"></i><em>${i === 7 ? "7+" : i}</em></div>`).join("")}
      </div></div>
      <div class="db-kv">
        <span>Creatures</span><b>${s.creatures}</b><span>Spells</span><b>${s.spells}</b>
        <span>Lands</span><b>${s.lands}</b><span>Avg. cost</span><b>${s.avgMv == null ? "–" : s.avgMv.toFixed(2)}</b>
      </div>
      <div class="db-colors">${[...COLORS, "C"].filter((c) => s.colors[c]).map((c) => `<span title="${COLOR_NAMES[c]} cards">${sym(c)}${s.colors[c]}</span>`).join("") || `<span class="hint">No spells yet</span>`}</div>
    </div>`;
  }

  private landsHtml() {
    return `<div class="db-lands">
      <div class="db-lands-head"><span class="tag">Basic lands <small>(free)</small></span><button class="btn small" data-db="lands" title="About 40 % lands, split by the mana symbols in your spells">Suggest lands</button></div>
      <div class="db-basics">${BASICS.map((b) => {
        const v = this.deck.get(b.name) ?? 0;
        return `<div class="db-basic ${v ? "" : "zero"}" data-name="${b.name}">
          <img class="ms big" src="${import.meta.env.BASE_URL}mana/${b.color}.svg" alt="${b.name}"><b>${v}</b>
          <span><button data-remove="${b.name}" ${v ? "" : "disabled"} title="One ${b.name} less">−</button><button data-add="${b.name}" title="One more ${b.name}">+</button></span>
        </div>`;
      }).join("")}</div>
    </div>`;
  }

  private listHtml() {
    const groups: [string, (t: MajorType) => boolean][] = [
      ["Creatures", (t) => t === "Creature"],
      ["Spells", (t) => ["Instant", "Sorcery", "Enchantment"].includes(t)],
      ["Artifacts", (t) => t === "Artifact"],
      ["Other lands", (t) => t === "Land"],
    ];
    const entries = [...this.deck].filter(([name, c]) => c > 0 && !isBasic(name)).sort((a, b) => byTypeCostName(a[0], b[0]));
    const html = groups.map(([label, test]) => {
      const rows = entries.filter(([name]) => test(majorType(cardInfo(name)?.type ?? "")));
      if (!rows.length) return "";
      const count = rows.reduce((a, [, c]) => a + c, 0);
      return `<div class="db-group"><div class="db-group-head">${label} <span>${count}</span></div>${rows.map(([name, c]) => `
        <div class="db-row" data-name="${esc(name)}">
          <span class="n">${c}×</span><span class="nm">${esc(name)}</span><span class="cost">${manaHtml(cardInfo(name)?.cost ?? "")}</span>
          <button data-remove="${esc(name)}" title="Take one out">−</button><button data-add="${esc(name)}" title="Add one" ${cantAdd(this.pool, this.deck, name) ? "disabled" : ""}>+</button>
        </div>`).join("")}</div>`;
    }).join("");
    return html || `<p class="hint">Your deck is empty: click cards on the left to add them.</p>`;
  }
}
