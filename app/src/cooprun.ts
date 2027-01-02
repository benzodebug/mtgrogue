// A whole run with a friend: the rules, without screens or connections (coop.ts carries the messages, test/cooprun-check.ts plays
// hundreds of runs). Each of the two has a run of their own (cards, deck, gold, relics, rewards, shop); they share the path, the
// duels and the life. What they share only changes by a "turn", which the host makes once both are done with what's in front of
// them, and both pages carry out the same way. Each page keeps both runs, so either of them can go and come back.
import { characterById } from "./characters.ts";
import { enemyById } from "./planes/index.ts";
import { relicById } from "./relics.ts";
import {
  arrive, lentRelics, deckSizeOk, drawNode, drawSecond, enterStep, finishFight, fightPlan, foesMore, makeRun, minDeckOf, planeOf, rndOf, secondOf,
  type FightPlan, type RelicMarks, type Run, type RunCo, type RunNode,
} from "./run.ts";

/** The two players' shared life (as in Two-Headed Giant). */
export const TEAM_LIFE = 30;

/** life and max: the team's when this turn begins. foe: what both of them brought upon themselves (RunCo.foe). */
export type Turn = { seq: number; life: number; max: number; foe?: number } & (
  | { k: "begin"; id: string; plane: string; node: RunNode; chars: [string, string] }
  | { k: "step"; step: number; node: RunNode }
  | { k: "fight"; fight: FightPlan }
  | { k: "result"; won: boolean; marks: [RelicMarks, RelicMarks] }
  | { k: "plane"; plane: string; node: RunNode }
  | { k: "end" }
);
export type RunMsg = { t: "run"; run: Run } | { t: "turn"; turn: Turn } | { t: "giveup" };
/** What each page tells the other when they meet (again). */
export interface Meeting { run: Run | null; yours: Run | null; last: Turn | null; /** The host's duel is still going. */ duel: boolean }
export interface Saved { run: Run; friend: Run | null; last: Turn | null }

/** What a player is waiting with: null while there is still something to do. */
export function stageOf(r: Run): string | null {
  const h = r.queue[0], vote = r.co!.vote;
  if (r.result) return "over";
  if (h) return h.kind === "planeSelect" && vote ? "plane:" + vote : null;
  if (r.fight) return vote === "fight" ? "fight" : null;
  if (r.node.kind === "choice" && !r.node.done) return vote ? "route:" + vote : null;
  if (r.co!.wants) return "wants";
  return r.node.done ? "done" : null;
}

/** What the partner is doing, in words. */
export function doingText(r: Run): string {
  const h = r.queue[0], vote = r.co!.vote;
  if (r.result) return r.result === "won" ? "The run is won" : "The run is over";
  switch (h?.kind) {
    case "startPack": return `Opening pack ${h.no} of ${h.of}`;
    case "pack": return "Opening a booster";
    case "deck": return "Building a deck";
    case "reward": return "Choosing a card";
    case "relic": return "Looking at a new relic";
    case "shop": return "In the shop";
    case "pickCollection": return "Going through the collection";
    case "planeSelect": return vote ? "Has chosen a plane" : "Choosing the next plane";
    case "text": return "Reading";
    case "game": return `Playing: ${h.title}`;
  }
  if (r.fight) return vote === "fight" ? "Ready to fight" : "Getting ready for the fight";
  if (r.node.kind === "choice" && !r.node.done) return vote ? `Wants the ${vote === "elite" ? "elite" : "safer"} path` : "Choosing the path";
  if (r.node.kind === "event" && !r.node.done) return "Deciding what to do";
  return "Done, waiting for you";
}

const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** What the page does for the run. */
export interface Hooks {
  send(m: RunMsg): void;
  /** Host: both are ready to fight. */
  duel(): void;
  /** A shared turn was carried out (the run may be a new object). */
  turned(t: Turn): void;
  /** Something changed: keep it, show it. */
  changed(): void;
}

export class CoopRun {
  run: Run | null = null;
  friend: Run | null = null;
  /** The latest turn, for a friend who missed it. */
  last: Turn | null = null;
  private sent = "";
  /** A shared turn is being carried out: what it changes is told once, at its end. */
  private busy = false;

  readonly seat: 0 | 1;
  private io: Hooks;
  constructor(seat: 0 | 1, io: Hooks) { this.seat = seat; this.io = io; }

  restore(s: Saved) {
    this.run = s.run; this.friend = s.friend; this.last = s.last;
    if (this.run.co!.vote === "fight") this.run.co!.vote = null;
  }
  get saved(): Saved | null { return this.run && { run: this.run, friend: this.friend, last: this.last }; }

  // ---- life ----
  /** The team's life from what both did since the step began. A partner who is a turn behind has nothing to add yet. */
  private refresh() {
    const r = this.run!, co = r.co!;
    if (r.result) return;
    const f = this.friend?.co?.seq === co.seq ? this.friend.co : { dl: 0, dm: 0 };
    r.maxLife = co.shownMax = co.baseMax + co.dm + f.dm;
    r.life = co.shown = Math.min(r.maxLife, Math.max(1, co.base + co.dl + f.dl));
  }

  /** "I'm ready to fight", or not yet. */
  ready(on: boolean) {
    const r = this.run;
    if (!r?.fight || r.queue.length || (on && !deckSizeOk(r))) return;
    r.co!.vote = on ? "fight" : null;
    this.changed();
  }

  /** After anything this player did. */
  changed(always = false) {
    const r = this.run;
    if (!r || this.busy) return;
    const co = r.co!;
    co.dl += r.life - co.shown;
    co.dm += r.maxLife - co.shownMax;
    co.shown = r.life; co.shownMax = r.maxLife;
    this.refresh();
    const now = JSON.stringify(r);
    if (always || now !== this.sent) { this.sent = now; this.io.send({ t: "run", run: copy(r) }); }
    this.io.changed();
    this.advance();
  }

  // ---- messages ----
  receive(m: RunMsg) {
    if (m.t === "run") {
      if (!this.run || m.run.co?.id !== this.run.co!.id) return;
      this.friend = m.run;
      this.refresh();
      this.io.changed();
      this.advance();
    } else if (m.t === "turn") {
      if (this.seat === 1) this.take(m.turn);
    } else if (this.seat === 0) this.end();
  }
  meeting(duel: boolean): Meeting { return { run: this.run && copy(this.run), yours: this.friend && copy(this.friend), last: this.last, duel }; }
  /** The other page is here (again): both end up with the same run at the same turn. */
  meet(m: Meeting) {
    if (this.seat === 0) {
      if (this.run && m.run?.co?.id === this.run.co!.id && m.run.co!.seq >= (this.friend?.co?.seq ?? 0)) this.friend = m.run;
      if (this.run) { this.refresh(); this.io.changed(); }
      return;
    }
    if (!m.run) { this.run = this.friend = this.last = null; return; } // the host doesn't know of a run
    const id = m.run.co!.id, seq = m.run.co!.seq;
    if (this.run?.co!.id !== id || this.run.co!.seq < (m.yours?.co?.seq ?? 0)) this.run = m.yours; // a new page or another computer: the host has kept it
    this.friend = m.run;
    if (this.run && !m.duel && this.run.co!.vote === "fight") this.run.co!.vote = null;
    if (m.last && (this.run?.co!.seq ?? 0) < seq) this.take(m.last); else if (this.run) this.io.turned(m.last!);
    this.changed(true);
  }

  // ---- shared turns ----
  /** Host: both are at the table and agree on the first plane. */
  begin(chars: [string, string], plane: string) {
    this.run = this.friend = null;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
    const co = this.freshCo(id), first = makeRun(characterById(chars[0])!, seed(), plane, co);
    this.make({ k: "begin", id, plane, node: copy(first.node), chars, seq: 1, life: TEAM_LIFE, max: TEAM_LIFE }, first);
  }
  private freshCo(id: string): RunCo { return { id, seat: this.seat, seq: 1, base: TEAM_LIFE, baseMax: TEAM_LIFE, dl: 0, dm: 0, shown: TEAM_LIFE, shownMax: TEAM_LIFE, vote: null, wants: null }; }

  private make(t: Turn, ready?: Run) {
    if (ready) this.run = ready; else this.carryOut(this.run!, copy(t));
    this.last = t;
    this.io.changed(); // kept before it's told: the host is never behind
    this.io.send({ t: "turn", turn: t });
    this.io.turned(t);
    this.changed();
  }
  private take(t: Turn) {
    if (t.k === "begin") {
      if (this.run?.co!.id === t.id) return;
      this.run = makeRun(characterById(t.chars[1])!, seed(), t.plane, this.freshCo(t.id), copy(t.node));
      if (this.friend?.co?.id !== t.id) this.friend = null;
    } else {
      if (!this.run || this.run.co!.seq >= t.seq) return;
      this.carryOut(this.run, copy(t));
    }
    this.last = t;
    this.io.turned(t);
    this.changed();
  }

  private carryOut(r: Run, t: Turn) {
    const co = r.co!;
    this.busy = true;
    co.seq = t.seq; co.dl = co.dm = 0; co.vote = co.wants = null; co.foe = t.foe ?? 0;
    r.life = co.shown = co.base = t.life;
    r.maxLife = co.shownMax = co.baseMax = t.max; // (a relic gained below adds to it, as this player's own change)
    if (t.k === "step") { r.step = t.step; enterStep(r, copy(t.node)); }
    else if (t.k === "plane") arrive(r, t.plane, copy(t.node));
    else if (t.k === "fight") {
      const e = enemyById(t.fight.enemyId)!;
      r.fight = copy(t.fight);
      r.seen.push(e.id);
      if (t.fight.second) r.seen.push(t.fight.second.enemyId);
      if (!t.fight.fromEvent) { r.node.enemyId = e.id; r.story.push(`${t.fight.elite ? "Chose the elite path" : "Chose the safer path"}: ${e.name}.`); }
    } else if (t.k === "result") { finishFight(r, t.won, t.life, t.marks[this.seat]); }
    else if (t.k === "end") { r.fight = null; r.queue = []; r.result = "lost"; r.story.push("The two of you ended the run."); }
    this.busy = false;
  }

  /** Host: a duel is over. */
  result(won: boolean, lifeLeft: number, marks: [RelicMarks, RelicMarks]) {
    const r = this.run;
    if (this.seat !== 0 || !r?.fight) return;
    const boss = enemyById(r.fight.enemyId)!.tier === "boss";
    const life = !won ? 0 : boss ? r.maxLife : Math.min(r.maxLife, Math.max(1, lifeLeft));
    this.make({ k: "result", won, marks, seq: r.co!.seq + 1, life, max: r.maxLife });
  }
  /** Either of them ends the run for both. */
  end() {
    const r = this.run;
    if (!r || r.result) return;
    if (this.seat === 1) return this.io.send({ t: "giveup" });
    this.make({ k: "end", seq: r.co!.seq + 1, life: r.life, max: r.maxLife });
  }
  /** The duel couldn't be started or was broken off: the host has to say again that they're ready. */
  notReady() { const co = this.run?.co; if (co?.vote === "fight") { co.vote = null; this.changed(); } }

  /** Host: on to what comes next, once both are done and agree. */
  private advance() {
    const r = this.run, f = this.friend;
    if (this.seat !== 0 || !r || r.result || !f || f.co!.seq !== r.co!.seq) return;
    const mine = stageOf(r), theirs = stageOf(f);
    if (!mine || !theirs) return;
    const next = { seq: r.co!.seq + 1, life: r.life, max: r.maxLife, foe: foesMore(r) + foesMore(f) }, both = mine === theirs;
    if (mine === "fight" || theirs === "fight") { if (both && deckSizeOk(r) && deckSizeOk(f)) this.io.duel(); return; }
    if (mine.startsWith("route:")) {
      if (!both) return;
      const o = r.node.options!.find((x) => x.elite === (mine === "route:elite"))!, e = enemyById(o.enemyId)!;
      return this.make({ ...next, k: "fight", fight: { ...fightPlan(r, e), second: secondOf(r, o.second!) } });
    }
    if (mine.startsWith("plane:")) {
      if (!both) return;
      const plane = mine.slice(6), there: Run = { ...r, planeId: plane, planeNo: r.planeNo + 1, step: 0 };
      const node = drawNode(there);
      r.rng = there.rng;
      return this.make({ ...next, k: "plane", plane, node });
    }
    const wants = [r.co!.wants, f.co!.wants].filter((w): w is FightPlan => !!w);
    if (wants.length) {
      // an event of one of them leads to a fight: both fight it (two different ones: both enemies at once)
      const [a, b] = wants, other = b && b.enemyId !== a.enemyId ? { enemyId: b.enemyId, lifeDelta: b.lifeDelta, cutCards: b.cutCards } : secondOf(r, drawSecond(r, a.enemyId, rndOf(r)));
      return this.make({ ...next, k: "fight", fight: { ...a, second: other } });
    }
    if (r.step >= planeOf(r).steps.length - 1) return;
    const step = r.step + 1, there: Run = { ...r, step };
    const node = drawNode(there);
    r.rng = there.rng;
    this.make({ ...next, k: "step", step, node });
  }
}

const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
/** Relics and curses of a run, as they come to the table. */
export const relicsOf = (r: Run) => [...r.relics, ...lentRelics(r), ...r.curses].map(relicById).filter((x) => x !== null);
export const readyToFight = (r: Run) => deckSizeOk(r) || `Your deck needs at least ${minDeckOf(r)} cards in this act.`;
