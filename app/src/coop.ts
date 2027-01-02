// Playing with a friend: Two-Headed Giant. Two people against two enemies on one board, one life total and one turn per team.
// The host's page runs the rules engine (our own build with teams, public/engine, see engine/README.md). The friend's page
// has no engine: it gets the friend's own view and prompts through a Link and sends the answers back.
// Between duels the two play a run together (cooprun.ts has its rules); this file carries it over the line and keeps it.
// The Link is the only part that knows how the two pages reach each other: over the internet (online.ts), or two windows of one
// browser (for tests: localStorage rw.link = "window").
import { createForgeEngine, type ForgeEngine } from "@manabrew/forge-wasm";
import { createSeat, noteSeatMessage, readSeatMessage } from "@manabrew/forge-wasm/seat";
import type { DirectiveInput, PromptOutput } from "@manabrew/protocol";
import { characterById } from "./characters.ts";
import { toForgeDeck } from "./decks.ts";
import { enemyById } from "./planes/index.ts";
import { neverBlocks } from "./cards.ts";
import type { Enemy } from "./planes/types.ts";
import { seatSetup, type Loadout, type Relic } from "./relics.ts";
import { PLAYER, deckOf, easedDeck, enemyLife, enemyRelics, HEAD_START, planeOf, toDecklist, useOwnRun, useRun, type RelicMarks } from "./run.ts";
import { CoopRun, TEAM_LIFE, relicsOf, type Meeting, type RunMsg, type Saved, type Turn } from "./cooprun.ts";
import { OnlineLink, inviteBase, type LineState } from "./online.ts";

/** A place at the table, in the engine's order: host, friend, enemy, enemy. */
export interface CoopSeat { name: string; team: 0 | 1; life: number; art: { name: string; set: string } }
/** Both pages must be the same version of the game: raise it when the messages change. */
const PROTOCOL = 10;
const HOST = 0, FRIEND = 1;

export type Msg =
  /** answered: this is the answer to a hello. */
  | { t: "hello"; v: number; id: string; meet: Meeting; answered: boolean }
  /** plane: where they want to begin, once both are ready. */
  | { t: "lobby"; charId: string; ready: boolean; plane: string | null }
  | RunMsg
  | { t: "start"; seats: CoopSeat[]; foes: string[] }
  | { t: "engine"; message: any }
  | { t: "respond"; promptId: number; action: PromptOutput }
  | { t: "directive"; directive: DirectiveInput }
  | { t: "unpass"; promptId: number }
  /** The duel is broken off; both are back in the run. */
  | { t: "back"; why: string }
  /** Playtest: the friend pressed "Win duel". */
  | { t: "win" }
  /** The page closed; it may come back. */
  | { t: "gone" }
  | { t: "bye"; why?: string };

export interface Link {
  send(m: Msg): void; close(): void; onMessage: (m: Msg) => void;
  /** The line can drop and come back; a friend who reloads the page is let in again (the link itself keeps strangers out). */
  resumes?: boolean;
}

/** Two windows of the same browser. */
class WindowLink implements Link {
  onMessage: (m: Msg) => void = () => {};
  private ch: BroadcastChannel;
  constructor(code: string) {
    this.ch = new BroadcastChannel("rw-coop-" + code);
    this.ch.onmessage = (e) => this.onMessage(e.data);
  }
  send(m: Msg) { this.ch.postMessage(m); }
  close() { this.ch.close(); }
}

/** The run with a friend kept on this computer: one as the host, one as the friend. */
const KEY = (role: "host" | "guest") => "rw.coop." + role;
export function keptRun(role: "host" | "guest"): { code: string; saved: Saved } | null {
  try { const k = JSON.parse(localStorage.getItem(KEY(role)) ?? "null"); return k?.saved?.run?.co && planeOf(k.saved.run) ? k : null; } catch { return null; }
}
const forget = (role: "host" | "guest") => localStorage.removeItem(KEY(role));

export interface CoopEvents {
  /** The lobby changed: someone joined, chose, got ready, left. */
  lobby(): void;
  /** The duel starts: seats, the enemies, and what answers prompts on this page. */
  start(seats: CoopSeat[], foes: Enemy[]): void;
  engine(engine: ForgeEngine): void;
  message(message: any): void;
  error(text: string): void;
  /** Both runs moved on together (or the run is there again): show where they are. */
  turned(turn: Turn | null): void;
  /** Something about the partner changed. */
  partner(): void;
  /** The duel was broken off. */
  back(why: string): void;
  /** Playtest: the friend wants the duel won. */
  win(): void;
}

export class Coop {
  friend: { charId: string; ready: boolean; plane: string | null } | null = null;
  me: { charId: string; ready: boolean; plane: string | null };
  readonly game: CoopRun;
  /** The friend's page is closed. */
  gone = false;
  /** Host: this duel is decided. */
  private decided = false;
  /** Why the other page is gone (it left, or it can't play with this one). */
  lost: string | null = null;
  starting = false;
  private link: Link;
  /** The friend's last view and the question they still have to answer: for when they come back on a fresh page. */
  private lastStart: Msg | null = null;
  private lastState: any = null;
  private lastPrompt: any = null;
  private local: ForgeEngine | null = null;
  private table: TeamTable | null = null;
  private id = crypto.randomUUID();
  private friendId: string | null = null;
  private leave = () => {
    if (!(this.link instanceof OnlineLink)) this.link.send({ t: "gone" });
    else if (this.role === "host") this.link.goodbye(true); // a friend's page that goes is noticed by its silence
  };

  constructor(readonly role: "host" | "guest", readonly code: string, charId: string, private ev: CoopEvents) {
    this.me = { charId, ready: false, plane: null };
    this.game = new CoopRun(role === "host" ? 0 : 1, {
      send: (m) => this.link.send(m),
      duel: () => void this.startDuel(),
      turned: (t) => {
        this.open();
        if (t.k === "begin" && this.me.ready) { this.me = { charId: this.me.charId, ready: false, plane: null }; this.tell(); }
        this.ev.turned(t);
      },
      changed: () => { this.keep(); this.ev.partner(); },
    });
    const kept = keptRun(role);
    if (kept?.code === code) { this.game.restore(kept.saved); this.me.charId = this.game.run!.charId; this.open(); }
    this.link = localStorage.getItem("rw.link") === "window" ? new WindowLink(code) : new OnlineLink(role, code, () => this.ev.lobby());
    this.link.onMessage = (m) => this.receive(m);
    addEventListener("pagehide", this.leave);
    if (this.link instanceof OnlineLink) this.link.onNewHost = () => this.hello(false);
    if (role === "guest" || !this.link.resumes) this.hello(false);
  }
  /** The run on the screen is this one. */
  private open() { if (this.game.run) useRun(this.game.run, () => this.game.changed()); }
  private keep() {
    const saved = this.game.saved;
    if (saved) try { localStorage.setItem(KEY(this.role), JSON.stringify({ code: this.code, saved })); } catch (e) { console.warn("co-op run not saved", e); }
  }
  get run() { return this.game.run; }
  /** The partner's character and run, as far as they're known. */
  get mate() { return this.game.friend; }
  static newCode() { const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => abc[b % abc.length]).join(""); }
  get inviteUrl() { return `${inviteBase()}?with=${this.code}`; }
  /** How the two are connected (null: two windows of one browser), and what to tell when it takes long. */
  get line(): LineState | null { return this.link instanceof OnlineLink ? this.link.state : null; }
  get trouble() { return this.link instanceof OnlineLink ? this.link.trouble : null; }
  /** The friend's connection dropped; the game waits for it. */
  get away() { return this.gone || this.line === "away" || (!!this.run && !this.friend); }

  private get duelling() { return this.role === "host" && this.starting && !this.decided; }
  private hello(answered: boolean) { this.link.send({ t: "hello", v: PROTOCOL, id: this.id, meet: this.game.meeting(this.duelling), answered }); }
  private tell() { this.link.send({ t: "lobby", ...this.me }); }

  choose(charId: string) { this.me.charId = charId; this.tell(); this.ev.lobby(); }
  ready(on: boolean) {
    this.me = { charId: this.me.charId, ready: on, plane: null };
    this.tell();
    this.ev.lobby();
  }
  /** Both are ready: the plane this player wants to begin on. The run starts when both want the same. */
  choosePlane(id: string) {
    this.me.plane = this.me.plane === id ? null : id;
    this.tell();
    this.ev.lobby();
    this.maybeBegin();
  }
  get choosingPlane() { return !this.run && !this.lost && this.me.ready && !!this.friend?.ready; }
  private maybeBegin() {
    if (this.role !== "host" || !this.choosingPlane || !this.me.plane || this.me.plane !== this.friend!.plane) return;
    if (!characterById(this.friend!.charId)?.playable) return;
    this.game.begin([this.me.charId, this.friend!.charId], this.me.plane);
  }
  /** After a run: back to choosing, still connected. */
  again() {
    this.leaveTable();
    forget(this.role);
    this.game.run = this.game.friend = this.game.last = null;
    useOwnRun();
    this.me = { charId: this.me.charId, ready: false, plane: null };
    this.tell();
    this.ev.lobby();
  }
  /** The duel's end has been seen: back to the run. */
  leaveTable() { this.starting = false; this.stopEngine(); }
  /** Host: the duel is over, and the run goes on (or ends) for both. */
  duelOver(won: boolean, life: number, marks: [RelicMarks, RelicMarks]) {
    if (!this.duelling) return;
    this.decided = true;
    this.lastStart = null;
    this.game.result(won, life, marks);
  }
  /** Playtest: this duel is won. The engine can't be told, so both pages are. */
  winDuel() {
    if (this.role === "guest") return this.link.send({ t: "win" });
    const v = this.lastState?.state?.gameView;
    if (!this.duelling || !v) return false;
    this.link.send({ t: "engine", message: { kind: "state", state: { gameView: { ...v, gameOver: true, winnerId: v.players.find((p: { isHuman: boolean }) => p.isHuman)?.id } } } });
    this.lastState = this.lastPrompt = this.local = null; // (the page stops the engine)
    return true;
  }

  /** Leaves the table. A run is kept: both can come back to it. */
  close() {
    removeEventListener("pagehide", this.leave);
    if (this.run?.result) forget(this.role);
    const keeps = !!this.run && !this.run.result;
    if (!this.link.resumes) this.link.send(keeps ? { t: "gone" } : { t: "bye" });
    this.stopEngine();
    if (this.link instanceof OnlineLink) this.link.close(keeps && this.role === "host"); else setTimeout(() => this.link.close(), 100);
    useOwnRun();
  }
  private stopEngine() { this.local?.dispose(); this.local = this.table = null; this.lastStart = this.lastState = this.lastPrompt = null; }

  private receive(m: Msg) {
    switch (m.t) {
      case "hello":
        if (this.role === "host") {
          if (m.v !== PROTOCOL) return this.link.send({ t: "bye", why: "The two of you have different versions of the game. Reload both pages." });
          if (this.friendId && this.friendId !== m.id && !this.lost && !this.gone && !this.link.resumes) return; // the table is full
          this.friendId = m.id;
        } else if (m.v !== PROTOCOL) { this.lost = "The two of you have different versions of the game. Reload both pages."; return this.ev.lobby(); }
        this.lost = null;
        this.gone = false;
        this.friend ??= { charId: "", ready: false, plane: null };
        if (this.role === "guest" && this.starting && !m.meet.duel) this.broken("Your friend's page was closed, so this duel starts over.");
        this.game.meet(m.meet);
        if (!m.answered) this.hello(true);
        this.tell();
        if (!this.run) { if (this.role === "guest") forget("guest"); useOwnRun(); }
        // back in the middle of a duel: the table as it is, and the question that was open
        if (this.role === "host" && this.starting && this.lastStart) {
          this.link.send(this.lastStart);
          this.table?.reopen(FRIEND);
          for (const message of [this.lastState, this.lastPrompt]) if (message) this.link.send({ t: "engine", message });
        }
        return this.ev.lobby();
      case "lobby":
        this.friend = { charId: m.charId, ready: m.ready, plane: m.plane };
        this.ev.lobby();
        return this.maybeBegin();
      case "run": case "turn": case "giveup":
        return this.game.receive(m);
      case "gone":
      case "bye":
        if (!this.friend && this.role === "host") return;
        if (m.t === "bye" && (m.why || !this.run)) { this.lost = m.why ?? "Your friend left."; this.friend = null; }
        else this.gone = true; // the run is kept, and a duel waits
        this.friendId = null;
        if (this.friend) this.friend.ready = false;
        if (this.role === "guest" && this.starting) this.broken("Your friend's page was closed, so this duel starts over when they're back.");
        return this.ev.lobby();
      case "back":
        if (this.role === "guest") this.broken(m.why);
        return;
      case "win":
        if (this.duelling) this.ev.win();
        return;
      case "start":
        if (this.role !== "guest") return;
        this.starting = true;
        this.ev.start(m.seats, m.foes.map((id) => enemyById(id)!));
        return this.ev.engine(this.remoteEngine());
      case "engine":
        if (this.role === "guest" && this.starting) this.ev.message(m.message);
        return;
      case "respond":
        if (Number(this.lastPrompt?.prompt.promptId) === Number(m.promptId)) this.lastPrompt = null;
        if (this.table?.answer(FRIEND, m.promptId, m.action)) return;
        try { this.local?.respond(m.promptId, m.action, `player-${FRIEND}`); } catch (e) { console.warn("friend's answer", e); }
        return;
      case "unpass":
        return this.table?.unpass(FRIEND, m.promptId);
      case "directive":
        this.local?.directive(m.directive, `player-${FRIEND}`);
        return;
    }
  }

  /** "Not yet": takes back a pass while the partner is still thinking. */
  unpass(promptId: number) {
    if (this.role === "host") this.table?.unpass(HOST, promptId); else this.link.send({ t: "unpass", promptId });
  }
  /** A message for the friend's page; what they still have to see or answer is kept for when they reload. */
  private toFriend(message: any) {
    if (message.kind === "state") this.lastState = message;
    else if (message.kind === "prompt") this.lastPrompt = message;
    else if (message.kind === "closed") this.lastPrompt = null;
    this.link.send({ t: "engine", message });
  }

  /** The friend's side of the engine: answers travel to the host. */
  private remoteEngine() {
    return {
      respond: (promptId: number, action: PromptOutput) => this.link.send({ t: "respond", promptId, action }),
      directive: (directive: DirectiveInput) => this.link.send({ t: "directive", directive }),
      dispose: () => {},
    } as unknown as ForgeEngine;
  }

  /** The duel can't go on: both are back in the run, and say again when they're ready. */
  private broken(why: string) {
    this.leaveTable();
    if (this.role === "host") this.link.send({ t: "back", why });
    this.game.notReady();
    this.ev.back(why);
  }

  /** The rules engine broke down in the middle of a duel: it starts over (the host's page tells the friend's). */
  engineStopped() { if (this.duelling) this.broken("The rules engine stopped, so this duel starts over."); }

  /** Host: both are ready to fight, so set the table. */
  private async startDuel() {
    const mine = this.game.run!, theirs = this.game.friend!, f = mine.fight;
    if (this.role !== "host" || this.duelling || this.gone || this.lost || !f?.second) return;
    const runs = [mine, theirs], heroes = runs.map((r) => characterById(r.charId)!);
    this.stopEngine();
    this.starting = true;
    this.decided = false;
    try {
      const plane = planeOf(mine), foes = [f.enemyId, f.second.enemyId].map((id) => enemyById(id)!), plans = [f, f.second];
      const relics = runs.map(relicsOf);
      const extra = (rs: Relic[]) => rs.reduce((n, r) => n + (r.startLife ?? 0), 0);
      const ours = Math.max(1, mine.life + extra(relics[0]) + extra(relics[1])), foesLife = foes.reduce((n, e, i) => n + enemyLife(e, plans[i].lifeDelta), 0);
      // every seat card sets the team's whole life, so it doesn't matter whose comes first
      const everyone = plane.modifier.everySeat ? [plane.modifier] : [];
      const player = (rs: Relic[]): Loadout => ({ baseLife: ours - extra(rs), relics: [...rs, ...everyone], openingCards: PLAYER.openingCards });
      const enemy = (e: Enemy, first: boolean): Loadout => ({ baseLife: foesLife, relics: [...(first ? [plane.modifier] : everyone), ...enemyRelics(e, true)], press: neverBlocks(e.deck), ...HEAD_START });
      const loadouts = [player(relics[0]), player(relics[1]), enemy(foes[0], true), enemy(foes[1], false)];
      const decks = [...runs.map((r, i) => toDecklist(`${heroes[i].name}'s deck`, deckOf(r))), ...foes.map((e, i) => easedDeck(e, plans[i].cutCards))];
      const twins = heroes[0] === heroes[1];
      const seats: CoopSeat[] = [
        { name: heroes[0].name, team: 0, life: ours, art: heroes[0].portrait },
        { name: heroes[1].name + (twins ? " II" : ""), team: 0, life: ours, art: heroes[1].portrait },
        ...foes.map((e): CoopSeat => ({ name: e.name, team: 1, life: foesLife, art: e.portrait })),
      ];
      this.link.send((this.lastStart = { t: "start", seats, foes: foes.map((e) => e.id) }));
      this.ev.start(seats, foes);
      const setup = seatSetup(loadouts);
      const forge = decks.map((d, i) => ({ ...toForgeDeck(d), format: "commander", commanders: setup.commanders[i] }));
      const start = this.lastStart, engine = await this.bootEngine();
      if (this.lastStart !== start) return engine.dispose(); // left, or broken off, meanwhile
      this.local = engine;
      this.ev.engine(engine);
      const forgeAssets = (await engine.buildAssets(forge)) + setup.frames;
      await engine.startMultiplayerGame({
        decks: forge, playerNames: seats.map((s) => s.name), enginePlayerIndex: HOST, startingLife: TEAM_LIFE, forgeAssets,
        seats: seats.map((s) => ({ ai: s.team === 1, team: s.team })), sharedTeamLife: true,
      } as Parameters<ForgeEngine["startMultiplayerGame"]>[0]);
    } catch (e) {
      console.error(e);
      this.broken("The duel couldn't start: " + (e as Error).message);
    }
  }

  private async bootEngine() {
    const base = new URL(`${import.meta.env.BASE_URL}engine/`, location.href);
    const engine = await createForgeEngine({
      workerUrl: new URL("worker.js", base), launcherUrl: new URL("forgeharness.js", base), wasmUrl: new URL("forgeharness.js.wasm", base),
      onMessage: (message, slot) => {
        if (message.kind === "prompt" && (message.prompt.input.type as string) === "teamAction") table.ask(message.prompt);
        else if (!slot) this.ev.message(message);
        else if (slot === `player-${FRIEND}`) this.toFriend(message);
        else if (message.kind === "prompt") {
          // notes for the whole table (the roll for the first player) also wait for the seats the AI plays
          const type = message.prompt.input.type as string;
          if (type === "diceRolled" || type === "revealCards") engine.respond(Number(message.prompt.promptId), { type, output: { type: type + "Acknowledged" } } as PromptOutput, slot);
          else if (type !== "gameOver") console.error("The engine asked an AI seat:", type);
        }
      },
      onEvent: (event, payload) => { if (event === "game:forced_end" && this.duelling && this.local === engine) { console.error("The rules engine stopped", payload); this.broken("The rules engine stopped, so this duel starts over."); } },
    });
    readWithoutFrames(engine);
    const respond = engine.respond.bind(engine);
    const table = this.table = new TeamTable(respond, (who, message) => (who === HOST ? this.ev.message(message) : this.toFriend(message)));
    engine.respond = (promptId, action, slot) => { if (slot || !table.answer(HOST, promptId, action)) respond(promptId, action, slot); };
    // a team gives up together, and at once: the engine hears it on the seat it's asking, which for a team is the host's
    const directive = engine.directive.bind(engine);
    engine.directive = (d, slot) => {
      directive(d, slot);
      if (d.type !== "concede") return;
      directive(d, slot ? undefined : `player-${FRIEND}`);
      table.settle();
    };
    return engine;
  }
}

/**
 * A team has priority together: both people are asked at the same moment. The first who does something is heard, and the
 * other one is asked again after it; only when both pass, the team passes. (The enemies' AIs decide one after the other.)
 */
class TeamTable {
  private open: { id: number; prompts: any[]; passed: boolean[] } | null = null;
  private known = new Set<number>();
  constructor(private respond: ForgeEngine["respond"], private tell: (who: number, message: any) => void) {}

  ask(prompt: any) {
    this.open = { id: Number(prompt.promptId), prompts: prompt.team, passed: [false, false] };
    for (const p of prompt.team) this.known.add(Number(p.promptId));
    const asked = this.open;
    // the host's page answers while it is being told (nothing to do: it passes), so the friend's hears first
    for (const who of [FRIEND, HOST]) if (this.open === asked) this.tell(who, { kind: "prompt", prompt: prompt.team[who] });
  }
  /** False: this wasn't a question to the team. */
  answer(who: number, promptId: number, action: any): boolean {
    if (!this.known.has(Number(promptId))) return false;
    const t = this.open;
    if (!t || t.passed[who] || Number(t.prompts[who].promptId) !== Number(promptId)) return true; // the partner was faster
    if (action.output?.type === "pass") {
      t.passed[who] = true;
      if (!t.passed.every(Boolean)) { this.tell(1 - who, { kind: "partner", passed: true }); return true; }
    }
    this.settle();
    this.respond(t.id, { ...action, teamPlayer: who } as PromptOutput);
    return true;
  }
  /** The question is answered, or needs no answer any more: later clicks on it don't count. */
  settle() {
    const t = this.open;
    this.open = null;
    if (t) for (const i of [0, 1]) this.tell(i, { kind: "closed", promptId: Number(t.prompts[i].promptId) });
  }
  unpass(who: number, promptId: number) {
    const t = this.open;
    if (!t?.passed[who] || Number(t.prompts[who].promptId) !== Number(promptId)) return;
    t.passed[who] = false;
    this.tell(1 - who, { kind: "partner", passed: false });
    this.tell(who, { kind: "prompt", prompt: t.prompts[who] });
  }
  /** A page came back without its memory: it's asked again. */
  reopen(who: number) { if (this.open?.passed[who]) this.unpass(who, Number(this.open.prompts[who].promptId)); }
}

/**
 * The package reads the engine's messages once per animation frame, and a window in the background gets no frames: the
 * friend's game would stop whenever the host looks at something else. This reads as soon as the engine says so.
 */
function readWithoutFrames(engine: ForgeEngine) {
  const e = engine as unknown as { seats: Map<string, any>; attachSeat(slot: string, buffer: SharedArrayBuffer): void; dispatchMessage(m: any, slot: string): void };
  const waitAsync = (Atomics as unknown as { waitAsync?: (a: Int32Array, i: number, v: number, ms: number) => { async: boolean; value: Promise<string> | string } }).waitAsync;
  e.attachSeat = (slot, buffer) => {
    const seat = createSeat(buffer) as any, old = e.seats.get(slot);
    if (old) old.cancelled = true;
    e.seats.set(slot, seat);
    void (async () => {
      while (!seat.cancelled) {
        const json = readSeatMessage(seat);
        if (json !== null) { const m = JSON.parse(json); noteSeatMessage(seat, m); e.dispatchMessage(m, slot); continue; }
        const now = Atomics.load(seat.signal as Int32Array, 0);
        if (now === 1) continue;
        if (waitAsync) { const w = waitAsync(seat.signal, 0, now, 2000); if (w.async) await w.value; } else await new Promise((r) => setTimeout(r, 30));
      }
    })();
  };
}
