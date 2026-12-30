// The run screen: the current plane and everything between duels. It draws the run's state (run.ts) and sends the
// player's choices back to it; main.ts only switches screens and runs the duels.
//   header: who, life, gold, deck/collection, relics, curses · the plane's banner and its path of steps ·
//   the panel for what's in front of the player: a result, something waiting in the queue (event outcome, reward,
//   shop, a choice from the collection, the boss reward, the next plane), the next fight, the normal/elite
//   choice, or an event.
import { imageByName, artCrop, relicPic } from "./cardimg.ts";
import { cardInfo, powerOf, total, majorType, RARITY_NAMES, isBasic } from "./cards.ts";
import { relicById, relicsIn, relicRarity, relicTone, type Relic } from "./relics.ts";
import { CHARACTERS } from "./characters.ts";
import { planeById, enemyById, PLANES_PER_RUN, type Plane, type Enemy } from "./planes/index.ts";
import type { StepKind, RewardConfig } from "./planes/types.ts";
import { enemyLife, easeOf, PLAYER,
  run, planeOf, collectionOf, deckOf, fightEnemy, eventOf, eventChoices, chooseEvent, chooseRoute, takeReward, resolvePick,
  pickable, buy, leaveShop, choosePlane, ackText, ackPack, ackDeck, ackRelic, openingPacks, deckSizeOk, minDeckOf, filledDeck, setDeck, type Run, type Pending, type ShopFull, headStartText,
  RELIC_ODDS,
} from "./run.ts";
import type { PackWrap } from "./startpacks.ts";
import { tokenPrints } from "./tokens.ts";
import { sfx, type Sfx } from "./sound.ts";
import { reducedMotion } from "./motion.ts";
import { doingText, stageOf } from "./cooprun.ts";

/** The partner, when the run is played with a friend. */
export interface Partner { name: string; portrait: { name: string; set: string } | null; run: Run | null; away: boolean; /** What's wrong with the line. */ trouble: string | null }

/** Booster reveal timing (ms): the pack tears, then one card after another. CSS reads the same numbers. */
const PACK_TEAR = 450, PACK_STEP = 320;

type AnyPack = Extract<Pending, { kind: "pack" | "startPack" }>;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COLOR_GLYPH: Record<string, string> = { W: "☀", U: "💧", B: "💀", R: "🔥", G: "🌳" };
const STEP_LABEL: Record<StepKind, string> = { fight: "Encounter", event: "Event", choice: "Crossroads", shop: "Shop", boss: "Boss", bossReward: "Boss reward", next: "Next plane" };
const STEP_GLYPH: Record<StepKind, string> = { fight: "⚔", event: "✦", choice: "⑂", shop: "◉", boss: "☠", bossReward: "★", next: "⟿" };

export class RunScreen {
  /** Picks on the current panel (reward cards, collection cards), and "take the relic" on a reward. */
  private picked = new Set<string>();
  private panelKey = "";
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
    toast: (m: string) => void;
    /** With a friend: who they are and what they're doing. */
    friend: () => Partner | null;
    /** Leaves the table; the run is kept. */
    leave: () => void;
  }) {
    el.addEventListener("click", (e) => this.click(e));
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

  render() {
    const r = run();
    if (!r) { this.el.innerHTML = ""; return; }
    const p = planeOf(r);
    const key = `${r.planeId}|${r.step}|${r.queue.length}|${r.queue[0]?.kind}|${r.fight?.enemyId}|${r.result}`;
    if (key !== this.panelKey) {
      this.panelKey = key; this.picked.clear(); this.packOpenedAt = null; this.clearPackTimers();
      const h = r.queue[0];
      if (h?.kind === "relic") sfx(h.tier === "boss" ? "bossRelic" : "relic");
      if (h?.kind === "reward" && h.style === "boss") sfx("victory");
    }
    this.friendSeen = r.co ? this.friendKey() : "";
    this.el.style.setProperty("--accent", p.accent);
    this.el.classList.toggle("opening", openingPacks(r)); // the starting packs get the whole screen
    this.el.classList.toggle("shopping", r.queue[0]?.kind === "shop" && !!r.queue[0].full);
    // an event takes the whole screen, and so does what comes of it
    this.el.classList.toggle("eventing", !r.result && r.node.kind === "event" && !r.fight && (r.queue[0] ? r.queue[0].kind === "text" : !r.node.done));
    const art = artCrop(p.art.name, p.art.set);
    this.el.innerHTML = `
      <div class="plane-bg">${art ? `<img src="${esc(art)}" alt="">` : ""}</div>
      ${this.headHtml(r)}${r.co ? this.friendHtml(r) : ""}
      <div class="plane-banner">
        <div><span class="tag">Plane ${r.planeNo + 1}</span><h1>${esc(p.name)}</h1><p>${esc(p.tagline)}</p></div>
        ${this.relicChip(p.modifier, "plane")}
      </div>
      ${this.pathHtml(r, p)}
      <div class="run-body">${this.panelHtml(r, p)}</div>`;
  }

  // ---- header ---------------------------------------------------------------------------------------------------
  private lifeHtml(r: Run) { return `<span class="run-life ${r.life <= 5 ? "hurt" : ""}" title="${r.co ? "The life you two share" : "Life"} (carries over between duels)">♥ ${r.life}<small>/${r.maxLife}</small></span>`; }
  /** What the partner has and does. */
  private friendHtml(r: Run) {
    const f = this.hooks.friend(), them = f?.run, art = f?.portrait && artCrop(f.portrait.name, f.portrait.set);
    if (!f) return "";
    const relics = [...(them?.relics ?? []), ...(them?.curses ?? [])].map(relicById).filter((x): x is Relic => !!x).map((x) => `<i class="co-relic ${x.curse ? "curse" : relicTone(x)}" title="${esc(x.name)}: ${esc(x.text)}">${esc(x.glyph)}${relicPic(x.id)}</i>`).join("");
    const waits = !f.away && !!them && !r.result && !!stageOf(them) && !stageOf(r);
    return `<div class="co-bar ${f.away ? "away" : ""} ${waits ? "waits" : ""}">${art ? `<img src="${esc(art)}" alt="">` : ""}<b>${esc(f.name)}</b>
      <span class="co-doing">${f.away ? esc(f.trouble ?? "Not at the table right now. Your run is kept.") : them ? esc(doingText(them)) : "…"}</span>
      ${them ? `<span class="run-gold" title="Their gold">◉ ${them.gold}</span><span class="co-deck">${total(deckOf(them))} <small>in deck</small></span>` : ""}<span class="co-relics">${relics}</span>${r.result ? "" : `<button class="btn small" data-run="abandon" title="Ends the run for both of you">End run</button>`}</div>`;
  }
  private headHtml(r: Run) {
    const ch = CHARACTERS.find((c) => c.id === r.charId)!;
    const portrait = artCrop(ch.portrait.name, ch.portrait.set);
    const deck = total(deckOf(r)), coll = total(collectionOf(r));
    const relics = r.relics.map(relicById).filter((x): x is Relic => !!x).map((x) => this.relicChip(x, "relic")).join("");
    const curses = r.curses.map(relicById).filter((x): x is Relic => !!x).map((x) => this.relicChip(x, "curse")).join("");
    const opening = openingPacks(r); // don't give away what's still in the packs
    return `<div class="run-head">
      <div class="run-who">${portrait ? `<img src="${esc(portrait)}" alt="">` : ""}<div><h2>${esc(ch.name)}</h2><p>${esc(ch.tagline)}</p></div></div>
      <div class="run-stats">
        ${this.lifeHtml(r)}
        <span class="run-gold" title="Gold">◉ ${r.gold}</span>
        <span class="run-deck" title="Active deck / collection">${opening ? `<small>opening your packs</small>` : `${deck}${deck < minDeckOf(r) ? `<small>/${minDeckOf(r)}</small>` : ""} <small>in deck</small> · ${coll} <small>owned</small>`}</span>
      </div>
      <div class="run-relics ${r.relics.length + r.curses.length > 4 ? "many" : ""}">${relics}${curses}</div>
      <div class="run-buttons">
        <button class="btn" data-run="deck" ${opening || r.result ? "disabled" : ""}>Collection & deck</button>
        ${r.co ? `<button class="btn" data-run="leave" title="${r.result ? "" : "The run is kept: continue it from the main menu"}">${r.result ? "Main menu" : "Leave"}</button>` : `<button class="btn" data-run="abandon">${r.result ? "Main menu" : "Abandon run"}</button>`}
      </div>
    </div>`;
  }

  private relicChip(x: Relic, kind: "relic" | "curse" | "plane" | "signature") {
    return `<span class="rchip k-${kind} ${relicTone(x)}" title="${esc(x.name)}${relicRarity(x) ? ` (${relicRarity(x)})` : ""}: ${esc(x.text)}"><i>${esc(x.glyph)}${relicPic(x.id)}</i><b>${esc(x.name)}</b></span>`;
  }

  // ---- the plane's path -------------------------------------------------------------------------------------------
  private pathHtml(r: Run, p: Plane) {
    const nodes = p.steps.map((kind, i) => {
      const state = i < r.step || (i === r.step && r.node.done && !r.queue.length && !r.fight) ? "done" : i === r.step ? "now" : "later";
      let sub = "";
      if (i === r.step && r.node.enemyId) sub = enemyById(r.node.enemyId)?.name ?? "";
      else if (i === r.step && r.node.eventId) sub = eventOf(r)?.title ?? "";
      else if (i === r.step && kind === "choice") sub = "Normal or elite";
      else if (kind === "boss" && p.bosses.length === 1) sub = p.bosses[0].name; // the boss is known from the start
      else if (i <= r.step && r.trail[i]) sub = r.trail[i];
      const boss = kind === "boss" ? p.bosses[0] : null;
      const art = boss && p.bosses.length === 1 ? artCrop(boss.portrait.name, boss.portrait.set) : null;
      return `<div class="pnode ${state} k-${kind}">
        <div class="pn-ring">${art ? `<img src="${esc(art)}" alt="">` : `<span>${STEP_GLYPH[kind]}</span>`}${state === "done" ? `<b class="tick">✓</b>` : ""}</div>
        <span class="pn-k">${STEP_LABEL[kind]}</span><small>${esc(sub)}</small>
      </div>${i < p.steps.length - 1 ? `<i class="plink ${i < r.step ? "done" : ""}"></i>` : ""}`;
    }).join("");
    return `<div class="ppath">${nodes}</div>`;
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
    return `<div class="panel-card co-wait"><h2>Waiting for ${esc(f?.name ?? "your friend")}</h2>
      <p>${f?.away ? "They're not at the table right now. You go on together when they're back." : f?.run ? `${esc(doingText(f.run))}. You go on together as soon as you're both done.` : "You go on together as soon as you're both done."}${r.co!.wants ? " Then a fight awaits you both." : ""}</p>
      <div class="sel-buttons one"><button class="btn big" data-run="deck">Collection & deck</button></div></div>`;
  }
  /** What the partner says to something both have to agree on. */
  private voteNote(text: string | null) { return text ? `<p class="co-note">${esc(text)}</p>` : ""; }

  private enemyArt(e: Enemy) { return artCrop(e.portrait.name, e.portrait.set); }
  private tierTag(e: Enemy, elite: boolean) {
    return e.tier === "boss" ? `<span class="tier boss">Boss</span>` : elite || e.tier === "elite" ? `<span class="tier elite">Elite</span>` : `<span class="tier">Encounter</span>`;
  }
  private dots(n: number) { return `<span class="diff" title="Difficulty ${n} of 5">${"●".repeat(n)}${"○".repeat(5 - n)}</span>`; }

  private encounterHtml(r: Run, p: Plane) {
    const f = r.fight!, e = fightEnemy(r)!;
    const art = this.enemyArt(e);
    const e2 = f.second ? enemyById(f.second.enemyId)! : null, foes = e2 ? [e, e2] : [e], art2 = e2 && this.enemyArt(e2);
    const life = enemyLife(e, f.lifeDelta) + (e2 ? enemyLife(e2, f.second!.lifeDelta) : 0);
    const mate = r.co ? this.hooks.friend() : null, mateReady = mate?.run?.co?.vote === "fight" && mate.run.co.seq === r.co!.seq, iAmReady = r.co?.vote === "fight";
    const extras = foes.flatMap((x) => [x.signature, ...(x.curses ?? [])]).filter((x): x is Relic => !!x).map((x) => `<div class="relic-card ${x.curse ? "curse" : "sig"}"><div class="medal">${esc(x.glyph)}${relicPic(x.id)}</div><div><span class="tag">${x.curse ? "Curse" : "Signature ability"}</span><b>${esc(x.name)}</b><p>${esc(x.text)}</p></div></div>`).join("");
    const myLife = r.life + r.relics.concat(r.curses, mate?.run ? [...mate.run.relics, ...mate.run.curses] : []).map(relicById).reduce((n, x) => n + (x?.startLife ?? 0), 0);
    const ok = deckSizeOk(r);
    return `<div class="encounter ${e.tier} c-${e.colors[0]}">
      <div class="enc-art ${e2 ? "two" : ""}">${art ? `<img src="${esc(art)}" alt="">` : ""}${art2 ? `<img src="${esc(art2)}" alt="">` : ""}</div>
      <div class="enc-info">
        <div class="enc-tags">${this.tierTag(e, f.elite)}${this.dots(e.difficulty)}<span class="arch">${foes.map((x) => esc(x.archetype)).join(" · ")}</span></div>
        <h2>${foes.map((x) => esc(x.name)).join(" <small>and</small> ")}</h2><p class="enc-title">${foes.map((x) => esc(x.title)).join(" · ")}</p>
        ${foes.map((x) => `<p>${esc(x.blurb)}</p>`).join("")}
        <div class="facts"><div><span>Their life</span><b>${life}</b><small>${e2 ? (e.tier === "common" ? "shared; each starts with a land in play" : `shared; ${esc(e.name)} ${esc(headStartText(e).toLowerCase())}`) : esc(headStartText(e).toLowerCase())}</small></div><div><span>Your life</span><b>${myLife}</b><small>${myLife !== r.life ? "with relics and curses" : "carries over"}</small></div><div><span>Their colours</span><b>${[...new Set(foes.flatMap((x) => [...x.colors]))].map((c) => COLOR_GLYPH[c]).join(" ")}</b><small>${foes.map((x) => x.deck.cards.reduce((n, c) => n + c.count, 0)).join(" + ")} cards</small></div></div>
        ${extras}
        ${this.relicCardHtml(p.modifier, "Plane modifier")}
        <p class="hint">You begin every duel with ${PLAYER.openingCards === 1 ? "an extra card" : `${PLAYER.openingCards} extra cards`}. ${e.tier === "boss" ? "Beating the boss heals you to full." : "The life you have left carries over to the next fight."}</p>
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
          <ul class="route-facts"><li>${foes.reduce((n, x) => n + enemyLife(x, easeOf(r, x).lifeDelta), 0)} life${e2 ? " together" : ""} · ${foes.map((x) => esc(x.archetype)).join(" · ")}</li><li>${esc(headStartText(e))}</li><li>Reward: ${esc(this.rewardText(planeOf(r), rw, o.elite))}</li>${foes.map((x) => x.signature ? `<li>${esc(x.signature.name)}: ${esc(x.signature.text)}</li>` : "").join("")}</ul>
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

  private eventHtml(r: Run) {
    const ev = eventOf(r)!;
    const art = artCrop(ev.art.name, ev.art.set);
    // a relic or curse a choice gives is shown with it (what it does, before you commit)
    const preview = (detail: string) => relicsIn(detail).map((x) => `<span class="ch-relic ${x.curse ? "curse" : relicTone(x)}"><i class="medal">${esc(x.glyph)}${relicPic(x.id)}</i><span><b>${esc(x.name)}</b><small>${esc(/^curse\b/i.test(x.text) ? x.text : `${x.curse ? "Curse" : `${relicRarity(x)} relic`}: ${x.text}`)}</small></span></span>`).join("");
    const choices = eventChoices(r).map((c) => `<button class="choice" data-run="choose" data-id="${esc(c.id)}" ${c.blocked ? "disabled" : ""}>
        <b>${esc(c.label)}</b><span>${esc(c.detail)}</span>${preview(c.detail)}${c.blocked ? `<em>${esc(c.blocked)}</em>` : ""}</button>`).join("");
    return `<div class="event">
      <div class="ev-art">${art ? `<img src="${esc(art)}" alt="">` : ""}</div>
      <div class="ev-info"><span class="tag">Event · ${esc(ev.category)}</span><h2>${esc(ev.title)}</h2><p class="ev-text">${esc(ev.text)}</p>${r.co ? `<p class="hint">Each of you decides for yourself. The life is shared, and a fight is for both.</p>` : ""}<div class="choices">${choices}</div></div>
    </div>`;
  }

  private cardFace(name: string, cls = "") {
    const url = imageByName(name), c = cardInfo(name);
    return `<div class="rw-face ${cls}" data-name="${esc(name)}">${url ? `<img src="${esc(url)}" alt="${esc(name)}">` : `<span><b>${esc(name)}</b><small>${esc(c?.type ?? "")}</small></span>`}</div>`;
  }
  private cardMeta(name: string, hideOwned = false) {
    const c = cardInfo(name);
    const owned = collectionOf(run()!).get(name) ?? 0;
    return `<small class="rw-meta">${esc(RARITY_NAMES[c?.rarity ?? ""] ?? "")} · ${esc(c?.set ?? "")} · power ${powerOf(name)}${owned && !hideOwned ? ` · you own ${owned}` : ""}</small>`;
  }

  private pendingHtml(r: Run, p: Plane, h: Pending): string {
    switch (h.kind) {
      case "text": {
        const ev = r.node.kind === "event" ? eventOf(r) : null, art = ev ? artCrop(ev.art.name, ev.art.set) : null;
        if (ev) return `<div class="event"><div class="ev-art">${art ? `<img src="${esc(art)}" alt="">` : ""}</div>
          <div class="ev-info"><span class="tag">Event · ${esc(ev.category)}</span><h2>${esc(h.title)}</h2><p class="ev-text">${esc(h.text)}</p><div class="sel-buttons one"><button class="btn primary big" data-run="ack">Continue</button></div></div></div>`;
        return `<div class="panel-card"><h2>${esc(h.title)}</h2><p class="ev-text">${esc(h.text)}</p><div class="sel-buttons one"><button class="btn primary big" data-run="ack">Continue</button></div></div>`;
      }
      case "reward": {
        const boss = h.style === "boss" ? enemyById(h.from) : null;
        const bossArt = boss ? this.enemyArt(boss) : null;
        const cards = h.offer.map((n) => `<button class="reward-card r-${esc(cardInfo(n)?.rarity ?? "C")} ${this.picked.has(n) ? "on" : ""}" data-run="pick" data-name="${esc(n)}">${this.cardFace(n)}${this.cardMeta(n)}</button>`).join("");
        const tag = h.style === "boss" ? "Boss reward" : h.style === "curated" ? (h.tier === "elite" ? "Elite prize" : "Curated pick") : "Reward";
        return `<div class="panel-card reward s-${h.style ?? "plain"} t-${h.tier ?? "normal"}">
          ${bossArt ? `<div class="rw-boss"><img src="${esc(bossArt)}" alt=""></div>` : ""}
          <span class="tag">${tag}</span>
          <h2>${esc(h.title)}</h2>
          <p>${boss ? `${esc(boss.name)} is defeated and your life is back to ${r.maxLife}. ` : ""}${h.gold ? `You found <b>${h.gold} gold</b>. ` : ""}${h.offer.length ? `Choose ${h.pick === 1 ? "one card" : `${h.pick} cards`}: it joins your collection for the rest of the run.` : "No card this time."}</p>
          <div class="reward-cards">${cards}</div>
          <div class="sel-buttons"><button class="btn big" data-run="skip">Skip</button><button class="btn primary big" data-run="take" ${this.picked.size === Math.min(h.pick, h.offer.length) ? "" : "disabled"}>Take ${this.picked.size > 1 ? "these" : "this card"}</button></div>
        </div>`;
      }
      case "pack": case "startPack": return this.packHtml(r, p, h);
      case "deck": {
        const deck = deckOf(r), spells = [...deck].filter(([n]) => !isBasic(n)), count = spells.reduce((a, [, n]) => a + n, 0);
        if (r.planeNo) {
          const min = minDeckOf(r), now = total(deck);
          return `<div class="panel-card first-deck">
            <span class="tag">Act ${r.planeNo + 1} · ${esc(planeOf(r).name)}</span><h2>Your deck grows to ${min} cards</h2>
            <p>From here on you need a deck of at least <b>${min} cards</b>. Yours has ${now}, so add ${min - now} more. You own ${total(collectionOf(r))} cards, and basic lands are free.</p>
            <div class="reward-cards">${[...collectionOf(r)].filter(([n, k]) => !isBasic(n) && k > (deck.get(n) ?? 0)).map(([n]) => n).sort((a, b) => powerOf(b) - powerOf(a)).slice(0, 6).map((n) => this.cardFace(n, "small")).join("")}</div>
            <p class="hint">The strongest cards you own that aren't in your deck yet.</p>
            <div class="sel-buttons"><button class="btn big" data-run="fillDeck">Fill it up for me</button><button class="btn primary big" data-run="deck">Build my deck</button></div>
          </div>`;
        }
        const best = spells.map(([n]) => n).sort((a, b) => powerOf(b) - powerOf(a)).slice(0, 6);
        return `<div class="panel-card first-deck">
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
        const verb = { remove: "Remove", sell: `Sell (${h.goldEach} gold each)`, duplicate: "Copy", upgrade: "Trade up" }[h.purpose];
        const grid = names.map((n) => `<button class="pick-card ${this.picked.has(n) ? "on" : ""}" data-run="pick" data-name="${esc(n)}">${this.cardFace(n)}<small>${col.get(n)}× owned${deck.get(n) ? ` · ${deck.get(n)} in deck` : ""} · power ${powerOf(n)}</small></button>`).join("");
        return `<div class="panel-card pick">
          <h2>${esc(h.title)}</h2>
          <p>${h.purpose === "upgrade" ? "The card leaves your collection and a stronger card of its colour takes its place." : h.purpose === "duplicate" ? "You gain two more copies of it." : `Choose up to ${h.count}. ${h.spare ? "Only spare copies are shown, so your deck stays as it is." : ""}${h.price ? `This costs ${h.price} gold.` : ""}`}</p>
          <div class="pick-grid">${grid || `<p class="hint">No card fits.</p>`}</div>
          <div class="sel-buttons">${h.mandatory && names.length ? "" : `<button class="btn big" data-run="pickSkip">Never mind</button>`}<button class="btn primary big" data-run="pickDone" ${this.picked.size ? "" : "disabled"}>${verb} ${this.picked.size || ""}</button></div>
        </div>`;
      }
      case "shop": {
        const cards = h.cards.map((c) => `<div class="shop-item r-${esc(cardInfo(c.name)?.rarity ?? "C")} ${c.sold ? "sold" : ""}">${c.was && !c.sold ? `<i class="deal">Half price</i>` : ""}${this.cardFace(c.name)}${this.cardMeta(c.name)}${this.priceBtn(r, "buy", c.price, c.sold, `data-name="${esc(c.name)}"`, c.was)}</div>`).join("");
        if (h.full) return this.shopHtml(r, p, h, h.full, cards);
        const rel = h.relics[0], rl = rel && relicById(rel.id);
        return `<div class="panel-card shop">
          <h2>${esc(h.title)}</h2><p>You have <b>◉ ${r.gold} gold</b>.</p>
          <div class="shop-cards">${cards}</div>
          <div class="shop-extra">
            ${rl ? `<div class="shop-relic ${rel.sold ? "sold" : ""}">${this.relicCardHtml(rl, `${relicRarity(rl)} relic`)}${this.priceBtn(r, "buyRelic", rel.price, rel.sold, `data-id="${esc(rel.id)}"`)}</div>` : ""}
            ${h.removal != null ? `<div class="shop-relic"><div class="relic-card"><div class="medal">✂${relicPic("service_remove")}</div><div><span class="tag">Service</span><b>Take a card off your hands</b><p>Remove a card from your collection.</p></div></div><button class="btn small" data-run="buyRemoval" ${r.gold < h.removal ? "disabled" : ""}>◉ ${h.removal}</button></div>` : ""}
          </div>
          <div class="sel-buttons one"><button class="btn primary big" data-run="leaveShop">Leave the shop</button></div>
        </div>`;
      }
      case "planeSelect": {
        const mate = r.co ? this.hooks.friend() : null;
        const opts = h.destinations.map((id) => { const x = planeById(id)!; const a = artCrop(x.art.name, x.art.set); const mine = r.co?.vote === id, theirs = !!r.co && mate?.run?.co?.vote === id; return `<button class="boss-opt ${mine ? "mine" : ""} ${theirs ? "theirs" : ""}" data-run="plane" data-id="${esc(id)}">${mine || theirs ? `<em class="votes">${mine ? "Your choice" : ""}${mine && theirs ? " · " : ""}${theirs ? `${esc(mate!.name)}'s choice` : ""}</em>` : ""}${a ? `<img src="${esc(a)}" alt="">` : ""}<b>${esc(x.name)}</b><p>${esc(x.description)}</p><small>${esc(x.modifier.text)}</small></button>`; }).join("");
        return `<div class="panel-card"><span class="tag">${esc(p.name)} is conquered</span><h2>Where next?</h2><p>${r.planeNo + 2 >= PLANES_PER_RUN ? "This is the last plane of your run." : "Choose the second of your three planes."} Your collection, deck, relics and gold come with you, and your deck will need at least ${minDeckOf(r, 1)} cards.${r.co ? " You travel on when you both choose the same plane." : ""}</p><div class="boss-opts plane-opts">${opts}</div></div>`;
      }
    }
  }

  // ---- the plane's shop -------------------------------------------------------------------------------------------
  private priceBtn(r: Run, act: string, price: number, sold: boolean, attrs = "", was?: number) {
    const can = !sold && r.gold >= price;
    return `<button class="btn small price ${can ? "primary" : ""}" data-run="${act}" ${attrs} ${can ? "" : "disabled"} ${!sold && !can ? `title="You need ${price - r.gold} more gold"` : ""}>${sold ? "Sold" : `${was ? `<s>${was}</s> ` : ""}◉ ${price}`}</button>`;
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
      full && !f.heal.sold ? `<button class="btn small price" disabled>◉ ${f.heal.price}</button>` : this.priceBtn(r, "buyHeal", f.heal.price, f.heal.sold), f.heal.sold);
    const sell = row(medal("⚖", "service_sell"), "Sell spare cards", f.sell.left ? `${f.sell.each} gold each, ${f.sell.left} at most.` : "The keeper has bought enough.",
      `<button class="btn small price" data-run="sellCards" ${f.sell.left ? "" : "disabled"}>Sell</button>`, !f.sell.left);
    return `<div class="shop-room">
      <div class="shop-keeper">
        ${art ? `<img src="${esc(art)}" alt="">` : ""}
        <div class="sk-text"><span class="tag">Shop</span><h2>${esc(h.title)}</h2><p class="sk-say">${f.note ? esc(f.note) : esc(p.shop.greeting)}</p>
          <div class="sk-gold"><small>Your gold</small><b>◉ ${r.gold}</b></div>
          <button class="btn" data-run="deck">Collection & deck</button><button class="btn primary big" data-run="leaveShop">Leave the shop</button></div>
      </div>
      <div class="shop-wares">
        <div class="shop-row"><span class="tag">Cards</span><button class="btn small" data-run="reroll" title="Other cards and other relics" ${r.gold < f.reroll ? "disabled" : ""}>Show me other cards and relics · ◉ ${f.reroll}</button></div>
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
    const cards = h.cards.map((n, i) => `<div class="pack-card r-${esc(cardInfo(n)?.rarity ?? "C")} ${anim ? "anim" : ""}" style="--i:${i}">${this.cardFace(n)}${this.cardMeta(n, start)}</div>`).join("");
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
      <div class="facts four"><div><span>Duels won</span><b>${s.fights}</b></div><div><span>Elites</span><b>${s.elites}</b></div><div><span>Cards gained</span><b>${s.cards}</b></div><div><span>Gold earned</span><b>${s.gold}</b></div></div>
      <div class="result-best"><span class="tag">Your strongest cards</span><div class="reward-cards">${best.map((n) => this.cardFace(n, "small")).join("")}</div></div>
      <div class="story"><span class="tag">The story of this run</span><ol>${story}</ol></div>
      <div class="sel-buttons one"><button class="btn primary big" data-run="newRun">${r.co ? "Play again together" : "New run"}</button></div>
    </div>`;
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
      case "choose": chooseEvent(r, t.dataset.id!); break;
      case "ack": ackText(r); break;
      case "pick": {
        const n = t.dataset.name!;
        const max = h?.kind === "reward" ? h.pick : h?.kind === "pickCollection" ? h.count : 1;
        if (this.picked.has(n)) this.picked.delete(n);
        else { if (max === 1) this.picked.clear(); if (this.picked.size < max) this.picked.add(n); }
        break;
      }
      case "take": takeReward(r, [...this.picked]); break;
      case "skip": takeReward(r, []); break;
      case "openPack": if ((h?.kind === "pack" || h?.kind === "startPack") && this.packOpenedAt == null) this.openPack(h); break;
      case "skipPack": if ((e.target as HTMLElement).closest("[data-run='ackPack']")) return; this.packOpenedAt = 0; this.clearPackTimers(); break;
      case "ackPack": ackPack(r); break;
      case "ackDeck": ackDeck(r); break;
      case "fillDeck": {
        const ch = CHARACTERS.find((c) => c.id === r.charId)!, was = total(deckOf(r));
        setDeck(r, filledDeck(r, ch));
        this.hooks.toast(`${total(deckOf(r)) - was} cards added. Your deck has ${total(deckOf(r))}.`);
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
