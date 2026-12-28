// Board animations (user, 2026-12-28: "creatures swinging and dying, lightning bolt zapping its target").
// Everything plays in the #fx overlay: ghost copies of cards at their on-screen spots, SVG bolts and beams. The board
// itself never moves (nothing may move when cards are cast); a card whose ghost is acting is hidden
// on the board meanwhile (BoardFx.hidden, read by main.ts's render).
// Flow: before a snapshot is drawn, snapshot() records where things are (the old view's DOM); after the new view is
// drawn, play() compares the two views and animates what happened in between.
import type { GameViewDto, CardView, TargetRef } from "@manabrew/protocol";
import { cardInfo } from "./cards.ts";
import { strikesIn, type GameEvent } from "./events.ts";
import { Particles } from "./atmosphere.ts";

type Rect = { x: number; y: number; w: number; h: number };
/** r is the card's own size around its centre (a tapped card is still drawn upright inside it and turned by rot). */
/** set: the card with its auras under it; host: for an aura, the card it lies under. */
interface Spot { r: Rect; html: string; rot?: number; set?: string; host?: string }
/** When things happen, in ms from now: for the sounds and the life totals (main.ts). */
export interface Beats { hit: number; swings: number[]; land: number }
/** An animation on a real card. The board is redrawn often, so it is kept here and picked up again after a redraw. */
interface Run { sel: string; frames: Keyframe[]; dur: number; start: number; easing: string; add: boolean; born: number; anim?: Animation }
export interface Snap { cards: Map<string, Spot>; stack: Map<string, Spot>; plates: Map<string, Rect>; hand: Map<string, Spot>; places: Map<string, Rect> }

const rectOf = (el: Element): Rect => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
/** Where a card is, at its own size (its bounding box is bigger while it is turned). */
const cardRect = (el: HTMLElement): Rect => { const b = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight; return { x: b.left + b.width / 2 - w / 2, y: b.top + b.height / 2 - h / 2, w, h }; };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const isTurned = (perm: Element) => perm.classList.contains("tapped") && !perm.classList.contains("attacking");
const fieldSel = (id: string) => `.field :is(.perm, .att-card)[data-card="${CSS.escape(id)}"]`;
const plateSel = (id: string) => `.plate[data-player="${CSS.escape(id)}"]`;
const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const visible = (c: CardView): c is Extract<CardView, { visibility: "visible" }> => c.visibility === "visible";

/** Glow / core colours per Magic colour. */
const HUE: Record<string, { glow: string; core: string }> = {
  W: { glow: "#ffe9a8", core: "#fffdf2" }, U: { glow: "#4fb4ff", core: "#eaf7ff" }, B: { glow: "#9b4dff", core: "#e7d8ff" },
  R: { glow: "#ff5a1f", core: "#fff3c4" }, G: { glow: "#6fdc4a", core: "#efffe0" }, C: { glow: "#c9ccd6", core: "#ffffff" },
};

type Kind = "zap" | "smite" | "heal" | "buff" | "bounce" | "counter" | "orb";
/** What a resolving spell/ability looks like, from its rules text. */
function kindOf(text: string): Kind {
  const t = text.toLowerCase();
  if (/counter target/.test(t)) return "counter";
  if (/deals? .*damage|damage to/.test(t)) return "zap";
  if (/destroy|bury|exile|remove .* from the game/.test(t)) return "smite";
  if (/return .* to (its|their) owner'?s? hand/.test(t)) return "bounce";
  if (/gain|prevent|regenerate/.test(t)) return "heal";
  if (/[+]\d+\/[+]\d+|gets [+]|gains/.test(t)) return "buff";
  return "orb";
}

export class BoardFx {
  /** Card ids whose real card is hidden while a ghost plays its part. */
  hidden = new Map<string, number>();
  /** Animations on (Motion Full, any speed but Instant); main.ts keeps it up to date. */
  live = false;
  private combatPlayed = new Set<string>();
  private sparks: Particles;
  private runs = new Map<string, Run>();
  /** Real cards kept invisible while their ghost is still flying to them. */
  private veils = new Map<string, number>();
  private seen = new Map<string, { x: number; y: number; hand: boolean }>();
  private natural = new Map<string, { x: number; y: number; hand: boolean; turned: boolean }>();
  private drawNo = 0;
  private endAt = 0;
  private token = 0;
  private shaking = 0;

  constructor(private layer: HTMLElement) { this.sparks = new Particles(layer); }

  /** Forget per-duel state (a new duel starts at turn 0 again). */
  reset() {
    this.combatPlayed.clear(); this.hidden.clear(); this.runs.clear(); this.veils.clear(); this.natural.clear(); this.seen.clear(); this.sparks.clear(); this.endAt = 0;
    this.layer.querySelectorAll(":scope > :not(.fx-canvas)").forEach((e) => e.remove());
  }

  // ---- one clock: the game waits for what is on screen (Duel asks busyMs) -------------------------------------------
  busyMs() { return Math.max(0, this.endAt - performance.now()); }
  hold(ms: number) { this.endAt = Math.max(this.endAt, performance.now() + ms); }

  // ---- real cards that move smoothly although the board is redrawn --------------------------------------------------
  private each(cb: (el: HTMLElement, id: string, hand: boolean, p: { x: number; y: number }) => void) {
    const b = document.querySelector("#board")?.getBoundingClientRect();
    if (!b) return;
    for (const el of document.querySelectorAll<HTMLElement>("#board .field .perm[data-card], #board .hand .hc[data-card]")) {
      const r = el.getBoundingClientRect();
      cb(el, el.dataset.card!, el.classList.contains("hc"), { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top });
    }
  }
  /** Just before the board is redrawn: where every card is seen right now, in mid-move too. */
  beforeDraw() {
    this.seen.clear();
    if (this.live) this.each((_el, id, hand, p) => this.seen.set(id, { ...p, hand }));
  }
  /** Just after: cards whose place or turn changed glide there; moves that were under way go on. */
  afterDraw() {
    this.drawNo++;
    const now = performance.now();
    const next: typeof this.natural = new Map();
    const go: [string, Keyframe[]][] = [];
    this.each((el, id, hand, p) => {
      const turned = isTurned(el);
      next.set(id, { ...p, hand, turned });
      const was = this.natural.get(id), at = this.seen.get(id);
      if (!this.live || !was || !at || was.hand !== hand) return;
      if (Math.hypot(p.x - was.x, p.y - was.y) < 2 && turned === was.turned) return;
      const rot = turned === was.turned ? "0deg" : turned ? "-90deg" : "90deg";
      go.push([hand ? `.hand .hc[data-card="${CSS.escape(id)}"]` : fieldSel(id), [{ translate: `${at.x - p.x}px ${at.y - p.y}px`, rotate: rot }, { translate: "0px 0px", rotate: "0deg" }]]);
    });
    this.natural = next;
    for (const [sel, until] of this.veils) { if (until < now) this.veils.delete(sel); else { const el = document.querySelector<HTMLElement>(sel); if (el) el.style.opacity = "0"; } }
    for (const [key, r] of this.runs) { if (now > r.start + r.dur) this.runs.delete(key); else if (!go.some(([sel]) => key === sel + "|glide")) this.apply(r); }
    for (const [sel, frames] of go) this.run(sel, "glide", frames, 280);
  }
  /** The window was resized: cards are simply somewhere else, nothing glides. */
  forget() { this.natural.clear(); this.runs.clear(); }

  private apply(r: Run) {
    r.anim = document.querySelector(r.sel)?.animate(r.frames, { duration: r.dur, delay: r.start - performance.now(), easing: r.easing, fill: "backwards", composite: r.add ? "add" : "replace" });
  }
  private run(sel: string, name: string, frames: Keyframe[], dur: number, delay = 0, easing = "cubic-bezier(.25,.8,.3,1)", add = false) {
    const r: Run = { sel, frames, dur, start: performance.now() + delay, easing, add, born: this.drawNo };
    this.runs.set(`${sel}|${name}`, r);
    this.apply(r);
  }
  /** The rest of the board waits until the blow has landed before it closes the gaps. */
  private postponeGlides(ms: number) {
    for (const [key, r] of this.runs) if (r.born === this.drawNo && key.endsWith("|glide")) { r.anim?.cancel(); r.start = performance.now() + ms; this.apply(r); }
  }
  private hide(id: string): () => void {
    const t = ++this.token;
    this.hidden.set(id, t);
    document.querySelector(fieldSel(id))?.classList.add("fx-hidden");
    return () => { if (this.hidden.get(id) !== t) return; this.hidden.delete(id); document.querySelector(fieldSel(id))?.classList.remove("fx-hidden"); };
  }

  /** Where everything is right now (call before drawing a new view). */
  snapshot(): Snap {
    const s: Snap = { cards: new Map(), stack: new Map(), plates: new Map(), hand: new Map(), places: new Map() };
    for (const el of document.querySelectorAll<HTMLElement>(".hand .hc[data-card]")) {
      const card = el.querySelector<HTMLElement>(".card");
      if (card) s.hand.set(el.dataset.card!, { r: cardRect(card), html: card.outerHTML });
    }
    const oh = document.querySelector(".opp-hand");
    if (oh) s.places.set("opp-hand", rectOf(oh));
    for (const el of document.querySelectorAll<HTMLElement>(".plate[data-player] [data-pile='library']")) {
      const pl = el.closest<HTMLElement>(".plate")!;
      s.places.set(`lib:${pl.dataset.player}`, rectOf(el));
    }
    for (const el of document.querySelectorAll<HTMLElement>(".field .perm[data-card]")) {
      const card = el.querySelector<HTMLElement>(".card");
      if (!card) continue;
      const rot = isTurned(el) ? 90 : 0, under = [...el.querySelectorAll<HTMLElement>(":scope > .att-card")];
      const set = under.length ? `<div class="fx-set" style="${esc(el.getAttribute("style") ?? "")}">${card.outerHTML}${under.map((u) => u.outerHTML).join("")}</div>` : undefined;
      s.cards.set(el.dataset.card!, { r: cardRect(card), html: card.outerHTML, rot, set });
      for (const u of under) { const c = u.querySelector<HTMLElement>(".card"); if (c) s.cards.set(u.dataset.card!, { r: cardRect(c), html: c.outerHTML, rot, host: el.dataset.card! }); }
    }
    for (const el of document.querySelectorAll<HTMLElement>(".stackzone [data-sid]")) {
      const card = el.querySelector<HTMLElement>(".card");
      if (card) s.stack.set(el.dataset.sid!, { r: cardRect(card), html: card.outerHTML });
    }
    for (const el of document.querySelectorAll<HTMLElement>(".plate[data-player]")) {
      const av = el.querySelector(".avatar") ?? el;
      s.plates.set(el.dataset.player!, rectOf(av));
    }
    return s;
  }

  /**
   * Animate what changed from prev to next (call after drawing next). speed: the AI-speed factor; 0 = no effects.
   * events: diffEvents(prev, next) (events.ts). reduced: only quick in-place cues (damage numbers, glints), nothing flies.
   */
  play(prev: GameViewDto, next: GameViewDto, before: Snap, speed: number, events: GameEvent[] = [], reduced = false): Beats {
    const beats: Beats = { hit: 0, swings: [], land: 0 };
    if (speed <= 0 || document.hidden) return beats;
    const k = Math.min(1.25, Math.max(0.6, speed)); // Fast plays quicker, Slow a little slower
    const T = (ms: number) => ms * k;
    beats.land = this.moves(events, before, T, reduced, next);
    if (reduced) {
      for (const e of events) if (e.kind === "damage") { const s = before.cards.get(e.card); if (s) this.hurt(s.r, e.amount, 1); }
      return beats;
    }
    let impactAt = 0; // when the last hit lands (deaths wait for it)

    const targetRect = (t: TargetRef): Rect | null =>
      t.kind === "player" ? before.plates.get(t.id) ?? null : t.kind === "spell" ? before.stack.get(t.id)?.r ?? null : before.cards.get(t.id)?.r ?? null;

    // 1. spells and abilities that left the stack: resolved (effect) or countered (shatter)
    const nowIds = new Set(next.stack.map((s) => s.id));
    const gone = prev.stack.filter((s) => !s.isCasting && !nowIds.has(s.id));
    const countered = new Set(gone.flatMap((s) => kindOf(this.textOf(s)) === "counter" ? s.targets.filter((t) => t.kind === "spell").map((t) => t.id) : []));
    for (const s of gone) {
      if (countered.has(s.id)) continue; // its counterspell's effect shows it
      if (!s.targets.length) continue;
      const fromCard = before.cards.get(s.sourceId)?.r; // an ability: from its permanent
      const from = fromCard ?? before.stack.get(s.id)?.r;
      if (!from) continue;
      const kind = kindOf(this.textOf(s));
      const hue = HUE[this.colorOf(s, prev)] ?? HUE.C;
      for (const t of s.targets) {
        const to = targetRect(t);
        if (!to) continue;
        const hit = this.spell(kind, from, to, hue, T, !!fromCard);
        impactAt = Math.max(impactAt, hit);
        if (kind === "counter" && t.kind === "spell") { const sp = before.stack.get(t.id); if (sp) this.shatter(sp, T, hit); }
      }
    }

    // 2. combat damage: attackers swing into their blockers or the player. Played on entering a damage step, or (if
    //    no snapshot shows that step) when the attackers stop attacking; once per damage step. In the first-strike step
    //    only first and double strikers swing (blockers too: they hit before the attacker can); in the regular step
    //    everyone else and the double strikers again.
    const where = (v: GameViewDto) => { const m = new Map<string, { zone: string; owner: string }>(); for (const z of v.zones) for (const c of z.cards) m.set(c.id, { zone: z.zone, owner: z.ownerId }); return m; };
    const a = where(prev), b = where(next);
    const deathAt = new Map<string, number>(); // a dying attacker falls once its swing is over
    const attackers = prev.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(visible)).filter((c) => c.isAttacking);
    const dmgStep = (s: string) => s === "combatDamage" || s === "combatFirstStrikeDamage";
    const stillAttacking = next.zones.some((z) => z.cards.some((c) => visible(c) && c.isAttacking));
    const key = dmgStep(next.step) && next.step !== prev.step ? `${next.turn}:${next.step}` : !stillAttacking ? `${prev.turn}:combatDamage` : null;
    if (attackers.length && key && !this.combatPlayed.has(key) && !(key.endsWith(":combatDamage") && this.combatPlayed.has(`${prev.turn}:combatDamage`))) {
      this.combatPlayed.add(key);
      const first = key.endsWith(":combatFirstStrikeDamage"), firstPlayed = this.combatPlayed.has(`${prev.turn}:combatFirstStrikeDamage`);
      const strikes = (c: { keywords: string[] }) => strikesIn(c.keywords, first ? "first" : "regular") || (!first && !firstPlayed);
      let i = 0;
      for (const { blockerId, attackerId } of prev.combatAssignments) {
        const bl = prev.zones.flatMap((z) => z.cards).filter(visible).find((c) => c.id === blockerId);
        const spot = before.cards.get(blockerId), to = before.cards.get(attackerId)?.r;
        if (!bl || !spot || !to || !strikesIn(bl.keywords, "first") || !strikes(bl)) continue;
        const dies = b.get(blockerId)?.zone !== "battlefield";
        const { strike, hit, end } = this.swing(blockerId, spot, to, T, T(i++ * 150), dies, Number(bl.power) || 0, attackerId);
        impactAt = Math.max(impactAt, hit); beats.swings.push(strike);
        if (dies) deathAt.set(blockerId, end);
      }
      attackers.filter(strikes).forEach((att) => {
        const spot = before.cards.get(att.id);
        if (!spot) return;
        const blocker = prev.combatAssignments.find((x) => x.attackerId === att.id);
        const defender = att.attackingPlayerId ?? prev.players.find((p) => p.id !== att.controllerId)?.id;
        const to = (blocker && before.cards.get(blocker.blockerId)?.r) || (defender ? before.plates.get(defender) : undefined);
        if (!to) return;
        const dies = b.get(att.id)?.zone !== "battlefield";
        const { strike, hit, end } = this.swing(att.id, spot, to, T, T(i++ * 150), dies, Number(att.power) || 0, blocker?.blockerId ?? null);
        impactAt = Math.max(impactAt, hit); beats.swings.push(strike);
        if (dies) deathAt.set(att.id, end);
      });
    }

    // 3. creatures leaving the battlefield: die (graveyard), exiled, or bounced to hand
    for (const [id, was] of a) {
      if (was.zone !== "battlefield") continue;
      const now = b.get(id);
      if (now?.zone === "battlefield") continue;
      const spot = before.cards.get(id);
      if (!spot) continue;
      const pile = document.querySelector(`.plate[data-player="${CSS.escape(now?.owner ?? was.owner)}"] [data-pile="graveyard"]`);
      const exile = now?.zone === "exile", bounce = now?.zone === "hand";
      const fell = deathAt.get(id) ?? deathAt.get(spot.host ?? ""); // an aura falls with the creature it was on
      this.leave(spot, pile ? rectOf(pile) : null, exile ? "exile" : bounce ? "bounce" : "die", T, fell ?? (impactAt ? impactAt + T(60) : 0), fell != null);
      this.hold((fell ?? impactAt) + T(520));
      this.run(`${plateSel(now?.owner ?? was.owner)} [data-pile="graveyard"]`, "pulse", [{ scale: 1 }, { scale: 1.25, offset: 0.3 }, { scale: 1 }], 360, impactAt + T(620));
    }

    // 4. creatures that took damage and lived: a short shake and the number
    for (const z of next.zones) {
      if (z.zone !== "battlefield") continue;
      for (const c of z.cards.filter(visible)) {
        const old = prev.zones.flatMap((y) => y.cards).find((x) => x.id === c.id);
        const d = (c.damage ?? 0) - (old && visible(old) ? old.damage ?? 0 : 0);
        const spot = before.cards.get(c.id);
        if (d > 0 && spot) this.hurt(spot.r, d, Math.max(impactAt, 1));
      }
    }
    // the gap a creature leaves closes once it is gone
    const deaths = events.some((e) => e.kind === "die");
    if (impactAt || deaths) { this.postponeGlides(impactAt + T(deaths ? 480 : 140)); this.hold(impactAt + T(deaths ? 640 : 320)); }
    beats.hit = impactAt;
    return beats;
  }

  /** Ground shake: the whole table jolts, harder for bigger hits. */
  shake(mag: number, delay = 0) {
    if (!this.live || mag < 1) return;
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(".table");
      if (!el) return;
      const m = Math.min(15, mag), n = 7;
      this.shaking++;
      document.body.dataset.shaking = "1"; // the tests must not take a jolt for a layout change
      el.animate(Array.from({ length: n + 1 }, (_, i) => { const f = i === n ? 0 : (1 - i / n) * m, a = i * 2.4 + Math.random(); return { transform: `translate(${(Math.cos(a) * f).toFixed(1)}px,${(Math.sin(a) * f).toFixed(1)}px)` }; }), { duration: 190 + m * 14, easing: "linear" })
        .finished.finally(() => { if (!--this.shaking) delete document.body.dataset.shaking; });
    }, delay);
  }

  /** A player's life changed: the portrait takes the blow (or glows), and losing your own life reddens the screen's edge. */
  playerHit(id: string, delta: number, mine: boolean) {
    const av = document.querySelector(`${plateSel(id)} .avatar`);
    this.run(`${plateSel(id)} .life`, "pop", [{ scale: 1.7, filter: "brightness(1.8)" }, { scale: 1, filter: "none" }], 380);
    if (!av || !this.live) return;
    const at = center(rectOf(av));
    if (delta > 0) { this.sparks.emit({ ...at, n: 22, colors: ["#9cf0b2", "#eafff0", "#6fdc8c"], speed: 70, gravity: -170, life: 900, w: 70, h: 50 }); return; }
    const n = -delta;
    this.run(`${plateSel(id)} .avatar`, "ouch", [{ translate: "0 0", filter: "brightness(2.6) saturate(.3)" }, { translate: "-9px 3px", filter: "sepia(1) hue-rotate(-50deg) saturate(5)" }, { translate: "7px -3px" }, { translate: "-4px 1px" }, { translate: "0 0", filter: "none" }], 380);
    this.sparks.emit({ ...at, n: Math.min(46, 10 + n * 5), colors: ["#ff5a48", "#ffb199", "#c0261a"], speed: 260 + n * 22, size: 3.2, life: 560 });
    this.shake(3 + n * 1.5);
    if (mine) {
      const v = document.createElement("div");
      v.className = "fx-vignette";
      this.layer.append(v);
      v.animate([{ opacity: Math.min(1, 0.4 + n * 0.1) }, { opacity: 0 }], { duration: 650, easing: "ease-out" }).finished.then(() => v.remove());
    }
  }

  /** Big words across the table: whose turn it is, and how the duel ended. */
  announce(text: string, cls: string, ms: number, small = "") {
    const d = document.createElement("div");
    d.className = `fx-announce ${cls}`;
    const b = document.createElement("b"), s = document.createElement("small");
    b.textContent = text; s.textContent = small;
    d.append(b, s);
    this.layer.append(d);
    d.animate([{ opacity: 0, clipPath: "inset(0 50% 0 50%)" }, { opacity: 1, clipPath: "inset(0 0 0 0)", offset: 0.2 }, { opacity: 1, clipPath: "inset(0 0 0 0)", offset: 0.78 }, { opacity: 0, clipPath: "inset(0 0 0 0)" }], { duration: ms, easing: "ease-out", fill: "both" }).finished.then(() => d.remove());
    b.animate([{ letterSpacing: ".5em", scale: 1.25 }, { letterSpacing: ".14em", scale: 1 }], { duration: ms * 0.45, easing: "cubic-bezier(.1,.8,.2,1)", fill: "both" });
  }

  // ---- cards moving between zones (cast, draw, land, arrive) and in-place cues (tap, transform, counters) ------------
  private moves(events: GameEvent[], before: Snap, T: (n: number) => number, reduced: boolean, next: GameViewDto): number {
    const cardAt = (sel: string) => document.querySelector<HTMLElement>(sel + " .card");
    const info = (id: string) => next.zones.flatMap((z) => z.cards).filter(visible).find((c) => c.id === id);
    const back = `<div class="card back"></div>`;
    let draws = 0, landAt = 0, arrivals = 0;
    for (const e of events) {
      if (e.kind === "tap" && e.land) { const el = cardAt(fieldSel(e.card)); if (el) this.glint(cardRect(el)); continue; }
      if (e.kind === "transform") { this.run(fieldSel(e.card), "flip", [{ transform: "perspective(600px) rotateY(180deg) scale(1.25)", filter: "brightness(3)" }, { transform: "perspective(600px) rotateY(0deg)", filter: "none" }], T(560)); const el = cardAt(fieldSel(e.card)); if (el && !reduced) this.sparks.emit({ ...center(cardRect(el)), n: 34, colors: ["#d9c8ff", "#9b6bff", "#ffffff"], speed: 240, gravity: 0, life: 700 }); this.hold(T(560)); continue; }
      if (e.kind === "counters") { const el = cardAt(fieldSel(e.card)); if (el) this.rise(cardRect(el), e.delta > 0 ? HUE.G : HUE.B, 0, e.delta > 0 ? "+" : "−"); continue; }
      if (reduced) continue;
      if (e.kind === "cast") {
        const sel = `.stackzone [data-sid="${CSS.escape(e.stackId)}"]`, to = cardAt(sel);
        if (!to) continue;
        const from = e.fromHand ? before.hand.get(e.fromHand) : null;
        const fromR = from?.r ?? before.places.get("opp-hand");
        // an ability wells up on the stack; a spell flies there from the hand (the AI's turns over on the way)
        if (e.ability || !fromR) { this.run(sel, "enter", [{ scale: 0.5, opacity: 0 }, { scale: 1.08, opacity: 1, offset: 0.7 }, { scale: 1, opacity: 1 }], T(300)); this.hold(T(300)); continue; }
        const hue = HUE[cardInfo(e.name)?.colors[0] ?? "C"] ?? HUE.C, r = cardRect(to);
        this.fly(from ?? { r: this.cardIn(fromR), html: back }, r, T(400), 0, sel, { flip: from ? null : to.outerHTML, land: () => {
          this.sparks.emit({ ...center(r), n: 30, colors: [hue.glow, hue.core], speed: 330, gravity: 60, life: 620, w: r.w * 0.8, h: r.h * 0.8 });
          this.ring(center(r), hue, 240);
        } });
      } else if (e.kind === "land" || (e.kind === "summon" && e.from !== "other")) {
        const sel = fieldSel(e.card), to = cardAt(sel);
        const oh = before.places.get("opp-hand");
        const from = e.kind === "land" || e.from === "hand" ? before.hand.get(e.card) ?? (oh ? { r: this.cardIn(oh), html: "" } : null) : [...before.stack.values()][0] ?? null; // the stack's top card (first in the DOM) is what resolved
        if (!to || !from) continue;
        const r = cardRect(to), c = info(e.card), creature = !!c?.types.includes("Creature"), pw = creature ? Number(c?.power) || 0 : 0;
        const hue = HUE[c?.color?.[0] ?? "C"] ?? HUE.C;
        landAt = Math.max(landAt, this.fly(from.html ? from : { r: from.r, html: to.outerHTML }, r, T(e.kind === "land" ? 380 : 460), T(arrivals++ * 110), sel, { slam: true, land: () => {
          const foot = { x: r.x + r.w / 2, y: r.y + r.h * 0.94 };
          this.sparks.emit({ ...foot, n: creature ? 22 : 10, colors: ["#8d8576", "#5f5a50", "#b3a88f"], speed: creature ? 210 : 120, size: 5, gravity: -30, drag: 4, life: 620, w: r.w, dull: true, angle: -Math.PI / 2, spread: Math.PI * 1.1 });
          if (creature) { this.ring(center(r), hue, r.w * 2.3); this.sparks.emit({ ...center(r), n: 14 + pw * 3, colors: [hue.glow, hue.core], speed: 250 + pw * 25, gravity: 250, life: 520, w: r.w, h: r.h }); this.shake(1.5 + pw * 1.3); }
          this.run(sel, "squash", [{ scale: "1.07 .92" }, { scale: ".97 1.04", offset: 0.45 }, { scale: "1 1" }], 260);
        } }));
      } else if (e.kind === "summon") {
        // tokens and the like: they rise out of the ground where they stand
        const el = cardAt(fieldSel(e.card));
        if (!el) continue;
        const r = cardRect(el), hue = HUE[info(e.card)?.color?.[0] ?? "C"] ?? HUE.C;
        this.run(fieldSel(e.card), "enter", [{ scale: 0.3, opacity: 0, filter: "brightness(3)" }, { scale: 1.12, opacity: 1, offset: 0.65 }, { scale: 1, opacity: 1, filter: "none" }], T(420));
        this.ring(center(r), hue, r.w * 2);
        landAt = Math.max(landAt, T(270)); this.hold(T(420));
      } else if (e.kind === "draw") {
        const lib = before.places.get(`lib:${e.player}`);
        const sel = `.hand .hc[data-card="${CSS.escape(e.card)}"]`, to = cardAt(sel);
        if (!lib) continue;
        const oh = before.places.get("opp-hand");
        const target = to ? cardRect(to) : oh ? this.cardIn(oh) : null;
        if (!target) continue;
        this.fly({ r: this.cardIn(lib), html: back }, target, T(420), T(draws++ * 110), to ? sel : null, { flip: to ? to.outerHTML : null });
      }
    }
    return landAt;
  }

  /** A card-shaped spot in the middle of a region (the AI's hand, a library). */
  private cardIn(r: Rect): Rect { const w = 40, h = w * 680 / 488; return { x: r.x + r.w / 2 - w / 2, y: r.y + Math.min(r.h, h) / 2 - h / 2, w, h }; }

  /**
   * A card flies from one spot to another; the real card at the end (if any) appears when it lands. flip: it shows this
   * face for the second half of the way. slam: it hangs over its place and drops. Returns when it lands.
   */
  private fly(from: Spot, to: Rect, dur: number, delay: number, real: string | null, o: { flip?: string | null; slam?: boolean; land?: () => void } = {}): number {
    const g = this.ghost({ ...from, rot: 0 });
    g.classList.add("fx-fly");
    if (delay) { g.style.visibility = "hidden"; setTimeout(() => { g.style.visibility = ""; }, delay); }
    const s = to.w / from.r.w, a = center(from.r), b = center(to), dx = b.x - a.x, dy = b.y - a.y;
    if (real) { this.veils.set(real, performance.now() + delay + dur); const el = document.querySelector<HTMLElement>(real); if (el) el.style.opacity = "0"; }
    const lean = Math.max(-10, Math.min(10, dx * 0.03));
    g.animate(o.slam ? [
      { transform: "translate(0,0) scale(1)", easing: "cubic-bezier(.3,0,.3,1)" },
      { transform: `translate(${dx}px,${dy - 34}px) scale(${s * 1.42}) rotate(${lean * 0.4}deg)`, offset: 0.66, easing: "cubic-bezier(.7,0,1,.6)" },
      { transform: `translate(${dx}px,${dy}px) scale(${s})` },
    ] : [
      { transform: "translate(0,0) scale(1)", easing: "cubic-bezier(.4,0,.7,.6)" },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 40}px) scale(${(1 + s) / 2 * 1.15}) rotate(${lean}deg)`, offset: 0.5, easing: "cubic-bezier(.2,.5,.3,1)" },
      { transform: `translate(${dx}px,${dy}px) scale(${s})` },
    ], { duration: dur, delay, fill: "both" });
    if (o.flip) {
      const face = o.flip;
      const inner = () => g.firstElementChild as HTMLElement | null;
      inner()?.animate([{ transform: "none" }, { transform: "rotateY(90deg)" }], { duration: dur * 0.5, delay, easing: "ease-in", fill: "both" });
      setTimeout(() => { g.innerHTML = face; const c = inner(); if (!c) return; c.style.setProperty("--w", `${from.r.w}px`); c.style.opacity = ""; c.animate([{ transform: "rotateY(-90deg)" }, { transform: "none" }], { duration: dur * 0.4, easing: "ease-out", fill: "backwards" }); }, delay + dur * 0.5);
    }
    // a timer, not the animation's end: the real card must always come back
    setTimeout(() => {
      g.remove();
      if (real) { this.veils.delete(real); const el = document.querySelector<HTMLElement>(real); if (el) el.style.opacity = ""; }
      o.land?.();
    }, delay + dur);
    this.hold(delay + dur + (o.slam ? 160 : 60));
    return delay + dur;
  }

  /** A ring of light that runs outward from a point. */
  private ring(at: { x: number; y: number }, hue: { glow: string }, size: number, delay = 0) {
    const d = document.createElement("div");
    d.className = "fx-ring";
    d.style.cssText = `left:${at.x - size / 2}px;top:${at.y - size / 2}px;width:${size}px;height:${size}px;--glow:${hue.glow}`;
    this.layer.append(d);
    d.animate([{ transform: "scale(.25)", opacity: 0.95 }, { transform: "scale(1)", opacity: 0 }], { duration: 460, delay, easing: "cubic-bezier(.1,.7,.3,1)", fill: "forwards" }).finished.then(() => d.remove());
  }

  /** A land taps for mana: a quick shine across it. */
  private glint(r: Rect) {
    const s = document.createElement("div");
    s.className = "fx-glint";
    s.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    this.layer.append(s);
    s.animate([{ opacity: 0, backgroundPosition: "150% 0" }, { opacity: 1, offset: 0.3 }, { opacity: 0, backgroundPosition: "-50% 0" }], { duration: 480, easing: "ease-out" }).finished.then(() => s.remove());
  }

  private textOf(s: GameViewDto["stack"][number]) {
    return s.sourceAbilityText || cardInfo(s.identity.name)?.text || s.text || "";
  }
  private colorOf(s: GameViewDto["stack"][number], v: GameViewDto) {
    const c = cardInfo(s.identity.name)?.colors[0];
    if (c) return c;
    const src = v.zones.flatMap((z) => z.cards).find((x) => x.id === s.sourceId);
    return (src && visible(src) && src.color?.[0]) || "C";
  }

  // ---- pieces ----------------------------------------------------------------------------------------------------

  private svg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "fx-svg");
    svg.setAttribute("width", String(innerWidth));
    svg.setAttribute("height", String(innerHeight));
    this.layer.append(svg);
    return { svg, el: (tag: string, attrs: Record<string, string | number>) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); svg.append(e); return e; } };
  }

  private ghost(spot: Spot): HTMLElement {
    const g = document.createElement("div");
    g.className = "fx-ghost";
    g.style.cssText = `left:${spot.r.x}px;top:${spot.r.y}px;width:${spot.r.w}px;height:${spot.r.h}px`;
    g.innerHTML = spot.html;
    const card = g.firstElementChild as HTMLElement | null;
    if (card) { card.style.setProperty("--w", `${spot.r.w}px`); card.style.setProperty("--bf-w", `${spot.r.w}px`); card.style.opacity = ""; if (spot.rot) card.style.rotate = `${spot.rot}deg`; }
    this.layer.append(g);
    return g;
  }

  /** A flash at a point (impacts). */
  private burst(at: { x: number; y: number }, hue: { glow: string; core: string }, delay: number, size = 90) {
    const b = document.createElement("div");
    b.className = "fx-burst";
    b.style.cssText = `left:${at.x - size / 2}px;top:${at.y - size / 2}px;width:${size}px;height:${size}px;--glow:${hue.glow};--core:${hue.core}`;
    this.layer.append(b);
    b.animate([{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(.2)", opacity: 0, offset: 0.001 }, { transform: "scale(1)", opacity: 1, offset: 0.35 }, { transform: "scale(1.5)", opacity: 0 }],
      { duration: 420, delay, easing: "ease-out", fill: "both" }).finished.then(() => b.remove());
  }

  /** The effect of one resolving spell or ability on one target; returns when it hits (ms from now). */
  private spell(kind: Kind, fromR: Rect, toR: Rect, hue: { glow: string; core: string }, T: (n: number) => number, fromPermanent: boolean): number {
    const from = center(fromR), to = center(toR);
    if (kind === "zap") return this.zap(from, to, hue, T, fromPermanent ? 0.6 : 1);
    if (kind === "smite" || kind === "counter") return this.beam(from, to, hue, T, kind === "counter" ? 10 : 16);
    if (kind === "heal" || kind === "buff") {
      const hit = this.orb(from, to, hue, T, 10);
      this.rise(toR, hue, hit, kind === "heal" ? "✚" : "▲");
      return hit;
    }
    if (kind === "bounce") { const hit = this.orb(from, to, HUE.U, T, 12); this.burst(to, HUE.U, hit, 110); return hit; }
    return this.orb(from, to, hue, T, 12);
  }

  /** A jagged lightning bolt, drawn fast, flickering, with an impact flash (Lightning Bolt, Fireball, pings). */
  private zap(from: { x: number; y: number }, to: { x: number; y: number }, hue: { glow: string; core: string }, T: (n: number) => number, scale = 1): number {
    const { svg, el } = this.svg();
    const jag = () => {
      const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const n = Math.max(6, Math.round(len / 38));
      let d = `M${from.x},${from.y}`;
      for (let i = 1; i < n; i++) {
        const f = i / n, off = (Math.random() * 2 - 1) * 26 * scale * Math.sin(Math.PI * f) + (Math.random() * 2 - 1) * 6;
        d += ` L${from.x + dx * f + nx * off},${from.y + dy * f + ny * off}`;
      }
      return d + ` L${to.x},${to.y}`;
    };
    const glow = el("path", { d: jag(), fill: "none", stroke: hue.glow, "stroke-width": 9 * scale, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: 0.55 });
    const core = el("path", { d: jag(), fill: "none", stroke: hue.core, "stroke-width": 2.6 * scale, "stroke-linejoin": "round", "stroke-linecap": "round" });
    (glow as SVGPathElement).style.filter = `drop-shadow(0 0 8px ${hue.glow}) drop-shadow(0 0 18px ${hue.glow})`;
    const draw = T(130), hold = T(260);
    for (const p of [glow, core] as SVGPathElement[]) {
      const L = p.getTotalLength();
      p.style.strokeDasharray = `${L}`;
      p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: draw, easing: "ease-in", fill: "forwards" });
    }
    // re-jag twice while it holds: the flicker of a real bolt
    setTimeout(() => { core.setAttribute("d", jag()); glow.setAttribute("d", jag()); for (const p of [glow, core] as SVGPathElement[]) p.style.strokeDasharray = "none"; }, draw + hold * 0.35);
    setTimeout(() => { core.setAttribute("d", jag()); glow.setAttribute("d", jag()); }, draw + hold * 0.7);
    svg.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: draw + hold + T(160), fill: "forwards" }).finished.then(() => svg.remove());
    this.burst(to, hue, draw, 130 * scale);
    this.sparks.emit({ ...to, n: Math.round(38 * scale), colors: [hue.glow, hue.core], speed: 420 * scale, life: 560, delay: draw });
    this.shake(7 * scale, draw);
    this.hold(draw + hold);
    return draw;
  }

  /** A straight beam of light or shadow (removal, counters). */
  private beam(from: { x: number; y: number }, to: { x: number; y: number }, hue: { glow: string; core: string }, T: (n: number) => number, width: number): number {
    const { svg, el } = this.svg();
    const line = el("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: hue.core, "stroke-width": width, "stroke-linecap": "round" }) as SVGLineElement;
    line.style.filter = `drop-shadow(0 0 10px ${hue.glow}) drop-shadow(0 0 22px ${hue.glow})`;
    const L = Math.hypot(to.x - from.x, to.y - from.y);
    line.style.strokeDasharray = `${L}`;
    const draw = T(220);
    line.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: draw, easing: "ease-in", fill: "forwards" });
    line.animate([{ strokeWidth: width }, { strokeWidth: width * 0.2 }], { duration: T(300), delay: draw, fill: "forwards" });
    svg.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: draw + T(320), fill: "forwards" }).finished.then(() => svg.remove());
    this.burst(to, hue, draw, 140);
    this.ring(to, hue, 220, draw);
    this.sparks.emit({ ...to, n: 34, colors: [hue.glow, hue.core], speed: 300, gravity: -60, life: 700, delay: draw });
    this.shake(5, draw);
    this.hold(draw + T(260));
    return draw;
  }

  /** A glowing ball that flies to the target. */
  private orb(from: { x: number; y: number }, to: { x: number; y: number }, hue: { glow: string; core: string }, T: (n: number) => number, r: number): number {
    const o = document.createElement("div");
    o.className = "fx-orb";
    o.style.cssText = `left:${from.x - r}px;top:${from.y - r}px;width:${2 * r}px;height:${2 * r}px;--glow:${hue.glow};--core:${hue.core}`;
    this.layer.append(o);
    const dur = T(340);
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 40 };
    o.animate([
      { transform: "translate(0,0) scale(.6)" },
      { transform: `translate(${mid.x - from.x}px,${mid.y - from.y}px) scale(1.1)` },
      { transform: `translate(${to.x - from.x}px,${to.y - from.y}px) scale(.9)` },
    ], { duration: dur, easing: "ease-in-out", fill: "forwards" }).finished.then(() => o.remove());
    for (let i = 1; i < 8; i++) { // a trail behind it
      const f = i / 8, q = 1 - f;
      this.sparks.emit({ x: q * q * from.x + 2 * q * f * mid.x + f * f * to.x, y: q * q * from.y + 2 * q * f * mid.y + f * f * to.y, n: 4, colors: [hue.glow, hue.core], speed: 60, gravity: 40, size: 2.4, life: 420, delay: dur * f });
    }
    this.sparks.emit({ ...to, n: 20, colors: [hue.glow, hue.core], speed: 220, gravity: 0, life: 520, delay: dur });
    this.burst(to, hue, dur, 100);
    this.hold(dur + T(200));
    return dur;
  }

  /** Little symbols rising off the target (healing, pumps). */
  private rise(r: Rect, hue: { glow: string; core: string }, delay: number, sym: string) {
    for (let i = 0; i < 6; i++) {
      const s = document.createElement("div");
      s.className = "fx-rise";
      s.textContent = sym;
      s.style.cssText = `left:${r.x + r.w * (0.15 + 0.7 * Math.random())}px;top:${r.y + r.h * (0.45 + 0.4 * Math.random())}px;color:${hue.core};--glow:${hue.glow}`;
      this.layer.append(s);
      s.animate([{ transform: "translateY(0)", opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: "translateY(-46px)", opacity: 0 }],
        { duration: 700, delay: delay + i * 70, easing: "ease-out", fill: "both" }).finished.then(() => s.remove());
    }
  }

  /** A countered spell cracks and falls apart where it sat on the stack. */
  private shatter(spot: Spot, T: (n: number) => number, delay: number) {
    const g = this.ghost(spot);
    g.animate([
      { transform: "none", filter: "none", opacity: 1 },
      { transform: "rotate(-4deg) scale(1.03)", filter: "brightness(1.6)", opacity: 1, offset: 0.2 },
      { transform: "rotate(8deg) scale(.7) translateY(30px)", filter: "grayscale(1) brightness(.6)", opacity: 0 },
    ], { duration: T(520), delay, easing: "ease-in", fill: "both" }).finished.then(() => g.remove());
  }

  /**
   * An attacker rears back, strikes its target, hangs there for a blink, and falls back (if it dies it stays where it
   * struck, and leave() takes over). Returns when it strikes out, hits and ends.
   */
  private swing(id: string, spot: Spot, to: Rect, T: (n: number) => number, delay: number, dies: boolean, power: number, target: string | null): { strike: number; hit: number; end: number } {
    const show = this.hide(id);
    const g = this.ghost({ ...spot, html: spot.set ?? spot.html }); // its auras go with it
    g.classList.add("fx-swing");
    const a = center(spot.r), b = center(to), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const reach = Math.max(20, len - Math.min(spot.r.h, to.h + 30) * 0.45), dx = ux * reach, dy = uy * reach;
    const lean = Math.max(-16, Math.min(16, ux * 22)) * (uy < 0 ? 1 : -1);
    const wind = T(230), out = T(110), stop = T(power >= 4 ? 110 : 70), back = T(280), all = wind + out + stop + back;
    const far = `translate(${dx}px,${dy}px) scale(1.2) rotate(${lean}deg)`;
    g.animate([
      { transform: "translate(0,0) scale(1)", offset: 0, easing: "cubic-bezier(.2,.7,.3,1)" },
      { transform: `translate(${-ux * 30}px,${-uy * 30}px) scale(1.22) rotate(${-lean * 0.5}deg)`, offset: wind / all, easing: "cubic-bezier(.7,0,1,.7)" },
      { transform: far, offset: (wind + out) / all, easing: "linear" },
      { transform: far, offset: (wind + out + stop) / all, easing: "cubic-bezier(.3,.1,.3,1)" },
      { transform: "translate(0,0) scale(1)", offset: 1 },
    ], { duration: all, delay, fill: "both" });
    if (spot.rot) (g.firstElementChild as HTMLElement).animate([{ rotate: `${spot.rot}deg` }, { rotate: "0deg", offset: wind / all }, { rotate: "0deg", offset: (wind + out + stop) / all }, { rotate: `${spot.rot}deg` }], { duration: all, delay, fill: "both" });
    setTimeout(() => { g.remove(); show(); }, delay + all);
    const strike = delay + wind, hit = strike + out, at = { x: b.x - ux * 14, y: b.y - uy * 14 }, dir = Math.atan2(uy, ux);
    this.burst(at, { glow: "#ff8a5c", core: "#fff1d6" }, hit, 110 + power * 12);
    this.ring(at, { glow: "#ffd9a8" }, 130 + power * 18, hit);
    this.sparks.emit({ ...at, n: 16 + power * 5, colors: ["#fff1d6", "#ffb45c", "#ff6a3c"], speed: 380 + power * 40, life: 520, angle: dir, spread: 2.2, delay: hit });
    this.shake(2 + power * 1.3, hit);
    if (target) this.run(fieldSel(target), "recoil", [{ translate: "0px 0px" }, { translate: `${ux * 16}px ${uy * 16}px`, offset: 0.2 }, { translate: "0px 0px" }], 340, hit, "ease-out", true);
    this.hold(hit + stop + back * 0.6);
    return { strike, hit, end: dies ? delay + all : hit + stop + back };
  }

  /** A creature leaves the battlefield: dies into the graveyard, is exiled (fades to light), or bounces up. */
  private leave(spot: Spot, pile: Rect | null, how: "die" | "exile" | "bounce", T: (n: number) => number, delay: number, swung = false) {
    const g = this.ghost(spot);
    if (spot.host) g.style.zIndex = "-1"; // still under its creature
    if (swung) { g.style.visibility = "hidden"; setTimeout(() => { g.style.visibility = ""; }, delay); } // its own swing is still on screen
    const mid = center(spot.r);
    if (how === "die") this.sparks.emit({ ...mid, n: 40, colors: ["#3a3532", "#6b625a", "#1d1a18", "#8a4a35"], speed: 90, size: 4, gravity: -90, drag: 1.4, life: 950, w: spot.r.w, h: spot.r.h, dull: true, delay: delay + T(230) });
    if (how === "die") this.sparks.emit({ ...mid, n: 18, colors: ["#ff8a4c", "#ffd08a"], speed: 120, size: 2, gravity: -140, life: 800, w: spot.r.w, h: spot.r.h, delay: delay + T(230) });
    if (how === "exile") this.sparks.emit({ ...mid, n: 44, colors: ["#ffffff", "#fff2c8", "#cfe4ff"], speed: 80, gravity: -220, life: 900, w: spot.r.w, h: spot.r.h, delay: delay + T(180) });
    let frames: Keyframe[];
    if (how === "die") {
      const to = pile ? center(pile) : { x: spot.r.x + spot.r.w / 2, y: spot.r.y + spot.r.h * 1.4 };
      const dx = to.x - (spot.r.x + spot.r.w / 2), dy = to.y - (spot.r.y + spot.r.h / 2);
      const small = pile ? Math.min(0.45, pile.w / spot.r.w) : 0.5;
      frames = [
        { transform: "translate(0,0) rotate(0)", filter: "none", opacity: 1, offset: 0 },
        { transform: "translate(-4px,0) rotate(-3deg)", filter: "brightness(1.5) sepia(1) hue-rotate(-40deg) saturate(3)", offset: 0.08 },
        { transform: "translate(4px,0) rotate(3deg)", filter: "brightness(1.3) sepia(1) hue-rotate(-40deg) saturate(3)", offset: 0.16 },
        { transform: "translate(0,6px) rotate(-8deg)", filter: "grayscale(1) brightness(.75)", opacity: 1, offset: 0.42 },
        { transform: `translate(${dx}px,${dy}px) rotate(-20deg) scale(${small})`, filter: "grayscale(1) brightness(.45)", opacity: 0.15, offset: 1 },
      ];
    } else if (how === "exile") {
      frames = [{ filter: "none", opacity: 1, transform: "scale(1)" }, { filter: "brightness(2.2) saturate(0)", opacity: 0.9, transform: "scale(1.06)", offset: 0.4 }, { filter: "brightness(3) saturate(0)", opacity: 0, transform: "scale(1.15) translateY(-14px)" }];
    } else {
      frames = [{ transform: "none", opacity: 1 }, { transform: "translateY(-10px) rotate(-6deg) scale(1.05)", opacity: 1, offset: 0.3 }, { transform: "translateY(60px) rotate(12deg) scale(.6)", opacity: 0 }];
    }
    g.animate(frames, { duration: T(how === "die" ? 780 : 560), delay, easing: "ease-in-out", fill: "both" }).finished.then(() => g.remove());
  }

  /** A creature that took damage and lived: a shake and the number. */
  private hurt(r: Rect, n: number, delay: number) {
    const f = document.createElement("div");
    f.className = "fx-dmg";
    f.textContent = `-${n}`;
    f.style.cssText = `left:${r.x + r.w / 2}px;top:${r.y + r.h * 0.3}px`;
    this.layer.append(f);
    f.animate([{ opacity: 0, transform: "translate(-50%, 0) scale(.4)" }, { opacity: 1, transform: "translate(-50%, -14px) scale(1.7)", offset: 0.12 }, { opacity: 1, transform: "translate(-50%, -16px) scale(1.15)", offset: 0.3 }, { opacity: 0, transform: "translate(-50%, -40px) scale(1)" }],
      { duration: 1100, delay, fill: "both" }).finished.then(() => f.remove());
  }
}
