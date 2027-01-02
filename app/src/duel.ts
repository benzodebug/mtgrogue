// The duel layer: owns the Forge engine, keeps the latest game view and pending prompt, builds a readable log from
// state snapshots (the engine package has no log of its own), and measures timings for the duel test.
import { createForgeEngine, VERSION, type ForgeEngine } from "@manabrew/forge-wasm";
import type { GameViewDto, Prompt, PromptOutput, DisplayEvent, CardDto, CardView, ZoneKind } from "@manabrew/protocol";
import { toForgeDeck, type Decklist } from "./decks.ts";
import { relicSetup, startingLifeOf, isSeatCard, type Loadout } from "./relics.ts";
import type { CoopSeat } from "./coop.ts";
export interface LogEntry {
  text: string;
  who?: "me" | "them" | "friend" | "sys";
  turnHeader?: boolean;
}

export interface Timings {
  engineReadyMs?: number;
  gameStartMs?: number;
  lastAiTurnMs?: number;
  longestAiTurnMs?: number;
}

export interface DuelEvents {
  onChange(): void;
  /** A new snapshot is about to be shown (the page still shows prev): for animations (fx.ts). */
  onView?(prev: GameViewDto, next: GameViewDto): void;
  onLog(entries: LogEntry[]): void;
  onError(message: string): void;
  /** Whether this prompt passes by itself on that table (smart stops). */
  passes?(prompt: Prompt, view: GameViewDto): boolean;
  /** The rules engine ended the game although nobody has won: it ran into something it couldn't handle. */
  onStopped?(): void;
  /** How long the animations on screen still need (ms): the next thing waits for them. */
  busyMs?(): number;
}

/** Pauses (ms at speed 1) after each kind of AI action, so a human can follow its turn. */
// These are reading times only. Animations bring their own length (busyMs), so nothing is cut off or waits for nothing.
export const PACE = { cast: 1400, resolve: 500, land: 550, attack: 900, block: 2000, dies: 500, life: 500, mine: 200, combat: 500, combatMine: 350 };
/** The AI never moves from one step to the next faster than this (any speed except Instant). */
export const PHASE_MIN_MS = 400;
/** The steps in between, when nothing happens in them: nobody has to read anything there. */
const QUIET_STEPS = new Set(["untap", "upkeep", "draw", "combatBegin", "combatEnd", "cleanup"]), QUIET_MS = 200;
/** With a friend two enemies play in one turn: steps where nothing happens go by faster. */
const COOP_STEP_MS = 200;

/** The engine counts both sides' turns; people count their own: your third turn and the enemy's third are both turn 3. */
export const turnNo = (t: number) => Math.ceil(t / 2);

type Visible = Extract<CardView, { visibility: "visible" }>;
export const isVisible = (c: CardView): c is Visible => c.visibility === "visible";

/** The id a prompt must be answered with (the README calls it `id`, the wire type `promptId`). */
export function promptIdOf(p: Prompt): number {
  const raw = (p as any).id ?? (p as any).promptId;
  return Number(raw);
}

export class Duel {
  engine: ForgeEngine | null = null;
  view: GameViewDto | null = null;
  prompt: Prompt | null = null;
  timings: Timings = {};
  version = VERSION;
  private aiTurnStart: number | null = null;
  private rawActive: string | null = null;
  private events: DuelEvents;
  /** Multiplies every pause; 0 shows everything at once. */
  speed = 1;
  // Snapshots and prompts from the engine wait here and are shown one by one, with pauses after AI actions.
  private queue: ({ view: GameViewDto } | { prompt: Prompt })[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(events: DuelEvents) {
    this.events = events;
  }

  get me() {
    return this.view?.players.find((p) => p.isHuman) ?? null;
  }
  get opponent() {
    return this.view?.players.find((p) => !this.isFriend(p.id)) ?? null;
  }
  /** Playing with a friend: the four seats, in the order of the engine's players (coop.ts). Null in an ordinary duel. */
  coop: CoopSeat[] | null = null;
  seatOf(id: string): CoopSeat | null { return this.coop?.[this.view?.players.findIndex((p) => p.id === id) ?? -1] ?? null; }
  /** You, or the friend on your team. */
  isFriend(id: string | null | undefined) {
    const me = this.me?.id;
    return !!id && (id === me || (!!this.coop && !!me && this.seatOf(id)?.team === this.seatOf(me)?.team));
  }
  /** Your turn. With a friend the whole team takes it together. */
  get myTurn() { const a = this.view?.activePlayerId; return this.coop ? this.isFriend(a) : !!a && a === this.me?.id; }
  /** With a friend: the question I passed on while my partner still thinks, and whether my partner has passed already. */
  passed: Prompt | null = null;
  partnerPassed = false;
  get mate() { return this.coop ? this.view?.players.find((p) => !p.isHuman && this.isFriend(p.id)) ?? null : null; }
  get foes() { return this.view?.players.filter((p) => !this.isFriend(p.id)) ?? []; }
  get won() { return !!this.view?.gameOver && this.isFriend(this.view.winnerId); }

  async boot() {
    const t0 = performance.now();
    const engine = await createForgeEngine({
      onState: (state) => this.receiveState(state.gameView),
      onPrompt: (prompt) => this.receivePrompt(prompt),
      onDisplay: (event) => this.handleDisplay(event),
      onError: (error) => this.events.onError((error as any)?.message ?? String(error)),
      onEvent: (event) => { if (event === "game:forced_end" && this.engine === engine) this.events.onStopped?.(); },
    });
    this.timings.engineReadyMs = performance.now() - t0;
    if (this.coop) engine.dispose(); // a duel with a friend began meanwhile, with an engine of its own: this one mustn't take its place
    else this.engine = engine;
  }

  /** The newest snapshot from the engine, shown or not. */
  private newest: GameViewDto | null = null;
  /** The engine says "game over" to every seat when its game has ended for whatever reason. If nobody has won, it broke down. */
  private engineSaysOver() {
    const engine = this.engine;
    setTimeout(() => { if (engine && this.engine === engine && this.newest && !this.newest.gameOver) { console.error("The rules engine stopped in the middle of a game"); this.events.onStopped?.(); } }, 1200);
  }
  private receiveState(v: GameViewDto) {
    this.newest = v;
    if (v.activePlayerId !== this.rawActive) { this.rawActive = v.activePlayerId; this.turnChanged(v); } // real engine time
    this.queue.push({ view: v });
    this.pump();
  }
  private receivePrompt(prompt: Prompt) {
    if ((prompt.input as { type: string }).type === "gameOver") return this.engineSaysOver();
    this.passed = null;
    if (this.coop) this.partnerPassed = false;
    // with a friend the whole table waits for every answer: what passes by itself is answered before the screen gets there
    const latest = [...this.queue].reverse().find((q): q is { view: GameViewDto } => "view" in q)?.view ?? this.view;
    if (this.coop && latest && this.events.passes?.(realChoices(prompt), latest)) {
      this.passed = prompt;
      try { this.engine?.respond(promptIdOf(prompt), { type: "chooseAction", output: { type: "pass", exhaustStack: false } }); } catch (e) { this.events.onError((e as Error).message); }
      return;
    }
    this.queue.push({ prompt });
    this.pump();
  }

  /** A duel with a friend begins: coop.ts brings the engine (or the way to the host's) and hands over its messages. */
  startCoop(seats: CoopSeat[]) {
    this.engine?.dispose();
    this.engine = null;
    this.reset();
    this.loadouts = null;
    this.aiName = null;
    this.coop = seats;
    this.events.onLog([{ text: `${seats[0].name} and ${seats[1].name} (${seats[0].life} life together) against ${seats[2].name} and ${seats[3].name} (${seats[2].life}).`, who: "sys" }]);
  }
  coopMessage(m: { kind: string; promptId?: number; passed?: boolean; state?: { gameView: GameViewDto }; prompt?: Prompt; error?: { message?: string } }) {
    if (m.kind === "state") this.receiveState(m.state!.gameView);
    else if (m.kind === "prompt") this.receivePrompt(m.prompt!);
    else if (m.kind === "closed") {
      // my partner acted first, or both of us passed: this question is settled
      this.passed = null;
      this.partnerPassed = false;
      this.queue = this.queue.filter((q) => !("prompt" in q) || promptIdOf(q.prompt) !== m.promptId);
      if (this.prompt && promptIdOf(this.prompt) === m.promptId) { this.prompt = null; this.events.onChange(); }
    } else if (m.kind === "partner") { this.partnerPassed = !!m.passed; this.events.onChange(); }
    else if (m.kind === "error") this.events.onError(m.error?.message ?? "The engine refused that.");
  }
  endCoop() {
    this.engine?.dispose();
    this.engine = null;
    this.coop = null;
    this.reset();
  }
  private reset() {
    this.clearQueue();
    this.rawActive = null;
    this.aiTurnStart = null;
    this.view = this.newest = null;
    this.prompt = this.passed = null;
    this.partnerPassed = false;
    this.lifeSet.clear();
    this.heal = this.healId = null;
    this.healOnStack = false;
  }

  /** Shows queued snapshots/prompts in order, waiting after each snapshot that holds an AI action. */
  private pump() {
    if (this.timer) return;
    while (this.queue.length) {
      const item = this.queue.shift()!;
      if ("prompt" in item) {
        const p = this.playtestPrompt(realChoices(item.prompt));
        if (!p) continue;
        this.prompt = p;
        this.events.onChange();
        continue;
      }
      const pause = this.handleView(item.view);
      // no pause once the game is over or when the next thing is our own decision anyway
      if (pause > 0 && !item.view.gameOver) {
        this.timer = setTimeout(() => { this.timer = null; this.pump(); }, pause);
        return;
      }
    }
  }

  // ---- playtesting (playtest.ts): win the duel, heal to full ----
  /** The seat card's healing ability in the current prompt, "asked" (use it at the next chance), "used" (on the stack). */
  private healId: string | null = null;
  private heal: "asked" | "used" | null = null;

  /** The seat card's healing ability never shows as something to play; while it's on the stack we just let it resolve. */
  private playtestPrompt(p: Prompt): Prompt | null {
    this.healId = null;
    if (!this.loadouts?.me.healTo || p.input.type !== "chooseAction") return p;
    const answer = (action: PromptOutput) => { setTimeout(() => { try { this.engine?.respond(promptIdOf(p), action); } catch (e) { this.events.onError((e as Error).message); } }); return null; };
    if (this.heal === "used") {
      if (this.healOnStack) return answer({ type: "chooseAction", output: { type: "pass", exhaustStack: false } });
      this.heal = null;
    }
    const seats = this.zone(this.me?.id, "command")?.cards.filter((c) => isVisible(c) && isSeatCard(c.identity.name)).map((c) => c.id) ?? [];
    const mine = p.input.actions.find((a) => a.type === "activateAbility" && seats.includes(a.cardId));
    if (!mine) return p;
    if (this.heal === "asked") { this.heal = "used"; return answer({ type: "chooseAction", output: { type: "act", actionId: mine.id } }); }
    this.healId = mine.id;
    return { ...p, input: { ...p.input, actions: p.input.actions.filter((a) => a !== mine) } };
  }
  private healOnStack = false;

  /** Life back to full: now, or at the next moment the rules let us act. Returns what to tell the player, if anything. */
  healToFull(): string | null {
    const to = this.loadouts?.me.healTo, me = this.me;
    if (!this.view || this.view.gameOver || !me) return null;
    if (this.coop) return "With a friend, healing works between duels.";
    if (!to) return "Healing works from the next duel on (playtest buttons were off when this one started).";
    if (this.lifeIsSet(me.id) && me.life >= to) return "You're already at full life.";
    if (this.heal) return null;
    if (this.healId && this.prompt) {
      const id = this.healId;
      this.heal = "used";
      this.respond({ type: "chooseAction", output: { type: "act", actionId: id } });
      return null;
    }
    this.heal = "asked";
    return "You'll be healed as soon as you can act.";
  }

  /** Ends the duel as a win for you, exactly as the page would see it from the engine. */
  winNow() {
    const v = this.view, me = this.me;
    if (!v || v.gameOver || !me) return;
    this.clearQueue();
    this.engine?.dispose(); // its game can't be ended as a win, only stopped; the next duel starts a fresh engine
    this.engine = null;
    this.prompt = null;
    this.handleView({ ...v, gameOver: true, winnerId: me.id });
  }

  private clearQueue() {
    this.queue = [];
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** The loadouts of the running duel (life + relics), for the UI. */
  loadouts: { me: Loadout; ai: Loadout } | null = null;

  async start(deck: Decklist, opponentDeck: Decklist, me: Loadout = { baseLife: 20, relics: [] }, ai: Loadout = { baseLife: 20, relics: [] }) {
    if (!this.engine) await this.boot();
    this.coop = null;
    this.reset();
    this.loadouts = { me, ai };
    const t0 = performance.now();
    // Relics ride in the command zone of a Commander-variant game (see relics.ts), with seat cards for the real life.
    const setup = relicSetup(me, ai);
    const myDeck = { ...toForgeDeck(deck), format: "commander", commanders: setup.myCommanders };
    const aiDeck = { ...toForgeDeck(opponentDeck), format: "commander", commanders: setup.aiCommanders };
    const forgeAssets = (await this.engine!.buildAssets([myDeck, aiDeck])) + setup.frames;
    await this.engine!.startGame({ deck: myDeck, opponentDecks: [aiDeck], startingLife: 20, forgeAssets });
    this.timings.gameStartMs = performance.now() - t0;
    const relicNote = me.relics.length ? ` Your relics: ${me.relics.map((r) => r.name).join(", ")}.` : "";
    this.events.onLog([{ text: `Duel started: ${deck.name} (${startingLifeOf(me)} life) vs ${opponentDeck.name} (${startingLifeOf(ai)} life).${relicNote}`, who: "sys" }]);
  }

  respond(action: PromptOutput) {
    if (!this.engine || !this.prompt) return;
    if (action.type !== this.prompt.input.type) return console.warn(`an answer to ${action.type} came too late for ${this.prompt.input.type}`); // the engine would give up on it
    const id = promptIdOf(this.prompt);
    if (this.coop && action.type === "chooseAction" && action.output.type === "pass") this.passed = this.prompt;
    this.prompt = null;
    try {
      this.engine.respond(id, action);
    } catch (e) {
      this.events.onError((e as Error).message);
    }
    this.events.onChange();
  }

  concede() {
    try {
      this.engine?.directive({ type: "concede" });
    } catch (e) {
      this.events.onError((e as Error).message);
    }
  }

  /** A fresh engine for a new game (a running Forge game can only be stopped by ending its worker). */
  async restart(deck: Decklist, opponentDeck: Decklist, me?: Loadout, ai?: Loadout) {
    this.clearQueue();
    this.engine?.dispose();
    this.engine = null;
    await this.start(deck, opponentDeck, me, ai);
  }

  /** The relics in a player's command zone (seat cards are hidden). */
  relicCards(playerId: string | undefined): Visible[] {
    return (this.zone(playerId, "command")?.cards ?? []).filter((c): c is Visible => isVisible(c) && !isSeatCard(c.identity.name));
  }

  card(id: string): Visible | null {
    for (const z of this.view?.zones ?? []) for (const c of z.cards) if (c.id === id && isVisible(c)) return c;
    for (const s of this.view?.stack ?? []) if (s.id === id) return null;
    return null;
  }

  zone(ownerId: string | undefined, kind: ZoneKind) {
    return this.view?.zones.find((z) => z.ownerId === ownerId && z.zone === kind) ?? null;
  }

  playerName(id: string | null | undefined) {
    return this.view?.players.find((p) => p.id === id)?.name ?? "?";
  }

  private handleDisplay(_event: DisplayEvent) {
    // turnChanged display events don't arrive reliably; AI turn time is measured from snapshots (turnChanged below).
  }

  /** How long the AI took over its turn: from it becoming active until the turn passes back to us. */
  private turnChanged(v: GameViewDto) {
    {
      const at = (id: string | undefined) => this.coop?.[v.players.findIndex((p) => p.id === id)]?.team;
      const mine = this.coop ? at(v.activePlayerId) === at(v.players.find((p) => p.isHuman)?.id) : v.players.find((p) => p.id === v.activePlayerId)?.isHuman;
      const now = performance.now();
      if (mine && this.aiTurnStart != null) {
        const ms = now - this.aiTurnStart;
        this.timings.lastAiTurnMs = ms;
        this.timings.longestAiTurnMs = Math.max(this.timings.longestAiTurnMs ?? 0, ms);
        this.aiTurnStart = null;
      } else if (mine === false) {
        this.aiTurnStart = now;
      }
    }
  }

  /**
   * Players whose real starting life is in place. The engine starts everyone at the Commander variant's 40 and the
   * seat card sets the real number at the beginning of the game (relics.ts); with a start-of-game relic prompt
   * (Seer's Lens, Surveyor's Stake) that can happen after turn 1 has begun, so this goes by the number, not the turn.
   */
  private lifeSet = new Set<string>();
  lifeIsSet(playerId: string) { return this.lifeSet.has(playerId); }
  /** The starting life a player's loadout gives. */
  startingLife(playerId: string) {
    const seat = this.seatOf(playerId);
    if (seat) return seat.life;
    const p = this.view?.players.find((x) => x.id === playerId), l = this.loadouts;
    return l ? startingLifeOf(p?.isHuman ? l.me : l.ai) : 20;
  }

  /** Shows a snapshot; returns how long to pause after it (ms, speed applied). */
  /** What the AI player is called (the opponent's name in a run); the engine's own name otherwise. */
  aiName: string | null = null;

  private handleView(next: GameViewDto): number {
    const prev = this.view;
    this.healOnStack = next.stack.some((s) => isSeatCard(s.identity.name));
    if (this.healOnStack) next = { ...next, stack: next.stack.filter((s) => !isSeatCard(s.identity.name)) };
    if (this.aiName) next = { ...next, players: next.players.map((p) => (p.isHuman ? p : { ...p, name: this.aiName! })) };
    if (this.coop) next = { ...next, players: next.players.map((p) => (p.isHuman ? { ...p, name: "You" } : p)) };
    this.view = next;
    const setBefore = new Set(this.lifeSet);
    // (a friend who comes back in the middle of a duel never sees the starting number: by turn 2 it's in place)
    for (const p of next.players) if (!this.lifeSet.has(p.id) && (p.life === this.startingLife(p.id) || (this.coop && next.turn > 1))) this.lifeSet.add(p.id);
    const entries = prev ? diffViews(prev, next, setBefore, this.coop ? (id) => this.isFriend(id) : undefined) : [];
    const pace = prev ? paceFor(prev, next, this.myTurn) : { ms: 0, aiStep: false };
    let pause = pace.ms * this.speed;
    if (pace.aiStep && this.speed > 0) pause = Math.max(pause, this.coop ? COOP_STEP_MS : !pace.ms && QUIET_STEPS.has(next.step) ? QUIET_MS : PHASE_MIN_MS);
    if (next.gameOver && !prev?.gameOver) {
      const winner = next.players.find((p) => p.id === next.winnerId);
      entries.push({ text: winner ? (this.won ? "You win the duel!" : this.coop ? "Your enemies win the duel." : `${winner.name} wins the duel.`) : "The duel ended in a draw.", who: "sys" });
    }
    if (entries.length) this.events.onLog(entries);
    if (prev) this.events.onView?.(prev, next);
    this.events.onChange();
    pause = Math.max(pause, this.events.busyMs?.() ?? 0);
    // nobody is watching a hidden window, and the browser slows its timers down: show the newest state at once
    if (this.coop && document.hidden) return 0;
    // the others play on while this page shows what they did: the further behind it is, the faster it goes
    return this.coop ? pause * Math.min(1, Math.max(0.25, 8 / Math.max(this.queue.length, 1))) : pause;
  }
}

// ---- pacing: how long to let a change sit on screen ---------------------------------------------------------------

function paceFor(prev: GameViewDto, next: GameViewDto, myTurn: boolean): { ms: number; aiStep: boolean } {
  const human = new Set(next.players.filter((p) => p.isHuman).map((p) => p.id));
  const ai = (id: string) => !human.has(id);
  const b = where(next);
  const a = where(prev);
  let ms = 0;
  const bump = (n: number) => { ms = Math.max(ms, n); };
  // a new step (or turn) on the AI's turn: never faster than PHASE_MIN_MS
  const aiStep = !myTurn && (next.step !== prev.step || next.turn !== prev.turn);

  // new things on the stack (once their costs are paid)
  const before = new Set(prev.stack.filter((s) => !s.isCasting).map((s) => s.id));
  for (const s of next.stack) {
    if (before.has(s.id) || s.isCasting) continue;
    bump(ai(s.controllerId) ? PACE.cast : PACE.mine);
  }
  // something left the stack (resolved or was countered)
  const nowIds = new Set(next.stack.map((s) => s.id));
  for (const s of prev.stack) if (!s.isCasting && !nowIds.has(s.id)) bump(ai(s.controllerId) ? PACE.resolve : PACE.mine);

  for (const [id, now] of b) {
    const was = a.get(id);
    if (!was || was.zone === now.zone) continue;
    if (now.zone === "battlefield" && was.zone === "hand" && isLand(now.card) && ai(now.owner)) bump(PACE.land);
    if (was.zone === "battlefield" && now.zone !== "battlefield") bump(PACE.dies);
  }
  const attacking = (v: GameViewDto) => new Set(v.zones.flatMap((z) => z.cards.filter((c) => isVisible(c) && c.isAttacking).map((c) => c.id)));
  const wasAtt = attacking(prev);
  if ([...attacking(next)].some((id) => !wasAtt.has(id))) bump(!myTurn ? PACE.attack : PACE.mine);
  if ((next.combatAssignments?.length ?? 0) > (prev.combatAssignments?.length ?? 0)) bump(!myTurn ? PACE.block / 2 : PACE.block); // time to see who blocks whom
  // combat damage: time for the attackers' swings (fx.ts) before the game moves on
  const dmg = (s: string) => s === "combatDamage" || s === "combatFirstStrikeDamage";
  if (wasAtt.size && dmg(next.step) && next.step !== prev.step) bump(!myTurn ? PACE.combat : PACE.combatMine);
  for (const p of next.players) if (prev.players.find((q) => q.id === p.id)?.life !== p.life) bump(PACE.life);
  return { ms, aiStep };
}

// ---- log from snapshots ----------------------------------------------------------------------------------------

function where(view: GameViewDto) {
  const map = new Map<string, { zone: ZoneKind; owner: string; card: CardView }>();
  for (const z of view.zones) for (const c of z.cards) map.set(c.id, { zone: z.zone, owner: z.ownerId, card: c });
  return map;
}

/**
 * "A source of your choice" (Circles of Protection, Eye for an Eye): Forge lists its own headings ("--PERMANENTS:--")
 * among the cards, and answering with one hangs the engine. They're taken out, and so are the hidden seat cards.
 */
function realChoices(p: Prompt): Prompt {
  if (p.input.type !== "chooseCards") return p;
  const cards = p.input.cards.filter((c) => !/^--.*--$/.test(c.identity.name) && !isSeatCard(c.identity.name));
  return cards.length && cards.length < p.input.cards.length ? { ...p, input: { ...p.input, cards } } : p;
}

const nameOf = (c: CardView | undefined) => (c && isVisible(c) ? c.identity.name : "a card");
const isLand = (c: CardView) => isVisible(c) && c.types.includes("Land");

/** isFriend: playing with a friend, who's on your side (their lines look different, and each team has one life total). */
function diffViews(prev: GameViewDto, next: GameViewDto, lifeSet: Set<string>, isFriend?: (id: string) => boolean): LogEntry[] {
  const out: LogEntry[] = [];
  const human = new Set(next.players.filter((p) => p.isHuman).map((p) => p.id));
  const who = (playerId: string) => (human.has(playerId) ? "me" : isFriend?.(playerId) ? "friend" : "them") as LogEntry["who"];
  const pname = (id: string) => next.players.find((p) => p.id === id)?.name ?? "?";
  /** "You play" / "Forge AI plays". */
  const says = (id: string, verb: string) => `${pname(id)} ${human.has(id) ? verb : verb + "s"}`; // all our verbs take a plain -s

  if (next.turn !== prev.turn) {
    out.push({ text: `Turn ${turnNo(next.turn)}: ${isFriend ? (isFriend(next.activePlayerId) ? "your team" : "the enemies") : pname(next.activePlayerId)}`, who: "sys", turnHeader: true });
  }

  // spells and abilities put on the stack
  // (a spell sits on the stack with isCasting while its costs are paid; log it once that's done)
  const before = new Set(prev.stack.filter((s) => !s.isCasting).map((s) => s.id));
  for (const s of next.stack) {
    if (before.has(s.id) || s.isCasting) continue;
    // an ability's source is already on the battlefield; a spell's isn't
    const onField = next.zones.some((z) => z.zone === "battlefield" && z.cards.some((c) => c.id === s.sourceId));
    const verb = onField || (!s.isPermanentSpell && s.sourceAbilityText) ? "activate" : "cast";
    const t = (s.text || "").replace(/^.*?\(\d+\) - /, ""); // Forge prefixes "Name (id) - "
    const what = verb === "cast" ? s.identity.name : `${s.identity.name}${t ? `: ${t.length > 70 ? t.slice(0, 67) + "…" : t}` : ""}`;
    out.push({ text: `${says(s.controllerId, verb)} ${what}`, who: who(s.controllerId) });
  }

  // cards changing zones
  const a = where(prev);
  const b = where(next);
  for (const [id, now] of b) {
    const was = a.get(id);
    if (was && was.zone === now.zone) continue;
    const owner = now.owner;
    const n = nameOf(now.card);
    // a card we couldn't see before came from a hidden zone: the hand if the hand shrank, else the library (a search)
    const handCount = (v: GameViewDto) => v.zones.find((z) => z.ownerId === owner && z.zone === "hand")?.count ?? 0;
    const fromHand = was ? was.zone === "hand" : handCount(next) < handCount(prev);
    if (now.zone === "battlefield" && fromHand && isLand(now.card)) {
      out.push({ text: `${says(owner, "play")} ${n}`, who: who(owner) });
    } else if (now.zone === "battlefield" && !was && !fromHand && isLand(now.card)) {
      out.push({ text: `${n} enters the battlefield from ${human.has(owner) ? "your" : pname(owner) + "'s"} library`, who: who(owner) });
    } else if (now.zone === "battlefield" && was && was.zone !== "hand") {
      out.push({ text: `${n} enters the battlefield (from ${was.zone})`, who: who(owner) });
    } else if (now.zone === "graveyard" && was?.zone === "battlefield") {
      out.push({ text: `${n} is put into ${human.has(owner) ? "your" : pname(owner) + "'s"} graveyard`, who: who(owner) });
    } else if (now.zone === "graveyard" && was?.zone === "hand") {
      out.push({ text: `${says(owner, "discard")} ${n}`, who: who(owner) });
    } else if (now.zone === "exile") {
      out.push({ text: `${n} is exiled`, who: who(owner) });
    }
  }

  // life totals (not until a player's starting life is set: that change is the seat card, see relics.ts)
  for (const p of next.players.filter((x) => lifeSet.has(x.id))) {
    const old = prev.players.find((q) => q.id === p.id);
    if (old && old.life !== p.life) {
      const d = p.life - old.life;
      if (isFriend) {
        const ours = isFriend(p.id);
        if (next.players.find((q) => isFriend(q.id) === ours) === p) out.push({ text: `${ours ? "Your team" : "The enemy team"} ${d < 0 ? "loses" : "gains"} ${Math.abs(d)} life (${p.life})`, who: ours ? "me" : "them" });
        continue;
      }
      out.push({ text: `${says(p.id, d < 0 ? "lose" : "gain")} ${Math.abs(d)} life (${p.life})`, who: who(p.id) });
    }
  }

  // attackers declared
  const attacking = (v: GameViewDto) =>
    new Set(v.zones.flatMap((z) => z.cards.filter((c) => isVisible(c) && c.isAttacking).map((c) => c.id)));
  const wasAtt = attacking(prev);
  const newAtt = [...attacking(next)].filter((id) => !wasAtt.has(id));
  if (newAtt.length) {
    // teammates attack together, each with their own creatures
    const boss = (id: string) => { const c = b.get(id)?.card; return isFriend && c && isVisible(c) ? c.controllerId : next.activePlayerId; };
    for (const p of new Set(newAtt.map(boss))) {
      const names = newAtt.filter((id) => boss(id) === p).map((id) => nameOf(b.get(id)?.card)).join(", ");
      out.push({ text: `${says(p, "attack")} with ${names}`, who: who(p) });
    }
  }

  // blockers declared
  const oldBlocks = new Set((prev.combatAssignments ?? []).map((x) => x.blockerId + ">" + x.attackerId));
  for (const x of next.combatAssignments ?? []) {
    if (oldBlocks.has(x.blockerId + ">" + x.attackerId)) continue;
    const blocker = b.get(x.blockerId);
    const ctrl = blocker && isVisible(blocker.card) ? blocker.card.controllerId : blocker?.owner ?? "";
    out.push({ text: `${says(ctrl, "block")} ${nameOf(b.get(x.attackerId)?.card)} with ${nameOf(blocker?.card)}`, who: who(ctrl) });
  }
  return out;
}

export type { CardDto };
