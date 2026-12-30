// Playing with a friend: Two-Headed Giant. Two people against two enemies on one board, one life total and one turn per team.
// The host's page runs the rules engine (our own build with teams, public/engine, see engine/README.md). The friend's page
// has no engine: it gets the friend's own view and prompts through a Link and sends the answers back.
// The Link is the only part that knows how the two pages reach each other: over the internet (online.ts), or two windows of one
// browser (for tests: localStorage rw.link = "window").
import { createForgeEngine, type ForgeEngine } from "@manabrew/forge-wasm";
import { createSeat, noteSeatMessage, readSeatMessage } from "@manabrew/forge-wasm/seat";
import type { DirectiveInput, PromptOutput } from "@manabrew/protocol";
import { CHARACTERS, startingCards, type Character } from "./characters.ts";
import { suggestDeck, type CardCounts } from "./cards.ts";
import { toForgeDeck, type Decklist } from "./decks.ts";
import { PLANES, enemyById } from "./planes/index.ts";
import { neverBlocks } from "./cards.ts";
import type { Enemy } from "./planes/types.ts";
import { seatSetup, startingLifeOf, type Loadout, type Relic } from "./relics.ts";
import { DECK_RULES, PLAYER, easedDeck, enemyLife, toDecklist, headStart } from "./run.ts";
import { startingPacks } from "./startpacks.ts";
import { OnlineLink, inviteBase, type LineState } from "./online.ts";

/** A place at the table, in the engine's order: host, friend, enemy, enemy. */
export interface CoopSeat { name: string; team: 0 | 1; life: number; art: { name: string; set: string } }
/** The two players' shared life before relics (as in Two-Headed Giant). */
export const TEAM_LIFE = 30;
/** Both pages must be the same version of the game: raise it when the messages change. */
const PROTOCOL = 3;
const HOST = 0, FRIEND = 1;

export type Msg =
  | { t: "hello"; v: number; id: string }
  | { t: "lobby"; charId: string; ready: boolean; deck?: Decklist }
  | { t: "start"; seats: CoopSeat[]; foes: string[]; you: string }
  | { t: "engine"; message: any }
  | { t: "respond"; promptId: number; action: PromptOutput }
  | { t: "directive"; directive: DirectiveInput }
  | { t: "unpass"; promptId: number }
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

/** A deck from freshly opened packs, built the way the game suggests decks in a run. */
export function coopDeck(ch: Character): Decklist {
  const pool: CardCounts = new Map(startingCards(ch));
  for (const p of startingPacks(ch, PLANES[0], Math.random)) for (const n of p.cards) pool.set(n, (pool.get(n) ?? 0) + 1);
  return toDecklist(`${ch.name}'s deck`, suggestDeck(pool, DECK_RULES.minDeck, ch.color, ch.signature, ch.pack.cards));
}

export interface CoopEvents {
  /** The lobby changed: someone joined, chose, got ready, left. */
  lobby(): void;
  /** The duel starts: seats, the enemies, and what answers prompts on this page. */
  start(seats: CoopSeat[], foes: Enemy[]): void;
  engine(engine: ForgeEngine): void;
  message(message: any): void;
  error(text: string): void;
}

export class Coop {
  friend: { charId: string; ready: boolean; deck?: Decklist } | null = null;
  me: { charId: string; ready: boolean; deck?: Decklist };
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
    if (!(this.link instanceof OnlineLink)) this.link.send({ t: "bye" });
    else if (this.role === "host") this.link.goodbye("Your friend closed the game."); // a friend who reloads comes back
  };

  constructor(readonly role: "host" | "guest", readonly code: string, charId: string, private ev: CoopEvents) {
    this.me = { charId, ready: false };
    this.link = localStorage.getItem("rw.link") === "window" ? new WindowLink(code) : new OnlineLink(role, code, () => this.ev.lobby());
    this.link.onMessage = (m) => this.receive(m);
    addEventListener("pagehide", this.leave);
    if (role === "guest") this.hello();
  }
  static newCode() { const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => abc[b % abc.length]).join(""); }
  get inviteUrl() { return `${inviteBase()}?with=${this.code}`; }
  /** How the two are connected (null: two windows of one browser), and what to tell when it takes long. */
  get line(): LineState | null { return this.link instanceof OnlineLink ? this.link.state : null; }
  get trouble() { return this.link instanceof OnlineLink ? this.link.trouble : null; }
  /** The friend's connection dropped; the game waits for it. */
  get away() { return this.line === "away" && !this.lost; }

  private hello() { this.link.send({ t: "hello", v: PROTOCOL, id: this.id }); }
  private tell() { this.link.send({ t: "lobby", ...this.me }); }

  choose(charId: string) { this.me.charId = charId; this.tell(); this.ev.lobby(); }
  ready(on: boolean) {
    const ch = CHARACTERS.find((c) => c.id === this.me.charId)!;
    this.me = { charId: ch.id, ready: on, deck: on ? coopDeck(ch) : undefined };
    this.tell();
    this.ev.lobby();
    void this.maybeStart();
  }
  /** After a duel: back to choosing, still connected. */
  again() { this.starting = false; this.stopEngine(); this.me = { charId: this.me.charId, ready: false }; this.tell(); this.ev.lobby(); }

  close() {
    removeEventListener("pagehide", this.leave);
    if (!this.link.resumes) this.link.send({ t: "bye" });
    this.stopEngine();
    if (this.link.resumes) this.link.close(); else setTimeout(() => this.link.close(), 100);
  }
  private stopEngine() { this.local?.dispose(); this.local = this.table = null; this.lastStart = this.lastState = this.lastPrompt = null; }

  private receive(m: Msg) {
    switch (m.t) {
      case "hello":
        if (this.role === "host") {
          if (m.v !== PROTOCOL) return this.link.send({ t: "bye", why: "The two of you have different versions of the game. Reload both pages." });
          if (this.friendId && this.friendId !== m.id && !this.lost && !this.link.resumes) return; // the table is full
          this.friendId = m.id;
          this.lost = null;
          this.hello();
        } else if (m.v !== PROTOCOL) this.lost = "The two of you have different versions of the game. Reload both pages.";
        this.friend ??= { charId: "", ready: false };
        this.tell();
        // back in the middle of a duel: the table as it is, and the question that was open
        if (this.role === "host" && this.starting && this.lastStart) {
          this.link.send(this.lastStart);
          this.table?.reopen(FRIEND);
          for (const message of [this.lastState, this.lastPrompt]) if (message) this.link.send({ t: "engine", message });
        }
        return this.ev.lobby();
      case "lobby":
        this.friend = { charId: m.charId, ready: m.ready, deck: m.deck };
        this.ev.lobby();
        return void this.maybeStart();
      case "bye":
        if (!this.friend && this.role === "host") return;
        this.lost = m.why ?? "Your friend left.";
        this.friend = null;
        this.friendId = null;
        this.starting = false;
        return this.ev.lobby();
      case "start":
        if (this.role !== "guest") return;
        this.starting = true;
        this.me.charId = m.you;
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

  /** Host: both are ready, so set the table. */
  private async maybeStart() {
    const a = this.me, b = this.friend;
    if (this.role !== "host" || this.starting || this.lost || !a.ready || !b?.ready || !a.deck || !b.deck) return;
    const heroes = [a, b].map((x) => CHARACTERS.find((c) => c.id === x.charId));
    if (!heroes[0] || !heroes[1]) return;
    this.starting = true;
    this.ev.lobby();
    try {
      const plane = PLANES[0], pool = [...plane.commonEnemies].sort(() => Math.random() - 0.5), foes = pool.slice(0, 2), ease = plane.ease.common;
      const relics = heroes.map((h) => (h!.starterRelic ? [h!.starterRelic] : []));
      const extra = (rs: Relic[]) => rs.reduce((n, r) => n + (r.startLife ?? 0), 0);
      const ours = TEAM_LIFE + extra(relics[0]) + extra(relics[1]), theirs = foes.reduce((n, e) => n + enemyLife(e, ease.lifeDelta), 0);
      // every seat card sets the team's whole life, so it doesn't matter whose comes first
      const player = (rs: Relic[]): Loadout => ({ baseLife: ours - extra(rs), relics: rs, openingCards: PLAYER.openingCards });
      const enemy = (e: Enemy, first: boolean): Loadout => ({ baseLife: theirs, relics: [...(first ? [plane.modifier] : []), ...(e.signature ? [e.signature] : [])], press: neverBlocks(e.deck), ...headStart(e) });
      const loadouts = [player(relics[0]), player(relics[1]), enemy(foes[0], true), enemy(foes[1], false)];
      const decks = [a.deck, b.deck, easedDeck(foes[0], ease.cutCards), easedDeck(foes[1], ease.cutCards)];
      const twins = heroes[0] === heroes[1];
      const seats: CoopSeat[] = [
        { name: heroes[0]!.name, team: 0, life: startingLifeOf(loadouts[0]), art: heroes[0]!.portrait },
        { name: heroes[1]!.name + (twins ? " II" : ""), team: 0, life: startingLifeOf(loadouts[1]), art: heroes[1]!.portrait },
        { name: foes[0].name, team: 1, life: startingLifeOf(loadouts[2]), art: foes[0].portrait },
        { name: foes[1].name, team: 1, life: startingLifeOf(loadouts[3]), art: foes[1].portrait },
      ];
      this.lastState = this.lastPrompt = null;
      this.link.send((this.lastStart = { t: "start", seats, foes: foes.map((e) => e.id), you: b.charId }));
      this.ev.start(seats, foes);
      const setup = seatSetup(loadouts);
      const forge = decks.map((d, i) => ({ ...toForgeDeck(d), format: "commander", commanders: setup.commanders[i] }));
      const engine = await this.bootEngine();
      if (this.lost || !this.starting) return engine.dispose();
      this.local = engine;
      this.ev.engine(engine);
      const forgeAssets = (await engine.buildAssets(forge)) + setup.frames;
      await engine.startMultiplayerGame({
        decks: forge, playerNames: seats.map((s) => s.name), enginePlayerIndex: HOST, startingLife: TEAM_LIFE, forgeAssets,
        seats: seats.map((s) => ({ ai: s.team === 1, team: s.team })), sharedTeamLife: true,
      } as Parameters<ForgeEngine["startMultiplayerGame"]>[0]);
    } catch (e) {
      console.error(e);
      this.starting = false;
      this.link.send({ t: "bye", why: "The duel couldn't start on your friend's computer." });
      this.ev.error("The duel couldn't start: " + (e as Error).message);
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
      onEvent: (event, payload) => { if (event === "game:forced_end") this.ev.error("The rules engine stopped: " + JSON.stringify(payload).slice(0, 200)); },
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
