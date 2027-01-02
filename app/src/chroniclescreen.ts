// The chronicle's two pages: past runs, and feats with the card sleeves they unlock (chronicle.ts has the facts).
import { artCrop, relicPic, imageByName } from "./cardimg.ts";
import { chronicle, daily, FEATS, nameOf, sleeveArt, wearSleeve, type RunRecord } from "./chronicle.ts";
import { CHARACTERS } from "./characters.ts";
import { allCards, isBasic, powerOf } from "./cards.ts";
import { PLANES, planeById } from "./planes/index.ts";
import { relicById, relicTone } from "./relics.ts";
import { LEVELS } from "./challenge.ts";
import { icon } from "./icons.ts";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The run whose deck and relics are unfolded (when it was played). */
let open = 0;

export function chronicleClick(what: string, id: string) {
  if (what === "sleeve") wearSleeve(id || null);
  else open = open === Number(id) ? 0 : Number(id);
}

export function chronicleHtml(page: "runs" | "feats") {
  const c = chronicle(), got = FEATS.filter((f) => c.feats[f.id]).length;
  const tab = (id: string, text: string) => `<button class="btn ${id === page ? "primary" : ""}" data-do="chronicle" data-id="${id}">${text}</button>`;
  return `<div class="chronicle scene">${head("Chronicle", "What became of everyone who set out")}
    <div class="book frame">
    <div class="facts four"><div><span>Runs</span><b>${c.played}</b></div><div><span>Won</span><b>${c.won}</b></div><div><span>Planes conquered</span><b>${c.planes.length}<small>/${PLANES.length}</small></b></div><div><span>Cards owned</span><b>${c.cards.length}<small>/${allCards().filter((x) => !isBasic(x.name)).length}</small></b></div></div>
    <div class="chr-tabs">${tab("runs", "Past runs")}${tab("feats", `Feats & sleeves ${got}/${FEATS.length}`)}</div>
    <div class="scroll">${page === "runs" ? runsHtml(c.runs) : featsHtml()}</div></div>
  </div>`;
}

/** The way back, and where you are. */
const head = (title: string, sub: string) => `<header class="scene-head"><button class="orb back" data-do="backToSelect" title="Back (Esc)">${icon("back")}</button><div><h1>${title}</h1><p>${sub}</p></div></header>`;
const END = { won: "Won", lost: "Lost", left: "Abandoned" };
/** Today's run, and how the last days went. */
export function dailyHtml(ready: boolean) {
  const t = daily(), days = chronicle().days, tried = days[t.day], hero = artCrop(t.char.portrait.name, t.char.portrait.set), land = artCrop(t.plane.art.name, t.plane.art.set);
  const nice = (day: string) => new Date(day + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const how = (d: (typeof days)[string]) => `${END[d.end]} · ${d.duels} ${d.duels === 1 ? "duel" : "duels"} won, ${d.bosses} ${d.bosses === 1 ? "boss" : "bosses"}`;
  const past = Object.keys(days).filter((d) => d !== t.day).sort().reverse().slice(0, 7);
  return `<div class="chronicle daily scene">${head("Daily run", `${esc(nice(t.day))}. Everybody starts the same today, so compare with your friends. Tomorrow there's another one.`)}
    <div class="day-card"><div class="day-art">${hero ? `<img src="${esc(hero)}" alt="">` : ""}</div><div class="day-art">${land ? `<img src="${esc(land)}" alt="">` : ""}</div>
      <div><span class="tag">Today's character</span><b>${esc(t.char.name)}</b><p>${esc(t.char.blurb)}</p></div>
      <div><span class="tag">Begins on</span><b>${esc(t.plane.name)}</b><p>${esc(t.plane.description)}</p></div></div>
    ${tried ? `<p class="day-done">Your try today: <b>${how(tried)}</b>. You can play it again, but the first try is the one that's kept.</p>` : ""}
    <div class="sel-buttons go"><button class="btn primary big" data-do="beginDaily">${ready ? (tried ? "Play it again" : "Begin today's run") : "Begin (loading the rules engine…)"}</button></div>
    ${past.length ? `<div class="day-past"><span class="tag">The days before</span>${past.map((d) => `<div><b>${esc(nice(d))}</b><span>${esc(nameOf(days[d].char))}</span><span>${how(days[d])}</span></div>`).join("")}</div>` : ""}
  </div>`;
}

function runsHtml(runs: RunRecord[]) {
  if (!runs.length) return `<p class="chr-none">No runs yet. When one ends, won or lost, it's written down here.</p>`;
  return `<div class="chr-runs">${runs.map((r) => {
    const ch = CHARACTERS.find((c) => c.id === r.char), art = ch && artCrop(ch.portrait.name, ch.portrait.set), on = r.at === open;
    return `<button class="chr-run ${r.end} ${on ? "on" : ""}" data-do="pastRun" data-id="${r.at}">${art ? `<img src="${esc(art)}" alt="">` : "<i></i>"}
      <span class="cr-who"><b>${esc(nameOf(r.char))}${r.level ? ` <em title="${esc(LEVELS[r.level]?.name)}">${icon("level")} ${r.level}</em>` : ""}</b><small>${new Date(r.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}${r.co ? " · with a friend" : ""}${r.daily ? " · daily run" : ""}</small></span>
      <span class="cr-road"><b>${esc(r.planes.map((id) => planeById(id)?.name ?? id).join(" → "))}</b><small>${esc(r.last)}</small></span>
      <span class="cr-nums">${r.stats.fights} ${r.stats.fights === 1 ? "duel" : "duels"} · ${r.relics.length} relics</span>
      <span class="cr-end">${END[r.end]}</span></button>${on ? openHtml(r) : ""}`;
  }).join("")}</div>`;
}
function openHtml(r: RunRecord) {
  const spells = r.deck.filter(([n]) => !isBasic(n)).sort((a, b) => powerOf(b[0]) - powerOf(a[0]));
  const relics = r.relics.map(relicById).filter((x) => !!x).map((x) => `<i class="co-relic ${relicTone(x!)}" title="${esc(x!.name)}: ${esc(x!.text)}">${esc(x!.glyph)}${relicPic(x!.id)}</i>`).join("");
  const cards = spells.slice(0, 7).map(([n]) => { const url = imageByName(n); return `<div class="rw-face small" data-name="${esc(n)}">${url ? `<img src="${esc(url)}" alt="${esc(n)}">` : `<span><b>${esc(n)}</b></span>`}</div>`; }).join("");
  return `<div class="chr-open"><div class="co-relics">${relics}</div><div class="reward-cards">${cards}</div>
    <p>${spells.map(([n, k]) => `${k > 1 ? `${k}× ` : ""}${esc(n)}`).join(", ")}</p></div>`;
}

function featsHtml() {
  const c = chronicle(), plain = !c.sleeve || !c.feats[c.sleeve];
  const cards = FEATS.map((f) => {
    const has = !!c.feats[f.id], have = Math.min(f.goal, f.have(c)), a = sleeveArt(f), art = artCrop(a.name, a.set), on = has && c.sleeve === f.id;
    return `<div class="feat ${has ? "has" : ""}"><div class="feat-sleeve">${art ? `<img src="${esc(art)}" alt="">` : ""}${has ? "" : `<i>${icon("lock")}</i>`}</div>
      <div><b>${esc(f.name)}</b><p>${esc(f.text)}</p>${has ? `<button class="btn small ${on ? "primary" : ""}" data-do="sleeve" data-id="${on ? "" : f.id}">${on ? "Sleeve in use" : "Use this sleeve"}</button>` : `<div class="feat-bar" title="${have} of ${f.goal}"><i style="width:${(100 * have) / f.goal}%"></i></div><small>${have}/${f.goal}</small>`}</div></div>`;
  }).join("");
  return `<p class="chr-none">Each feat unlocks a sleeve for the cards in your library. ${plain ? "You're using the ordinary card back." : "Click the one in use to go back to the ordinary card back."}</p><div class="feats">${cards}</div>`;
}
