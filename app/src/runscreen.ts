// The run screen: the current plane and everything between duels. It draws the run's state (run.ts) and sends the
// player's choices back to it; main.ts only switches screens and runs the duels.
//   header: who, life, gold, deck/collection, relics, curses · the plane's banner and its path of steps ·
//   the panel for what's in front of the player: a result, something waiting in the queue (event outcome, reward,
//   shop, a choice from the collection, the boss reward, the next plane), the next fight, the normal/elite
//   choice, or an event.
import { imageByName, artCrop, relicPic } from "./cardimg.ts";
import { cardInfo, powerOf, total, majorType, RARITY_NAMES, isBasic } from "./cards.ts";
import { ABUNDANCE, ABUNDANCE_LATE, relicById, relicsIn, relicRarity, relicTone, type Relic } from "./relics.ts";
import { CHARACTERS } from "./characters.ts";
import { planeById, enemyById, PLANES_PER_RUN, type Plane, type Enemy } from "./planes/index.ts";
import type { StepKind, RewardConfig } from "./planes/types.ts";
import { enemyLife, easeOf, PLAYER,
  run, planeOf, collectionOf, deckOf, fightEnemy, deckSwap, putInDeck, eventOf, eventChoices, chooseEvent, chooseRoute, takeReward, resolvePick,
  pickable, buy, leaveShop, choosePlane, ackText, ackPack, ackDeck, ackRelic, openingPacks, deckSizeOk, minDeckOf, filledDeck, setDeck, type Run, type Pending, type ShopFull, enemyRelics,
  RELIC_ODDS,
} from "./run.ts";
import { mapChoices, chooseSpot, stepsOf, eventText, playMove, leaveGame, lentRelics, REST } from "./run.ts";
import { gameHtml, gameSound, watchGame } from "./gameview.ts";
import type { Spot, SpotKind } from "./planemap.ts";
import { LEVELS, levelRules } from "./challenge.ts";
import { FEATS, sleeveArt } from "./chronicle.ts";
import type { EventCategory } from "./planes/types.ts";
import type { PackWrap } from "./startpacks.ts";
import { tokenPrints } from "./tokens.ts";
import { sfx, type Sfx } from "./sound.ts";
import { reducedMotion } from "./motion.ts";
import { doingText, stageOf } from "./cooprun.ts";
import { icon, type Icon } from "./icons.ts";
import { setStage, cut } from "./stage.ts";

/** The partner, when the run is played with a friend. */
export interface Partner { name: string; portrait: { name: string; set: string } | null; run: Run | null; away: boolean; /** What's wrong with the line. */ trouble: string | null }

/** Booster reveal timing (ms): the pack tears, then one card after another. CSS reads the same numbers. */
const PACK_TEAR = 450, PACK_STEP = 320;

type AnyPack = Extract<Pending, { kind: "pack" | "startPack" }>;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const POWER_HINT = "The game's own guess at how strong a card is, from 1 (weak) to 10 (the best ever printed)";
const STEP_LABEL: Record<StepKind, string> = { roads: "Choice", fight: "Encounter", event: "Event", choice: "Crossroads", shop: "Shop", boss: "Boss", bossReward: "Boss reward", next: "Next plane" };
const STEP_ICON: Record<StepKind, Icon> = { roads: "roads", fight: "fight", event: "event", choice: "roads", shop: "shop", boss: "boss", bossReward: "bossReward", next: "next" };

const SPOT_LABEL: Record<SpotKind, string> = { fight: "Fight", elite: "Elite", event: "Event", rest: "Rest", train: "Training", shop: "Shop", treasure: "Treasure", mystery: "Unknown", boss: "Boss" };

/** What kind of event waits at the end of a road: enough to choose by, not what happens there. */
const EVENT_HINT: Record<EventCategory, string> = {
  exploration: "Unknown ground", character: "Someone to meet", treasure: "Something worth finding", card: "New cards", upgrade: "A better card", removal: "Lose what you don't need",
  healing: "A chance to heal", shop: "Somebody trades here", risk: "A gamble", sacrifice: "It asks for something", special: "Something strange", game: "A game to play", bond: "Something that may stay with you",
};

/** The planes to choose from: each fills its share of the screen. `act` is the attribute that says what a click does. */
export function worldsHtml(planes: Plane[], act: string, votes: (id: string) => { mine?: boolean; theirs?: boolean; whose: string }) {
  return `<div class="worlds plane-opts n${planes.length}">${planes.map((x) => {
    const a = artCrop(x.art.name, x.art.set), v = votes(x.id);
    return `<button class="boss-opt ${v.mine ? "mine" : ""} ${v.theirs ? "theirs" : ""}" ${act} data-id="${esc(x.id)}" style="--accent:${esc(x.accent)}">${v.mine || v.theirs ? `<em class="votes">${v.mine ? "Your choice" : ""}${v.mine && v.theirs ? " · " : ""}${v.theirs ? esc(v.whose) : ""}</em>` : ""}
      <span class="w-art">${a ? `<img src="${esc(a)}" alt="">` : ""}</span>
      <span class="w-info"><span class="tag">${esc(x.tagline)}</span><b>${esc(x.name)}</b><p>${esc(x.description)}</p>
        <span class="w-mod"><i class="medal">${esc(x.modifier.glyph)}${relicPic(x.modifier.id)}</i><small>${esc(x.modifier.text)}</small></span><em class="w-go">Travel to ${esc(x.name)}</em></span></button>`;
  }).join("")}</div>`;
}

/** What the line over an event's name says. */
const EVENT_TAG = (c: EventCategory) => (c === "game" ? "A game" : c === "bond" ? "An encounter that lasts" : c);

export class RunScreen {
  /** Stops what is being shown in a game. */
  private unwatch: (() => void) | null = null;
  /** Picks on the current panel (reward cards, collection cards), and "take the relic" on a reward. */
  private picked = new Set<string>();
  private panelKey = "";
  /** The map is being looked at while something else waits. */
  private mapOpen = false;
  /** When the booster on screen was opened (null: still sealed); its reveal sounds, to cancel on skip. */
  private packOpenedAt: number | null = null;
  private packTimers: number[] = [];

  constructor(private el: HTMLElement, private hooks: {
    fight: () => void;
    deck: () => void;
    abandon: () => void;
    newRun: () => void;
    /** The run just arrived on another plane. */
    arrived: () => void;
    toast: (m: string, good?: boolean) => void;
    /** With a friend: who they are and what they're doing. */
    friend: () => Partner | null;
    /** Leaves the table; the run is kept. */
    leave: () => void;
  }) {
    el.addEventListener("click", (e) => this.click(e));
    el.addEventListener("mouseover", (e) => this.point(e)); el.addEventListener("focusin", (e) => this.point(e));
  }

  /** Something about the partner changed: only what shows it is drawn again, so nothing under the mouse jumps. */
  partner() {
    const r = run();
    if (!r?.co) return;
    const now = this.friendKey();
    if (now === this.friendSeen) return;
    const shared = !r.result && (r.queue[0] ? r.queue[0].kind === "planeSelect" : !!r.fight || r.node.kind === "choice" || r.node.done);
    if (shared) return this.render();
    this.friendSeen = now;
    const bar = this.el.querySelector(".co-bar"), life = this.el.querySelector(".run-life");
    if (bar) bar.outerHTML = this.friendHtml(r);
    if (life) life.outerHTML = this.lifeHtml(r);
  }
  private friendSeen = "";
  private friendKey() { const f = this.hooks.friend(), r = run(); return JSON.stringify([f?.name, f?.away, f?.trouble, f?.run && [doingText(f.run), f.run.gold, f.run.relics, f.run.curses, f.run.co?.vote, total(deckOf(f.run))], r?.life, r?.maxLife, r?.co?.vote]); }

  /** From the menu. */
  abandon() { this.hooks.abandon(); }
  /** Escape: the map folds up again. */
  closeMap() { if (!this.mapOpen) return false; this.mapOpen = false; this.render(); return true; }

  /** The picture behind everything: where the run is right now. */
  private scenery(r: Run, p: Plane, mapped: boolean) {
    const h = r.queue[0], e = r.fight && !h && !mapped ? fightEnemy(r) : null, ev = r.node.kind === "event" && !mapped && !r.fight ? eventOf(r) : null;
    const a = e?.environment ? p.environments[e.environment]?.art ?? p.art : ev ? ev.art : h?.kind === "shop" && !mapped ? p.shop.art : p.art;
    setStage(artCrop(a.name, a.set), mapped || r.result ? "dark" : "scene");
  }

  render() {
    const r = run();
    if (!r) { this.el.innerHTML = ""; return; }
    const p = planeOf(r);
    const key = `${r.planeId}|${r.step}|${r.node.kind}|${r.node.eventId}|${r.queue.length}|${r.queue[0]?.kind}|${r.fight?.enemyId}|${r.result}`;
    const fresh = key !== this.panelKey;
    if (fresh) {
      if (this.panelKey && document.body.dataset.screen === "run") cut();
      this.panelKey = key; this.mapOpen = false; this.picked.clear(); this.packOpenedAt = null; this.clearPackTimers();
      const h = r.queue[0];
      if (h?.kind === "relic") sfx(h.tier === "boss" ? "bossRelic" : "relic");
      if (h?.kind === "reward" && h.style === "boss") sfx("rare"); // (the victory itself was heard at the table)
    }
    this.friendSeen = r.co ? this.friendKey() : "";
    this.el.style.setProperty("--accent", p.accent);
    const mapped = !!r.map && !r.result && (this.mapOpen || !!mapChoices(r).length);
    this.el.classList.toggle("at-roads", mapped);
    this.el.classList.toggle("opening", openingPacks(r)); // the starting packs get the whole screen
    this.el.classList.toggle("shopping", !mapped && r.queue[0]?.kind === "shop" && !!r.queue[0].full);
    // cards and relics to look at need the room more than the plane's name does
    this.el.classList.toggle("busy", !mapped && !!r.queue[0] && ["reward", "pack", "relic", "pickCollection", "deck"].includes(r.queue[0].kind));
    // an event takes the whole screen, and so does what comes of it
    this.el.classList.toggle("eventing", !mapped && !r.result && r.node.kind === "event" && !!r.node.eventId && !r.fight && (r.queue[0] ? r.queue[0].kind === "text" : !r.node.done));
    this.el.classList.toggle("travelling", !mapped && !r.result && r.queue[0]?.kind === "planeSelect");
    this.el.classList.toggle("enter", fresh);
    if (document.body.dataset.screen === "run") this.scenery(r, p, mapped);
    const gaming = !mapped && !r.result && r.queue[0]?.kind === "game" ? r.queue[0] : null;
    this.el.classList.toggle("gaming", !!gaming);
    this.unwatch?.(); this.unwatch = null;
    const old = this.el.querySelector(".scroll")?.scrollTop ?? 0;
    this.el.innerHTML = `
      ${this.headHtml(r, p)}${r.co ? this.friendHtml(r) : ""}
      ${this.pathHtml(r, p)}
      <div class="run-body">${mapped ? this.mapHtml(r) : this.panelHtml(r, p)}</div>`;
    if (!fresh) { const s = this.el.querySelector(".scroll"); if (s) s.scrollTop = old; }
    if (gaming) this.unwatch = watchGame(this.el, gaming.game, () => { if (playMove(r, "seen")) this.render(); });
  }

  // ---- header ---------------------------------------------------------------------------------------------------
  private lifeHtml(r: Run) { return `<span class="run-life ${r.life <= 5 ? "hurt" : ""}" style="--full:${Math.max(0, Math.min(1, r.life / r.maxLife))}" title="${r.co ? "The life you two share" : "Your life"}. It carries over from duel to duel."><i></i>${icon("heart")} <b>${r.life}</b><small>/${r.maxLife}</small></span>`; }
  /** What the partner has and does. */
  private friendHtml(r: Run) {
    const f = this.hooks.friend(), them = f?.run, art = f?.portrait && artCrop(f.portrait.name, f.portrait.set);
    if (!f) return "";
    const relics = [...(them?.relics ?? []), ...(them?.curses ?? [])].map(relicById).filter((x): x is Relic => !!x).map((x) => `<i class="co-relic ${x.curse ? "curse" : relicTone(x)}" title="${esc(x.name)}: ${esc(x.text)}">${esc(x.glyph)}${relicPic(x.id)}</i>`).join("");
    const waits = !f.away && !!them && !r.result && !!stageOf(them) && !stageOf(r);
    return `<div class="co-bar ${f.away ? "away" : ""} ${waits ? "waits" : ""}">${art ? `<img src="${esc(art)}" alt="">` : ""}<b>${esc(f.name)}</b>
      <span class="co-doing">${f.away ? esc(f.trouble ?? "Not at the table right now. Your run is kept.") : them ? esc(doingText(them)) : "…"}</span>
      ${them ? `<span class="run-gold" title="Their gold">${icon("gold")} ${them.gold}</span><span class="co-deck">${total(deckOf(them))} <small>in deck</small></span>` : ""}<span class="co-relics">${relics}</span>${r.result ? "" : `<button class="btn small" data-run="abandon" title="Ends the run for both of you">End run</button>`}</div>`;
  }
  private headHtml(r: Run, p: Plane) {
    const ch = CHARACTERS.find((c) => c.id === r.charId)!;
    const portrait = artCrop(ch.portrait.name, ch.portrait.set);
    const deck = total(deckOf(r)), coll = total(collectionOf(r)), short = deck < minDeckOf(r);
    const relics = r.relics.map(relicById).filter((x): x is Relic => !!x).map((x) => this.relicChip(x, "relic")).join("");
    const curses = r.curses.map(relicById).filter((x): x is Relic => !!x).map((x) => this.relicChip(x, "curse")).join("");
    const lent = lentRelics(r).map(relicById).filter((x): x is Relic => !!x);
    const bonds = (r.bonds ?? []).map((b) => { const x = lent.find((y) => y.id === b.lent); return `<span class="rchip k-bond ${b.foe || b.debt ? "dark" : ""}" title="${esc(b.name)}: ${esc(b.text)}${x ? ` ${esc(x.name)}: ${esc(x.text)}` : ""}${b.debt ? ` You owe ${b.debt} gold.` : ""}${b.foe ? ` Enemies have ${b.foe} more life.` : ""} ${b.left === 1 ? "One more won duel." : `${b.left} more won duels.`}"><i>${icon(b.icon)}</i><b>${esc(b.name)}</b><em>${b.left}</em></span>`; }).join("");
    const opening = openingPacks(r); // don't give away what's still in the packs
    return `<header class="run-head">
      <div class="run-who">${portrait ? `<img src="${esc(portrait)}" alt="">` : ""}<div><h2>${esc(ch.name)}</h2>${this.lifeHtml(r)}</div></div>
      <div class="run-stats">
        <span class="run-gold" title="Your gold">${icon("gold")} ${r.gold}</span>
        <span class="run-deck ${short && !opening ? "short" : ""}" title="${opening ? "You're opening your packs" : `Your deck: ${deck} cards${short ? `, but it needs ${minDeckOf(r)}` : ""}. You own ${coll}.`}">${icon("deck")} ${opening ? "–" : `${deck}${short ? `<small>/${minDeckOf(r)}</small>` : ""}`}</span>
        ${r.level ? `<span class="run-level" title="Challenge level ${r.level}: ${esc(LEVELS.slice(1, r.level + 1).map((x) => x.text).join(" "))}">${icon("level")} ${r.level}</span>` : ""}
      </div>
      <div class="run-relics ${r.relics.length + r.curses.length > 16 ? "many" : ""}">${relics}${curses}${bonds}</div>
      <div class="plane-banner"><div><span class="tag">Act ${r.planeNo + 1}</span><h1>${esc(p.name)}</h1></div>${this.relicChip(p.modifier, "plane")}</div>
      <div class="run-buttons">
        ${r.map && !r.result && !opening && !mapChoices(r).length ? `<button class="orb ${this.mapOpen ? "on" : ""}" data-run="map" title="${this.mapOpen ? "Fold up the map" : "The plane's map"}">${icon("map")}</button>` : ""}<button class="orb" data-run="deck" title="Collection and deck" ${opening || r.result ? "disabled" : ""}>${icon("deck")}</button>
        ${r.co ? `<button class="btn small" data-run="leave">${r.result ? "Main menu" : "Leave"}</button>` : ""}
      </div>
    </header>`;
  }

  private relicChip(x: Relic, kind: "relic" | "curse" | "plane" | "signature") {
    return `<span class="rchip k-${kind} ${relicTone(x)}" title="${esc(x.name)}${relicRarity(x) ? ` (${relicRarity(x)})` : ""}: ${esc(x.text)}"><i>${esc(x.glyph)}${relicPic(x.id)}</i><b>${esc(x.name)}</b></span>`;
  }

  // ---- the plane's path -------------------------------------------------------------------------------------------
  private pathHtml(r: Run, p: Plane) {
    const steps = stepsOf(r), m = r.map, known = m ? enemyById(m.rows[m.rows.length - 1][0].enemyId!) : p.bosses.length === 1 ? p.bosses[0] : null;
    const nodes = steps.map((kind, i) => {
      const spot = kind === "roads" && m?.at[i] != null ? m.rows[i][m.at[i]] : null, spotKind = spot && (spot.found ?? spot.kind);
      const state = i < r.step || (i === r.step && r.node.done && !r.queue.length && !r.fight) ? "done" : i === r.step ? "now" : "later";
      let sub = "";
      if (i === r.step && r.node.enemyId) sub = enemyById(r.node.enemyId)?.name ?? "";
      else if (i === r.step && r.node.eventId) sub = eventOf(r)?.title ?? "";
      else if (i === r.step && kind === "choice") sub = "Normal or elite";
      else if (kind === "boss" && known) sub = known.name; // the map shows from the start who waits at the end
      else if (i <= r.step && r.trail[i]) sub = r.trail[i];
      const art = kind === "boss" && known ? artCrop(known.portrait.name, known.portrait.set) : null;
      return `<div class="pnode ${state} k-${spotKind ?? kind}" title="${esc(spotKind ? SPOT_LABEL[spotKind] : STEP_LABEL[kind])}${sub ? `: ${esc(sub)}` : ""}">
        <div class="pn-ring">${art ? `<img src="${esc(art)}" alt="">` : icon(spotKind ?? STEP_ICON[kind])}</div>
        <span class="pn-k">${spotKind ? SPOT_LABEL[spotKind] : STEP_LABEL[kind]}</span><small>${esc(sub)}</small>
      </div>${i < steps.length - 1 ? `<i class="plink ${i < r.step ? "done" : ""}"></i>` : ""}`;
    }).join("");
    return `<div class="ppath ${m ? "long" : ""}">${nodes}</div>`;
  }

  // ---- the panel --------------------------------------------------------------------------------------------------
  private panelHtml(r: Run, p: Plane): string {
    if (r.result) return this.resultHtml(r, p);
    const h = r.queue[0];
    if (h) return this.pendingHtml(r, p, h);
    if (r.fight) return this.encounterHtml(r, p);
    if (r.node.kind === "choice" && r.node.options) return this.choiceHtml(r);
    if (r.node.kind === "event" && !r.node.done) return this.eventHtml(r);
    if (r.co) return this.waitingHtml(r);
    return `<div class="panel-card"><p>…</p></div>`;
  }
  /** Done here; the partner isn't yet. */
  private waitingHtml(r: Run) {
    const f = this.hooks.friend();
    return `<div class="panel-card co-wait frame"><h2>Waiting for ${esc(f?.name ?? "your friend")}</h2>
      <p>${f?.away ? "They're not at the table right now. You go on together when they're back." : f?.run ? `${esc(doingText(f.run))}. You go on together as soon as you're both done.` : "You go on together as soon as you're both done."}${r.co!.wants ? " Then a fight awaits you both." : ""}</p>
      <div class="sel-buttons one"><button class="btn big" data-run="deck">Collection & deck</button></div></div>`;
  }
  /** What the partner says to something both have to agree on. */
  private voteNote(text: string | null) { return text ? `<p class="co-note">${esc(text)}</p>` : ""; }

  private enemyArt(e: Enemy) { return artCrop(e.portrait.name, e.portrait.set); }
  private tierTag(e: Enemy, elite: boolean) {
    return e.tier === "boss" ? `<span class="tier boss">Boss</span>` : elite || e.tier === "elite" ? `<span class="tier elite">Elite</span>` : `<span class="tier">Encounter</span>`;
  }
  private dots(n: number) { return `<span class="diff" title="Difficulty ${n} of 5">${icon("elite", "on").repeat(n)}${icon("elite").repeat(5 - n)}</span>`; }

  private encounterHtml(r: Run, p: Plane) {
    const f = r.fight!, e = fightEnemy(r)!;
    const art = this.enemyArt(e);
    const e2 = f.second ? enemyById(f.second.enemyId)! : null, foes = e2 ? [e, e2] : [e], art2 = e2 && this.enemyArt(e2);
    const life = enemyLife(e, f.lifeDelta) + (e2 ? enemyLife(e2, f.second!.lifeDelta) : 0);
    const mate = r.co ? this.hooks.friend() : null, mateReady = mate?.run?.co?.vote === "fight" && mate.run.co.seq === r.co!.seq, iAmReady = r.co?.vote === "fight";
    const extras = [...new Set(foes.flatMap((x) => enemyRelics(x, !!r.co)))].map((x) => `<div class="relic-card ${x.curse ? "curse" : "sig"}"><div class="medal">${esc(x.glyph)}${relicPic(x.id)}</div><div><span class="tag">${x.curse ? "Curse" : x === ABUNDANCE || x === ABUNDANCE_LATE ? "Every elite and boss" : "Signature ability"}</span><b>${esc(x.name)}</b><p>${esc(x.text)}</p></div></div>`).join("");
    const myLife = r.life + r.relics.concat(r.curses, mate?.run ? [...mate.run.relics, ...mate.run.curses] : []).map(relicById).reduce((n, x) => n + (x?.startLife ?? 0), 0);
    const ok = deckSizeOk(r);
    return `<div class="encounter ${e.tier} c-${e.colors[0]}">
      <div class="enc-art ${e2 ? "two" : ""}">${art ? `<img src="${esc(art)}" alt="">` : ""}${art2 ? `<img src="${esc(art2)}" alt="">` : ""}</div>
      <div class="enc-info">
        <div class="enc-tags">${this.tierTag(e, f.elite)}${this.dots(e.difficulty)}<span class="arch">${foes.map((x) => esc(x.archetype)).join(" · ")}</span></div>
        <h2>${foes.map((x) => esc(x.name)).join(" <small>and</small> ")}</h2><p class="enc-title">${foes.map((x) => esc(x.title)).join(" · ")}</p>
        ${foes.map((x) => `<p>${esc(x.blurb)}</p>`).join("")}
        <div class="facts"><div><span>Their life</span><b>${life}</b><small>${e2 ? "shared; each starts with a land in play" : "starts with a land in play"}</small></div><div><span>Your life</span><b>${myLife}</b><small>${myLife !== r.life ? "with relics and curses" : "carries over"}</small></div><div><span>Their colours</span><b class="cols">${[...new Set(foes.flatMap((x) => [...x.colors]))].map((c) => `<img class="ms" src="${import.meta.env.BASE_URL}mana/${c}.svg" alt="${c}">`).join("")}</b><small>${foes.map((x) => x.deck.cards.reduce((n, c) => n + c.count, 0)).join(" + ")} cards</small></div></div>
        <div class="scroll">${extras}${this.relicCardHtml(p.modifier, "Plane modifier")}</div>
        <p class="hint">You begin every duel with ${PLAYER.openingCards === 1 ? "an extra card" : `${PLAYER.openingCards} extra cards`}. ${e.tier === "boss" ? (levelRules(r.level).bossHeals < 1 ? "Beating the boss heals half of the life you're missing." : "Beating the boss heals you to full.") : "The life you have left carries over to the next fight."}</p>
        ${ok ? "" : `<p class="warn">Your deck has fewer than ${minDeckOf(r)} cards, the least for act ${r.planeNo + 1}. Open Collection & deck, or <button class="btn small" data-run="fillDeck">fill it up for me</button></p>`}
        ${mate ? this.voteNote(mateReady ? `${mate.name} is ready.` : iAmReady ? `Waiting for ${mate.name}${mate.away || !mate.run ? "" : `: ${doingText(mate.run).toLowerCase()}`}.` : null) : ""}
        <div class="sel-buttons"><button class="btn big" data-run="deck">Collection & deck</button><button class="btn ${iAmReady ? "" : "primary"} big" data-run="fight" ${ok ? "" : "disabled"}>${iAmReady ? "Not ready yet" : r.co ? "Ready to fight" : e.tier === "boss" ? "Face the boss" : "Fight"}</button></div>
      </div>
    </div>`;
  }

  private relicCardHtml(x: Relic, tag: string) {
    return `<div class="relic-card ${x.kind === "plane" ? "plane" : relicTone(x)}"><div class="medal">${esc(x.glyph)}${relicPic(x.id)}</div><div><span class="tag">${esc(tag)}</span><b>${esc(x.name)}</b><p>${esc(x.text)}</p></div></div>`;
  }

  private choiceHtml(r: Run) {
    const mate = r.co ? this.hooks.friend() : null;
    const opts = r.node.options!.map((o) => {
      const e = enemyById(o.enemyId)!, e2 = o.second ? enemyById(o.second)! : null, foes = e2 ? [e, e2] : [e], art2 = e2 && this.enemyArt(e2);
      const mine = r.co?.vote === (o.elite ? "elite" : "normal"), theirs = !!r.co && mate?.run?.co?.vote === (o.elite ? "elite" : "normal");
      const art = this.enemyArt(e);
      const rw = e.reward;
      return `<div class="route ${o.elite ? "elite" : "normal"} ${mine ? "mine" : ""}">
        <div class="route-art ${e2 ? "two" : ""}">${art ? `<img src="${esc(art)}" alt="">` : ""}${art2 ? `<img src="${esc(art2)}" alt="">` : ""}</div>
        <div class="route-info">
          <div class="enc-tags">${this.tierTag(e, o.elite)}${this.dots(e.difficulty)}</div>
          <h3>${foes.map((x) => esc(x.name)).join(" <small>and</small> ")}</h3><p class="enc-title">${foes.map((x) => esc(x.title)).join(" · ")}</p>
          <p>${esc(e.blurb)}</p>
          <ul class="route-facts"><li>${foes.reduce((n, x) => n + enemyLife(x, easeOf(r, x).lifeDelta), 0)} life${e2 ? " together" : ""} · ${foes.map((x) => esc(x.archetype)).join(" · ")}</li><li>Starts with a land in play${e.tier === "common" ? "" : enemyRelics(e, !!r.co).includes(ABUNDANCE) ? "; draws an extra card and may play an extra land each turn" : "; from its fourth turn it draws an extra card and may play an extra land each turn"}</li><li>Reward: ${esc(this.rewardText(planeOf(r), rw, o.elite))}</li>${foes.map((x) => x.signature ? `<li>${esc(x.signature.name)}: ${esc(x.signature.text)}</li>` : "").join("")}</ul>
          ${theirs ? this.voteNote(`${mate!.name} wants this path.`) : ""}
          <button class="btn ${o.elite ? "danger" : "primary"} big" data-run="route" data-elite="${o.elite ? 1 : 0}" ${mine ? "disabled" : ""}>${mine ? "Your choice" : o.elite ? "Take the elite path" : "Take the safer path"}</button>
        </div>
      </div>`;
    }).join(`<div class="route-or">or</div>`);
    return `<div class="crossroads"><h2>The road forks</h2><p class="hint">A safer road, or a dangerous one with a better reward. Losing a duel ends the run.${r.co ? " You go where you both want to go." : ""}</p><div class="routes">${opts}</div></div>`;
  }

  /** What a fight pays, in words (from its reward configuration). */
  private rewardText(p: Plane, rw: RewardConfig, elite: boolean) {
    const parts = [`${rw.gold[0]}-${rw.gold[1]} gold`];
    if (rw.pack) parts.push(`${/^[aeiou]/i.test(p.rewards.packs[rw.pack].name) ? "an" : "a"} ${p.rewards.packs[rw.pack].name} (${p.rewards.packs[rw.pack].blurb})`);
    if (rw.curated) parts.push(rw.curated === "normal" ? "a pick of 3 strong cards" : rw.curated === "rare" ? "a pick of 3 rares" : "a pick of 3 uncommons, rares or mythics");
    const odds = Object.entries(RELIC_ODDS[elite ? "elite" : "common"]).map(([k, n]) => `${Math.round(100 * n)}% ${{ C: "common", U: "uncommon", R: "rare", L: "legendary" }[k]}`);
    parts.push(`a relic (${odds.join(", ")})`);
    return parts.join(", ");
  }

  /** A spot's name, its kind in words, and what there is to know about it before going there. */
  private spotText(r: Run, s: Spot): { tag: string; name: string; text: string; pic: { name: string; set: string } | null } {
    const p = planeOf(r), kind = s.found ?? s.kind;
    if (kind === "fight" || kind === "elite" || kind === "boss") {
      const e = enemyById(s.enemyId!)!, first = !r.map!.rows.indexOf(r.map!.rows.find((row) => row.includes(s))!);
      const life = enemyLife(e, easeOf({ ...r, step: first ? 0 : 1 }, e).lifeDelta);
      return { tag: kind === "fight" ? "Fight" : kind === "elite" ? "Elite" : "Boss", name: e.name, pic: e.portrait, text: `${life} life · ${e.archetype}.${e.signature ? ` ${e.signature.name}: ${e.signature.text}` : ""} ${kind === "boss" ? "Beat it to leave this plane." : `Reward: ${this.rewardText(p, e.reward, kind === "elite")}.`}` };
    }
    if (kind === "event") { const ev = p.events.find((e) => e.id === s.eventId)!; return { tag: "Event", name: ev.title, pic: ev.art, text: `${EVENT_HINT[ev.category]}.` }; }
    if (kind === "shop") return { tag: "Shop", name: p.shop.title, pic: p.shop.art, text: "Cards, relics, packs and a remedy. Bring gold." };
    if (kind === "rest") return { tag: "Rest", name: "A quiet place", pic: null, text: `Heals up to ${REST} life${r.life >= r.maxLife ? ", but you're at full life right now" : ""}.` };
    if (kind === "train") return { tag: "Training", name: "An old master", pic: null, text: "Trade one of your cards for a stronger one of its colour." };
    if (kind === "treasure") return { tag: "Treasure", name: "A hidden chest", pic: null, text: "Gold and a relic, without a fight." };
    return { tag: "Unknown", name: "Nobody knows", pic: null, text: "An event, a fight, a treasure or a shop. You find out when you get there." };
  }
  /** The plane's map; the spots that can be chosen now are buttons. */
  private mapHtml(r: Run) {
    const m = r.map!, can = mapChoices(r), last = m.rows.length - 1;
    const x = (row: number) => 5 + (row * 89) / last, y = (row: number, s: Spot) => { const all = m.rows[row], even = (all.indexOf(s) + 0.5) / all.length, lane = (s.lane + 0.5) / 5; return s.kind === "boss" ? 48 : 1 + 94 * (0.55 * even + 0.45 * lane) + (((row * 7 + s.lane * 5) % 5) - 2) * 0.9; }; // (between its lane and an even spread, and a little out of line, so it looks drawn by hand)
    // what can still be reached from here
    const open = m.rows.map(() => new Set<number>());
    if (can.length) { can.forEach((i) => open[r.step].add(i)); } else if (r.step <= last && m.at[r.step] != null) m.rows[r.step][m.at[r.step]].to.forEach((i) => open[r.step + 1]?.add(i));
    for (let row = 0; row < last; row++) for (const i of open[row]) for (const j of m.rows[row][i].to) open[row + 1].add(j);
    const went = (row: number, i: number) => m.at[row] === i;
    const lines = m.rows.slice(0, -1).flatMap((row, a) => row.flatMap((s, i) => s.to.map((j) => {
      const t = m.rows[a + 1][j], x1 = x(a), x2 = x(a + 1), mid = (x1 + x2) / 2, cls = went(a, i) && went(a + 1, j) ? "went" : (went(a, i) || open[a].has(i)) && open[a + 1].has(j) ? (went(a, i) && can.includes(j) ? "next" : "open") : "shut";
      return `<path class="${cls}" d="M${x1} ${y(a, s)} C${mid} ${y(a, s)} ${mid} ${y(a + 1, t)} ${x2} ${y(a + 1, t)}"/>`;
    }))).join("");
    const spots = m.rows.flatMap((row, a) => row.map((s, i) => {
      const now = a === r.step && can.includes(i), t = this.spotText(r, s), kind = s.found ?? s.kind, face = kind === "fight" || kind === "elite" || kind === "boss" ? t.pic && artCrop(t.pic.name, t.pic.set) : null;
      const state = went(a, i) ? "went" : now ? "now" : open[a].has(i) ? "open" : "shut";
      return `<button class="spot k-${kind} ${state}" style="left:${x(a)}%;top:${y(a, s)}%" data-spot="${a}.${i}" ${now ? `data-run="spot" data-i="${i}"` : `aria-disabled="true"`} aria-label="${esc(t.tag)}: ${esc(t.name)}"><i>${face ? `<img src="${esc(face)}" alt="">` : icon(kind)}</i>${face && kind !== "boss" ? `<em class="sp-kind">${icon(kind)}</em>` : ""}${state === "went" ? `<b>${icon("flag")}</b>` : ""}<span>${esc(now || kind === "boss" ? t.name : t.tag)}</span></button>`;
    })).join("");
    const p = planeOf(r);
    return `<div class="map-panel">
      <div class="parch" aria-hidden="true"><svg width="0" height="0"><filter id="rough" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="${r.planeNo + 3}"/><feDisplacementMap in="SourceGraphic" scale="22"/></filter></svg><i></i></div>
      <div class="map-title"><h2>${esc(p.name)}</h2><p>${can.length ? (r.step ? "Where next?" : "Where do you begin?") : "The way through this plane"}</p></div>
      <div class="pmap"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${spots}</div>
      <div class="map-note">${this.noteHtml(r, null)}</div></div>`;
  }
  /** Under the map: what's known about the spot that's pointed at. */
  private noteHtml(r: Run, s: Spot | null) {
    if (!s) return `<p class="mn-idle">${mapChoices(r).length ? "Point at a spot to see what's there, and click one of the bright ones to go. There's no way back." : "Point at a spot to see what's there."}</p>`;
    const t = this.spotText(r, s), art = t.pic && artCrop(t.pic.name, t.pic.set);
    return `${art ? `<img src="${esc(art)}" alt="">` : `<i class="k-${s.found ?? s.kind}">${icon(s.found ?? s.kind)}</i>`}<div><span class="tag">${esc(t.tag)}</span><b>${esc(t.name)}</b><p>${esc(t.text)}</p></div>`;
  }
  private point(e: Event) {
    const r = run(), el = (e.target as HTMLElement).closest<HTMLElement>("[data-spot]"), note = this.el.querySelector(".map-note");
    if (!el || !r?.map || !note) return;
    const [row, i] = el.dataset.spot!.split(".").map(Number);
    note.innerHTML = this.noteHtml(r, r.map.rows[row][i]);
  }

  private eventHtml(r: Run) {
    const ev = eventOf(r)!;
    const art = artCrop(ev.art.name, ev.art.set);
    // a relic or curse a choice gives is shown with it (what it does, before you commit)
    const preview = (detail: string) => relicsIn(detail).map((x) => `<span class="ch-relic ${x.curse ? "curse" : relicTone(x)}"><i class="medal">${esc(x.glyph)}${relicPic(x.id)}</i><span><b>${esc(x.name)}</b><small>${esc(/^curse\b/i.test(x.text) ? x.text : `${x.curse ? "Curse" : `${relicRarity(x)} relic`}: ${x.text}`)}</small></span></span>`).join("");
    const choices = eventChoices(r).map((c) => `<button class="choice" data-run="choose" data-id="${esc(c.id)}" ${c.blocked ? "disabled" : ""}>
        <b>${esc(c.label)}</b><span>${esc(c.detail)}</span>${preview(c.detail)}${c.blocked ? `<em>${esc(c.blocked)}</em>` : ""}</button>`).join("");
    return `<div class="event">
      <div class="ev-art">${art ? `<img src="${esc(art)}" alt="">` : ""}</div>
      <div class="ev-info"><span class="tag">Event · ${esc(EVENT_TAG(ev.category))}</span><h2>${esc(ev.title)}</h2><p class="ev-text">${esc(eventText(r))}</p>${r.co ? `<p class="hint">Each of you decides for yourself. The life is shared, and a fight is for both.</p>` : ""}<div class="choices">${choices}</div></div>
    </div>`;
  }

  private cardFace(name: string, cls = "") {
    const url = imageByName(name), c = cardInfo(name);
    return `<div class="rw-face ${cls}" data-name="${esc(name)}">${url ? `<img src="${esc(url)}" alt="${esc(name)}">` : `<span><b>${esc(name)}</b><small>${esc(c?.type ?? "")}</small></span>`}</div>`;
  }
  private cardMeta(name: string, hideOwned = false) {
    const c = cardInfo(name);
    const owned = collectionOf(run()!).get(name) ?? 0;
    return `<small class="rw-meta" title="${POWER_HINT}">${esc(RARITY_NAMES[c?.rarity ?? ""] ?? "")} · ${esc(c?.set ?? "")} · strength ${powerOf(name)}/10${owned && !hideOwned ? ` · you own ${owned}` : ""}</small>`;
  }

  /** Under a card just gained: straight into the deck, in place of its weakest card. */
  private deckBtn(r: Run, name: string) {
    const s = deckSwap(r, name);
    if (s) return `<button class="btn small to-deck ${s.weaker ? "weaker" : ""}" data-run="toDeck" data-name="${esc(name)}" title="${s.out ? `Takes the place of ${esc(s.out)} (strength ${powerOf(s.out)}), which stays in your collection` : "Your deck has room for it"}">${s.out ? `Swap for ${esc(s.out)}` : "Put in deck"}</button>`;
    return deckOf(r).get(name) ? `<small class="in-deck">✓ In your deck</small>` : `<small class="in-deck off">Not your colours</small>`;
  }
  private pendingHtml(r: Run, p: Plane, h: Pending): string {
    switch (h.kind) {
      case "text": {
        const ev = r.node.kind === "event" && !r.queue.slice(1).some((x) => x.kind === "game") ? eventOf(r) : null, art = ev ? artCrop(ev.art.name, ev.art.set) : null;
        if (ev) return `<div class="event"><div class="ev-art">${art ? `<img src="${esc(art)}" alt="">` : ""}</div>
          <div class="ev-info"><span class="tag">Event · ${esc(EVENT_TAG(ev.category))}</span><h2>${esc(h.title)}</h2><p class="ev-text">${esc(h.text)}</p><div class="sel-buttons one"><button class="btn primary big" data-run="ack">Continue</button></div></div></div>`;
        return `<div class="panel-card frame"><h2>${esc(h.title)}</h2><p class="ev-text">${esc(h.text)}</p><div class="sel-buttons one"><button class="btn primary big" data-run="ack">Continue</button></div></div>`;
      }
      case "reward": {
        const boss = h.style === "boss" ? enemyById(h.from) : null;
        const bossArt = boss ? this.enemyArt(boss) : null;
        const cards = h.offer.map((n) => `<button class="reward-card r-${esc(cardInfo(n)?.rarity ?? "C")} ${this.picked.has(n) ? "on" : ""}" data-run="pick" data-name="${esc(n)}">${this.cardFace(n)}${this.cardMeta(n)}</button>`).join("");
        const one = h.pick === 1 && this.picked.size === 1 ? [...this.picked][0] : null, swap = one && deckSwap(r, one, 1);
        const tag = h.style === "boss" ? "Boss reward" : h.style === "curated" ? (h.tier === "elite" ? "Elite prize" : "Curated pick") : "Reward";
        return `<div class="panel-card reward s-${h.style ?? "plain"} t-${h.tier ?? "normal"}">
          ${bossArt ? `<div class="rw-boss"><img src="${esc(bossArt)}" alt=""></div>` : ""}
          <span class="tag">${tag}</span>
          <h2>${esc(h.title)}</h2>
          <p>${boss ? `${esc(boss.name)} is defeated and your life is ${r.life < r.maxLife ? "up" : "back"} to ${r.life}. ` : ""}${h.gold ? `You found <b>${h.gold} gold</b>. ` : ""}${h.offer.length ? `Choose ${h.pick === 1 ? "one card" : `${h.pick} cards`}: it joins your collection for the rest of the run, and can go into your deck right away.` : "No card this time."}</p>
          <div class="reward-cards">${cards}</div>
          <div class="sel-buttons"><button class="btn big" data-run="skip">Skip</button><button class="btn primary big" data-run="take" ${this.picked.size === Math.min(h.pick, h.offer.length) ? "" : "disabled"}>Take ${this.picked.size > 1 ? "these" : "this card"}</button>${swap ? `<button class="btn primary big" data-run="takeToDeck">Take and ${swap.out ? `swap for ${esc(swap.out)}` : "put in deck"}</button>` : ""}</div>
        </div>`;
      }
      case "game": return gameHtml(h.title, h.game, { life: r.life, gold: r.gold });
      case "pack": case "startPack": return this.packHtml(r, p, h);
      case "deck": {
        const deck = deckOf(r), spells = [...deck].filter(([n]) => !isBasic(n)), count = spells.reduce((a, [, n]) => a + n, 0);
        if (r.planeNo) {
          const min = minDeckOf(r), now = total(deck);
          return `<div class="panel-card first-deck frame">
            <span class="tag">Act ${r.planeNo + 1} · ${esc(planeOf(r).name)}</span><h2>Your deck grows to ${min} cards</h2>
            <p>From here on you need a deck of at least <b>${min} cards</b>. Yours has ${now}, so add ${min - now} more. You own ${total(collectionOf(r))} cards, and basic lands are free.</p>
            <div class="reward-cards">${[...collectionOf(r)].filter(([n, k]) => !isBasic(n) && k > (deck.get(n) ?? 0)).map(([n]) => n).sort((a, b) => powerOf(b) - powerOf(a)).slice(0, 6).map((n) => this.cardFace(n, "small")).join("")}</div>
            <p class="hint">The strongest cards you own that aren't in your deck yet.</p>
            <div class="sel-buttons"><button class="btn big" data-run="fillDeck">Fill it up for me</button><button class="btn primary big" data-run="deck">Build my deck</button></div>
          </div>`;
        }
        const best = spells.map(([n]) => n).sort((a, b) => powerOf(b) - powerOf(a)).slice(0, 6);
        return `<div class="panel-card first-deck frame">
          <span class="tag">Your packs are open</span><h2>Build your deck</h2>
          <p>You own <b>${total(collectionOf(r))} cards</b>. A deck of ${total(deck)} is laid out for you: ${count} spells and ${total(deck) - count} lands. Play it as it is, or change it.</p>
          <div class="reward-cards">${best.map((n) => this.cardFace(n, "small")).join("")}</div>
          <div class="sel-buttons"><button class="btn big" data-run="ackDeck">Play this deck</button><button class="btn primary big" data-run="deck">Build my deck</button></div>
        </div>`;
      }
      case "relic": {
        const x = relicById(h.id);
        if (!x) return `<div class="panel-card"><p>…</p><div class="sel-buttons one"><button class="btn primary big" data-run="ackRelic">Continue</button></div></div>`;
        const from = enemyById(h.from);
        const tag = h.tier === "boss" ? "Boss relic" : h.tier === "elite" ? "Elite relic" : "Relic";
        return `<div class="panel-card relic-reveal t-${h.tier} ${relicTone(x)}">
          <span class="tag">${tag} · <b class="rarity">${relicRarity(x)}</b></span>
          <div class="rr-stage"><i class="rr-rays"></i><div class="medal rr-medal">${esc(x.glyph)}${relicPic(x.id)}</div></div>
          <h2>${esc(x.name)}</h2>
          <p class="rr-text">${esc(x.text)}</p>
          <small class="hint">${from ? `Claimed from ${esc(from.name)}. ` : ""}It works for the rest of the run${x.maxLife ? `; your maximum life is now ${r.maxLife}` : ""}.</small>
          <div class="sel-buttons one"><button class="btn primary big" data-run="ackRelic">Continue</button></div>
        </div>`;
      }
      case "pickCollection": {
        const names = pickable(r, h).sort((a, b) => powerOf(a) - powerOf(b) || a.localeCompare(b));
        const col = collectionOf(r), deck = deckOf(r);
        const verb = { remove: "Remove", sell: `Sell (${h.goldEach} gold each)`, duplicate: "Copy", upgrade: "Trade up", bury: "Leave it here" }[h.purpose];
        const grid = names.map((n) => `<button class="pick-card ${this.picked.has(n) ? "on" : ""}" data-run="pick" data-name="${esc(n)}">${this.cardFace(n)}<small>${col.get(n)}× owned${deck.get(n) ? ` · ${deck.get(n)} in deck` : ""} · <span title="${POWER_HINT}">strength ${powerOf(n)}/10</span></small></button>`).join("");
        return `<div class="panel-card pick frame">
          <h2>${esc(h.title)}</h2>
          <p>${h.purpose === "upgrade" ? "The card leaves your collection and a stronger card of its colour takes its place." : h.purpose === "duplicate" ? "You gain two more copies of it." : h.purpose === "bury" ? "The card leaves your collection. Your next run can find it in a hollow tree." : `Choose up to ${h.count}. ${h.spare ? "Only spare copies are shown, so your deck stays as it is." : ""}${h.price ? `This costs ${h.price} gold.` : ""}`}</p>
          <div class="pick-grid scroll">${grid || `<p class="hint">No card fits.</p>`}</div>
          <div class="sel-buttons">${h.mandatory && names.length ? "" : `<button class="btn big" data-run="pickSkip">Never mind</button>`}<button class="btn primary big" data-run="pickDone" ${this.picked.size ? "" : "disabled"}>${verb} ${this.picked.size || ""}</button></div>
        </div>`;
      }
      case "shop": {
        const cards = h.cards.map((c) => `<div class="shop-item r-${esc(cardInfo(c.name)?.rarity ?? "C")} ${c.sold ? "sold" : ""}">${c.was && !c.sold ? `<i class="deal">Half price</i>` : ""}${this.cardFace(c.name)}${this.cardMeta(c.name)}${this.priceBtn(r, "buy", c.price, c.sold, `data-name="${esc(c.name)}"`, c.was)}${c.sold ? this.deckBtn(r, c.name) : ""}</div>`).join("");
        if (h.full) return this.shopHtml(r, p, h, h.full, cards);
        const rel = h.relics[0], rl = rel && relicById(rel.id);
        return `<div class="panel-card shop">
          <h2>${esc(h.title)}</h2><p>You have <b>${r.gold} gold</b>.</p>
          <div class="shop-cards">${cards}</div>
          <div class="shop-extra">
            ${rl ? `<div class="shop-relic ${rel.sold ? "sold" : ""}">${this.relicCardHtml(rl, `${relicRarity(rl)} relic`)}${this.priceBtn(r, "buyRelic", rel.price, rel.sold, `data-id="${esc(rel.id)}"`)}</div>` : ""}
            ${h.removal != null ? `<div class="shop-relic"><div class="relic-card"><div class="medal">✂${relicPic("service_remove")}</div><div><span class="tag">Service</span><b>Take a card off your hands</b><p>Remove a card from your collection.</p></div></div><button class="btn small" data-run="buyRemoval" ${r.gold < h.removal ? "disabled" : ""}>${icon("gold")} ${h.removal}</button></div>` : ""}
          </div>
          <div class="sel-buttons one"><button class="btn primary big" data-run="leaveShop">Leave the shop</button></div>
        </div>`;
      }
      case "planeSelect": {
        const mate = r.co ? this.hooks.friend() : null;
        return `<div class="travel"><header class="scene-head"><div><span class="tag">${esc(p.name)} is conquered</span><h1>Where next?</h1><p>${r.planeNo + 2 >= PLANES_PER_RUN ? "This is the last plane of your run." : "Choose the second of your three planes."} Everything you own comes with you, and your deck will need at least ${minDeckOf(r, 1)} cards.${r.co ? " You travel on when you both choose the same plane." : ""}</p></div></header>
          ${worldsHtml(h.destinations.map((id) => planeById(id)!), 'data-run="plane"', (id) => ({ mine: r.co?.vote === id, theirs: !!r.co && mate?.run?.co?.vote === id, whose: `${mate?.name}'s choice` }))}</div>`;
      }
    }
  }

  // ---- the plane's shop -------------------------------------------------------------------------------------------
  private priceBtn(r: Run, act: string, price: number, sold: boolean, attrs = "", was?: number) {
    const can = !sold && r.gold >= price;
    return `<button class="btn small price ${can ? "primary" : ""}" data-run="${act}" ${attrs} ${can ? "" : "disabled"} ${!sold && !can ? `title="You need ${price - r.gold} more gold"` : ""}>${sold ? "Sold" : `${was ? `<s>${was}</s> ` : ""}${icon("gold")} ${price}`}</button>`;
  }
  private shopHtml(r: Run, p: Plane, h: Extract<Pending, { kind: "shop" }>, f: ShopFull, cards: string) {
    const art = artCrop(p.shop.art.name, p.shop.art.set);
    const row = (icon: string, name: string, text: string, btn: string, sold = false, note = "") => `<div class="ware ${sold ? "sold" : ""}">${icon}<div><b>${esc(name)}</b>${note}<p>${esc(text)}</p></div>${btn}</div>`;
    const medal = (g: string, id: string, tone = "") => `<div class="medal ${tone}">${esc(g)}${relicPic(id)}</div>`;
    const packs = f.packs.map((x) => {
      const cfg = p.rewards.packs[x.tier], a = artCrop(cfg.art.name, cfg.art.set);
      return row(`<span class="ware-pack t-${x.tier}">${a ? `<img src="${esc(a)}" alt="">` : ""}</span>`, cfg.name, cfg.blurb, this.priceBtn(r, "buyPack", x.price, x.sold, `data-id="${x.tier}"`), x.sold);
    }).join("");
    const relics = h.relics.map((x) => { const rl = relicById(x.id); return rl ? row(medal(rl.glyph, rl.id, relicTone(rl)), rl.name, rl.text, this.priceBtn(r, "buyRelic", x.price, x.sold, `data-id="${esc(x.id)}"`), x.sold, `<i class="rarity ${relicTone(rl)}">${relicRarity(rl)}</i>`) : ""; }).join("");
    const full = r.life >= r.maxLife;
    const heal = row(medal("♥", "service_heal"), p.shop.remedy.name, full && !f.heal.sold ? "You're at full life." : `Heal ${f.heal.life}. ${p.shop.remedy.text}`,
      full && !f.heal.sold ? `<button class="btn small price" disabled>${icon("gold")} ${f.heal.price}</button>` : this.priceBtn(r, "buyHeal", f.heal.price, f.heal.sold), f.heal.sold);
    const sell = row(medal("⚖", "service_sell"), "Sell spare cards", f.sell.left ? `${f.sell.each} gold each, ${f.sell.left} at most.` : "The keeper has bought enough.",
      `<button class="btn small price" data-run="sellCards" ${f.sell.left ? "" : "disabled"}>Sell</button>`, !f.sell.left);
    return `<div class="shop-room">
      <div class="shop-keeper">
        ${art ? `<img src="${esc(art)}" alt="">` : ""}
        <div class="sk-text"><span class="tag">Shop</span><h2>${esc(h.title)}</h2><p class="sk-say">${f.note ? esc(f.note) : esc(p.shop.greeting)}</p>
          <div class="sk-gold"><small>Your gold</small><b>${icon("gold")} ${r.gold}</b></div>
          <button class="btn primary big" data-run="leaveShop">Leave the shop</button></div>
      </div>
      <div class="shop-wares">
        <div class="shop-row"><span class="tag">Cards</span><button class="btn small" data-run="reroll" title="Other cards and other relics" ${r.gold < f.reroll ? "disabled" : ""}>${icon("reroll")} Show me others · ${icon("gold")} ${f.reroll}</button></div>
        <div class="shop-cards">${cards}</div>
        <span class="tag">Relics</span><div class="ware-row relics">${relics || `<p class="hint">You own every relic on this shelf.</p>`}</div>
        <span class="tag">Boosters and services</span><div class="ware-row">${packs}${heal}${sell}</div>
      </div>
    </div>`;
  }

  // ---- boosters -------------------------------------------------------------------------------------------------
  /** Sealed: the plane's wrapper, click to open. Open: the cards turn over one by one, rarest last. */
  private wrapOf(p: Plane, h: AnyPack): PackWrap { return h.kind === "startPack" ? h.wrap : { ...p.rewards.packs[h.tier], label: p.name }; }
  private packHtml(r: Run, p: Plane, h: AnyPack) {
    const cfg = this.wrapOf(p, h), start = h.kind === "startPack", tier = h.kind === "startPack" ? "start" : h.tier;
    if (this.packOpenedAt == null) {
      const art = artCrop(cfg.art.name, cfg.art.set);
      return `<div class="panel-card pack-panel">
        <span class="tag">${h.kind === "startPack" ? `Starting pack ${h.no} of ${h.of}` : h.found ? (r.node.kind === "shop" ? "Shop" : "Event") : "Victory"}</span><h2>${esc(h.kind === "startPack" ? cfg.name : h.title)}</h2>
        <p>${h.kind === "startPack" ? (h.no === 1 ? "Your signature cards are packed. The rest of your deck comes out of these boosters, and they're different every run." : "Its cards join your collection.") : `${h.gold ? `You found <b>${h.gold} gold</b> and a booster.` : `${/^[aeiou]/i.test(cfg.name) ? "An" : "A"} ${esc(cfg.name)}.`} Its cards go straight into your collection.`}</p>
        <button class="booster t-${tier}" data-run="openPack" title="Open the pack">
          <span class="bw-art">${art ? `<img src="${esc(art)}" alt="">` : ""}</span><span class="bw-foil"></span>
          <span class="bw-label"><small>${esc(cfg.label)}</small><b>${esc(cfg.name)}</b><em>${esc(cfg.blurb)}</em></span>
          ${tier === "elite" ? `<span class="bw-seal">✦</span>` : ""}
        </button>
        <div class="sel-buttons one"><button class="btn primary big" data-run="openPack">Open the pack</button></div>
      </div>`;
    }
    const anim = !reducedMotion() && Date.now() - this.packOpenedAt < PACK_TEAR + h.cards.length * PACK_STEP + 700;
    const cards = h.cards.map((n, i) => `<div class="pack-card r-${esc(cardInfo(n)?.rarity ?? "C")} ${anim ? "anim" : ""}" style="--i:${i}">${this.cardFace(n)}${this.cardMeta(n, start)}${start || anim ? "" : this.deckBtn(r, n)}</div>`).join("");
    const best = h.cards.map((n) => cardInfo(n)?.rarity).filter((x) => x === "R" || x === "M").length;
    return `<div class="panel-card pack-panel opened t-${tier}" ${anim ? `data-run="skipPack"` : ""} style="--tear:${PACK_TEAR}ms;--step:${PACK_STEP}ms">
      <span class="tag">${esc(cfg.name)}${h.kind === "startPack" ? ` · ${h.no} of ${h.of}` : ""}</span><h2>${best ? `${best === 1 ? "A rare" : `${best} rares`} in the pack` : "Your new cards"}</h2>
      <p>These ${h.cards.length} cards joined your collection.${anim ? ` <span class="hint">Click to reveal them all.</span>` : ""}</p>
      <div class="pack-cards">${anim ? this.tornWrapper(cfg, tier) : ""}${cards}</div>
      <div class="sel-buttons one"><button class="btn primary big" data-run="ackPack">${h.kind !== "startPack" ? "Continue" : h.no < h.of ? "Next pack" : "To your deck"}</button></div>
    </div>`;
  }
  /** The wrapper tearing open and falling away while the first card comes out. */
  private tornWrapper(cfg: PackWrap, tier: string) {
    const art = artCrop(cfg.art.name, cfg.art.set);
    const half = (side: string) => `<span class="pt-half ${side}">${art ? `<img src="${esc(art)}" alt="">` : ""}</span>`;
    return `<div class="pack-torn t-${tier}" aria-hidden="true">${half("top")}${half("bottom")}</div>`;
  }
  private openPack(h: AnyPack) {
    this.packOpenedAt = Date.now();
    sfx("pack");
    if (reducedMotion()) return;
    h.cards.forEach((n, i) => {
      const rar = cardInfo(n)?.rarity;
      this.packTimers.push(window.setTimeout(() => sfx(rar === "M" ? "mythic" : rar === "R" ? "rare" : "reveal"), PACK_TEAR + i * PACK_STEP + 150));
    });
  }
  private clearPackTimers() { for (const t of this.packTimers) clearTimeout(t); this.packTimers = []; }

  private resultHtml(r: Run, p: Plane) {
    const won = r.result === "won";
    const story = r.story.map((s) => `<li>${esc(s)}</li>`).join("");
    const s = r.stats;
    const best = [...collectionOf(r).keys()].filter((n) => !isBasic(n)).sort((a, b) => powerOf(b) - powerOf(a)).slice(0, 6);
    return `<div class="panel-card result ${won ? "won" : "lost"}">
      <span class="tag">${won ? (r.visited.length > 1 ? `${r.visited.length} planes conquered` : "Plane conquered") : "The run is over"}</span>
      <h2>${won ? `${esc(r.visited.map((id) => planeById(id)?.name).join(", ").replace(/, ([^,]*)$/, " and $1"))} ${r.visited.length > 1 ? "are" : "is"} yours` : "Defeated"}</h2>
      <p>${won ? `Three planes, three bosses, and you're still standing. Every act has another plane to offer, so the next run can take a different road.` : r.co ? "Your collections are lost with you. The next run starts with your signature cards and five new packs each." : "Your collection is lost with you. The next run starts with your signature cards and five new packs."}</p>
      ${this.newsHtml(r)}
      <div class="facts four"><div><span>Duels won</span><b>${s.fights}</b></div><div><span>Elites</span><b>${s.elites}</b></div><div><span>Cards gained</span><b>${s.cards}</b></div><div><span>Gold earned</span><b>${s.gold}</b></div></div>
      <div class="result-best"><span class="tag">Your strongest cards</span><div class="reward-cards">${best.map((n) => this.cardFace(n, "small")).join("")}</div></div>
      <div class="story scroll"><span class="tag">The story of this run</span><ol>${story}</ol></div>
      <div class="sel-buttons one"><button class="btn primary big" data-run="newRun">${r.co ? "Play again together" : "New run"}</button></div>
    </div>`;
  }

  /** What the run opened for the next ones. */
  private newsHtml(r: Run) {
    const n = r.news, ch = CHARACTERS.find((c) => c.id === r.charId)!;
    if (!n || (!n.level && !n.feats.length)) return "";
    const level = n.level ? `<div class="news"><i class="news-mark">${icon("level")} ${n.level}</i><div><span class="tag">Challenge level ${n.level} opened for ${esc(ch.name)}</span><b>${esc(LEVELS[n.level].name)}</b><p>${esc(LEVELS[n.level].text)}</p></div></div>` : "";
    const feats = n.feats.map((id) => FEATS.find((f) => f.id === id)!).filter(Boolean).map((f) => { const a = sleeveArt(f), art = artCrop(a.name, a.set); return `<div class="news"><i class="news-sleeve">${art ? `<img src="${esc(art)}" alt="">` : ""}</i><div><span class="tag">Feat · new card sleeve</span><b>${esc(f.name)}</b><p>${esc(f.text)}</p></div></div>`; }).join("");
    return `<div class="news-row">${level}${feats}</div>`;
  }

  // ---- clicks ---------------------------------------------------------------------------------------------------
  /** A purchase: its sound, or why it didn't work. */
  private shopping(why: string | null, sound?: Sfx) { if (why) this.hooks.toast(why); else if (sound) sfx(sound); }
  private click(e: MouseEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-run]");
    const r = run();
    if (!t || !r) return;
    const d = t.dataset.run!;
    const h = r.queue[0];
    switch (d) {
      case "deck": return this.hooks.deck();
      case "abandon": return this.hooks.abandon();
      case "leave": return this.hooks.leave();
      case "newRun": return this.hooks.newRun();
      case "fight": return this.hooks.fight();
      case "route": chooseRoute(r, t.dataset.elite === "1"); break;
      case "spot": sfx("click"); chooseSpot(r, Number(t.dataset.i)); break;
      case "map": this.mapOpen = !this.mapOpen; break;
      case "choose": chooseEvent(r, t.dataset.id!); break;
      case "ack": ackText(r); break;
      case "gameMove": { const g = h?.kind === "game" ? h.game : null, life = r.life; if (!g || !playMove(r, t.dataset.move!)) return; gameSound(life, g, r.life, t.dataset.move!); break; }
      case "gameDone": leaveGame(r); break;
      case "pick": {
        const n = t.dataset.name!;
        const max = h?.kind === "reward" ? h.pick : h?.kind === "pickCollection" ? h.count : 1;
        if (this.picked.has(n)) this.picked.delete(n);
        else { if (max === 1) this.picked.clear(); if (this.picked.size < max) this.picked.add(n); }
        break;
      }
      case "take": takeReward(r, [...this.picked]); break;
      case "takeToDeck": { const n = [...this.picked][0]; takeReward(r, [n]); const say = putInDeck(r, n); if (say) this.hooks.toast(say, true); break; }
      case "toDeck": { const say = putInDeck(r, t.dataset.name!); if (say) { sfx("draw"); this.hooks.toast(say, true); } break; }
      case "skip": takeReward(r, []); break;
      case "openPack": if ((h?.kind === "pack" || h?.kind === "startPack") && this.packOpenedAt == null) this.openPack(h); break;
      case "skipPack": if ((e.target as HTMLElement).closest("[data-run='ackPack']")) return; this.packOpenedAt = 0; this.clearPackTimers(); break;
      case "ackPack": ackPack(r); break;
      case "ackDeck": ackDeck(r); break;
      case "fillDeck": {
        const ch = CHARACTERS.find((c) => c.id === r.charId)!, was = total(deckOf(r));
        setDeck(r, filledDeck(r, ch));
        this.hooks.toast(`${total(deckOf(r)) - was} cards added. Your deck has ${total(deckOf(r))}.`, true);
        ackDeck(r);
        break;
      }
      case "ackRelic": ackRelic(r); break;
      case "pickDone": { const why = resolvePick(r, [...this.picked]); if (why) this.hooks.toast(why); break; }
      case "pickSkip": resolvePick(r, []); break;
      case "buy": this.shopping(buy(r, { card: t.dataset.name }), "draw"); break;
      case "buyRelic": this.shopping(buy(r, { relic: t.dataset.id }), "relic"); break;
      case "buyRemoval": this.shopping(buy(r, { removal: true })); break;
      case "buyPack": this.shopping(buy(r, { pack: t.dataset.id as "normal" | "elite" })); break;
      case "buyHeal": this.shopping(buy(r, { heal: true }), "gain"); break;
      case "sellCards": this.shopping(buy(r, { sell: true })); break;
      case "reroll": this.shopping(buy(r, { reroll: true }), "reveal"); break;
      case "leaveShop": leaveShop(r); break;
      case "plane": choosePlane(r, t.dataset.id!); if (r.co) break; return this.hooks.arrived();
      default: return;
    }
    if (document.body.dataset.screen === "run") this.render();
  }
}

/** Every picture the run screen may need for this plane (preloaded at start). */
export function planeImages(p: Plane): { name: string; set: string; num?: string }[] {
  const es = [...p.commonEnemies, ...p.eliteEnemies, ...p.bosses];
  // in the order they're needed: cards are looked up 75 at a time
  return [p.art, ...es.map((e) => e.portrait), ...Object.values(p.environments).map((e) => e.art), ...p.events.map((e) => e.art), p.shop.art, p.rewards.packs.normal.art, p.rewards.packs.elite.art, ...tokenPrints(p.cardSets.map((s) => "T" + s)), ...es.flatMap((e) => e.deck.cards.map((c) => ({ name: c.name, set: c.setCode ?? "" })))];
}
export const isCreatureName = (n: string) => majorType(cardInfo(n)?.type ?? "") === "Creature";
