// The boards of the games an event can turn into (rules: eventgames.ts). html() draws the game as it stands; every button carries its move
// in data-move. Two games show something that moves (the cups, the safe way): watch() plays it and says when it has been seen.
import { RUNNERS, TRACK, claimText, movesOf, prizeText, prizesText, ruleOf, type Cups, type Game, type Prize, type Steps } from "./eventgames.ts";
import { artCrop, imageByName } from "./cardimg.ts";
import { cardInfo, setOf } from "./cards.ts";
import { relicById } from "./relics.ts";
import { icon, type Icon } from "./icons.ts";
import { sfx } from "./sound.ts";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const art = (n: string) => { const a = artCrop(n, setOf(n)); return a ? `<img src="${esc(a)}" alt="">` : ""; };
/** The whole card; its name only shows when there is no picture (or a screen reader asks). */
const card = (n: string, cls = "") => { const u = imageByName(n); return `<span class="gm-card ${cls}" data-name="${esc(n)}">${u ? `<img src="${esc(u)}" alt="${esc(n)}">` : `<span>${esc(n)}</span>`}</span>`; };
const ICON: Partial<Record<Prize["k"], Icon>> = { gold: "gold", heal: "heart", hurt: "elite", sturdy: "heart", pack: "bag", relic: "treasure", cards: "deck", better: "train", copy: "deck", curse: "elite", card: "deck" };
const BEST = (p: Prize) => (p.k === "pack" && p.tier === "elite") || (p.k === "cards" && !!p.rare);
const prize = (ps: Prize[]) => ps.map((p) => `<i class="gm-prize p-${p.k} ${BEST(p) ? "p-best" : ""}" title="${esc(prizeText(p))}">${icon(ICON[p.k]!)}<b>${BEST(p) ? p.k === "pack" ? "Elite" : "Rare" : p.k === "gold" || p.k === "heal" || p.k === "hurt" || p.k === "sturdy" ? `${p.k === "hurt" ? "-" : p.k === "gold" ? "" : "+"}${p.n}` : ""}</b></i>`).join("");
const mana = (c: string, cls = "") => `<img class="gm-mana ${cls}" src="${import.meta.env.BASE_URL}mana/${c}.svg" alt="${{ W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" }[c]}">`;

type You = { life: number; gold: number };
/** The board, and the buttons under it. */
function parts(g: Game, you: You): { board: string; side?: string; buttons: string } {
  const can = new Set(movesOf(g, you));
  const tile = (m: string, cls: string, inner: string, label = "") => `<button class="${cls}" ${can.has(m) ? `data-run="gameMove" data-move="${m}"` : `aria-disabled="true" tabindex="-1"`} ${label ? `aria-label="${esc(label)}"` : ""}>${inner}</button>`;
  const btn = (m: string, text: string, main = false) => `<button class="btn ${main ? "primary" : ""} big" data-run="gameMove" data-move="${m}" ${can.has(m) ? "" : "disabled"}>${text}</button>`;
  switch (g.g) {
    case "dig": return {
      board: `<div class="gm-field" style="--w:${g.w}">${g.cells.map((c, i) => {
        const shown = c.open || g.over != null;
        return tile(String(i), `gm-plot ${c.open ? "open" : ""} ${shown && c.trap ? "trap" : ""} ${shown && c.has ? "has" : ""} ${g.over != null && !c.open ? "ghost" : ""}`, shown ? (c.trap ? icon("elite") : c.has ? `${prize(c.has)}${c.near && c.open ? `<small>${c.near}</small>` : ""}` : c.open && c.near ? `<b class="n${c.near}">${c.near}</b>` : "") : "", `Spot ${i + 1}`);
      }).join("")}</div>`,
      side: `<div class="gm-count"><b>${g.digs}</b><span>${g.digs === 1 ? "dig" : "digs"} left</span></div>`,
      buttons: btn("stop", g.cells.some((c) => c.open) ? "That's enough" : "Leave it alone"),
    };
    case "pairs": return {
      board: `<div class="gm-pairs">${g.tiles.map((t, i) => { const up = t.done || g.up.includes(i) || g.over != null; return tile(String(i), `gm-flip ${up ? "up" : ""} ${t.done ? "done" : ""} k-${t.key === "bad" || t.key === "gold" ? t.key : "card"}`, `<span class="gm-back"></span><span class="gm-front">${!up ? "" : t.prize.k === "card" ? card(t.prize.name) : `<em>${prize([t.prize])}</em>`}</span>`, up ? prizeText(t.prize) : `Card ${i + 1}`); }).join("")}</div>`,
      side: `<div class="gm-count"><b>${g.tries}</b><span>${g.tries === 1 ? "turn" : "turns"} left</span></div>`, buttons: "",
    };
    case "ladder": {
      const last = g.over != null && g.at >= g.row.length ? g.row.length - 1 : g.at;
      return {
        board: `<div class="gm-row">${g.row.slice(Math.max(0, last - 1), last + 1).map((n, i, a) => card(n, i === a.length - 1 ? "now" : "was")).join("")}${g.over == null ? `<span class="gm-card next"><b>?</b></span>` : ""}</div>`,
        side: `<ol class="gm-rungs">${[...g.spec.steps].map((p, i) => `<li class="${i < g.at && !(g.over != null && i === g.at - 1 && !g.over.includes("ahead") && !g.over.includes("Right")) ? "got" : ""} ${i === g.at - 1 && g.over == null ? "now" : ""}">${prize(p)}</li>`).reverse().join("")}</ol>`,
        buttons: `${btn("less", "It costs less", true)}${btn("more", "It costs more", true)}${btn("stop", g.at ? `Stop: ${esc(prizesText(g.spec.steps[g.at - 1]))}` : "Never mind")}`,
      };
    }
    case "quiz": {
      const q = g.qs[g.at], told = g.chose != null;
      return {
        board: `<div class="gm-quiz ${q.ask === "picture" ? "pic" : ""}">${q.ask === "picture" ? `<div class="gm-pic">${art(q.card)}</div>` : ""}<div><p class="gm-q">${esc(q.q)}</p><div class="gm-options">${q.options.map((o, i) => tile(String(i), `gm-option ${told && i === q.right ? "right" : ""} ${told && i === g.chose && i !== q.right ? "wrong" : ""}`, `<b>${esc(o)}</b>${told && q.ask !== "picture" && cardInfo(o) ? `<small>${q.ask === "dearest" ? `costs ${cardInfo(o)!.cmc}` : q.ask === "strongest" ? `power ${cardInfo(o)!.power}` : "a real card"}</small>` : ""}`)).join("")}</div></div></div>`,
        side: `<ol class="gm-rungs">${g.spec.prizes.map((p, i) => `<li class="${i < g.score ? "got" : ""}">${prize(p)}</li>`).reverse().join("")}</ol><div class="gm-count"><b>${g.at + 1}/${g.qs.length}</b><span>question</span></div>`,
        buttons: told && g.over == null ? btn("next", g.at < g.qs.length - 1 ? "Next question" : "That was the last one", true) : "",
      };
    }
    case "cups": {
      const open = g.phase === "show" ? g.at : g.phase === "found" ? g.end : -1;
      return {
        board: `<div class="gm-cups">${[0, 1, 2].map((i) => tile(String(i), `gm-cup ${open === i ? "lifted" : ""}`, `<i class="gm-pearl ${open === i ? "on" : ""}"></i><svg viewBox="0 0 100 110" aria-hidden="true"><path d="M26 6 Q50 -2 74 6 L92 92 Q50 112 8 92 Z"/><path class="rim" d="M8 92 Q50 112 92 92 L93 100 Q50 120 7 100 Z"/><path class="band" d="M19 40 Q50 50 81 40 L83 50 Q50 60 17 50 Z"/></svg>`, `${["Left", "Middle", "Right"][i]} one`).replace("<button", `<button style="--at:${i}"`)).join("")}</div>`,
        side: `<ol class="gm-rungs">${g.spec.rounds.map((p, i) => `<li class="${i < g.round || (i === g.round && g.phase === "found" && !g.over?.startsWith("Empty")) ? "got" : ""} ${i === g.round ? "now" : ""}">${prize(p)}</li>`).reverse().join("")}</ol>`,
        buttons: g.phase === "show" ? `${btn("start", "I'm watching", true)}${btn("stop", g.round ? `Stop: ${esc(prizesText(g.spec.rounds[g.round - 1]))}` : "Never mind")}` : g.phase === "found" && g.over == null ? `${btn("on", "Once more, and faster", true)}${btn("stop", `Stop: ${esc(prizesText(g.spec.rounds[g.round]))}`)}` : "",
      };
    }
    case "auction": {
      const l = g.lots[g.at], rl = l.prize.k === "relic" ? relicById(l.prize.id!) : null;
      const who = (i: number) => `<div class="gm-rival ${g.lead === i + 1 ? "leads" : ""} ${g.out[i] || (g.closed && l.won !== i + 1) ? "out" : ""}"><span>${art(g.spec.rivals[i][1])}</span><b>${esc(g.spec.rivals[i][0])}</b><small>${g.closed ? (l.won === i + 1 ? "won this one" : "") : esc(g.tells[i])}</small></div>`;
      return {
        board: `<div class="gm-auction">${who(0)}<div class="gm-lot">${l.prize.k === "card" ? card(l.prize.name) : `<span class="gm-thing">${prize([l.prize])}<b>${esc(l.name)}</b>${rl ? `<small>${esc(rl.text)}</small>` : `<small>Cards of this plane, unopened</small>`}</span>`}<div class="gm-bid ${g.lead === 0 ? "mine" : ""}"><small>${g.bid ? (g.lead === 0 ? "Your bid" : `Bid by ${esc(g.spec.rivals[g.lead - 1][0])}`) : "No bid yet"}</small><b>${icon("gold")} ${g.bid}</b></div></div>${who(1)}</div>`,
        side: `<ol class="gm-rungs up">${g.lots.map((x, i) => `<li class="${i === g.at ? "now" : ""} ${x.won === 0 ? "got" : x.won != null ? "gone" : ""}">${prize([x.prize])}</li>`).join("")}</ol>`,
        buttons: g.over != null ? "" : g.closed ? btn("next", "The next lot", true) : `${btn("5", `Say ${g.bid + 5}`, true)}${btn("15", `Say ${g.bid + 15}`)}${btn("pass", "Let it go")}`,
      };
    }
    case "scales": {
      const top = g.spec.tiers[g.spec.tiers.length - 1][0], tilt = Math.max(-1, Math.min(1, (g.sum - top) / top));
      return {
        board: `<div class="gm-weigh"><div class="gm-balance" style="--tilt:${g.sum > top ? 14 : -tilt * -12}deg"><svg viewBox="0 0 300 150" aria-hidden="true"><path d="M146 20h8v112h-8z M110 132h80l10 12h-100z"/><g class="beam"><path d="M30 26h240v6H30z"/><g class="pan l"><path d="M33 30 12 84h42z" fill="none"/><path d="M8 84h50q-6 18-25 18T8 84z"/></g><g class="pan r"><path d="M267 30 246 84h42z" fill="none"/><path d="M242 84h50q-6 18-25 18t-25-18z"/></g></g></svg><b class="gm-sum ${g.sum > top ? "over" : ""}">${g.sum}</b><small>of ${top}</small></div><div class="gm-drawn">${g.drawn.map((n, i) => `<span style="--i:${i}">${card(n)}</span>`).join("")}</div></div>`,
        side: `<ol class="gm-rungs">${g.spec.tiers.map(([n, p], i) => `<li class="${g.sum >= n && g.sum <= top ? "got" : ""}"><em>${n}${i < g.spec.tiers.length - 1 ? "+" : ""}</em>${prize(p)}</li>`).reverse().join("")}</ol><div class="gm-count"><b>${g.deck.length}</b><span>cards left</span></div>`,
        buttons: `${btn("draw", "Draw a card", true)}${btn("stop", g.sum >= g.spec.tiers[0][0] ? "Stop here" : "Give up")}`,
      };
    }
    case "race": return {
      board: `<div class="gm-race">${g.spec.runners.map(([n, c], i) => `<div class="gm-lane ${g.bet === i ? "mine" : ""} ${g.over != null && g.over.startsWith(n) ? "won" : ""}"><div class="gm-name"><b>${esc(n)}</b><small>pays ${RUNNERS[i].pays} for 1</small></div><div class="gm-track"><i class="gm-runner" style="--p:${Math.min(1, g.pos[i] / TRACK)};--was:${Math.min(1, (g.pos[i] - (g.turn ? g.moved[i] : 0)) / TRACK)}">${art(c)}</i></div>${g.bet == null ? `<div class="gm-stakes">${g.spec.stakes.map((s) => `<button class="btn small" data-run="gameMove" data-move="bet:${i}:${s}" ${can.has(`bet:${i}:${s}`) ? "" : "disabled"}>${icon("gold")} ${s}</button>`).join("")}</div>` : ""}</div>`).join("")}</div>`,
      side: g.bet == null ? "" : `<div class="gm-count"><b>${g.helps}</b><span>${g.helps === 1 ? "chance" : "chances"} to help</span></div>`,
      buttons: g.bet == null || g.over != null ? "" : `${btn("go", g.turn ? "On they go" : "Go!", true)}${btn("help", esc(g.spec.help[0]))}`,
    };
    case "steps": return {
      board: `<div class="gm-steps">${g.way.map((_, k) => g.spec.rows - 1 - k).map((row) => `<div class="gm-srow ${row === g.at && g.phase === "walk" && g.over == null ? "here" : ""}">${[0, 1, 2, 3].map((x) => {
        const safe = (row < g.at || g.over != null) && g.way[row] === x, bad = g.bad.includes(`${row}.${x}`), live = row === g.at && g.phase === "walk" && can.has(String(x));
        return `<button class="gm-stone ${safe ? "safe" : ""} ${bad ? "bad" : ""}" data-step="${row}.${x}" ${live ? `data-run="gameMove" data-move="${x}"` : `aria-disabled="true" tabindex="-1"`} aria-label="Row ${row + 1}, stone ${x + 1}">${bad ? icon("elite") : ""}</button>`;
      }).join("")}</div>`).join("")}</div>`,
      side: `<div class="gm-rungs"><li><em>across</em>${prize(g.spec.prize)}</li><li class="${g.slips ? "gone" : ""}"><em>no slip</em>${prize(g.spec.clean)}</li></div>`,
      buttons: g.phase === "ready" ? `${btn("start", "Show me the way", true)}${btn("stop", "Turn back")}` : g.phase === "walk" && g.over == null ? btn("stop", "Turn back") : "",
    };
    case "liar": {
      const names = g.spec.who.map(([n]) => n);
      return { board: `<div class="gm-suspects">${g.spec.who.map(([n, c], i) => tile(String(i), `gm-suspect ${g.over != null && i === g.guilty ? "guilty" : ""} ${g.named === i && i !== g.guilty ? "wrong" : ""}`, `<span class="gm-face">${art(c)}</span><b>${esc(n)}</b><q>${esc(claimText(g.claims[i], names))}</q>${g.over == null ? `<em>It was you</em>` : ""}`, `Accuse ${n}`)).join("")}</div>`, buttons: "" };
    }
    case "lock": return {
      board: `<div class="gm-lock"><div class="gm-past">${Array.from({ length: g.spec.tries }, (_, i) => { const p = g.past[i], now = i === g.past.length && g.over == null, t = p?.guess ?? (now ? g.now : ""); return `<div class="gm-try ${now ? "now" : ""} ${p?.hit === 3 ? "open" : ""}"><small>${i + 1}</small>${[0, 1, 2].map((k) => `<i class="gm-socket">${t[k] ? mana(t[k]) : ""}</i>`).join("")}<span class="gm-pins">${p ? `<b title="Right colour, right place">${p.hit}</b><b class="near" title="Right colour, wrong place">${p.near}</b>` : ""}</span></div>`; }).join("")}</div>
        <div class="gm-keys">${g.over != null ? `<p>The code</p><div>${[...g.code].map((c) => mana(c)).join("")}</div>` : `<div>${[..."WUBRG"].map((c) => `<button data-run="gameMove" data-move="${c}" aria-label="${c}">${mana(c)}</button>`).join("")}</div><button class="btn small" data-run="gameMove" data-move="back" ${g.now ? "" : "disabled"}>Take one back</button><p><b class="gm-pin">●</b> in the right place<br><b class="gm-pin near">●</b> right colour, wrong place</p>`}</div></div>`,
      side: `<div class="gm-rungs"><li class="${g.past.length >= 3 && g.past[g.past.length - 1].hit < 3 ? "gone" : ""}"><em>by the 3rd</em>${prize(g.spec.quick)}</li><li><em>later</em>${prize(g.spec.slow)}</li></div>`, buttons: "",
    };
  }
}
export function gameHtml(title: string, g: Game, you: You) {
  const { board, side, buttons } = parts(g, you);
  return `<div class="game g-${g.g} ${g.over != null ? "ended" : ""}"><header><h2>${esc(title)}</h2><p title="${esc(ruleOf(g.spec))}">${esc(g.over ?? g.say)}</p></header>
    <div class="gm-main"><div class="gm-board">${board}</div>${side ? `<aside>${side}</aside>` : ""}</div>
    <div class="sel-buttons">${g.over != null ? `<button class="btn primary big" data-run="gameDone">Continue</button>` : buttons}</div>
    <details class="gm-rule"><summary>The rules</summary><p>${esc(ruleOf(g.spec))}</p></details></div>`;
}

/** Is there something to watch? Plays it (with a timer that can be stopped) and calls `seen` at its end. */
export function watchGame(el: HTMLElement, g: Game, seen: () => void): (() => void) | null {
  const timers: number[] = [], later = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)); };
  if (g.g === "cups" && g.phase === "watch") swapCups(el, g, later, seen);
  else if (g.g === "steps" && g.phase === "watch") showWay(el, g, later, seen);
  else return null;
  return () => timers.forEach(clearTimeout);
}
type Later = (ms: number, f: () => void) => void;
function swapCups(el: HTMLElement, g: Cups, later: Later, seen: () => void) {
  const cups = [...el.querySelectorAll<HTMLElement>(".gm-cup")], ms = [560, 400, 290][g.round] ?? 290, at = [0, 1, 2]; // at[slot] = which cup stands there
  let t = 350;
  for (const [a, b] of g.swaps) {
    later(t, () => {
      const one = cups[at[a]], two = cups[at[b]], step = cups[1].offsetLeft - cups[0].offsetLeft;
      const from = (c: HTMLElement) => Number(c.dataset.dx ?? 0), go = (c: HTMLElement, by: number, lift: number) => {
        const x = from(c), to = x + by;
        c.dataset.dx = String(to);
        c.animate([{ transform: `translate(${x * step}px, 0)` }, { transform: `translate(${(x + by / 2) * step}px, ${lift}%) scale(${lift > 0 ? 1.08 : 0.92})`, zIndex: lift > 0 ? 3 : 1 }, { transform: `translate(${to * step}px, 0)` }], { duration: ms * 0.9, easing: "ease-in-out", fill: "forwards" });
      };
      go(one, b - a, 22); go(two, a - b, -18);
      [at[a], at[b]] = [at[b], at[a]];
      sfx("draw");
    });
    t += ms;
  }
  later(t + 150, seen);
}
function showWay(el: HTMLElement, g: Steps, later: Later, seen: () => void) {
  const ms = 430;
  g.way.forEach((x, row) => later(300 + row * ms, () => { const s = el.querySelector(`[data-step="${row}.${x}"]`); s?.classList.add("lit"); sfx("land"); later(ms * 1.5, () => s?.classList.remove("lit")); }));
  later(300 + g.way.length * ms + 500, seen);
}
/** What a move sounds like. */
export function gameSound(before: number, g: Game, life: number, m: string) {
  if (life < before) sfx("damage");
  else if (g.over != null && /You win|You're across|It opens|You were right|so do you|stand perfectly|nobody left/.test(g.over)) sfx("rare");
  else if (g.g === "dig" || g.g === "scales" || g.g === "pairs" || g.g === "ladder") sfx("reveal");
  else if (g.g === "lock" || g.g === "steps") sfx("land");
  else if (m !== "seen") sfx("click");
}
/** Pictures a game may need that its plane doesn't load anyway. */
export const gameArt = (specs: { g: string; who?: [string, string][]; runners?: [string, string][]; rivals?: [string, string][] }[]) => specs.flatMap((s) => [...(s.who ?? []), ...(s.runners ?? []), ...(s.rivals ?? [])].map(([, c]) => ({ name: c, set: setOf(c) })));
