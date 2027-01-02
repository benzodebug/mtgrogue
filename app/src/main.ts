// Roguewalker: the character select, the duel table, and the switching between them and the run screens
// (runscreen.ts) and the collection & deck screen (deckbuilder.ts). The run's rules are in run.ts, planes in planes/.
import { imageByName, artCrop, relicPic, onImagesUpdate, preloadCards } from "./cardimg.ts";
import { explainKeyword } from "./vendor/keywords.js";
import type { CardView, GameViewDto, Prompt, PromptOutput, TargetRef, AvailableAction, StepKind } from "@manabrew/protocol";
import { Duel, isVisible, promptIdOf, turnNo, type LogEntry } from "./duel.ts";
import { WHITE_TEST_DECK } from "./decks.ts";
import { CHARACTERS, startingCards, type Character } from "./characters.ts";
import { relicByName, relicRarity, relicTone, startingLifeOf, type Loadout } from "./relics.ts";
import { START } from "./startpacks.ts";
import { startZoom, setZoomMode, zoomMode, type ZoomMode } from "./zoom.ts";
import { DeckScreen } from "./deckbuilder.ts";
import { BoardFx, type Snap, type Beats } from "./fx.ts";
import { Arena } from "./atmosphere.ts";
import { total, cardInfo, setOf } from "./cards.ts";
import {
  run, newRun, endRun, healRun, finishFight, duelSetup, fightEnemy, collectionOf, deckOf, setDeck, suggestedDeck, ackDeck,
  deckSizeOk, settle, save, minDeckOf, filledDeck, BASE_LIFE, setRun, planeOf, nextPlanes,
} from "./run.ts";
import { RunScreen, planeImages, worldsHtml } from "./runscreen.ts";
import "./games.css";
import { icon, type Icon } from "./icons.ts";
import { setStage, cut } from "./stage.ts";
import { ask, asking, moveFocus, trapTab } from "./dialog.ts";
import { LEVELS, MAX_LEVEL } from "./challenge.ts";
import { daily, openLevel, record, sleeve, sleeveArt } from "./chronicle.ts";
import { chronicleHtml, chronicleClick, dailyHtml } from "./chroniclescreen.ts";
import { tokenFace, tokenName } from "./tokens.ts";
import { PLANES, offeredPlanes, planeById, type Enemy } from "./planes/index.ts";
import { diffEvents, keywordBadges, trackShields, grantedAbilities, type GameEvent } from "./events.ts";
import { sfx, soundState, setVolume, setMuted, setAmbientOn, setPart, playAmbient } from "./sound.ts";
import { motion, setMotion, type Motion } from "./motion.ts";
import { playtest, setPlaytest } from "./playtest.ts";
import { nextTap } from "./autopay.ts";
import { assignmentFor, checkSplit } from "./assign.ts";
import { Coop, keptRun } from "./coop.ts";
import { TEAM_LIFE } from "./cooprun.ts";
import type { Plane } from "./planes/types.ts";

/** One sound per kind of event in a snapshot (a board wipe is one crash, not ten). */
function soundsFor(events: GameEvent[], beats: Beats) {
  const me = duel.me?.id;
  const kinds = new Set(events.map((e) => e.kind === "die" ? "destroy" : e.kind === "life" ? (e.delta > 0 ? "gain" : "lose") : e.kind === "resolve" ? (e.countered ? "counter" : "") : e.kind === "draw" ? (e.player === me ? "draw" : "") : e.kind === "cast" ? (e.ability ? "" : "cast") : e.kind));
  const order = ["destroy", "counter", "damage", "attack", "block", "summon", "land", "cast", "lose", "gain", "draw"] as const;
  let n = 0;
  // a spell sounds like its colour's magic (several colours or none: the plain cast)
  const spell = events.find((e) => e.kind === "cast" && !e.ability);
  const colors = spell?.kind === "cast" ? cardInfo(spell.name)?.colors ?? [] : [];
  // each sound falls on its moment: blows when they land, creatures when they touch down
  const at: Record<string, number> = { destroy: beats.hit + 60, counter: beats.hit, damage: beats.hit, lose: beats.hit, gain: beats.hit, summon: beats.land, land: beats.land };
  for (const t of beats.swings.slice(0, 3)) setTimeout(() => sfx("attack"), t);
  if (beats.swings.length) kinds.add("damage");
  for (const k of order) if (kinds.has(k) && n < (beats.swings.length ? 3 : 2)) { const d = (at[k] ?? 0) + n++ * 40; setTimeout(() => sfx(k, colors.length === 1 ? colors[0] : undefined), d); }
}

/** The AI's deck outside a run (a plain duel). */
const OPPONENT_DECK = { ...WHITE_TEST_DECK, name: "White Test Deck" };
/** What the AI is called on the table and in the log. */
const aiName = () => duel.opponent?.name ?? "The AI";
/** With a friend: the partner's name. */
const mateName = () => duel.mate?.name ?? "your friend";

declare global {
  interface Window {
    __rw: unknown; // debug handle for tests (test/browser-duel.mjs)
  }
}

type Visible = Extract<CardView, { visibility: "visible" }>;
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---- state ------------------------------------------------------------------------------------------------------
const ui = {
  attackers: new Set<string>(),
  /** Two enemies: whom new attackers go for, and whom each chosen one attacks. */
  attackFocus: null as string | null,
  attackAt: new Map<string, string>(),
  /** Planes whose pictures were asked for ahead of time. */
  planesLoaded: new Set<string>(),
  /** Forge just refused an attack (a creature that must attack stayed home, say). */
  attackRefused: false,
  blocksDone: 0, // the turn whose blocks you have declared
  blocks: new Map<string, string>(), // blockerId -> attackerId
  pendingBlocker: null as string | null,
  targets: [] as TargetRef[],
  /** What a spell on the stack will do to its targets, once confirmed (shown on them until it has resolved). */
  aimed: new Map<string, Ask>(),
  putBack: new Set<string>(),
  /** Cards clicked on the table or in the hand for a choice of several (pickPlace). */
  picks: new Set<string>(),
  /** Combat damage being split: how much each blocker gets (assign.ts). */
  split: null as null | { p: Prompt; need: number[]; own: number[]; give: number[] },
  hoverId: null as string | null,
  fresh: new Set<string>(), // AI permanents that just arrived (glow briefly)
  /** "endTurn": pass through the rest of my turn. "toMyTurn": pass through the AI's turn. Both stop if the AI casts something. */
  /** Cards the engine shows (a card returned from a graveyard, a revealed hand): seen in the tray for a moment, play goes on. */
  shown: null as null | { title: string; from: string; cards: string },
  passMode: null as null | "endTurn" | "toMyTurn" | "combat" | "main2",
  /** The turn whose second main phase was asked for by name: it stops there even with nothing to play. */
  logCount: 0,
  bootError: null as string | null,
  screen: "select" as "select" | "duel" | "deck" | "run",
  /** The enemy of the duel being played (null outside a run), and whether its result went into the run yet. */
  opponent: null as Enemy | null,
  duelScored: false,
  /** Collection cards gained since the deck screen was last opened (marked "new" there). */
  seenCollection: new Set<string>(),
  /** The scry window: its card order (left = top) and the cards sent to the bottom; the card being dragged. */
  scry: null as null | { key: string; order: string[]; bottom: Set<string> },
  scryDrag: null as string | null,
  character: null as Character | null,
  picked: "ajani",
  /** The plane the next run starts on. */
  /** After "Begin run": the screen that asks for the first plane is open. */
  choosingPlane: false,
  /** The title is showing (else the characters). */
  title: true,
  /** The challenge level of the next run, and the open page of the chronicle (null: closed). */
  level: 0,
  chronicle: null as null | "runs" | "feats" | "daily",
  startPlane: firstPlanes()[0].id,
  duelsStarted: 0,
  payKey: "", // auto-pay: the cost being paid, and how often Forge has asked for it
  payTries: 0,
  payTaps: -1, // sources left to tap when it last asked
  payOnce: "", // the card being paid after a click on Auto-pay, with the setting off
};

// ---- character select -------------------------------------------------------------------------------------------
const MANA_GLYPH: Record<string, string> = { W: "☀", U: "💧", B: "💀", R: "🔥", G: "🌳" };

/** Phyrexian mana: the engine offers to take life for the symbol. */
const lifeAction = (input: any): { id: string; amount: number } | null => input.actions?.find((a: any) => a.type === "payLife") ?? null;
const manaIcons = (colors: string) => [...colors].map((c) => `<img class="ms" src="${import.meta.env.BASE_URL}mana/${c}.svg" alt="">`).join("");
/** A text that takes the room of the longest one in its place, so the character panel has one size for everybody. */
const sameRoom = (text: string, all: string[]) => `<span class="same"><span>${esc(text)}</span>${[...new Set(all)].map((t) => `<i data-t="${esc(t)}"></i>`).join("")}</span>`;
/** The two planes the next run can begin on: drawn when the last run began and kept until the next one does, so a reload draws nothing new.
 *  (At a table with a friend the table's code draws them, the same for both.) */
function firstPlanes() {
  let key = localStorage.getItem("rw.startOffer");
  if (!key) localStorage.setItem("rw.startOffer", key = String(Math.random()).slice(2));
  return offeredPlanes(1, key);
}
/** After the character: where the run begins (user, 2026-12-30). A click on a plane starts it. */
function planeChoice(ch: Character) {
  const planes = coop ? offeredPlanes(1, coop.code) : firstPlanes(), art = artCrop(ch.portrait.name, ch.portrait.set);
  return `<div class="first-plane scene">
    <header class="scene-head"><button class="orb back" data-do="backToSelect" title="Back (Esc)">${icon("back")}</button><div class="fp-who">${art ? `<img src="${esc(art)}" alt="">` : ""}<div><h1>Where do you begin?</h1><p class="fp-text">${coop ? "Choose together: the run begins when you both pick the same plane." : `${esc(ch.name)} walks three planes. This is the first, and one of your packs comes from there.`}</p></div></div></header>
    ${worldsHtml(planes, 'data-do="startPlane"', (id) => ({ mine: coop?.me.plane === id, theirs: coop?.friend?.plane === id, whose: "Your friend's choice" }))}
    ${coop ? "" : levelPicker(ch)}</div>`;
}
/** The challenge level of the run: those this character has opened; the rest say how to get there. */
function levelPicker(ch: Character) {
  const top = openLevel(ch.id);
  ui.level = Math.min(ui.level, top);
  const chips = LEVELS.map((l, i) => `<button class="lvl ${i === ui.level ? "on" : ""}" data-do="level" data-id="${i}" ${i > top ? "disabled" : ""} title="${esc(i > top ? `Win a run with ${ch.name} at level ${i - 1} to open this` : `${l.name}: ${l.text}`)}">${i > top ? icon("lock") : i}</button>`).join("");
  return `<div class="levels"><span class="tag">Challenge level</span><div class="lvl-row">${chips}</div>
    <p><b>${esc(LEVELS[ui.level].name)}.</b> ${ui.level > 1 ? esc(LEVELS.slice(1, ui.level + 1).map((l) => l.text).join(" ")) : esc(LEVELS[ui.level].text)}${ui.level === top && top < MAX_LEVEL && ui.level ? ` Win to open level ${top + 1}.` : ""}</p></div>`;
}
/** The title: a world behind it, and everything there is to do. */
function titleHtml() {
  const open = run() && !run()!.result ? run()! : null, who = (id?: string) => CHARACTERS.find((c) => c.id === id)?.name ?? "";
  const item = (attrs: string, text: string, sub = "", cls = "") => `<button class="tm ${cls}" ${attrs}><b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
  const together = (["host", "guest"] as const).map((role) => {
    const k = keptRun(role);
    return k && !k.saved.run.result ? item(`data-do="coopContinue" data-id="${role}"`, "Continue together", `${[k.saved.run, k.saved.friend].flatMap((r) => who(r?.charId) || []).join(" & ")} on ${planeOf(k.saved.run).name}`) : "";
  }).join("");
  const ready = duel.timings.engineReadyMs != null;
  return `<div class="title scene">
    <div class="logo"><h1>Roguewalker</h1><i class="flourish"></i><p>Three planes stand between you and the end</p></div>
    <nav class="tmenu">${open ? item('data-do="continueRun"', "Continue", `${who(open.charId)} on ${planeOf(open).name}, ${open.life} life`, "first") : ""}${together}
      ${item('data-do="heroes"', "New run", "", open ? "" : "first")}${item('data-do="coopHost"', "Play with a friend")}${item('data-do="chronicle" data-id="daily"', "Daily run")}${item('data-do="chronicle" data-id="runs"', "Chronicle")}${item('data-pause="options"', "Options")}${item('data-pause="credits"', "Credits")}</nav>
    <p class="title-state">${ui.bootError ? esc(ui.bootError) : ready ? "" : "The rules engine is waking up…"}</p>
    <p class="legal">Unofficial fan project, free to play. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p></div>`;
}
/** The title's worlds: one after another, as long as it is open. */
let titleWorld = Math.floor(Math.random() * PLANES.length);
function titleStage() {
  const open = run() && !run()!.result ? planeOf(run()!) : PLANES[titleWorld % PLANES.length];
  setStage(artCrop(open.art.name, open.art.set), "title");
}
setInterval(() => { if (ui.screen === "select" && ui.title && !ui.chronicle && !coop && !document.hidden && motion() === "full") { titleWorld++; const p = PLANES[titleWorld % PLANES.length]; setStage(artCrop(p.art.name, p.art.set), "title"); } }, 16000);

/** The scene last shown before a run: a new one comes out of the dark and its parts glide in. */
let lastScene = "";
function renderSelect() {
  const el = $("#select"), ch = CHARACTERS.find((c) => c.id === ui.picked) ?? CHARACTERS[0], art = artCrop(ch.portrait.name, ch.portrait.set);
  const scene = ui.chronicle && !coop ? "chronicle-" + ui.chronicle : (coop ? coop.choosingPlane : ui.choosingPlane) ? "worlds" : ui.title && !coop ? "title" : "heroes";
  const fresh = scene !== lastScene && ui.screen === "select", focus = document.activeElement?.closest?.("#select [data-do]") as HTMLElement | null, at = focus ? `[data-do="${focus.dataset.do}"]${focus.dataset.id ? `[data-id="${focus.dataset.id}"]` : ""}` : "";
  if (fresh) { lastScene = scene; cut(); }
  el.classList.toggle("enter", fresh);
  el.dataset.scene = scene;
  const old = el.querySelector(".scroll")?.scrollTop ?? 0;
  el.innerHTML = scene === "title" ? titleHtml() : scene === "worlds" ? planeChoice(ch) : scene === "heroes" ? heroesHtml(ch) : ui.chronicle === "daily" ? dailyHtml(duel.timings.engineReadyMs != null) : chronicleHtml(ui.chronicle as "runs" | "feats");
  if (!fresh) { const s = el.querySelector(".scroll"); if (s) s.scrollTop = old; if (at) el.querySelector<HTMLElement>(at)?.focus({ focusVisible: false } as FocusOptions); }
  if (ui.screen !== "select") return;
  if (scene === "title") titleStage(); else if (scene === "heroes") setStage(art, "hero"); else if (scene === "worlds") setStage(art, "dark");
  else { const d = daily(); setStage(scene === "chronicle-daily" ? artCrop(d.plane.art.name, d.plane.art.set) : artCrop(PLANES[0].art.name, PLANES[0].art.set), "dark"); }
}
/** The characters: the chosen one fills the screen, the others stand in a row below. */
function heroesHtml(ch: Character) {
  const slots = CHARACTERS.filter((c) => !c.retired).map((c) => {
    const art = artCrop(c.portrait.name, c.portrait.set);
    return `<button class="slot ${c.id === ch.id ? "on" : ""} ${c.playable ? "" : "locked"} c-${c.color}" data-do="pick" data-id="${c.id}" ${c.playable ? "" : "disabled"} aria-label="${esc(c.name)}, ${esc(c.colorName)}">
      <span class="ring">${art ? `<img src="${esc(art)}" alt="">` : ""}${c.playable ? "" : `<b class="lock">${icon("lock")}</b>`}</span>
      <span class="nm">${esc(c.name.replace(" and ", " & "))}</span><span class="col">${manaIcons(c.color)}</span>
    </button>`;
  }).join("");
  const art = artCrop(ch.portrait.name, ch.portrait.set);
  const relic = ch.starterRelic;
  const lifeNote = (r?: { startLife?: number } | null) => r?.startLife ? `20 + ${r.startLife} from the relic` : "starting life";
  const packNote = (c: Character) => `Each run you open ${START.own} ${c.pack.name}s, ${START.early} from Magic's first sets and 1 from your first plane, then build your deck from what you find.`;
  const signature = startingCards(ch).map(([name, n]) => {
    const url = imageByName(name);
    return `<div class="sig-card" data-name="${esc(name)}">${url ? `<img src="${esc(url)}" alt="${esc(name)}">` : `<span>${esc(name)}</span>`}<b>${n}×</b></div>`;
  }).join("");
  const ready = duel.timings.engineReadyMs != null, top = coop ? 0 : openLevel(ch.id);
  return `<div class="heroes scene c-${ch.color}">
    <div class="hero">
      <div class="hero-art">${art ? `<img src="${esc(art)}" alt="${esc(ch.name)}">` : ""}</div>
      <div class="hero-name"><h2>${esc(ch.name)}</h2><p>${esc(ch.tagline)}${top ? ` <em class="hero-lvl" title="The highest challenge level open to ${esc(ch.name)}">${icon("level")} ${top}</em>` : ""}</p></div>
      <div class="hero-info">
        <p class="blurb">${sameRoom(ch.blurb, CHARACTERS.map((c) => c.blurb))}</p>
        <div class="facts">
          <div><span>Colour${ch.color.length > 1 ? "s" : ""}</span><b class="cols">${manaIcons(ch.color)}<em>${esc(ch.colorName)}</em></b></div>
          <div><span>Life</span><b>${relic ? startingLifeOf({ baseLife: 20, relics: [relic] }) : 20}</b><small>${sameRoom(lifeNote(relic), CHARACTERS.map((c) => lifeNote(c.starterRelic)))}</small></div>
          <div><span>Start</span><b>5 packs</b><small>new cards every run</small></div>
        </div>
        ${relic ? `<div class="relic-card"><div class="medal">${esc(relic.glyph)}${relicPic(relic.id)}</div><div><span class="tag">Starter relic</span><b>${esc(relic.name)}</b><p>${sameRoom(relic.text, CHARACTERS.map((c) => c.starterRelic?.text ?? ""))}</p></div></div>` : ""}
        <div class="signature"><span class="tag">Signature cards <small>(always yours)</small></span><div class="sig-cards" style="--n:${Math.max(...CHARACTERS.map((c) => startingCards(c).length))}">${signature}</div>
          <p class="hint">${sameRoom(packNote(ch), CHARACTERS.map(packNote))}</p></div>
        ${coop ? lobbyHtml() : ""}
      </div>
    </div>
    <header class="scene-head"><button class="orb back" data-do="${coop ? "coopLeave" : "toTitle"}" title="${coop ? "Leave the table" : "Back (Esc)"}">${icon("back")}</button><div class="sel-head"><h1>Choose your character</h1></div></header>
    <div class="slots">${slots}</div>
    ${coop ? "" : `<div class="sel-buttons go">
      <button class="btn big" data-do="coopHost" title="A whole run for two: you send a friend a link, each of you builds a deck, and you fight side by side with shared life">${icon("friend")} With a friend</button>
      <button class="btn primary big" data-do="begin" ${ch.playable ? "" : "disabled"}>${ready ? "Begin run" : "Begin run <small>(loading the rules engine…)</small>"}</button></div>`}
  </div>`;
}

// Animations (fx.ts): where things were is recorded just before a new snapshot is drawn, then played after.
const fx = new BoardFx($("#fx"));
new Arena($("#arena"), () => ui.screen === "duel" && motion() === "full");
let pendingFx: { prev: GameViewDto; next: GameViewDto; snap: Snap } | null = null;

/** Regeneration shields on the table (card id -> how many), for this turn. */
const shields = new Map<string, number>();
const duel = new Duel({
  onView: (prev, next) => {
    trackShields(shields, prev, next);
    if (ui.screen === "duel") pendingFx = { prev, next, snap: fx.snapshot() };
  },
  onChange: () => {
    scoreDuel();
    markFresh();
    autoRespond();
    render();
    let beats: Beats = { hit: 0, swings: [], land: 0 };
    if (pendingFx) {
      const f = pendingFx;
      pendingFx = null;
      // what happened (from the engine's two states) drives both the sounds and the animations
      const events = diffEvents(f.prev, f.next);
      const m = motion();
      try { beats = fx.play(f.prev, f.next, f.snap, m === "off" ? 0 : duel.speed, events, m === "reduced"); } catch (e) { console.warn("fx", e); }
      soundsFor(events, beats);
    }
    lifeFx(beats.hit);
    announcements(beats.hit);
  },
  onLog: (entries) => addLog(entries),
  onError: (msg) => toast(msg),
  busyMs: () => fx.busyMs(),
  passes: (p, v) => passes(p, v),
  onStopped: () => {
    if (duel.coop) return coop?.engineStopped();
    if (ui.screen !== "duel" || !ui.character) return;
    toast("The rules engine stopped, so this duel starts over.");
    void newDuel();
  },
});

/** Whose turn it is, called out across the table; and the end of the duel, before its window opens. */
let announcedTurn = "", endShownAt = 0;
function announcements(hit: number) {
  const v = duel.view;
  if (!v || ui.screen !== "duel") return;
  if (duel.prompt || v.gameOver) closeVersus?.();
  if (v.gameOver) {
    if (endShownAt) return;
    endShownAt = performance.now();
    const win = duel.won;
    setTimeout(() => { if (ui.screen === "duel") sfx(win ? "victory" : "defeat"); }, fx.live ? hit + 300 : 0);
    if (!fx.live) return;
    endShownAt += hit + 2300;
    setTimeout(() => { if (ui.screen === "duel") { fx.announce(win ? "Victory" : v.winnerId ? "Defeat" : "Draw", win ? "win" : "loss", 2000, win ? (duel.coop ? "Both enemies have fallen" : `${aiName()} has fallen`) : ""); fx.shake(10); } }, hit + 300);
    setTimeout(() => { if (ui.screen === "duel") render(); }, hit + 2320);
    render(); // takes the result window away again until then
    return;
  }
  const key = `${v.turn}|${v.activePlayerId}`;
  if (v.turn < 1 || key === announcedTurn) return;
  announcedTurn = key;
  if (!fx.live) return;
  const mine = duel.myTurn;
  fx.announce(duel.coop ? (mine ? "Your team's turn" : "The enemies' turn") : mine ? "Your turn" : aiName(), mine ? "mine" : "theirs", 1050, `Turn ${turnNo(v.turn)}`);
  fx.hold(750);
}

/** The two sides face each other while the engine shuffles up; it opens onto the table when the first choice is there. */
let closeVersus: (() => void) | null = null;
function showVersus(foeName: string, foeLife: number, myLife: number, myName?: string, foeArt?: { name: string; set: string }) {
  closeVersus?.();
  document.querySelector("#versus")?.remove();
  const ch = ui.character, d = document.createElement("div");
  d.id = "versus";
  const side = (cls: string, name: string, art: string | null, life: number) => `<div class="vs-side ${cls}">${art ? `<img src="${esc(art)}" alt="">` : ""}<div class="vs-name"><b>${esc(name)}</b><span>${life} life</span></div></div>`;
  d.innerHTML = side("me", myName ?? ch?.name ?? "You", ch ? artCrop(ch.portrait.name, ch.portrait.set) : null, myLife) + side("them", foeName, foeArt ? artCrop(foeArt.name, foeArt.set) : ui.opponent ? artCrop(ui.opponent.portrait.name, ui.opponent.portrait.set) : null, foeLife) + `<div class="vs-mark">VS</div>`;
  document.body.append(d);
  const shown = performance.now();
  const close = () => {
    if (closeVersus !== close) return;
    closeVersus = null;
    if (!fx.live) return d.remove();
    setTimeout(() => { d.classList.add("open"); setTimeout(() => d.remove(), 650); }, Math.max(0, 1700 - (performance.now() - shown)));
  };
  closeVersus = close;
}

// AI permanents that just arrived glow for a moment, so it's clear what changed.
let seenOnField = new Set<string>();
function markFresh() {
  const v = duel.view;
  if (!v) { seenOnField = new Set(); return; }
  const now = v.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(isVisible));
  if (seenOnField.size) {
    for (const c of now) {
      if (seenOnField.has(c.id) || c.controllerId === duel.me?.id) continue;
      ui.fresh.add(c.id);
      setTimeout(() => { ui.fresh.delete(c.id); render(); }, 1800 * Math.max(duel.speed, 0.5));
    }
  }
  seenOnField = new Set(now.map((c) => c.id));
  if (!seenOnField.size) seenOnField.add("-"); // so the first land of the game also counts as "after the start"
}
window.__rw = {
  duel, ui, run,
  get coop() { return coop; },
  /** Tests: end the current run duel as a win with this much life left, as if the game had been played out. */
  winFight: (life: number) => { const r = run(); if (!r?.fight) return false; ui.duelScored = true; finishFight(r, true, life); showRun(); return true; },
};

// ---- images -----------------------------------------------------------------------------------------------------
function imageFor(c: Visible): string | null {
  const t = tokenFace(c);
  if (t) return t.kind === "print" ? imageByName(t.name, t.set, t.num) : null;
  return imageByName(c.identity.name, c.identity.setCode);
}
onImagesUpdate(() => (ui.screen === "deck" ? deckScreen.render() : ui.screen === "run" ? runScreen.render() : (render(), lateBackdrop())));

function cardHtml(c: CardView | null, cls = "", size?: number): string {
  const style = size ? ` style="--w:${size}px"` : "";
  if (!c || !isVisible(c) || c.isFaceDown) return `<div class="card back ${cls}"${style}></div>`;
  const url = imageFor(c);
  if (url) return `<div class="card ${cls}"${style}><img src="${esc(url)}" alt="${esc(c.identity.name)}"></div>`;
  // a token that was never printed: a plain frame around the art of the card that makes it
  const face = tokenFace(c), art = face?.kind === "art" ? artCrop(face.name, face.set) : null;
  if (art) return `<div class="card token-face ${cls}"${style}><span class="tf-name">${esc(tokenName(c.identity.name))}</span><img src="${esc(art)}" alt="${esc(c.identity.name)}"><span class="tf-type">Token ${esc(c.types.join(" "))}</span><span class="tf-text">${esc(c.text)}</span></div>`;
  const pt = c.power != null ? `<span class="pt">${esc(c.power)}/${esc(c.toughness)}</span>` : "";
  return `<div class="card text ${cls}"${style}><span>${esc(c.identity.name)}<br><span class="cost">${esc(c.manaCost)}</span></span><span class="type">${esc(c.types.join(" "))}</span>${pt}</div>`;
}

/** Forge writes a +1/+1 counter as P1P1 and a -1/-1 counter as M1M1. */
const pretty = (s: unknown) => String(s ?? "").replace(/\b([PM])(\d+)([PM])(\d+)\b/g, (_, a, x, b, y) => `${a === "P" ? "+" : "-"}${x}/${b === "P" ? "+" : "-"}${y}`);
const counterText = (k: string, n: number) => { const name = pretty(k); return name === k ? `${n} ${k.toLowerCase().replace(/_/g, " ")}` : n > 1 ? `${n}× ${name}` : name; };

// ---- prompt helpers ---------------------------------------------------------------------------------------------
const P = () => duel.prompt;
const inputType = () => P()?.input.type;
function send(action: PromptOutput) {
  hideMenu();
  duel.respond(action);
}
const pass = () => send({ type: "chooseAction", output: { type: "pass", exhaustStack: false } });

function actionsFor(cardId: string): AvailableAction[] {
  const p = P();
  if (!p || p.input.type !== "chooseAction") return [];
  return p.input.actions.filter((a) => (a.type === "undoMana" ? a.cardId === cardId : (a as any).cardId === cardId));
}
/** "Pay 1 life" for a card that is then sacrificed as well (Wooded Foothills): Forge asks twice, the game once. */
function payAndSacrifice(p: Prompt) {
  const name = p.sourceCard?.identity.name;
  return p.input.type === "chooseBoolean" && !!name && /^Pay \d+ life$/i.test(p.input.presentation.title) && /Pay \d+ life, Sacrifice this/i.test(cardInfo(name)?.text ?? "") ? name : null;
}
let agreedFor: string | null = null; // the card whose sacrifice was agreed to together with the life
/** Questions with a single sensible answer, which the game gives itself: one option, the order of simultaneous triggers. */
function isNoChoice(p: Prompt) {
  const i = p.input;
  return (i.type === "chooseFromSelection" && i.options.length === 1 && i.minTotal === 1)
    || (i.type === "reorder" && (i.items.length < 2 || /trigger/i.test(i.presentation.title)))
    || i.type === "chooseDamageAssignmentOrder";
}
function hasRealAction(p: Prompt) {
  return p.input.type === "chooseAction" && p.input.actions.some((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility));
}

// Smart stops: the steps where you get priority even with nothing on the stack (if you can do anything at all).
const MY_STOPS = new Set<StepKind>(["main1", "main2", "combatDeclareBlockers"]); // play cards; tricks after blocks
const AI_STOPS = new Set<StepKind>(["combatDeclareAttackers", "combatDeclareBlockers", "endOfTurn"]); // tricks, end-of-turn plays

/** Whether priority passes by itself, given how the table stands. */
function passes(p: Prompt, v: GameViewDto): boolean {
  if (p.input.type !== "chooseAction") return false;
  const myTurn = duel.coop ? duel.isFriend(v.activePlayerId) : v.activePlayerId === duel.me?.id;
  const aiOnStack = v.stack.some((s) => !duel.isFriend(s.controllerId));
  if (ui.passMode === "endTurn" && !myTurn) ui.passMode = null;
  if (ui.passMode === "toMyTurn" && myTurn) ui.passMode = null;
  if (ui.passMode === "combat" && (!myTurn || phaseOf(v.step) >= 2)) ui.passMode = null;
  if (ui.passMode === "main2" && (!myTurn || phaseOf(v.step) >= 3)) ui.passMode = null;
  if (ui.passMode && !aiOnStack) return true;
  if (!$<HTMLInputElement>("#smartStops").checked) return false;
  if (myTurn && v.step === "main2" && !v.stack.length) return false; // the turn never ends by itself: only End turn ends it
  if (!hasRealAction(p)) return true;
  if (aiOnStack) return false; // always get the chance to answer the AI
  if (v.stack.length) return true; // only our own spells: let them resolve
  return !(myTurn ? MY_STOPS : AI_STOPS).has(v.step);
}
/** With a friend: I passed, my partner still thinks, and there would be something to go back to. */
function canUnpass(): boolean {
  const p = duel.passed, v = duel.view;
  if (!duel.coop || !p || !v || duel.prompt || v.gameOver) return false;
  const mode = ui.passMode;
  ui.passMode = null;
  const stops = !passes(p, v);
  ui.passMode = mode;
  return stops;
}
/** Nothing to decide for me right now: who is the table waiting for? */
function waitingText(v: GameViewDto): string {
  if (!duel.coop) return duel.myTurn ? "Moving on…" : `${esc(aiName())} is playing…`;
  const mate = esc(mateName());
  if (v.turn < 1) return "The others are looking at their opening hands…";
  if (duel.passed && !duel.myTurn) return canUnpass() ? `Waiting for ${mate}…` : "The enemies are playing…";
  if (duel.passed) return `You're done. Waiting for ${mate}…`;
  if (duel.myTurn) return v.step === "combatDeclareAttackers" || v.step === "combatBegin" ? `You attack together: waiting for ${mate}'s attackers…` : `Waiting for ${mate}…`;
  return v.step === "combatDeclareAttackers" || v.step === "combatDeclareBlockers" ? `You block together: waiting for ${mate}…` : "The enemies are playing…";
}

/** Smart stops: pass priority when nothing can be done or the step isn't worth stopping at, and during End turn / To my turn. */
let prepared: Prompt | null = null;
function autoRespond() {
  const p = P();
  if (!duel.view?.stack.length && (!p || p.input.type === "chooseAction")) ui.aimed.clear();
  if (!p || !duel.view) return;
  // an answer the game gives by itself is for this question only: with a friend another one can be there a moment later
  const soon = (f: () => void) => setTimeout(() => { if (P() === p) f(); });
  if (passes(p, duel.view)) return void soon(pass);
  if (p === prepared) return; // (the page also comes by here when only the partner did something)
  prepared = p;
  // Forge taps sources one prompt at a time; once the pool covers the cost it waits for a confirm (pay auto:false).
  if (p.input.type === "payManaCost" && p.input.canConfirmFromPool) soon(() => send({ type: "payManaCost", output: { type: "pay", auto: false } }));
  // Auto-pay: tap the least flexible lands one by one (autopay.ts); costs it can't plan are left to Forge. If the same cost
  // keeps coming back and nothing more was tapped, stop and let the player pay by hand.
  else if (p.input.type === "payManaCost" && ($<HTMLInputElement>("#autoPay").checked || ui.payOnce === p.input.cardId)) {
    const key = p.input.cardId + "|" + p.input.manaCost;
    // nothing more was tapped: a Phyrexian symbol ({W/P}) your lands can't cover is paid with life, if you can afford it
    const taps = p.input.actions.filter((a: any) => a.type === "activateManaAbility").length;
    ui.payTries = ui.payKey === key && taps >= ui.payTaps ? ui.payTries + 1 : 0;
    ui.payKey = key;
    ui.payTaps = taps;
    const stuck = ui.payTries > 0, paying = p.input.cardId, me = duel.me;
    const tap = stuck || !me ? null : nextTap(p.input, {
      pool: me.manaPool ?? {},
      card: (id) => { const c = duel.card(id); return c ? { creature: c.types.includes("Creature"), text: c.text || cardInfo(c.identity.name)?.text || "" } : null; },
      hand: (duel.zone(me.id, "hand")?.cards ?? []).filter(isVisible).filter((c) => c.id !== paying).map((c) => cardInfo(c.identity.name)?.cost ?? ""),
    });
    const life = lifeAction(p.input), mine = duel.view.players.find((x) => x.isHuman)?.life ?? 0;
    if (tap) soon(() => send({ type: "payManaCost", output: { type: "act", actionId: tap } }));
    else if (stuck && life && mine > life.amount) soon(() => { toast(`Paid ${life.amount} life for ${(p.input as any).cardName}.`); send({ type: "payManaCost", output: { type: "act", actionId: life.id } }); });
    else if (ui.payTries < 3) soon(() => send({ type: "payManaCost", output: { type: "pay", auto: true } }));
    else if (ui.payTries === 3) toast(`Couldn't pay ${p.input.manaCost} for ${p.input.cardName} automatically: tap lands yourself, or cancel.`);
  }
  if (p.input.type !== "payManaCost") ui.payKey = ui.payOnce = "";
  const agreed = agreedFor;
  agreedFor = null;
  if (agreed && p.input.type === "chooseBoolean" && p.sourceCard?.identity.name === agreed && p.input.presentation.title === `Sacrifice ${agreed}`) return void soon(() => send({ type: "chooseBoolean", output: { type: "decision", value: true } }));
  // "Choose one" of one (Forge asks which counter Tidepool Vial gives): no choice at all
  const noChoice = p.input;
  if (isNoChoice(p)) return void soon(() => {
    if (noChoice.type === "chooseFromSelection") send({ type: "chooseFromSelection", output: { type: "selectionDecision", chosenIndices: [0] } });
    else if (noChoice.type === "reorder") send({ type: "reorder", output: { type: "reorderDecision", orderedIds: noChoice.items.map((x) => x.id) } });
    else if (noChoice.type === "chooseDamageAssignmentOrder") send({ type: "chooseDamageAssignmentOrder", output: { type: "damageAssignmentOrderDecision", orderedBlockerIds: noChoice.blockerIds } });
  });
  if (p.input.type === "diceRolled") soon(() => send({ type: "diceRolled", output: { type: "diceRolledAcknowledged" } }));
  // Searching the library for a start-of-game relic (Surveyor's Stake) first shows the whole library: skip that look.
  // Forge's note that its AI plays some card of its own deck poorly (Moonmist) is for deck builders, not the player
  if (p.input.type === "revealCards" && /AI can't play these cards/i.test(p.input.presentation?.title ?? "")) {
    return void soon(() => send({ type: "revealCards", output: { type: "revealCardsAcknowledged" } }));
  }
  if (p.input.type === "revealCards" && duel.view.turn === 1 && duel.view.step === "untap") {
    soon(() => send({ type: "revealCards", output: { type: "revealCardsAcknowledged" } }));
  }
  // A choice between identical cards (Surveyor's Stake finding a Forest in a deck of Forests) isn't a choice.
  if (p.input.type === "chooseCards") {
    const i = p.input;
    const n = Math.min(i.max, Math.max(i.min, 1)); // a search "up to one" takes one
    if (i.cards.length >= n && (i.cards.length === n || pickPlace(p) !== "battlefield") && new Set(i.cards.map((c) => c.identity.name)).size === 1 && (i.min === i.max || /library/i.test(i.presentation.description ?? ""))) {
      const chosenCardIds = i.cards.slice(0, n).map((c) => c.id);
      soon(() => send({ type: "chooseCards", output: { type: "chooseCardsDecision", chosenCardIds } }));
    }
  }
  if (p.input.type === "revealCards" && /attack declaration invalid/i.test(p.input.presentation?.title ?? "")) {
    ui.attackRefused = true; // Forge's empty window says nothing: explain it when it asks again (below)
    return void soon(() => send({ type: "revealCards", output: { type: "revealCardsAcknowledged" } }));
  }
  if (p.input.type === "revealCards" && !(duel.view.turn === 1 && duel.view.step === "untap")) {
    const i = p.input;
    // (your whole library, shown around every search of it: the search itself shows what can be found)
    if (i.cards.length > 3 && i.cards.length === duel.zone(duel.me!.id, "library")?.count) { /* nothing to show */ }
    else if (i.cards.length) {
      const now = ui.shown = { title: i.presentation.title, from: p.sourceCard?.identity.name ?? "", cards: i.cards.map((c) => cardHtml({ ...c, visibility: "visible" } as CardView, "", 110)).join("") };
      setTimeout(() => { if (ui.shown === now) { ui.shown = null; renderModal(); } }, 2200 + 600 * Math.min(i.cards.length, 7));
    } else if (i.presentation.title) toast(i.presentation.title);
    return void soon(() => send({ type: "revealCards", output: { type: "revealCardsAcknowledged" } }));
  }
  if (p.input.type === "chooseAttackers") {
    ui.attackers.clear();
    ui.attackAt.clear();
    ui.attackFocus = p.input.attackTargets.find((t) => t.kind === "player")?.id ?? null;
    // creatures that have to attack ("attacks each combat if able") are chosen from the start
    const forced = p.input.attackers.map((a) => duel.card(a.attackerId)).filter((c) => !!c && isVisible(c) && /attacks each (turn|combat)[^.]*if able/i.test(c.text ?? "")) as CardView[];
    for (const c of forced) ui.attackers.add(c.id);
    if (ui.attackRefused) toast(forced.length ? `${[...new Set(forced.map((c) => (isVisible(c) ? c.identity.name : "")))].join(" and ")} must attack if able, so it has to be part of the attack.` : "That attack isn't allowed: a creature has to attack, or can't attack like this. Check the card texts and choose again.");
    // on the way to the second main phase or the end of the turn: no attack (unless a creature has to)
    if (!forced.length && !ui.attackRefused && (ui.passMode === "main2" || ui.passMode === "endTurn")) soon(() => send({ type: "chooseAttackers", output: { type: "declareAttackers", assignments: [] } }));
    else ui.passMode = null;
    ui.attackRefused = false;
  }
  if (p.input.type === "chooseBlockers") { ui.blocks.clear(); ui.pendingBlocker = null; }
  if (p.input.type === "chooseBoardTargets") {
    ui.targets = [];
    // Forge takes one target per answer and asks again: the others you confirmed follow by themselves, then "that's all"
    const i = p.input;
    if (chosenOnes && i.chosenTargets && p.sourceCard?.id === chosenOnes.source) {
      const next = chosenOnes.rest.shift();
      if (next && i.candidates.some((t) => t.id === next.id)) return void soon(() => send({ type: "chooseBoardTargets", output: { type: "boardTargets", chosen: [next] } }));
      if (i.chosenTargets >= i.minTargets) { chosenOnes = null; return void soon(() => send({ type: "chooseBoardTargets", output: { type: "boardTargets", chosen: [] } })); }
    }
  }
  chosenOnes = null;
  if (p.input.type === "chooseCards") { ui.picks.clear(); pickAt = performance.now(); }
  if (p.input.type === "mulliganPutBack") ui.putBack.clear();
}

// ---- rendering --------------------------------------------------------------------------------------------------
const STEP_NAME: Partial<Record<StepKind, string>> = {
  untap: "Untap", upkeep: "Upkeep", draw: "Draw step", main1: "First main phase", combatBegin: "Beginning of combat",
  combatDeclareAttackers: "Attackers declared", combatDeclareBlockers: "Blockers declared", combatFirstStrikeDamage: "First-strike damage",
  combatDamage: "Combat damage", combatEnd: "End of combat", main2: "Second main phase", endOfTurn: "End step", cleanup: "Cleanup",
};

function render() {
  fx.live = ui.screen === "duel" && motion() === "full" && duel.speed > 0 && !document.hidden;
  document.body.dataset.side = duel.view ? (duel.isFriend(duel.view.activePlayerId) ? "me" : "them") : "";
  document.body.classList.toggle("coop", !!duel.coop);
  renderStatus();
  const board = $("#board");
  const v = duel.view;
  if (!v) {
    board.innerHTML = `<div class="loading">${ui.bootError ? `<p>${esc(ui.bootError)}</p>` : "<p>Waiting for the duel to start…</p>"}</div>`;
    return;
  }
  const me = duel.me!, foes = duel.foes, mate = duel.mate, duo = duel.coop ? "duo" : "";
  const entering = new Set(v.stack.filter((s) => !seenStack.has(s.id)).map((s) => s.id));
  fx.beforeDraw();
  combat = combatNow(v);
  board.style.setProperty("--now", `-${Math.round(performance.now() % 60000)}ms`); // looping glows go on where they were
  heaps.clear();
  measureRoom();
  // Every region has a fixed slot in the board grid (style.css), so nothing shifts when cards come and go.
  const draw = () => board.innerHTML = `
    <div class="seat them ${duo}">${foes.map((p) => plate(p, "them")).join("")}</div>
    <div class="opp-hand ${duo}">${duo ? foes.map((p) => `<div>${oppHand(p.id)}${halfName(p.id)}</div>`).join("") : oppHand(foes[0].id)}</div>
    <div class="field them ${duo}">${foes.map((p) => half(p.id, "them")).join("")}</div>
    <div class="centerline">${phaseTrack(v)}</div>
    <div class="field mine ${duo}">${half(me.id, "mine")}${mate ? half(mate.id, "mine") : ""}</div>
    <div class="seat me ${duo}">${plate(me, "me")}${mate ? plate(mate, "me") : ""}</div>
    <div class="hand" id="hand">${hand(me.id)}</div>
    <div class="stackzone">${stackZone(v, entering)}</div>
    <div class="actionzone">${promptBar()}</div>
    <svg class="arrows"></svg>`;
  draw();
  if (measureRoom()) draw(); // the first time, or another window size: the creatures' size goes by the room there is
  seenStack = new Set(v.stack.map((s) => s.id));
  fx.afterDraw();
  armBar(board);
  drawArrows();
  if (ui.screen === "duel") renderModal(); // the duel's windows never show over the run or deck screens
  renderPreview();
}
let seenStack = new Set<string>();

/**
 * New buttons in the prompt bar ignore clicks for a moment (dimmed meanwhile), so a quick double click on
 * "Go to combat" can't land on the next button in the same spot ("No attack", "End turn") and skip the step.
 */
const BAR_ARM_MS = 450;
let barSig = "", barAt = 0, barTimer: number | undefined;
function armBar(board: HTMLElement) {
  const btns = [...board.querySelectorAll<HTMLElement>(".promptbar [data-do]:not(.step)")];
  const sig = btns.map((b) => b.dataset.do).join("|") + "#" + (duel.view?.step ?? "") + (duel.view?.turn ?? "") + (/^(chooseBoolean|chooseFromSelection|chooseNumber|chooseColor|mulligan|chooseCombatDamageAssignment)$/.test(inputType() ?? "") ? P()!.promptId : "");
  if (sig !== barSig) { barSig = sig; barAt = performance.now(); }
  const left = BAR_ARM_MS - (performance.now() - barAt);
  if (left <= 0 || !btns.length) return;
  board.querySelector(".promptbar .buttons")?.classList.add("arming");
  clearTimeout(barTimer);
  barTimer = window.setTimeout(() => document.querySelector(".promptbar .buttons.arming")?.classList.remove("arming"), left);
}
const barArming = () => performance.now() - barAt < BAR_ARM_MS;

// ---- combat: who blocks whom ------------------------------------------------------------------------------------
// Every attacker has a number. A line in one colour joins it to each creature that blocks it, both cards get a rim in that
// colour and the number, and attackers nobody blocks say so. While you choose blockers it shows your choice so far.
interface Combat { attackers: { id: string; n: number }[]; pairs: { blocker: string; attacker: string; n: number }[]; settled: boolean }
let combat: Combat | null = null;
const PAIR_COLORS = ["#ff9a3d", "#4fd8ff", "#d08bff", "#ff7ab8", "#fff07a", "#7dffd2", "#ffffff", "#b9ff5e"];
const pairColor = (n: number) => PAIR_COLORS[(n - 1) % PAIR_COLORS.length];
function combatNow(v: GameViewDto): Combat | null {
  const choosing = inputType() === "chooseBlockers";
  if (!choosing && v.step !== "combatDeclareBlockers" && v.step !== "combatFirstStrikeDamage") return null;
  const attackers = v.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(isVisible)).filter((c) => c.isAttacking).map((c, i) => ({ id: c.id, n: i + 1 }));
  const links = new Map(v.combatAssignments.map((x) => [x.blockerId + ">" + x.attackerId, [x.blockerId, x.attackerId]]));
  if (choosing) for (const [b, a] of ui.blocks) links.set(b + ">" + a, [b, a]);
  const pairs = [...links.values()].flatMap(([blocker, attacker]) => { const n = attackers.find((a) => a.id === attacker)?.n; return n ? [{ blocker, attacker, n }] : []; });
  // the step starts a moment before anyone has chosen: "unblocked" only once the blocks are known
  const settled = !choosing && (pairs.length > 0 || ui.blocksDone === v.turn || v.step === "combatFirstStrikeDamage" || inputType() === "chooseAction");
  return attackers.length ? { attackers, pairs, settled } : null;
}
/** The same in words, for the action box. */
function blockList(): string {
  if (!combat || (!combat.pairs.length && !combat.settled)) return "";
  const name = (id: string) => esc(duel.card(id)?.identity.name ?? "?");
  if (!combat.pairs.length) return `<span class="blocklist"><i>No creature blocks.</i></span>`;
  return `<span class="blocklist">${combat.pairs.map((x) => `<i style="--pair:${pairColor(x.n)}"><b>${x.n}</b>${name(x.blocker)} blocks ${name(x.attacker)}</i>`).join("")}</span>`;
}
function combatLines(board: HTMLElement): string {
  if (!combat) return "";
  const br = board.getBoundingClientRect();
  const box = (id: string) => { const e = board.querySelector(`.field .perm[data-card="${CSS.escape(id)}"] > .card`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left - br.left + r.width / 2, top: r.top - br.top, bottom: r.bottom - br.top, w: r.width }; };
  const disc = (x: number, y: number, n: number) => `<g class="pn" style="--pair:${pairColor(n)}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y + 5}">${n}</text></g>`;
  let lines = "", marks = "";
  for (const a of combat.attackers) {
    const at = box(a.id);
    if (!at || board.querySelector(`.field .perm.under[data-card="${CSS.escape(a.id)}"]`)) continue; // (a heap of tokens: its top one stands for all)
    const mine = duel.isFriend(duel.card(a.id)?.controllerId), edge = mine ? at.top : at.bottom, on = combat.pairs.filter((x) => x.attacker === a.id);
    on.forEach((x, i) => {
      const bl = box(x.blocker);
      if (!bl) return;
      const bEdge = mine ? bl.bottom : bl.top, ax = at.x + (i - (on.length - 1) / 2) * Math.min(26, (at.w * 0.7) / on.length), my = (edge + bEdge) / 2;
      const d = `M${bl.x},${bEdge} C${bl.x},${my} ${ax},${my} ${ax},${edge}`;
      lines += `<path class="pl under" d="${d}"/><path class="pl" style="--pair:${pairColor(x.n)}" d="${d}"/>`;
      marks += disc(bl.x, bEdge, x.n);
    });
    if (on.length || !combat.settled) marks += disc(at.x, edge, a.n);
    else marks += `<g class="open"><rect x="${at.x - 44}" y="${edge - 12}" width="88" height="24" rx="12"/><text x="${at.x}" y="${edge + 5}">unblocked</text></g>`;
  }
  return `<g class="combat">${lines}${marks}</g>`;
}

// ---- arrows from the spell on top of the stack to its targets -------------------------------------------------
function drawArrows() {
  const board = $("#board");
  const svg = board.querySelector<SVGSVGElement>(".arrows");
  const v = duel.view;
  if (!svg || !v) return;
  const top = v.stack[v.stack.length - 1];
  const from = board.querySelector(".stack-top .card");
  const br = board.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${br.width} ${br.height}`);
  const fight = combatLines(board);
  if (!top || !top.targets.length || !from) { svg.innerHTML = fight; return; }
  const f = from.getBoundingClientRect();
  const x0 = f.left - br.left, y0 = f.top - br.top + f.height * 0.45;
  const theirs = !duel.isFriend(top.controllerId);
  let paths = "";
  for (const t of top.targets) {
    const el = t.kind === "player"
      ? board.querySelector(`.plate[data-player="${CSS.escape(t.id)}"] .avatar`)
      : board.querySelector(`.field [data-card="${CSS.escape(t.id)}"]`);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    // an aura is mostly covered by its creature: point at the part that sticks out (on the right when tapped)
    const under = el.classList.contains("att-card"), turned = r.width > r.height;
    const x1 = (under && turned ? r.right - 12 : r.left + r.width / 2) - br.left, y1 = (under && !turned ? r.top + 12 : r.top + r.height / 2) - br.top;
    const mineTarget = duel.isFriend(t.id) || duel.isFriend(duel.card(t.id)?.controllerId);
    const cls = !theirs ? "gold" : mineTarget ? "red" : "blue";
    const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - 90;
    paths += `<path class="${cls}" d="M${x0},${y0} Q${cx},${cy} ${x1},${y1}" marker-end="url(#ah-${cls})"/>`;
  }
  const marker = (c: string) => `<marker id="ah-${c}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path class="${c}" d="M0,0 L10,5 L0,10 z"/></marker>`;
  svg.innerHTML = `${fight}<defs>${marker("red")}${marker("blue")}${marker("gold")}</defs>${paths}`;
}
addEventListener("resize", () => { fx.forget(); render(); });

// ---- floating life changes ---------------------------------------------------------------------------------------
/**
 * The engine shows the Commander variant's 40 life until the seat card sets the real total at the beginning of the
 * game (see relics.ts and Duel.lifeIsSet), so until then we show the real starting life instead.
 */
function shownLife(p: GameViewDto["players"][number]) {
  return duel.lifeIsSet(p.id) ? p.life : duel.startingLife(p.id);
}

const lastLife = new Map<string, number>();
/** Life totals that still show the old number because the blow hasn't landed yet. */
const lifeHeld = new Map<string, number>();
function lifeFx(delay: number) {
  for (const p of duel.view?.players ?? []) {
    if (!duel.lifeIsSet(p.id)) { lastLife.delete(p.id); continue; } // setting the starting life isn't a life change
    const before = lastLife.get(p.id);
    lastLife.set(p.id, p.life);
    if (before == null || before === p.life) continue;
    const find = () => document.querySelector<HTMLElement>(`.plate[data-player="${CSS.escape(p.id)}"] .life`);
    const d = p.life - before, after = p.life;
    const land = () => {
      lifeHeld.delete(p.id);
      const el = find();
      if (!el || ui.screen !== "duel") return;
      el.textContent = String(after);
      if (duel.coop && !p.isHuman && p.id !== duel.foes[0]?.id) return; // the team's life changes once
      if (motion() !== "off") fx.playerHit(p.id, d, p.isHuman);
      const r = el.getBoundingClientRect();
      const n = document.createElement("div");
      n.className = `lifefx ${d < 0 ? "loss" : "gain"}`;
      n.textContent = d > 0 ? `+${d}` : String(d);
      n.style.left = `${r.right + 26}px`;
      n.style.top = `${r.top - 14}px`;
      $("#fx").append(n);
      setTimeout(() => n.remove(), 1400);
    };
    if (delay <= 0) { land(); continue; }
    if (!lifeHeld.has(p.id)) lifeHeld.set(p.id, before);
    const el = find();
    if (el) el.textContent = String(lifeHeld.get(p.id));
    setTimeout(land, delay);
  }
}

function renderStatus() {
  const t = duel.timings;
  const parts: string[] = [];
  if (ui.bootError) parts.push(`Engine error: ${ui.bootError}`);
  else if (t.engineReadyMs == null) parts.push("Loading the rules engine…");
  else parts.push(`Forge ${duel.version} · engine ready in ${(t.engineReadyMs / 1000).toFixed(1)} s`);
  if (t.gameStartMs != null) parts.push(`game set up in ${(t.gameStartMs / 1000).toFixed(1)} s`);
  if (t.lastAiTurnMs != null) parts.push(`AI turn ${(t.lastAiTurnMs / 1000).toFixed(1)} s (longest ${((t.longestAiTurnMs ?? 0) / 1000).toFixed(1)} s)`);
  $("#pauseBtn").dataset.engine = parts.join(" · "); // (for the curious: in the page's inspector)
  $<HTMLButtonElement>("#newGameBtn").disabled = t.engineReadyMs == null;
  const over = !duel.view || duel.view.gameOver;
  for (const id of ["#concedeBtn", "#winBtn"]) $<HTMLButtonElement>(id).disabled = over;
}

function plate(p: GameViewDto["players"][number], side: "me" | "them") {
  const lib = duel.zone(p.id, "library")?.count ?? 0;
  const gy = duel.zone(p.id, "graveyard")?.count ?? 0;
  const ex = duel.zone(p.id, "exile")?.count ?? 0;
  const handCount = duel.zone(p.id, "hand")?.count ?? 0;
  const active = duel.view?.activePlayerId === p.id || (duel.coop && duel.isFriend(p.id) === duel.myTurn) ? " active" : ""; // a team's turn is both players' turn
  const tgt = targetState("player", p.id) + " " + targetedByAi(p.id);
  const pool = Object.entries(p.manaPool ?? {}).filter(([, n]) => n).map(([c, n]) => `${n}${c}`).join(" ");
  const marks = Object.entries(p.counters ?? {}).filter(([, n]) => n).filter(([k]) => !/poison/i.test(k)).map(([k, n]) => `${n} ${k}`).join(", "); // Meren's experience
  // a team shares its poison and loses at fifteen
  const poisonOf = (q: typeof p) => Object.entries(q.counters ?? {}).find(([k]) => /poison/i.test(k))?.[1] ?? 0, deadly = duel.coop ? 15 : 10;
  const poison = duel.coop ? duel.view!.players.filter((q) => duel.isFriend(q.id) === duel.isFriend(p.id)).reduce((n, q) => n + poisonOf(q), 0) : poisonOf(p);
  const gyCards = (duel.zone(p.id, "graveyard")?.cards ?? []).filter(isVisible);
  const gyTop = gyCards[gyCards.length - 1];
  const exCards = (duel.zone(p.id, "exile")?.cards ?? []).filter(isVisible);
  const pile = (title: string, inner: string, n: number, id?: string) =>
    `<div class="pile" data-pile="${title.toLowerCase()}" title="${title}: ${n}"${id ? ` data-card="${esc(id)}"` : ""}>${inner}<b>${n}</b><span>${title}</span></div>`;
  const empty = `<div class="card empty" style="--w:40px"></div>`;
  const piles = [
    pile("Library", lib ? cardHtml(null, side === "me" && p.isHuman ? "mine" : "", 40) : empty, lib),
    pile("Graveyard", gyTop ? cardHtml(gyTop, "", 40) : empty, gy, gyTop?.id),
    ex ? pile("Exile", cardHtml(exCards[exCards.length - 1] ?? null, "exiled", 40), ex, exCards[exCards.length - 1]?.id) : "",
  ].join("");
  const life = shownLife(p);
  // your avatar is your planeswalker; a run's opponent has the art of a card from its deck
  const seat = duel.seatOf(p.id), mate = side === "me" && !p.isHuman;
  const ch = side === "me" && !mate ? ui.character : null;
  const art = seat ? artCrop(seat.art.name, seat.art.set) : ch ? artCrop(ch.portrait.name, ch.portrait.set) : side === "them" && ui.opponent ? artCrop(ui.opponent.portrait.name, ui.opponent.portrait.set) : null;
  // (a plane's modifier may sit on every seat: it shows once, on the first enemy)
  const relicCards = duel.relicCards(p.id).filter((c) => relicByName(c.identity.name)?.kind !== "plane" || p.id === duel.view!.players.find((x) => !duel.isFriend(x.id) && duel.relicCards(x.id).some((y) => y.identity.name === c.identity.name))?.id);
  const relics = relicCards.map((c) => {
    const r = relicByName(c.identity.name);
    const gold = r?.pays ? Object.entries(c.counters ?? {}).find(([k]) => /gold/i.test(k))?.[1] : 0;
    return `<div class="relic ${r?.curse ? "curse" : ""} ${r?.kind ?? ""} ${r ? relicTone(r) : ""}" data-card="${esc(c.id)}" title="${esc(c.identity.name)}: ${esc(r?.text ?? c.text)}">${esc(r?.glyph ?? "✦")}${relicPic(r?.id)}${gold ? `<b class="purse">${gold}</b>` : ""}</div>`;
  }).join("");
  return `<div class="plate ${side}${active} ${mate ? "mate" : ""} ${tgt}" data-player="${esc(p.id)}"${aimOf(p.id)}>
    <div class="avatar">${art ? `<img src="${esc(art)}" alt="">` : `<span>☀</span>`}</div>
    <div class="life ${life <= 5 ? "hurt" : ""}">${lifeHeld.get(p.id) ?? life}</div>
    ${poison ? `<div class="poison ${poison >= deadly - 3 ? "near" : ""}" title="Poison counters: ${duel.coop ? "fifteen on a team" : "ten of them"} and the duel is lost">☠ ${poison}/${deadly}</div>` : ""}
    <div class="pname">${esc(seat && !p.isHuman ? seat.name : ch ? ch.name : side === "me" ? "You" : p.name)}</div>
    <div class="relics ${relicCards.length > 8 ? "many" : ""}">${relics}</div>
    <div class="piles">${piles}</div>
    <div class="handcount">${[side === "them" || mate ? `Hand ${handCount}` : "", pool ? `Mana ${esc(pool)}` : "", esc(marks)].filter(Boolean).join(" · ")}</div>
  </div>`;
}

function oppHand(ownerId: string) {
  const n = Math.min(duel.zone(ownerId, "hand")?.count ?? 0, 12);
  return Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    return `<div class="card back" style="--r:${-k * 3}deg;--y:${Math.abs(k) * 2}px"></div>`;
  }).join("");
}

const PHASES: [string, StepKind[]][] = [
  ["Beginning", ["untap", "upkeep", "draw"]],
  ["Main", ["main1"]],
  ["Combat", ["combatBegin", "combatDeclareAttackers", "combatDeclareBlockers", "combatFirstStrikeDamage", "combatDamage", "combatEnd"]],
  ["Main 2", ["main2"]],
  ["End", ["endOfTurn", "cleanup"]],
];
const phaseOf = (step: StepKind) => PHASES.findIndex(([, steps]) => steps.includes(step));
const SUBSTEP: Partial<Record<StepKind, string>> = {
  untap: "Untap", upkeep: "Upkeep", draw: "Draw", combatBegin: "Begin", combatDeclareAttackers: "Attack",
  combatDeclareBlockers: "Block", combatFirstStrikeDamage: "First strike", combatDamage: "Damage", combatEnd: "End",
  endOfTurn: "End step", cleanup: "Cleanup",
};

function phaseTrack(v: GameViewDto) {
  const mine = duel.myTurn;
  const at = PHASES.findIndex(([, steps]) => steps.includes(v.step));
  // on your turn the phases ahead are buttons: Combat, Main 2, End
  const type = inputType(), free = mine && !v.stack.length && !v.gameOver && (type === "chooseAction" || type === "chooseAttackers");
  const GO: Record<number, string> = { 2: "combat", 3: "main2", 4: "endTurn" };
  const WHAT: Record<number, string> = { 2: "Go to combat", 3: "Go to your second main phase", 4: "End your turn" };
  const phases = PHASES.map(([label, steps], i) => {
    const inner = `<span>${label}</span><small>${i === at && steps.length > 1 ? SUBSTEP[v.step] ?? "" : ""}</small>`, cls = `ph ${i < at ? "past" : i === at ? "now" : ""}`;
    return free && i > at && GO[i] ? `<button class="${cls} go" data-do="phase" data-v="${GO[i]}" title="${WHAT[i]}">${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  }).join(`<i class="sep"></i>`);
  const ours = mine;
  return `<div class="turnbanner ${ours ? "mine" : "theirs"}"><span class="n" title="Counted for each side: your turn 3 comes before the enemy's turn 3">Turn ${turnNo(v.turn)}</span>${duel.coop ? (mine ? "Your team's turn" : "Enemies' turn") : mine ? "Your turn" : `${esc(aiName())}'s turn`}</div>
    <div class="phases ${ours ? "mine" : "theirs"}">${phases}</div>`;
}

function stackVerb(s: GameViewDto["stack"][number]) {
  const relic = relicByName(s.identity.name);
  if (relic) return relic.kind === "plane" ? "The plane" : duel.isFriend(s.controllerId) ? (s.controllerId === duel.me?.id ? "Your relic triggers" : `${duel.playerName(s.controllerId)}'s relic triggers`) : `${duel.playerName(s.controllerId)}'s ${relic.curse ? "curse" : "ability"} triggers`;
  const onField = duel.view!.zones.some((z) => z.zone === "battlefield" && z.cards.some((c) => c.id === s.sourceId));
  const mine = s.controllerId === duel.me?.id;
  const who = duel.playerName(s.controllerId);
  return onField ? (mine ? "You activate" : `${who} activates`) : (mine ? "You cast" : `${who} casts`);
}

const ordinal = (n: number) => `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
/** The stack, top spell big (this is where the AI's spells are shown), the rest as small cards under it. */
function stackZone(v: GameViewDto, entering: Set<string>) {
  if (!v.stack.length) return "";
  const [top, ...rest] = [...v.stack].reverse();
  const big = (s: typeof top, w: number) => {
    const relic = relicByName(s.identity.name);
    if (relic) return `<div class="card relic-face" style="--w:${w}px"><span class="rf-glyph">${esc(relic.glyph)}${relicPic(relic.id)}</span><b>${esc(relic.name)}</b></div>`;
    const tok = tokenFace({ id: s.id, identity: s.identity, color: "" }); // an ability of a token
    const url = tok ? (tok.kind === "print" ? imageByName(tok.name, tok.set, tok.num) : artCrop(tok.name, tok.set)) : imageByName(s.identity.name, s.identity.setCode);
    return url ? `<div class="card" style="--w:${w}px"><img src="${esc(url)}" alt="${esc(s.identity.name)}"></div>`
      : `<div class="card text" style="--w:${w}px"><span>${esc(s.identity.name)}</span></div>`;
  };
  const tname = (t: { kind: string; id: string }) => t.kind === "player" ? (t.id === duel.me?.id ? "you" : duel.playerName(t.id)) : duel.card(t.id)?.identity.name ?? "?";
  const theirs = !duel.isFriend(top.controllerId);
  const relic = relicByName(top.identity.name);
  const ability = relic ? `<div class="what">${esc(relic.text)}</div>` : stackVerb(top).includes("activ") ? `<div class="what">${esc(pretty(top.text || "").replace(/^.*?\(\d+\) - /, "").replace(/\s*\[[A-Z][A-Za-z ]*: [^\]]*\]/g, ""))}</div>` : "";
  // spells on the stack are targets too (Counterspell): click them like a card on the battlefield
  const tgt = (s: typeof top) => (targetState("spell", s.id) ? ` data-stack="${esc(s.id)}"` : "");
  const tcls = (s: typeof top) => targetState("spell", s.id);
  const col = (cardInfo(top.identity.name)?.colors ?? []);
  return `<div class="stack-top ${theirs ? "theirs" : "mine"} ${entering.has(top.id) ? "enter" : ""} ${top.isCasting ? "casting" : ""}" data-c="${col.length > 1 ? "M" : col[0] ?? "C"}">
      <div class="who">${esc(stackVerb(top))}</div>
      ${rest.length && !top.isCasting ? `<div class="resolves">Resolves first · ${rest.length + 1} on the stack</div>` : ""}
      <div class="stack-pick ${tcls(top)}"${tgt(top)} data-sid="${esc(top.id)}">${big(top, 172)}</div>
      ${ability}
      ${top.targets.length ? `<div class="tgt">→ ${esc(top.targets.map(tname).join(", "))}</div>` : ""}
    </div>
    ${rest.length ? `<div class="stack-rest">${rest.map((s, i) => `<div class="${duel.isFriend(s.controllerId) ? "mine" : "theirs"} stack-pick ${tcls(s)}"${tgt(s)} data-sid="${esc(s.id)}" title="${esc(s.identity.name)}: resolves ${ordinal(i + 2)}">${big(s, 52)}<b class="ord">${i + 2}</b></div>`).join("")}</div>` : ""}`;
}

function half(ownerId: string, side: "mine" | "them") {
  const cards = (duel.zone(ownerId, "battlefield")?.cards ?? []).filter(isVisible);
  // controller, not owner, decides the side; attached cards are drawn on their host
  const all = duel.view!.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(isVisible));
  const mine = all.filter((c) => c.controllerId === ownerId && !c.attachedTo);
  void cards;
  const lands = mine.filter((c) => c.types.includes("Land"));
  const creatures = mine.filter((c) => !c.types.includes("Land") && c.types.includes("Creature"));
  const others = mine.filter((c) => !c.types.includes("Land") && !c.types.includes("Creature"));
  // the back row: lands in the middle, artifacts and enchantments at its right end (the lands never move for them)
  const back = `<div class="backrow"><div class="cell land-cell">${rowHtml(lands, "lands", "No lands")}</div><div class="cell other-cell">${rowHtml(others, "others", "No artifacts or enchantments")}</div></div>`;
  const front = creatureRow(creatures, side);
  const rows = side === "them" ? [back, front] : [front, back];
  return `<div class="half ${side}">${side === "mine" ? halfName(ownerId) : ""}${rows.join("")}</div>`;
}

/** Two against two: whose half of the field this is. */
function halfName(ownerId: string) {
  const seat = duel.seatOf(ownerId);
  return seat ? `<span class="half-name ${duel.isFriend(ownerId) === duel.myTurn ? "now" : ""}">${esc(ownerId === duel.me?.id ? "You" : seat.name)}</span>` : "";
}
/** Cards of a row that lie on one heap, by each of their ids. */
const heaps = new Map<string, string[]>();
const LEAN = 0.05; // how far each card of a heap sticks out, in card widths
const chosenId = (id: string) => ui.attackers.has(id) || ui.targets.some((t) => t.id === id) || ui.picks.has(id);
/** Tokens with no difference between them lie on one heap (user, 2026-12-31). What you chose of them doesn't split it: it says "2/5". */
function heapsOf(cards: Visible[]): Visible[][] {
  const out = new Map<string, Visible[]>();
  for (const c of cards) {
    const same = !c.identity.isToken || c.attachmentIds.length ? c.id : JSON.stringify([c.identity.name, c.identity.setCode, c.text, c.color, c.power, c.toughness, c.basePower, c.baseToughness, c.damage, c.counters, c.keywords, c.tapped, c.summoningSick,
      c.isAttacking, c.attackTargetId, c.isTransformed, c.wouldDieInCombat, shields.get(c.id), combat?.pairs.find((x) => x.blocker === c.id || x.attacker === c.id)?.n, !!interactionClass(c), duel.view!.stack.filter((s) => s.targets.some((t) => t.id === c.id)).map((s) => s.id)]);
    out.set(same, [...(out.get(same) ?? []), c]);
  }
  return [...out.values()];
}
function heapHtml(cards: Visible[]): string {
  if (cards.length === 1) return permHtml(cards[0]);
  const ids = cards.map((c) => c.id), type = inputType(), i = P()?.input as any;
  for (const id of ids) heaps.set(id, ids);
  const can = !!interactionClass(cards[0]), several = can && (type === "chooseAttackers" || (type === "chooseCards" && i.max > 1) || (type === "chooseBoardTargets" && i.maxTargets > 1));
  const picked = can && type !== "chooseAction" ? cards.filter((c) => (type === "chooseAttackers" ? ui.attackers.has(c.id) : chosenId(c.id))) : [];
  const order = [...picked, ...cards.filter((c) => !picked.includes(c))];
  const step = (d: string, t: string, on: boolean) => `<button class="btn" data-do="${d}" data-id="${esc(ids[0])}" ${on ? "" : "disabled"}>${t}</button>`;
  const n = several ? `<span class="heap-ctl">${step("heapLess", "−", picked.length > 0)}<b>${picked.length}/${cards.length}</b>${step("heapMore", "+", picked.length < cards.length)}</span>` : "";
  // the lowest first; the rest under the third edge only hides there (every card stays in the page: flights and arrows look for it)
  return `<div class="heap${cards[0].tapped ? " turned" : ""}" style="--k:${Math.min(3, cards.length - 1)}">${order.map((c, k) => permHtml(c, Math.min(3, k), k > 0)).reverse().join("")}<b class="heap-n" title="${cards.length} of them">×${cards.length}</b>${n}</div>`;
}
/** One more, or one fewer, of a heap. */
function heapStep(id: string, by: 1 | -1) {
  const p = P(), ids = heaps.get(id) ?? [id];
  if (!p) return;
  const is = (x: string) => (p.input.type === "chooseAttackers" ? ui.attackers.has(x) : p.input.type === "chooseCards" ? ui.picks.has(x) : ui.targets.some((t) => t.id === x));
  const x = by > 0 ? ids.find((y) => !is(y)) : [...ids].reverse().find(is);
  if (!x) return;
  if (p.input.type === "chooseBoardTargets") return toggleTarget(x);
  if (p.input.type === "chooseAttackers") { if (by < 0) { ui.attackers.delete(x); ui.attackAt.delete(x); } else { ui.attackers.add(x); if (ui.attackFocus) ui.attackAt.set(x, ui.attackFocus); } }
  else if (p.input.type === "chooseCards") { if (by < 0) ui.picks.delete(x); else if (ui.picks.size < p.input.max) ui.picks.add(x); }
  sfx("click");
  render();
}
/** A click on a heap while something is chosen. False: treat it like a single card. */
function clickHeap(p: Prompt, id: string): boolean {
  const ids = heaps.get(id), i = p.input;
  if (!ids) return false;
  if (i.type === "chooseAttackers") { // all of them attack, or none (− and + for a number)
    const all = ids.every((x) => ui.attackers.has(x) && (!duel.coop || ui.attackAt.get(x) === ui.attackFocus));
    for (const x of ids) if (all) { ui.attackers.delete(x); ui.attackAt.delete(x); } else { ui.attackers.add(x); if (ui.attackFocus) ui.attackAt.set(x, ui.attackFocus); }
    render();
    return true;
  }
  const max = i.type === "chooseCards" ? i.max : i.type === "chooseBoardTargets" ? i.maxTargets : 1;
  if (max <= 1) return false;
  const full = i.type === "chooseCards" ? ui.picks.size >= max : ui.targets.length >= max;
  if (!full && ids.some((x) => !chosenId(x))) heapStep(id, 1);
  else { for (const x of ids) { ui.picks.delete(x); ui.targets = ui.targets.filter((t) => t.id !== x); } sfx("click"); render(); }
  return true;
}

/** The room a side of the field has, measured on the table as it stands. */
const room = { them: { w: 0, h: 0 }, mine: { w: 0, h: 0 } };
function measureRoom(): boolean {
  let changed = false;
  for (const side of ["them", "mine"] as const) {
    const e = document.querySelector<HTMLElement>(`#board .field.${side}`);
    if (!e || !e.clientWidth) continue;
    const now = { w: duel.coop ? (e.clientWidth - 14) / 2 : e.clientWidth, h: e.clientHeight };
    if (Math.abs(now.w - room[side].w) > 1 || Math.abs(now.h - room[side].h) > 1) { room[side] = now; changed = true; }
  }
  return changed;
}
/** --land-w in style.css: the lands grow a little with the window. */
const landW = () => (innerHeight <= 520 ? 34 : innerWidth <= 700 ? 42 : Math.max(66, Math.min(90, innerHeight * 0.076)));
/** Creatures: as big as they can be, in one line or, when that would make them small, in two or three. */
function creatureRow(cards: Visible[], side: "mine" | "them"): string {
  const list = heapsOf(cards), { w, h } = room[side], duo = !!duel.coop, gap = duo ? 6 : 10, free = h - (duo ? 70 : landW() * 1.4) - 14, most = duo ? 84 : 150;
  // extra width: what an attached card or the edges of a heap add
  const extra = (l: Visible[][]) => l.reduce((n, c) => n + (c.length > 1 ? LEAN * Math.min(3, c.length - 1) : peekOf(c[0].attachmentIds.length) * c[0].attachmentIds.length), 0);
  const lay = (lines: number) => {
    const per = Math.ceil(list.length / lines), rows = Array.from({ length: lines }, (_, k) => list.slice(k * per, (k + 1) * per)).filter((r) => r.length), crowd = per > (duo ? 4 : 7);
    const wide = Math.min(...rows.map((r) => (w - gap * per) / (per * (crowd ? 1.22 : 1.4) + extra(r))));
    // one line may be as high as it always was; more lines have to share the room
    const high = lines === 1 ? Math.max(innerHeight <= 520 ? 46 : duo ? (innerHeight < 800 ? 62 : 74) : 94, Math.min(most, (free - (duo ? 0 : 20)) / 1.42)) : (free - 6 * (lines - 1)) / lines / 1.42;
    return { rows, crowd, size: Math.max(28, Math.min(wide, high, most)) };
  };
  let best = lay(1);
  if (list.length > 3 && w) for (const n of [2, 3]) { const x = lay(n); if (x.size > best.size * 1.08) best = x; }
  return `<div class="row creatures${best.crowd ? " crowd" : ""}${best.rows.length > 1 ? " lines" : ""}" style="--bf-w:${best.size.toFixed(1)}px" data-empty="No creatures">${best.rows.length > 1 ? best.rows.map((r) => `<div class="line">${r.map(heapHtml).join("")}</div>`).join("") : list.map(heapHtml).join("")}</div>`;
}
function rowHtml(all: Visible[], cls: string, empty: string) {
  const cards = heapsOf(all);
  return `<div class="row ${cls}${cards.length > 7 ? " crowd" : ""}" style="--n:${Math.max(cards.length, 1)};--x:${cards.reduce((n, [c]) => n + peekOf(c.attachmentIds.length) * c.attachmentIds.length, 0).toFixed(2)}" data-empty="${esc(empty)}">${cards.map(heapHtml).join("")}</div>`;
}

/** How far each attached card sticks out from under its host, in card widths. */
const peekOf = (n: number) => (n ? Math.min(0.24, 0.34 / n) : 0);
/** deep, under: its place in a heap of tokens (0 = on top). */
function permHtml(c: Visible, deep = 0, under = false) {
  const classes = ["perm"];
  if (under) classes.push("under");
  if (c.tapped) classes.push("tapped");
  if (c.summoningSick && c.types.includes("Creature")) classes.push("sick");
  if (c.isAttacking) classes.push("attacking");
  if (fx.hidden.has(c.id)) classes.push("fx-hidden"); // its ghost is acting in the fx layer
  classes.push(targetedByAi(c.id));
  if (ui.fresh.has(c.id)) classes.push("fresh");
  classes.push(interactionClass(c));
  const pair = combat?.pairs.find((x) => x.blocker === c.id || x.attacker === c.id);
  if (pair) classes.push("paired");
  const badges: string[] = [];
  if (c.power != null) {
    const p = Number(c.power), t = Number(c.toughness) - (c.damage || 0);
    const buffed = (c.basePower != null && p > c.basePower) || (c.baseToughness != null && Number(c.toughness) > c.baseToughness);
    badges.push(`<span class="badge pt ${c.damage ? "hurt" : buffed ? "buffed" : ""}">${esc(c.power)}/${t}</span>`);
  }
  // Auras/equipment lie under their host and stick out above it, like on a real table (user, 2026-12-28; they never
  // take up layout space, so the other cards stay put; together they stay clear of the phase names). Each is the attached card itself (data-card), so its own
  // abilities can be activated (Firebreathing's {R}: +1/+0), it can be targeted (Disenchant), and it previews on hover.
  const attached = c.attachmentIds.map((id) => duel.card(id)).filter((x): x is Visible => !!x);
  const peek = peekOf(attached.length);
  const below = attached.map((a, i) =>
    `<div class="att-card ${interactionClass(a)} ${targetedByAi(a.id)}" data-card="${esc(a.id)}"${aimOf(a.id)} style="--i:${i + 1}">${cardHtml(a)}</div>`).join("");
  // two against two: whom it attacks, as a small portrait
  const at = !duel.coop ? null : c.isAttacking ? c.attackTargetId : inputType() === "chooseAttackers" && ui.attackers.has(c.id) ? ui.attackAt.get(c.id) : null;
  const goal = at ? duel.seatOf(at) : null;
  if (goal) badges.push(`<span class="badge goal" title="Attacks ${esc(goal.name)}"><img src="${artCrop(goal.art.name, goal.art.set)}" alt="Attacks ${esc(goal.name)}"></span>`);
  const counters = Object.entries(c.counters ?? {}).filter(([, n]) => n).map(([k, n]) => counterText(k, Number(n))).join(", ");
  if (counters) badges.push(`<span class="badge counters">${esc(counters)}</span>`);
  // what the creature can do and what state it's in, as icons with words in the tooltip (not colour alone)
  if (c.types.includes("Creature")) {
    const kws = keywordBadges(c.keywords);
    const state: string[] = [];
    if (c.summoningSick && !kws.some((k) => k.label === "Haste")) state.push(`<i class="st sick" title="Summoning sick: can't attack or tap this turn">💤</i>`);
    const sh = shields.get(c.id);
    if (sh) state.push(`<i class="st shield" title="Regeneration shield${sh > 1 ? `s: ${sh}` : ""}. The next time it would be destroyed this turn, it's tapped and healed instead">✚${sh > 1 ? sh : ""}</i>`);
    if (c.isTransformed) state.push(`<i class="st" title="Transformed">⟲</i>`);
    if (c.wouldDieInCombat && (duel.view?.combatAssignments.length || c.isAttacking)) state.push(`<i class="st doom" title="Dies to this combat's damage">✝</i>`);
    if (kws.length || state.length) badges.push(`<span class="badge kw">${kws.map((k) => `<i title="${esc(k.full)}">${k.glyph}</i>`).join("")}${state.join("")}</span>`);
  }
  const col = (c.color || "").replace(/[^WUBRG]/g, "");
  return `<div class="${classes.join(" ")}" data-card="${esc(c.id)}"${aimOf(c.id)} data-c="${col.length > 1 ? "M" : col || "C"}" style="${pair ? `--pair:${pairColor(pair.n)};` : ""}${peek ? `top:calc(var(--bf-w) * .085);--peek:${peek.toFixed(3)};--att:${attached.length}` : ""}${deep ? `left:calc(var(--bf-w) * ${(LEAN * deep).toFixed(2)});top:calc(var(--bf-w) * ${(-LEAN * deep).toFixed(2)})` : ""}">${cardHtml(c)}${below}${badges.join("")}</div>`;
}

/** The AI's spell/ability targets this: red when it's yours (or you), blue when it's the AI's own. */
function targetedByAi(id: string): string {
  if (!(duel.view?.stack ?? []).some((s) => !duel.isFriend(s.controllerId) && s.targets.some((t) => t.id === id))) return "";
  const mine = duel.isFriend(id) || duel.isFriend(duel.card(id)?.controllerId);
  return mine ? "targeted" : "targeted own";
}

/**
 * A choice among cards you can see where they lie (return a permanent, discard, sacrifice): they're clicked there and no
 * window opens (user, 2026-12-30). Says where they are, or null: something else (library, graveyard) needs the window.
 */
function pickPlace(p: Prompt | null): "hand" | "battlefield" | "both" | null {
  if (p?.input.type !== "chooseCards" || !p.input.cards.length || !duel.view) return null;
  const hand = new Set((duel.zone(duel.me?.id ?? "", "hand")?.cards ?? []).filter(isVisible).map((c) => c.id));
  const field = new Set(duel.view.zones.filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(isVisible).map((c) => c.id)));
  const inHand = p.input.cards.filter((c) => hand.has(c.id)).length, onField = p.input.cards.filter((c) => field.has(c.id)).length;
  if (inHand + onField < p.input.cards.length) return null;
  return !onField ? "hand" : !inHand ? "battlefield" : "both";
}
/**
 * What the choice in front of you does to the card you click (user, 2026-12-30: "make it clear what you are targeting"): the word
 * on the button and on the card, a sentence, and whether it's bad for the card, a price you pay, or good for it.
 */
interface Ask { word: string; tone: "bad" | "pay" | "good"; line: string }
const ASKS: Record<string, [string, Ask["tone"], string]> = {
  destroy: ["Destroy", "bad", "what to destroy"], damage: ["Damage", "bad", "what takes the damage"], exile: ["Exile", "bad", "what to exile"], bounce: ["Return", "bad", "what goes back"],
  sacrifice: ["Sacrifice", "pay", "what you give up"], discard: ["Discard", "pay", "what to discard"], debuff: ["Weaken", "bad", "what gets weaker"], tap: ["Tap", "bad", "what to tap"], untap: ["Untap", "good", "what to untap"],
  counter: ["Counter", "bad", "which spell to counter"], buff: ["Boost", "good", "what gets the bonus"], attach: ["Attach to", "good", "what it goes on"], heal: ["Heal", "good", "who gains the life"], copy: ["Copy", "good", "what to copy"],
  fight: ["Fight", "bad", "who fights"], gainControl: ["Take", "bad", "what to take control of"], mill: ["Mill", "bad", "whose library"], loseLife: ["Drain", "bad", "who loses the life"], draw: ["Draw", "good", "who draws"], reveal: ["Reveal", "good", "who reveals"],
};
function askOf(p: Prompt): Ask {
  const i = p.input;
  if (i.type === "chooseBoardTargets") {
    const known = ASKS[String(i.intent)];
    return known ? { word: known[0], tone: known[1], line: `Choose ${known[2]}` } : { word: "Target", tone: i.hostile ? "bad" : "good", line: "Choose a target" };
  }
  // cards on the table or in the hand: Forge only sometimes says what for, the card that asks does
  const said = i.type === "chooseCards" ? `${i.presentation.title} ${i.presentation.description ?? ""}` : "", top = duel.view?.stack[duel.view.stack.length - 1];
  const text = `${p.sourceAbilityText ?? ""} ${top && (!p.sourceCard || top.identity.name === p.sourceCard.identity.name) ? top.text ?? "" : ""}`;
  const k = /discard/i.test(said) ? "discard" : /sacrific/i.test(said) ? "sacrifice" : /discard/i.test(text) && pickPlace(p) === "hand" ? "discard" : /sacrific/i.test(text) ? "sacrifice" : /return/i.test(text) ? "bounce" : /\buntap/i.test(text) ? "untap" : "";
  return k ? { word: ASKS[k][0], tone: ASKS[k][1], line: `Choose ${ASKS[k][2]}` } : { word: "Choose", tone: "good", line: "" };
}
/** The word a card, player or spell wears while it is chosen, or while a spell is on its way to it. */
function aimOf(id: string): string {
  const p = P(), a = p && ((p.input.type === "chooseBoardTargets" && ui.targets.some((t) => t.id === id)) || (p.input.type === "chooseCards" && ui.picks.has(id))) ? askOf(p) : duel.view?.stack.some((s) => s.targets.some((t) => t.id === id)) ? ui.aimed.get(id) : null;
  return a ? ` data-aim="${esc(a.word)}" data-tone="${a.tone}"` : "";
}
/** Two choices for one spell (a target, and a creature to sacrifice): which of them this is. */
function stepOf(p: Prompt): string {
  const name = p.sourceCard?.identity.name ?? "", i = p.input;
  if (i.type !== "chooseBoardTargets" || !/additional cost to cast[^.]*sacrifice an? (creature|artifact|land|permanent)/i.test(cardInfo(name)?.text ?? "")) return "";
  const targets = duel.view?.stack.find((s) => s.isCasting && s.identity.name === name)?.targets ?? [];
  if (i.intent !== "sacrifice") return "First ";
  return targets.length ? "Then " : "";
}
const nameOfTarget = (t: { kind: string; id: string }) => (t.kind === "player" ? (t.id === duel.me?.id ? "yourself" : duel.playerName(t.id)) : duel.view?.stack.find((s) => s.id === t.id)?.identity.name ?? duel.card(t.id)?.identity.name ?? "?");
/** The button that makes a choice final; it names what you chose. */
function confirmButton(act: "targets" | "cards", word: string, names: string[], min: number, max: number) {
  const n = names.length, label = n === 1 ? `${word === "Choose" || word === "Target" ? "Confirm" : word} ${names[0]}` : n ? `${word === "Choose" || word === "Target" ? "Confirm" : word} ${n}${min === max ? ` of ${max}` : ""}` : min ? "Confirm" : "None";
  return `<button class="btn primary say" data-do="${act}" ${n < min ? "disabled" : ""}>${esc(label)}</button>`;
}
/** Several targets confirmed together: the card that asked, and those the engine hasn't been told yet. */
let chosenOnes: { source: string; rest: TargetRef[] } | null = null;
/** When the choice came up: the second click of a double click must not discard a card. */
let pickAt = 0;

/** The highlight a card gets for the prompt in front of the player. */
function interactionClass(c: Visible): string {
  const p = P();
  if (!p) return "";
  switch (p.input.type) {
    case "chooseAction":
      return actionsFor(c.id).some((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility && !shieldedAgain(a))) ? "playable" : "";
    case "payManaCost":
      return p.input.actions.some((a) => (a as any).cardId === c.id) ? "playable" : "";
    case "chooseAttackers":
      if (!p.input.attackers.some((a) => a.attackerId === c.id)) return "";
      return ui.attackers.has(c.id) ? "selected" : "selectable";
    case "chooseBlockers": {
      if (p.input.availableBlockerIds.includes(c.id)) return ui.pendingBlocker === c.id || ui.blocks.has(c.id) ? "selected" : "selectable";
      if (ui.pendingBlocker && p.input.attackers.some((a) => a.attackerId === c.id && a.validBlockerIds.includes(ui.pendingBlocker!))) return "target-ok";
      return "";
    }
    case "chooseBoardTargets":
      return targetState("card", c.id);
    case "chooseCards":
      return !pickPlace(p) || !p.input.cards.some((x) => x.id === c.id) ? "" : ui.picks.has(c.id) ? "selected chosen" : "selectable";
    default:
      return "";
  }
}

function targetState(kind: "card" | "player" | "spell", id: string) {
  const p = P();
  if (duel.coop && kind === "player" && p?.input.type === "chooseAttackers" && p.input.attackTargets.some((t) => t.id === id)) return id === ui.attackFocus ? "target-on" : "target-ok";
  if (!p || p.input.type !== "chooseBoardTargets") return "";
  if (ui.targets.some((t) => t.id === id)) return "target-on selected";
  if (!p.input.candidates.some((t) => t.id === id && (t.kind === kind || kind === "card"))) return "";
  const { tone } = askOf(p), own = duel.isFriend(id) || duel.isFriend(kind === "spell" ? duel.view?.stack.find((s) => s.id === id)?.controllerId : duel.card(id)?.controllerId);
  return `target-ok ask-${tone === "bad" && own ? "own" : tone}`; // a harmful spell: your own cards are dimmer
}

function hand(ownerId: string) {
  const cards = (duel.zone(ownerId, "hand")?.cards ?? []).filter(isVisible);
  if (!cards.length) return `<p class="hint">Your hand is empty.</p>`;
  const n = cards.length;
  const spread = Math.min(3.2, 26 / n); // degrees between cards: a fan that tightens as the hand grows
  return cards.map((c, i) => {
    const cls = interactionClass(c) || (ui.putBack.has(c.id) ? "selected" : "");
    const k = i - (n - 1) / 2;
    return `<div class="hc" data-card="${esc(c.id)}"${aimOf(c.id)} style="--r:${(k * spread).toFixed(2)}deg;--y:${(k * k * 0.8).toFixed(1)}px">${cardHtml(c, cls)}</div>`;
  }).join("");
}

function promptBar(): string {
  const p = P();
  const v = duel.view!;
  if (v.gameOver) return resultBar(v);
  if (!p) return `<div class="promptbar waiting"><span class="msg">${waitingText(v)}</span>${canUnpass() ? `<div class="buttons"><button class="btn" data-do="unpass" title="Go back: there's something you still want to do">Not yet</button></div>` : ""}</div>`;
  const i = p.input;
  const src = p.sourceCard ? ` <small>${esc(p.sourceCard.identity.name)}${p.sourceAbilityText ? ": " + esc(p.sourceAbilityText) : ""}</small>` : "";
  switch (i.type) {
    case "chooseAction": {
      if (passes(p, v)) return `<div class="promptbar waiting"><span class="msg">${waitingText(v)}</span></div>`; // goes on by itself (autoRespond): no button that isn't needed
      const castable = i.actions.some((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility));
      const myTurn = duel.myTurn, partner = duel.partnerPassed ? ` <small>${esc(mateName())} is done and waits for you.</small>` : "";
      const top = v.stack[v.stack.length - 1];
      const btn = (d: string, label: string, primary = false, title = "") =>
        `<button class="btn ${primary ? "primary" : ""}" data-do="${d}"${title ? ` title="${esc(title)}"` : ""}>${label}</button>`;
      if (top) {
        const theirs = top.controllerId !== duel.me?.id; // a friend's spell can be answered too
        const msg = theirs
          ? `<b>${esc(duel.playerName(top.controllerId))}</b> is casting <b>${esc(top.identity.name)}</b>. ${castable ? "Respond with an instant (green glow), or let it resolve." : "You can't respond."}`
          : `<b>${esc(top.identity.name)}</b> is on the stack.`;
        return bar(msg, btn("pass", "Let it resolve", true));
      }
      if (myTurn && v.step === "main1")
        return bar((castable ? "Play a card (green glow), or move on." : "Nothing left to play.") + partner, btn("pass", "Go to combat", true, "Move to the attack step") + btn("endTurn", "End turn", false, "Skip combat and end your turn"));
      if (myTurn && (v.step === "main2" || v.step === "endOfTurn" || v.step === "cleanup"))
        return bar((castable ? "Play a card (green glow), or end your turn." : "Nothing left to play.") + partner, btn("endTurn", "End turn", true));
      if (myTurn) // no End turn here: combat always leads to the second main phase
        return bar(`${STEP_NAME[v.step] ?? v.step}: ${castable ? "you can play an instant (green glow)." : "nothing to do."}${blockList()}`, btn("pass", "Continue", true, "Go to the next step") + (phaseOf(v.step) === 2 ? "" : btn("endTurn", "End turn")));
      return bar(`${duel.coop ? "The enemies'" : `${esc(aiName())}'s`} turn, ${STEP_NAME[v.step] ?? v.step}: ${castable ? "you can play an instant (green glow)." : "nothing to do."}${blockList()}`,
        btn("pass", "Continue", true, "Go to the next step") + btn("toMyTurn", "Skip to my turn", false, "Pass until your turn (stops if the AI casts something)"));
    }
    case "payManaCost":
      return bar(`Pay ${esc(i.manaCost)} for ${esc(i.cardName)}. Tap lands (green glow) or auto-pay.`, `<button class="btn primary" data-do="autopay">Auto-pay</button>${lifeAction(i) ? `<button class="btn" data-do="payLife">Pay ${lifeAction(i)!.amount} life</button>` : ""}<button class="btn" data-do="cancelPay">Cancel</button>`);
    case "chooseAttackers":
      return bar(`Choose attackers: click your creatures. ${duel.coop && ui.attackFocus && i.attackTargets.length > 1 ? `They attack <b>${esc(duel.playerName(ui.attackFocus))}</b>; click the other enemy's portrait to switch. ` : ""}${ui.attackers.size ? `${ui.attackers.size} selected.` : ""}`,
        `<button class="btn" data-do="allAttack">All</button><button class="btn primary" data-do="attack">${ui.attackers.size ? `Attack with ${ui.attackers.size}` : "No attack"}</button>`);
    case "chooseBlockers":
      return bar(`Choose blockers: click one of your creatures, then the attacker it blocks.${blockList()}${i.error ? ` <small>${esc(i.error)}</small>` : ""}`,
        `<button class="btn" data-do="clearBlocks">Clear</button><button class="btn primary" data-do="block">${ui.blocks.size ? `Block with ${ui.blocks.size}` : "No blocks"}</button>`);
    case "chooseBoardTargets": {
      const n = ui.targets.length;
      const ask = askOf(p), step = stepOf(p), mineToo = (t: TargetRef) => duel.isFriend(t.id) || duel.isFriend(duel.card(t.id)?.controllerId);
      const own = ask.tone === "bad" && ui.targets.some(mineToo), allMine = i.candidates.every(mineToo);
      const count = i.maxTargets === 1 ? "" : i.minTargets === i.maxTargets ? ` (${i.maxTargets})` : i.minTargets ? ` (${i.minTargets} to ${i.maxTargets})` : ` (up to ${i.maxTargets})`;
      const locked = step === "Then " ? (v.stack.find((s) => s.isCasting && s.identity.name === p.sourceCard?.identity.name)?.targets ?? []) : [];
      const head = step ? step + ask.line[0].toLowerCase() + ask.line.slice(1) : ask.line;
      return bar(`<b class="ask-${ask.tone}">${esc(head)}${count}</b><small>${p.sourceCard ? `For ${esc(p.sourceCard.identity.name)}. ` : ""}${locked.length ? `Chosen before: ${esc((ui.aimed.get(locked[0].id)?.word ?? "target").toLowerCase())} ${esc(locked.map(nameOfTarget).join(", "))}. ` : ""}${n ? "" : allMine && i.candidates.every((t) => t.kind === "card") ? "Click one of your own cards." : "Click it on the table."}${step === "First " ? " After that you choose what to sacrifice." : ""}</small>${own ? `<small class="warn">Careful: ${ui.targets.some((t) => t.kind === "player" && mineToo(t)) ? "that's your own side" : "that card is on your side"}.</small>` : ""}`,
        `${confirmButton("targets", ask.word, ui.targets.map(nameOfTarget), i.minTargets, i.maxTargets)}${i.cancellable ? `<button class="btn" data-do="cancelTargets">Cancel</button>` : ""}`);
    }
    case "chooseCards": {
      const at = pickPlace(p);
      if (!at) break; // the window
      const seat = /Seat of the/.test(p.sourceCard?.identity.name ?? "");
      const why = (i.presentation.description ?? i.presentation.text ?? "").trim();
      const count = i.min === i.max ? `${i.max}` : i.min ? `${i.min} to ${i.max}` : `up to ${i.max}`;
      return bar(`<b class="ask-${askOf(p).tone}">${esc(/Seat of the/.test(i.presentation.title) ? "Your relic: choose a card" : askOf(p).line || pretty(i.presentation.title))}</b><small>${askOf(p).line && i.presentation.title !== askOf(p).word && !p.sourceCard ? `${esc(pretty(i.presentation.title))}. ` : ""}${why ? `${esc(pretty(why).replace(/[.:]?$/, "."))} ` : ""}Click ${count} card${i.max === 1 ? "" : "s"} ${at === "hand" ? "in your hand" : at === "battlefield" ? "on the battlefield" : "in your hand or on the battlefield"} (yellow rim).${seat || (!askOf(p).line && p.sourceCard?.identity.name === i.presentation.title) ? "" : src}</small>`,
        confirmButton("cards", askOf(p).word, [...ui.picks].map((id) => i.cards.find((c) => c.id === id)?.identity.name ?? "?"), i.min, i.max));
    }
    case "mulliganPutBack":
      return bar(`Put ${i.count} card(s) from your hand on the bottom of your library (click them). ${ui.putBack.size}/${i.count}`,
        `<button class="btn primary" data-do="putBack" ${ui.putBack.size !== i.count ? "disabled" : ""}>Confirm</button>`);
    case "mulligan":
      return bar(`<b>${i.mulliganCount ? `Mulligan ${i.mulliganCount}: keep this hand?` : "Keep this opening hand?"}</b><small>A mulligan draws 7 new cards; then you put ${i.mulliganCount + 1 === 1 ? "one of them" : `${i.mulliganCount + 1} of them`} on the bottom.</small>`,
        `<button class="btn primary" data-do="keep">Keep</button><button class="btn" data-do="mulligan">Mulligan</button>`);
    case "chooseBoolean": {
      const why = i.presentation.description ?? i.presentation.text;
      const both = payAndSacrifice(p);
      return bar(`<b>${esc(pretty(i.presentation.title))}${both ? ` and sacrifice ${esc(both)}` : ""}</b>${why ? `<small>${esc(pretty(why))}</small>` : ""}`,
        `<button class="btn primary" data-do="bool" data-v="1">${esc(i.confirmLabel || "Yes")}</button><button class="btn" data-do="bool" data-v="0">${esc(i.denyLabel || "No")}</button>`);
    }
    case "chooseFromSelection": {
      if (isNoChoice(p)) break;
      if (i.maxTotal !== 1 || i.options.length > 6) break; // several at once, or a long list: the tray
      const why = i.presentation.description ?? i.presentation.text;
      return bar(`<b>${esc(pretty(i.presentation.title))}</b><small>${esc(pretty(why ?? "Choose one."))}</small>`,
        i.options.map((o, n) => `<button class="btn option" data-do="pickOption" data-v="${n}">${esc(pretty(o.label))}</button>`).join("") + (i.minTotal === 0 ? `<button class="btn" data-do="pickOption" data-v="-1">None</button>` : ""));
    }
    case "chooseNumber":
      return bar(`<b>${esc(pretty(i.presentation.title))}</b><small>From ${i.min} to ${i.max}.</small><input type="number" id="num" min="${i.min}" max="${i.max}" value="${i.max}">`, `<button class="btn primary" data-do="number">Confirm</button>`);
    case "chooseColor":
      return bar(`<b>${esc(pretty(i.presentation.title))}</b>`, `<div class="colors">${i.validColors.map((c) => `<button class="btn" data-do="color" data-v="${esc(c)}" title="${esc(c)}">${manaIcons(c)}</button>`).join("")}</div>`);
    case "chooseCombatDamageAssignment": {
      // suggested: enough to kill each blocker in turn, what's left goes through. Only splits the engine allows can be confirmed
      const s = splitOf(p)!, { through, short } = checkSplit(i, s.need, s.give), name = (id: string) => duel.card(id)?.identity.name ?? "?";
      const lines = i.blockerIds.map((id, n) => `<span class="assign" data-assign="${esc(id)}"><span>${esc(name(id))}</span><button class="btn step" data-do="give" data-v="${n}:-1" ${s.give[n] ? "" : "disabled"}>−</button><b>${s.give[n]}</b><button class="btn step" data-do="give" data-v="${n}:1" ${through > 0 ? "" : "disabled"}>+</button></span>`).join("");
      const rest = i.defenderId ? `<span class="assign through"><span>${esc(duel.coop ? "The enemy team" : duel.playerName(i.defenderId))}</span><b>${through}</b></span>` : "";
      const why = short >= 0 ? (s.need[short] > i.totalDamage ? `${name(i.blockerIds[short])} can't be killed by this, so nothing gets past it.` : `${name(i.blockerIds[short])} needs ${s.need[short]} before damage can go through.`) : !i.defenderId && through ? `${through} left to assign.` : "";
      return bar(`<b>${esc(i.attackerId ? name(i.attackerId) : "Your creature")}: assign ${i.totalDamage} damage</b>${lines}${rest}${why ? `<small class="warn">${esc(why)}</small>` : ""}`, `<button class="btn primary" data-do="assign" ${why ? "disabled" : ""}>Confirm</button>`);
    }
  }
  if (isNoChoice(p) || i.type === "diceRolled") return `<div class="promptbar waiting"><span class="msg">Moving on…</span></div>`;
  return bar("Choose in the tray below.", "");
}
/** The split of combat damage on the table right now; it begins as the suggested one. */
function splitOf(p: Prompt) {
  if (p.input.type !== "chooseCombatDamageAssignment") return null;
  if (ui.split?.p !== p) { const a = assignmentFor(p.input, (id) => duel.card(id), (id) => shields.has(id)); ui.split = { p, need: a.need, own: a.give, give: [...a.give] }; }
  return ui.split;
}
const bar = (msg: string, buttons: string) => `<div class="promptbar"><span class="msg">${msg}</span><div class="buttons">${buttons}</div></div>`;

/** The end of the duel, in the action box: the table stays in full view (the call-out "Victory" comes first). */
function resultBar(v: GameViewDto): string {
  if (performance.now() < endShownAt) return `<div class="promptbar waiting"><span class="msg">The duel is over.</span></div>`;
  const win = duel.won, r = ui.opponent ? run() : null, life = duel.me ? shownLife(duel.me) : 0;
  const head = win ? "Victory!" : r || v.winnerId ? "Defeat" : "Draw";
  let text: string, buttons: string;
  if (r) {
    // in a run: the result is final (no replay); Continue goes to the reward or the run's end
    const foe = esc(ui.opponent!.name);
    text = !win ? `${foe} won. The run is over.`
      : ui.opponent!.tier === "boss" ? `You beat ${foe}! Your life is back to ${r.maxLife}.`
      : `You beat ${foe} with ${life} life left.${r.life === life ? " You carry on with that." : ` You carry on at ${r.life}.`}`;
    buttons = `<button class="btn primary" data-do="toRun">Continue</button>`;
  } else if (duel.coop) {
    const told = !coop?.run?.fight; // the host's page has put the result into the run
    text = !win ? "Your enemies won. The run is over." : coopFoe?.tier === "boss" ? "You won together! Your life is back to full." : `You won together, with ${life} life left.`;
    buttons = told ? `<button class="btn primary" data-do="toRun">Continue</button>` : `<button class="btn" disabled>${coop?.away ? "Waiting for your friend's connection…" : "One moment…"}</button>`;
  } else {
    text = win ? "You beat the AI." : v.winnerId ? "The AI won this one." : "Nobody won.";
    buttons = `<button class="btn primary" data-do="new">Play again</button><button class="btn" data-do="menu">Main menu</button>`;
  }
  return bar(`<strong class="result ${win ? "win" : "loss"}">${head}</strong>${text} Turn ${turnNo(v.turn)}.`, buttons);
}

// ---- modal prompts ----------------------------------------------------------------------------------------------
let modalSig = "";
function renderModal() {
  const m = $("#modal");
  const p = P();
  const v = duel.view;
  let html = "";
  if (duel.coop && coop?.lost && !v?.gameOver) {
    html = `<h2>The duel has ended</h2><p>${esc(coop.lost)}</p><div class="buttons"><button class="btn primary" data-do="menu">Main menu</button></div>`;
  } else if (v?.gameOver) {
    // the result is in the action box (resultBar)
  } else if (p) {
    const i = p.input;
    const seat = /Seat of the/.test(p.sourceCard?.identity.name ?? ""); // the hidden card that carries the relics
    const title = (t: string, d?: string) => `<h2>${esc(/Seat of the/.test(t) ? "Your relic: choose a card" : t)}</h2>${d ? `<p>${esc(d)}</p>` : ""}${p.sourceCard && !seat ? `<p>${esc(p.sourceCard.identity.name)}${p.sourceAbilityText ? ": " + esc(p.sourceAbilityText) : ""}</p>` : ""}`;
    switch (i.type) {
      case "chooseFromSelection":
        if (isNoChoice(p) || (i.maxTotal === 1 && i.options.length <= 6)) break; // in the action box
        html = `${title(i.presentation.title, i.presentation.description ?? i.presentation.text)}
          <div class="options">${i.options.map((o, n) => `<label><input type="${i.maxTotal === 1 ? "radio" : "checkbox"}" name="sel" value="${n}"> ${esc(pretty(o.label))}</label>`).join("")}</div>
          <div class="buttons"><button class="btn primary" data-do="selection">Confirm</button></div>`;
        break;
      case "chooseCards":
        if (pickPlace(p)) break; // clicked where they lie
        html = `${title(i.presentation.title, `${i.presentation.description ? i.presentation.description.trim().replace(/[.:]?$/, ": ") : ""}${i.presentation.description ? "choose" : "Choose"} ${i.min === i.max ? i.max : `${i.min}-${i.max}`}.`)}
          <div class="cards" data-pick="cards">${(i.max === 1 && /library/i.test(i.presentation.description ?? "") ? i.cards.filter((c, n) => i.cards.findIndex((x) => x.identity.name === c.identity.name) === n) : i.cards).map((c) => `<div data-pickid="${esc(c.id)}">${cardHtml({ ...c, visibility: "visible" } as CardView, "", 110)}</div>`).join("")}</div>
          ${i.max === 1 && i.min === 1 ? "" : `<div class="buttons"><button class="btn ${i.max === 1 ? "" : "primary"}" data-do="cards">${i.max === 1 ? "None" : "Confirm"}</button></div>`}`;
        break;
      case "reorder": {
        if (isNoChoice(p)) break;
        const key = String(p.promptId);
        if (ui.scry?.key !== key) ui.scry = { key, order: i.items.map((c) => c.id), bottom: new Set() };
        const byId = new Map(i.items.map((x) => [x.id, x.card]));
        html = `${title(i.presentation.title, i.presentation.description ?? "")}<p>Drag the cards, or click one to put it first.</p>
          <div class="cards scry">${ui.scry.order.map((id, n) => `<div class="scry-card ${ui.scryDrag === id ? "dragging" : ""}" draggable="true" data-scryid="${esc(id)}">${cardHtml({ ...byId.get(id)!, visibility: "visible" } as CardView, "", 110)}<span class="where">${n + 1}</span></div>`).join("")}</div>
          <div class="buttons"><button class="btn primary" data-do="reorder">Confirm</button></div>`;
        break;
      }
      case "scry": {
        // the order and top/bottom choices live in ui.scry, so a redraw never loses them
        const key = String(p.promptId);
        if (ui.scry?.key !== key) ui.scry = { key, order: i.cards.map((c) => c.id), bottom: new Set() };
        const byId = new Map(i.cards.map((c) => [c.id, c]));
        html = `${title(i.presentation.title, "Drag the cards to put them in order: the leftmost ends up on top. Click a card to send it to the bottom of your library instead.")}
          <div class="cards scry">${ui.scry.order.map((id) => { const c = byId.get(id)!; const b = ui.scry!.bottom.has(id); return `<div class="scry-card ${b ? "bottom" : ""} ${ui.scryDrag === id ? "dragging" : ""}" draggable="true" data-scryid="${esc(id)}">${cardHtml({ ...c, visibility: "visible" } as CardView, "", 110)}<span class="where">${b ? "Bottom" : "Top"}</span></div>`; }).join("")}</div>
          <div class="buttons"><button class="btn primary" data-do="scry">Confirm</button></div>`;
        break;
      }
      case "chooseBoardTargets":
        html = targetGallery(i, title);
        break;
    }
  }
  if (!html && ui.shown && !v?.gameOver) html = `<!--shown--><h2>${esc(ui.shown.title)}</h2>${ui.shown.from ? `<p>${esc(ui.shown.from)}</p>` : ""}<div class="cards">${ui.shown.cards}</div>`;
  if (ui.screen !== "duel") html = ""; // the duel's windows never cover the select or deck screen
  m.hidden = !html;
  // the same window isn't built again: no flicker, and ticked boxes stay ticked
  const sig = html && `${p?.promptId ?? ""}|${html}`;
  if (modalSig !== sig || !html) m.innerHTML = html ? `<div class="box${html.startsWith("<!--shown-->") ? " shown" : ""}">${html}</div>` : "";
  modalSig = sig;
}

/**
 * Targets the board can't show (Animate Dead: a creature card in a graveyard; anything in exile): a gallery of every
 * legal target, grouped by where it is. Empty (no window) when all targets are on the board, the stack or players.
 */
function targetGallery(i: Extract<Prompt["input"], { type: "chooseBoardTargets" }>, title: (t: string, d?: string) => string): string {
  const v = duel.view;
  if (!v) return "";
  const zoneOf = new Map<string, { zone: string; owner: string }>();
  for (const z of v.zones) for (const c of z.cards) zoneOf.set(c.id, { zone: z.zone, owner: z.ownerId });
  const off = i.candidates.filter((t) => t.kind === "card" && zoneOf.get(t.id) && !["battlefield", "stack"].includes(zoneOf.get(t.id)!.zone) && !(zoneOf.get(t.id)!.zone === "hand" && zoneOf.get(t.id)!.owner === duel.me?.id));
  if (!off.length) return "";
  const ZONE: Record<string, string> = { graveyard: "graveyard", exile: "exile", library: "library", hand: "hand", command: "command zone" };
  const whose = (owner: string) => (owner === duel.me?.id ? "Your" : `${duel.playerName(owner)}'s`);
  const groups = new Map<string, typeof i.candidates>();
  for (const t of i.candidates) {
    const w = t.kind === "player" ? "Players" : t.kind === "spell" ? "On the stack" : (() => { const z = zoneOf.get(t.id); return !z ? "Other" : z.zone === "battlefield" ? "On the battlefield" : `${whose(z.owner)} ${ZONE[z.zone] ?? z.zone}`; })();
    groups.set(w, [...(groups.get(w) ?? []), t]);
  }
  const chosen = (id: string) => ui.targets.some((t) => t.id === id);
  const tile = (t: (typeof i.candidates)[number]) => {
    if (t.kind === "player") return `<button class="btn ${chosen(t.id) ? "primary" : ""}" data-do="pickTarget" data-id="${esc(t.id)}">${esc(t.id === duel.me?.id ? "You" : duel.playerName(t.id))}</button>`;
    const c = t.kind === "spell" ? null : duel.card(t.id);
    const face = c ? cardHtml(c, "", 120) : `<div class="card text" style="--w:120px"><span>${esc(v.stack.find((s) => s.id === t.id)?.identity.name ?? "?")}</span></div>`;
    return `<div class="tg-card ${chosen(t.id) ? "on" : ""}" data-do="pickTarget" data-id="${esc(t.id)}" data-card="${esc(t.id)}" title="${esc(c?.identity.name ?? "")}">${face}</div>`;
  };
  const sections = [...groups].map(([w, ts]) => `<div class="tg-group"><span class="tag">${esc(w)} · ${ts.length}</span><div class="cards">${ts.map(tile).join("")}</div></div>`).join("");
  // Forge calls anything that isn't harmful "Friendly"
  return `${title(i.presentation.title === "Friendly" ? "Choose a card" : i.presentation.title, `Choose ${i.minTargets === i.maxTargets ? i.maxTargets : `${i.minTargets}-${i.maxTargets}`} target${i.maxTargets === 1 ? "" : "s"}. Every legal target is shown here.`)}
    <div class="tg-gallery">${sections}</div>
    <div class="buttons">${i.cancellable ? `<button class="btn" data-do="cancelTargets">Cancel</button>` : ""}${confirmButton("targets", askOf(P()!).word, ui.targets.map(nameOfTarget), i.minTargets, i.maxTargets)}</div>`;
}

// ---- preview (only while pointing at a card or relic) + log (kept for tests, not shown) ----------------------------------------------------------------------------------------------
function renderPreview() {
  const c = ui.hoverId ? duel.card(ui.hoverId) : null;
  const el = $("#preview");
  el.classList.toggle("on", !!c);
  if (!c) return;
  queueMicrotask(placePreview);
  const relic = relicByName(c.identity.name);
  if (relic) {
    el.innerHTML = `<div class="relic-card big ${relic.curse ? "curse" : relic.kind === "plane" ? "plane" : relic.kind === "signature" ? "sig" : relicTone(relic)}"><div class="medal">${esc(relic.glyph)}${relicPic(relic.id)}</div><div><span class="tag">${relic.curse ? "Curse" : relic.kind === "plane" ? "This plane" : relic.kind === "signature" ? "Signature ability" : `${relicRarity(relic)} relic`}</span><b>${esc(relic.name)}</b><p>${esc(relic.text)}</p></div></div>`;
    return;
  }
  const kw = c.keywords.map((k) => { const e = explainKeyword(k); return e ? `<small><b>${esc(k)}</b>: ${esc(e)}</small>` : ""; }).filter(Boolean).join("<br>");
  // what other cards give it (Zombie Master), and a shield it already has
  const field = (duel.view?.zones ?? []).filter((z) => z.zone === "battlefield").flatMap((z) => z.cards.filter(isVisible));
  const onField = field.some((x) => x.id === c.id);
  const given = onField ? grantedAbilities(c, field).map((g) => `\n<span class="given">${esc(g.text)} <small>(from ${esc(g.from)})</small></span>`).join("") : "";
  const shield = shields.has(c.id) ? `\n<span class="given on">✚ Protected this turn: the next time it would be destroyed, it's tapped and healed instead.</span>` : "";
  el.innerHTML = `${cardHtml(c, "", 250)}<div class="rules"><b>${esc(c.identity.name)}</b> ${esc(c.manaCost)}<br><small>${esc([...c.supertypes, ...c.types].join(" "))}${c.subtypes.length ? " — " + esc(c.subtypes.join(" ")) : ""}</small>\n${esc(c.text)}${given}${shield}${kw ? "\n" + kw : ""}</div>`;
}

/** The large picture stands left of the stack and the action box; if that would cover the card you point at, beside it. */
function placePreview() {
  const el = $("#preview"), board = $("#board").getBoundingClientRect(), action = document.querySelector(".actionzone")?.getBoundingClientRect();
  const over = [...document.querySelectorAll<HTMLElement>(`[data-card="${CSS.escape(ui.hoverId ?? "")}"]`)].find((e) => e.matches(":hover") || e.contains(hoverEl)) ?? hoverEl;
  const h = over?.isConnected ? over.getBoundingClientRect() : null, w = el.offsetWidth, tall = el.offsetHeight, gap = 14;
  const top = Math.max(48, Math.min(board.top + 10, innerHeight - tall - 8));
  let left = (action?.left ?? board.right) - w - gap;
  if (h && h.right > left - gap && h.left < left + w + gap && h.bottom > top - gap && h.top < top + tall + gap) left = h.left - w - gap >= 8 ? h.left - w - gap : h.right + gap;
  el.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
  el.style.top = `${top}px`;
}

function addLog(entries: LogEntry[]) {
  const ol = $("#log");
  for (const e of entries) {
    const li = document.createElement("li");
    li.className = e.turnHeader ? "turn" : e.who ?? "sys";
    li.textContent = pretty(e.text);
    ol.append(li);
  }
  while (ol.children.length > 400) ol.firstElementChild?.remove();
  ol.scrollTop = ol.scrollHeight;
}

let toastTimer: number | undefined;
function toast(msg: string, good = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("good", good);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("show"), 4000);
}

// ---- clicks -----------------------------------------------------------------------------------------------------
let menuEl: HTMLDivElement | null = null;
function hideMenu() { menuEl?.remove(); menuEl = null; }
function showMenu(x: number, y: number, actions: AvailableAction[]) {
  hideMenu();
  menuEl = document.createElement("div");
  menuEl.className = "menu";
  menuEl.style.left = `${Math.min(x, innerWidth - 240)}px`;
  menuEl.style.top = `${Math.min(y, innerHeight - 40 * actions.length - 20)}px`;
  for (const a of actions) {
    const b = document.createElement("button");
    b.textContent = a.type === "cast" ? a.label : a.type === "activateAbility" ? `${a.cost && !a.description.includes(": ") ? a.cost + ": " : ""}${a.description}` : "Undo mana";
    b.onclick = () => act(a);
    menuEl.append(b);
  }
  document.body.append(menuEl);
}

/** A regeneration of something that already has a shield: legal, but nearly always a waste of mana. */
const shieldedAgain = (a: AvailableAction) => a.type === "activateAbility" && /(^|: )regenerate /i.test(a.description) && shields.has(a.cardId);
let askedTwice = { card: "", at: 0 };
/** Use an ability or cast a card; paying for a second shield takes a second click. */
function act(a: AvailableAction) {
  if (shieldedAgain(a)) {
    const card = (a as { cardId: string }).cardId;
    if (askedTwice.card !== card || Date.now() - askedTwice.at > 4000) {
      askedTwice = { card, at: Date.now() };
      return toast(`${duel.card(card)?.identity.name ?? "It"} is already protected this turn. Click again to pay for a second shield.`);
    }
    askedTwice = { card: "", at: 0 };
  }
  send({ type: "chooseAction", output: { type: "act", actionId: a.id } });
}

function clickCard(id: string, ev: MouseEvent) {
  const p = P();
  if (!p) return;
  const i = p.input;
  if (interactionClass(duel.card(id) ?? ({ id } as Visible)) && clickHeap(p, id)) return;
  switch (i.type) {
    case "chooseAction": {
      const acts = actionsFor(id).filter((a) => a.type !== "undoMana");
      if (acts.length === 1) act(acts[0]);
      else if (acts.length > 1) showMenu(ev.clientX, ev.clientY, acts);
      break;
    }
    case "payManaCost": {
      const acts = i.actions.filter((a) => (a as any).cardId === id);
      if (acts[0]) send({ type: "payManaCost", output: { type: "act", actionId: acts[0].id } });
      break;
    }
    case "chooseAttackers":
      if (!i.attackers.some((a) => a.attackerId === id)) return;
      // chosen for the other enemy: a click moves it over instead of taking it out
      if (ui.attackers.has(id) && (!duel.coop || ui.attackAt.get(id) === ui.attackFocus)) { ui.attackers.delete(id); ui.attackAt.delete(id); }
      else { ui.attackers.add(id); if (ui.attackFocus) ui.attackAt.set(id, ui.attackFocus); }
      render();
      break;
    case "chooseBlockers":
      if (i.availableBlockerIds.includes(id)) {
        if (ui.blocks.has(id)) ui.blocks.delete(id);
        else ui.pendingBlocker = ui.pendingBlocker === id ? null : id;
      } else if (ui.pendingBlocker && i.attackers.some((a) => a.attackerId === id && a.validBlockerIds.includes(ui.pendingBlocker!))) {
        ui.blocks.set(ui.pendingBlocker, id);
        ui.pendingBlocker = null;
      }
      render();
      break;
    case "chooseBoardTargets":
      toggleTarget(id);
      break;
    case "chooseCards":
      if (!pickPlace(p) || !i.cards.some((c) => c.id === id) || performance.now() - pickAt < BAR_ARM_MS) return;
      if (!ui.picks.delete(id)) { if (i.max === 1) ui.picks.clear(); if (ui.picks.size < i.max) ui.picks.add(id); } // one card: another click changes your mind
      sfx("click");
      render();
      break;
    case "mulliganPutBack":
      if (!i.handCardIds.includes(id)) return;
      ui.putBack.has(id) ? ui.putBack.delete(id) : ui.putBack.size < i.count && ui.putBack.add(id);
      render();
      break;
  }
}

function toggleTarget(id: string) {
  const p = P();
  if (!p || p.input.type !== "chooseBoardTargets") return;
  const cand = p.input.candidates.find((t) => t.id === id);
  if (!cand) return;
  const at = ui.targets.findIndex((t) => t.id === id);
  if (at >= 0) ui.targets.splice(at, 1);
  else if (p.input.maxTargets === 1) ui.targets = [cand]; // another click changes your mind
  else if (ui.targets.length < p.input.maxTargets) ui.targets.push(cand);
  sfx("click");
  render();
}

/**
 * A new duel with the chosen character. In a run: against the run's pending fight (its enemy, the plane's modifier,
 * the life the run carries, the relics and curses the run holds); otherwise against the AI's test deck.
 */
async function newDuel() {
  const ch = ui.character;
  if (duel.coop) return;
  if (!ch) return showSelect();
  const r = run();
  const inRun = !!(r && r.charId === ch.id && !r.result && r.fight && !r.queue.length);
  if (!inRun && !ch.deck) return showSelect();
  const setup = inRun ? duelSetup(r!, ch) : null;
  ui.opponent = setup?.enemy ?? null;
  clearTable();
  document.body.classList.toggle("in-run", inRun);
  setBackdrop(inRun ? planeOf(r!) : null, ui.opponent);
  try {
    await bootEngine();
    const me: Loadout = setup?.me ?? { baseLife: BASE_LIFE, relics: ch.starterRelic ? [ch.starterRelic] : [] };
    const ai = setup?.ai ?? { baseLife: 20, relics: [] };
    if (playtest()) me.healTo = startingLifeOf({ ...me, baseLife: inRun ? r!.maxLife : me.baseLife });
    const myDeck = setup?.myDeck ?? { name: ch.deck!.name, cards: ch.deck!.cards };
    const theirDeck = setup?.theirDeck ?? OPPONENT_DECK;
    duel.aiName = setup ? setup.enemy.name : null;
    showVersus(setup?.enemy.name ?? "The AI", startingLifeOf(ai), startingLifeOf(me));
    if (ui.duelsStarted++ === 0) await duel.start(myDeck, theirDeck, me, ai);
    else await duel.restart(myDeck, theirDeck, me, ai);
  } catch (e) {
    closeVersus?.();
    toast((e as Error).message);
  }
  render();
}

/** Everything the screen remembers of the duel before. */
function clearTable() {
  ui.duelScored = false;
  $("#log").innerHTML = "";
  ui.passMode = null; ui.blocksDone = 0; ui.shown = null;
  lastLife.clear();
  lifeHeld.clear();
  announcedTurn = ""; endShownAt = 0;
  seenStack = new Set();
  fx.reset();
  shields.clear();
  pendingFx = null;
}

// ---- playing with a friend (coop.ts) ------------------------------------------------------------------------------
let coop: Coop | null = null;
let coopFoe: Enemy | null = null;
function openCoop(role: "host" | "guest", code: string) {
  coop = new Coop(role, code, ui.picked, {
    lobby: () => {
      showLine();
      if (ui.screen === "select") renderSelect();
      else if (!coop!.run) { if (duel.coop) duel.endCoop(); showSelect(); }
      else if (ui.screen === "run") runScreen.partner();
      else if (duel.coop) render();
    },
    turned: (t) => {
      const r = coop!.run!;
      if (t?.k === "begin") ui.seenCollection = new Set(collectionOf(r).keys());
      if (t?.k === "begin" || t?.k === "plane") void preloadCards([...planeImages(planeOf(r)), ...r.queue.flatMap((p) => (p.kind === "startPack" ? [p.wrap.art] : [])), ...[...collectionOf(r).keys()].map((name) => ({ name, set: setOf(name) }))]).then(() => { if (ui.screen === "run") runScreen.render(); }).catch(() => {});
      if (ui.screen === "duel" && duel.coop) {
        if (t?.k !== "end" || duel.view?.gameOver) return render(); // the board stays until "Continue"
        endTable();
      }
      if (ui.screen !== "deck" || r.result) showRun();
    },
    partner: () => { if (ui.screen === "run") runScreen.partner(); },
    back: (why) => {
      if (ui.screen !== "duel" || !duel.coop || duel.view?.gameOver) return;
      endTable();
      showRun();
      toast(why);
    },
    win: () => winTogether(),
    start: (seats, foes) => {
      ui.opponent = null;
      ui.character = CHARACTERS.find((c) => c.id === coop!.run!.charId) ?? null;
      clearTable();
      duel.startCoop(seats);
      coopFoe = foes[0];
      ui.screen = "duel";
      document.body.dataset.screen = "duel";
      document.body.classList.remove("in-run");
      setBackdrop(planeById(coopFoe.planeId)!, coopFoe);
      showVersus(`${seats[2].name} & ${seats[3].name}`, seats[2].life, seats[0].life, `${seats[0].name} & ${seats[1].name}`, seats[2].art);
      void preloadCards([...seats.map((s) => s.art), ...foes.flatMap((e) => e.deck.cards.map((c) => ({ name: c.name, set: c.setCode }))), ...[coop!.run, coop!.mate].flatMap((r) => r?.deck.map(([name]) => ({ name, set: setOf(name) })) ?? [])]).catch(() => {});
      render();
    },
    engine: (engine) => { duel.engine = engine; },
    message: (m) => duel.coopMessage(m),
    error: (text) => { closeVersus?.(); toast(text); },
  });
  // a reload leads back to the same table
  if (role === "host") sessionStorage.setItem(TABLE, code); else history.replaceState(null, "", "?with=" + code);
  if (coop.run) showRun(); else renderSelect();
}
const TABLE = "rw.table";
/** Clears the board of a duel with a friend. */
function endTable() {
  closeVersus?.();
  duel.endCoop();
  coop?.leaveTable();
  $("#modal").hidden = true;
  showLine();
}
/** Playtest: the duel is won, on both pages. */
function winTogether() { if (coop?.winDuel()) duel.winNow(); }
/** In a duel: a small note while the friend's connection is down. The board stays as it is. */
function showLine() {
  const el = $("#line"), away = !!coop?.away && !!duel.coop && !duel.view?.gameOver;
  el.hidden = !away;
  if (away) el.textContent = coop!.role === "host" ? coop!.gone ? "Your friend left the table. The duel waits for them…" : "Your friend's connection dropped. The duel waits for them…" : "The connection dropped. Reconnecting…";
}
function leaveCoop() {
  coop?.close();
  coop = null;
  sessionStorage.removeItem(TABLE);
  showLine();
  if (location.search) history.replaceState(null, "", location.pathname);
  if (duel.coop) duel.endCoop();
  document.body.classList.remove("coop");
  closeVersus?.();
}
/** The waiting room, in the place of the "Begin run" buttons. */
function lobbyHtml() {
  const c = coop!, them = CHARACTERS.find((x) => x.id === c.friend?.charId);
  const status = c.lost ? esc(c.lost) : c.trouble ? esc(c.trouble) : c.away ? "The connection dropped. Reconnecting…" : !c.friend ? (c.role === "host" ? "Waiting for your friend to open the link…" : "Connecting to your friend…")
    : `Your friend is here${them ? ` and ${c.friend.ready ? "ready as" : "looking at"} ${esc(them.name)}` : ""}.`;
  return `<div class="lobby"><span class="tag">Two-Headed Giant · you share your turns and ${TEAM_LIFE} life</span>
    ${c.role === "host" && !c.friend && c.line !== "away" ? `<p>Send this link to your friend and keep this page open:</p><div class="invite"><input readonly value="${esc(c.inviteUrl)}" aria-label="Invite link"><button class="btn" data-do="coopCopy">Copy</button></div>` : ""}
    <p class="hint">${status} ${c.me.ready ? "The run begins when you're both ready." : "Choose your character above. Each of you opens packs, builds a deck and gets rewards of your own; the path, the duels and your life are shared."}</p>
    <div class="sel-buttons"><button class="btn big" data-do="coopLeave">Leave</button>
      <button class="btn primary big" data-do="coopReady" ${c.friend && !c.lost ? "" : "disabled"}>${c.me.ready ? "Not ready" : "Ready"}</button></div></div>`;
}

/** The place's picture was still on its way when the duel began. */
function lateBackdrop() {
  const b = $("#board");
  if (!b.dataset.env || b.classList.contains("has-env")) return;
  if (duel.coop && coopFoe) setBackdrop(planeById(coopFoe.planeId)!, coopFoe); else if (run()?.fight) setBackdrop(planeOf(run()!), ui.opponent);
}
/** The duel's surroundings: the enemy's place on its plane (data: Plane.environments, Enemy.environment). */
function setBackdrop(p: Plane | null, foe: Enemy | null) {
  const board = $("#board"), arena = $("#arena");
  const env = p && foe?.environment ? p.environments[foe.environment] : null;
  const url = env ? artCrop(env.art.name, env.art.set) : null;
  board.classList.toggle("has-env", !!url);
  arena.classList.toggle("has-env", !!url);
  arena.style.setProperty("--env-img", url ? `url("${url}")` : "none");
  arena.style.setProperty("--env-tint", env?.tint ?? "transparent");
  arena.style.setProperty("--env-fog", String(env?.fog ?? 0));
  board.style.setProperty("--accent", p?.accent ?? "var(--gold)");
  board.dataset.env = env?.name ?? "";
  playAmbient(p?.ambient ?? null);
}

// ---- the run ----------------------------------------------------------------------------------------------------
/** A run duel that ended goes into the run once: life carried over, the reward, or the end of the run. */
function scoreDuel() {
  const v = duel.view, r = run();
  if (duel.coop) {
    // the host's page decides, for both
    if (!v?.gameOver || ui.duelScored || coop?.role !== "host") return;
    ui.duelScored = true;
    return coop.duelOver(duel.won, duel.me ? shownLife(duel.me) : 0, [relicMarks(duel.me?.id), relicMarks(duel.mate?.id)]);
  }
  if (!v?.gameOver || !ui.opponent || ui.duelScored || !r || !r.fight) return;
  ui.duelScored = true;
  finishFight(r, v.winnerId === duel.me?.id, duel.me ? shownLife(duel.me) : 0, relicMarks(duel.me?.id));
}
/** The counters on your relics (gold they earned, a charge once one is used up). */
const relicMarks = (playerId?: string) => Object.fromEntries(duel.relicCards(playerId).map((c) => [relicByName(c.identity.name)?.id ?? "", Object.fromEntries(Object.entries(c.counters ?? {}).map(([k, n]) => [k.toUpperCase(), Number(n)]))]));

const runScreen = new RunScreen($("#runscreen"), {
  arrived: () => { showRun(); void preloadCards(planeImages(planeOf(run()!))).then(() => { if (ui.screen === "run") runScreen.render(); }).catch(() => {}); },
  fight: () => {
    const r = run(), ch = CHARACTERS.find((c) => c.id === r?.charId);
    if (!r?.co) return void startFight();
    if (!deckSizeOk(r) && ch) { toast(`Your deck needs at least ${minDeckOf(r)} cards in this act.`); return showDeck(ch); }
    sfx("click");
    coop?.game.ready(r.co.vote !== "fight");
    if (ui.screen === "run") runScreen.render();
  },
  friend: () => {
    if (!coop?.run) return null;
    const ch = CHARACTERS.find((c) => c.id === (coop!.mate?.charId ?? coop!.friend?.charId));
    return { name: ch ? (ch.id === coop.run.charId ? "Your friend's " + ch.name : ch.name) : "Your friend", portrait: ch?.portrait ?? null, run: coop.mate, away: coop.away, trouble: coop.lost ?? coop.trouble };
  },
  leave: () => { leaveCoop(); showTitle(); },
  deck: () => { const r = run(); if (r?.co?.vote === "fight") coop?.game.ready(false); const ch = r && CHARACTERS.find((c) => c.id === r.charId); if (ch) showDeck(ch); },
  abandon: () => {
    const r = run();
    if (r?.co) {
      if (coop!.away) return toast("Your friend has to be here for that. You can leave; the run is kept.");
      void ask({ title: "End this run?", text: "It ends for both of you. Your collections, relics and gold are lost.", yes: "End the run", no: "Play on", danger: true }).then((yes) => { if (yes) coop?.game.end(); });
      return;
    }
    const leave = () => { if (r && !r.result && r.stats.fights) record(r, true); endRun(); showTitle(); };
    if (!r || r.result) return leave();
    void ask({ title: "Abandon this run?", text: "Its collection, relics and gold are lost.", yes: "Abandon", no: "Play on", danger: true }).then((yes) => { if (yes) leave(); });
  },
  newRun: () => { if (run()?.co) { coop!.again(); return showSelect(); } endRun(); showSelect(); },
  toast: (m, good) => toast(m, good),
});

function showRun() {
  const r = run();
  if (!r) return showSelect();
  ui.opponent = null;
  ui.character = CHARACTERS.find((c) => c.id === r.charId) ?? ui.character;
  if (ui.screen !== "run") cut();
  ui.screen = "run";
  document.body.dataset.screen = "run";
  lastScene = "";
  document.body.classList.remove("in-run", "coop");
  $("#modal").hidden = true;
  showLine();
  if (!r.co) settle(r);
  if (r.result && !r.news) { record(r); save(); }
  playAmbient(planeOf(r).ambient ?? null);
  // near the plane's end: the pictures of the planes that can come next load ahead of time
  if (!r.result && (["shop", "boss", "bossReward", "next"].includes(r.node.kind) || (r.map && r.step > 3))) for (const p of nextPlanes(r).map((id) => planeById(id)!)) if (!ui.planesLoaded.has(p.id)) { ui.planesLoaded.add(p.id); void preloadCards(planeImages(p)).catch(() => {}); }
  if (r.result === "won") sfx("victory"); // (a lost duel has had its sound at the table)
  runScreen.render();
}

async function startFight() {
  const r = run();
  const ch = r && CHARACTERS.find((c) => c.id === r.charId);
  if (!r || !ch || r.result || r.queue.length || !r.fight) return;
  if (!deckSizeOk(r)) { toast(`Your deck needs at least ${minDeckOf(r)} cards in this act.`); return showDeck(ch); }
  ui.character = ch;
  ui.screen = "duel";
  document.body.dataset.screen = "duel";
  render();
  await newDuel();
}


async function toMenu() {
  if (coop) {
    if (duel.coop && duel.view && !duel.view.gameOver && !coop.lost && !(await ask({ title: "Leave the table?", text: coop.role === "host" ? "Your run is kept, and this duel starts over when you're both back." : "Your run is kept, and the duel waits for you.", yes: "Leave" }))) return;
    leaveCoop();
    $("#modal").hidden = true;
    return showTitle();
  }
  if (ui.screen !== "duel") return showTitle(); // the run is saved with every step
  if (ui.opponent && duel.view && !duel.view.gameOver) {
    // leaving a run duel counts as losing it (no way around a bad fight by restarting)
    if (await ask({ title: "Leave this duel?", text: "It counts as a loss and ends the run.", yes: "Give up", no: "Fight on", danger: true })) duel.concede();
    return;
  }
  if (duel.view && !duel.view.gameOver && !(await ask({ title: "Leave this duel?", text: "You go back to the main menu.", yes: "Leave" }))) return;
  duel.concede();
  $("#modal").hidden = true;
  showTitle();
}

document.addEventListener("click", (ev) => {
  const t = ev.target as HTMLElement;
  if (menuEl && !menuEl.contains(t)) hideMenu();
  const doEl = t.closest<HTMLElement>("[data-do]");
  const p = P();
  if (doEl) {
    if (doEl.closest(".promptbar") && doEl.dataset.do !== "give" && barArming()) return;
    const d = doEl.dataset.do!;
    if (d === "new") return void newDuel();
    if (d === "menu") return void toMenu();
    if (d === "pick") { const ch = CHARACTERS.find((c) => c.id === doEl.dataset.id); if (ch?.playable && !coop?.me.ready) { ui.picked = ch.id; if (coop) coop.choose(ch.id); else renderSelect(); } return; }
    if (d === "chronicle") { sfx("click"); ui.chronicle = (doEl.dataset.id as "runs" | "feats" | "daily") ?? "runs"; ui.choosingPlane = false; if (!coop) renderSelect(); else toast("Leave the table first."); return; }
    if (d === "beginDaily") { if (ev.detail <= 1) { const t = daily(); mayBegin(t.char, () => beginRun(t.char, t)); } return; }
    if (d === "sleeve" || d === "pastRun") { sfx("click"); chronicleClick(d, doEl.dataset.id ?? ""); wearSleeveNow(); return renderSelect(); }
    if (d === "level") { sfx("click"); ui.level = Number(doEl.dataset.id); return renderSelect(); }
    if (d === "startPlane") {
      if (coop) { if (coop.choosingPlane && ev.detail <= 1) { sfx("click"); coop.choosePlane(doEl.dataset.id!); } return; }
      const ch = CHARACTERS.find((c) => c.id === ui.picked);
      if (!ch || !ui.choosingPlane || ev.detail > 1) return; // (the second click of a double click on "Begin run")
      ui.startPlane = doEl.dataset.id!;
      return beginRun(ch);
    }
    if (d === "backToSelect" && coop) { sfx("click"); return coop.ready(false); }
    if (d === "backToSelect") { sfx("click"); return ui.chronicle ? showTitle() : showSelect(); }
    if (d === "toTitle") { sfx("click"); return showSelect(true); }
    if (d === "heroes") { sfx("click"); return showSelect(); }
    if (d === "coopHost") {
      const old = keptRun("host");
      const open = () => openCoop("host", Coop.newCode());
      if (!old || old.saved.run.result) return open();
      return void ask({ title: "Open a new table?", text: "When a new run begins there, your unfinished run with your friend is gone.", yes: "Open it" }).then((yes) => { if (yes) open(); });
    }
    if (d === "coopContinue") { const role = doEl.dataset.id as "host" | "guest", k = keptRun(role); sfx("click"); return k ? openCoop(role, k.code) : renderSelect(); }
    if (d === "coopLeave") { sfx("click"); leaveCoop(); return showTitle(); }
    if (d === "coopReady") { sfx("click"); return coop?.ready(!coop.me.ready); }
    if (d === "coopCopy") { void navigator.clipboard?.writeText(coop!.inviteUrl).then(() => toast("Link copied.")); return; }
    if (d === "begin") { const ch = CHARACTERS.find((c) => c.id === ui.picked); if (ch) askFirstPlane(ch); return; }
    if (d === "continueRun") return showRun();
    if (d === "toRun") { if (duel.coop) endTable(); return showRun(); }
    if (d === "unpass") { const q = duel.passed; ui.passMode = null; if (q) coop?.unpass(promptIdOf(q)); return; }
    if (!p) return;
    const i = p.input as any;
    switch (d) {
      case "pass":
        // the partner may still play cards before the team moves on: that doesn't ask me again
        if (duel.coop && duel.myTurn && duel.view!.step === "main1" && !duel.view!.stack.length) ui.passMode = "combat";
        return pass();
      case "endTurn": ui.passMode = "endTurn"; return pass();
      case "phase": {
        const to = doEl.dataset.v as "combat" | "main2" | "endTurn";
        ui.passMode = to;
        return i.type === "chooseAttackers" ? send({ type: "chooseAttackers", output: { type: "declareAttackers", assignments: [] } }) : pass();
      }
      case "toMyTurn": ui.passMode = "toMyTurn"; return pass();
      case "autopay": if (i.type === "payManaCost") { ui.payOnce = i.cardId; ui.payKey = ""; prepared = null; autoRespond(); } return;
      case "payLife": { const a = lifeAction(i); return a ? send({ type: "payManaCost", output: { type: "act", actionId: a.id } }) : undefined; }
      case "cancelPay": return send({ type: "payManaCost", output: { type: "cancel" } });
      case "allAttack": for (const a of i.attackers) { ui.attackers.add(a.attackerId); if (!ui.attackAt.has(a.attackerId) && ui.attackFocus) ui.attackAt.set(a.attackerId, ui.attackFocus); } return render();
      case "attack": {
        const player = i.attackTargets.find((x: any) => x.kind === "player");
        const assignments = [...ui.attackers].map((id) => {
          const opt = i.attackers.find((a: any) => a.attackerId === id), want = ui.attackAt.get(id) ?? player?.id;
          return { attackerId: id, targetId: opt?.validTargetIds.includes(want) ? want : opt?.validTargetIds[0] };
        });
        return send({ type: "chooseAttackers", output: { type: "declareAttackers", assignments } });
      }
      case "clearBlocks": ui.blocks.clear(); ui.pendingBlocker = null; return render();
      case "block": ui.blocksDone = duel.view?.turn ?? 0; return send({ type: "chooseBlockers", output: { type: "declareBlockers", assignments: [...ui.blocks].map(([blockerId, attackerId]) => ({ blockerId, attackerId })) } });
      case "targets":
        chosenOnes = ui.targets.length && i.maxTargets > 1 && p.sourceCard ? { source: p.sourceCard.id, rest: ui.targets.slice(1) } : null;
        for (const t of ui.targets) ui.aimed.set(t.id, askOf(p));
        return send({ type: "chooseBoardTargets", output: { type: "boardTargets", chosen: ui.targets.slice(0, 1) } });
      case "pickTarget": return toggleTarget(doEl.dataset.id!);
      case "cancelTargets": return send({ type: "chooseBoardTargets", output: { type: "cancel" } });
      case "putBack": return send({ type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: [...ui.putBack] } });
      case "keep": return send({ type: "mulligan", output: { type: "mulliganDecision", keep: true } });
      case "mulligan": return send({ type: "mulligan", output: { type: "mulliganDecision", keep: false } });
      case "bool":
        agreedFor = doEl.dataset.v === "1" && P() ? payAndSacrifice(P()!) : null;
        return send({ type: "chooseBoolean", output: { type: "decision", value: doEl.dataset.v === "1" } });
      case "pickOption": return send({ type: "chooseFromSelection", output: { type: "selectionDecision", chosenIndices: Number(doEl.dataset.v) < 0 ? [] : [Number(doEl.dataset.v)] } });
      case "selection": {
        const chosen = [...document.querySelectorAll<HTMLInputElement>('#modal input[name="sel"]:checked')].map((x) => Number(x.value));
        if (chosen.length < i.minTotal) return toast(`Choose at least ${i.minTotal}.`);
        return send({ type: "chooseFromSelection", output: { type: "selectionDecision", chosenIndices: chosen } });
      }
      case "cards": {
        const chosen = pickPlace(p) ? [...ui.picks] : [...document.querySelectorAll<HTMLElement>("#modal [data-pickid].picked")].map((x) => x.dataset.pickid!);
        if (chosen.length < i.min || chosen.length > i.max) return toast(`Choose ${i.min === i.max ? i.max : `${i.min} to ${i.max}`}.`);
        return send({ type: "chooseCards", output: { type: "chooseCardsDecision", chosenCardIds: chosen } });
      }
      case "number": return send({ type: "chooseNumber", output: { type: "numberDecision", chosenNumber: Number($<HTMLInputElement>("#num").value) } });
      case "color": return send({ type: "chooseColor", output: { type: "colorDecision", chosenColors: { [doEl.dataset.v!]: i.amount } } });
      case "give": {
        const s = splitOf(p), [k, by] = doEl.dataset.v!.split(":").map(Number);
        if (!s || s.give[k] + by < 0 || s.give.reduce((a, b) => a + b, 0) + by > i.totalDamage) return;
        s.give[k] += by;
        return render();
      }
      case "heapMore": case "heapLess": return heapStep(doEl.dataset.id!, d === "heapMore" ? 1 : -1);
      case "assign": {
        const s = splitOf(p)!, { through, short } = checkSplit(i, s.need, s.give);
        if (short >= 0 || (through && !i.defenderId)) return;
        // the suggested split is left to the engine (an empty answer), which can't get it wrong
        const assignments = s.give.every((n, k) => n === s.own[k]) ? [] : [...i.blockerIds.map((id: string, k: number) => ({ assigneeId: id, damage: s.give[k] })), ...(through ? [{ assigneeId: i.defenderId, damage: through }] : [])];
        return send({ type: "chooseCombatDamageAssignment", output: { type: "combatDamageAssignmentDecision", assignments } });
      }
      case "reorder": return send({ type: "reorder", output: { type: "reorderDecision", orderedIds: ui.scry?.order ?? i.items.map((x: any) => x.id) } });
      case "scry": {
        const s: { order: string[]; bottom: Set<string> } = ui.scry ?? { order: i.cards.map((c: { id: string }) => c.id), bottom: new Set<string>() };
        const top = s.order.filter((id) => !s.bottom.has(id));
        const bottom = s.order.filter((id) => s.bottom.has(id));
        ui.scry = null;
        const zones: string[] = i.zones?.length ? i.zones : ["libraryTop", "libraryBottom"];
        if (!zones.includes("libraryBottom")) top.push(...bottom); // can't happen for scry, but never drop a card
        const zoneCardIds = zones.map((z) => (z === "libraryTop" ? top : z === "libraryBottom" ? bottom : []));
        return send({ type: "scry", output: { type: "scryDecision", zoneCardIds } });
      }
    }
    return;
  }
  const scryEl = t.closest<HTMLElement>("#modal [data-scryid]");
  if (scryEl && ui.scry) {
    const id = scryEl.dataset.scryid!;
    if (p?.input.type === "reorder") { ui.scry.order = [id, ...ui.scry.order.filter((x) => x !== id)]; return renderModal(); }
    if (!ui.scry.bottom.delete(id)) ui.scry.bottom.add(id);
    return renderModal();
  }
  const pick = t.closest<HTMLElement>("#modal [data-pickid]");
  if (pick && p?.input.type === "chooseCards" && p.input.max === 1) return send({ type: "chooseCards", output: { type: "chooseCardsDecision", chosenCardIds: [pick.dataset.pickid!] } }); // one card: the click is the choice
  if (pick) { pick.classList.toggle("picked"); pick.querySelector(".card")?.classList.toggle("selected"); return; }
  const stackEl = t.closest<HTMLElement>("[data-stack]");
  if (stackEl && p?.input.type === "chooseBoardTargets") return toggleTarget(stackEl.dataset.stack!);
  const plateEl = t.closest<HTMLElement>("[data-player]");
  if (plateEl && p?.input.type === "chooseBoardTargets") return toggleTarget(plateEl.dataset.player!);
  if (plateEl && duel.coop && p?.input.type === "chooseAttackers" && p.input.attackTargets.some((x) => x.id === plateEl.dataset.player)) { ui.attackFocus = plateEl.dataset.player!; return render(); }
  const cardEl = t.closest<HTMLElement>("[data-card]");
  if (cardEl) clickCard(cardEl.dataset.card!, ev);
});

// Cards lean toward the pointer, like something you could pick up
document.addEventListener("pointermove", (ev) => {
  if (ui.screen !== "duel" || motion() !== "full") return;
  const el = (ev.target as HTMLElement).closest?.<HTMLElement>(".hand .hc, .field .perm");
  const card = el?.querySelector<HTMLElement>(".card");
  if (!el || !card) return;
  const r = el.getBoundingClientRect();
  card.style.setProperty("--ry", `${(((ev.clientX - r.left) / r.width - 0.5) * 22).toFixed(1)}deg`);
  card.style.setProperty("--rx", `${((0.5 - (ev.clientY - r.top) / r.height) * 16).toFixed(1)}deg`);
}, { passive: true });

let hoverEl: HTMLElement | null = null, hoverOff: number | undefined;
document.addEventListener("mouseover", (ev) => {
  const cardEl = (ev.target as HTMLElement).closest<HTMLElement>("[data-card]");
  clearTimeout(hoverOff);
  if (!cardEl) { if (ui.hoverId) hoverOff = window.setTimeout(endHover, 90); return; } // the short wait: no flicker between two cards
  hoverEl = cardEl;
  if (cardEl.dataset.card !== ui.hoverId) {
    ui.hoverId = cardEl.dataset.card!;
    renderPreview();
  }
});
function endHover() { ui.hoverId = null; hoverEl = null; renderPreview(); }
document.documentElement.addEventListener("mouseleave", endHover);

// Scry: drag a card left or right to reorder (the drop lands before or after the card under the pointer)
document.addEventListener("dragstart", (ev) => {
  const el = (ev.target as HTMLElement).closest?.<HTMLElement>("#modal [data-scryid]");
  if (!el || !ui.scry) return;
  ui.scryDrag = el.dataset.scryid!;
  ev.dataTransfer?.setData("text/plain", ui.scryDrag);
  if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
  requestAnimationFrame(() => el.classList.add("dragging"));
});
document.addEventListener("dragover", (ev) => {
  const el = (ev.target as HTMLElement).closest?.<HTMLElement>("#modal [data-scryid]");
  if (!el || !ui.scry || !ui.scryDrag) return;
  ev.preventDefault();
  const over = el.dataset.scryid!;
  if (over === ui.scryDrag) return;
  const r = el.getBoundingClientRect();
  const after = ev.clientX > r.left + r.width / 2;
  const order = ui.scry.order.filter((id) => id !== ui.scryDrag);
  order.splice(order.indexOf(over) + (after ? 1 : 0), 0, ui.scryDrag);
  if (order.join() === ui.scry.order.join()) return;
  ui.scry.order = order;
  // move the nodes themselves (a redraw would remove the card being dragged and end the drag)
  const src = document.querySelector<HTMLElement>(`#modal [data-scryid="${CSS.escape(ui.scryDrag)}"]`);
  if (src) el.parentElement!.insertBefore(src, after ? el.nextSibling : el);
});
document.addEventListener("drop", (ev) => { if (ui.scryDrag) ev.preventDefault(); });
document.addEventListener("dragend", () => {
  if (!ui.scryDrag) return;
  ui.scryDrag = null;
  document.querySelectorAll("#modal .scry-card.dragging").forEach((e) => e.classList.remove("dragging"));
});

document.addEventListener("keydown", (ev) => {
  const pause = $("#pause"), dialog = $("#dialog"), typing = (ev.target as HTMLElement).closest("input:not([type=range]):not([type=checkbox]), select");
  if (ev.key === "Escape") { ev.preventDefault(); return asking() ? dialog.click() : escape(); }
  const top = asking() ? dialog : !pause.hidden ? pause : null;
  if (ev.key === "Tab" && top) return trapTab(ev, top);
  if (ev.key.startsWith("Arrow") && !typing && !(ev.target as HTMLElement).closest("input[type=range]") && (top || ui.screen !== "duel")) {
    if (moveFocus(ev.key, top ?? $(ui.screen === "run" ? "#runscreen" : ui.screen === "deck" ? "#deckscreen" : "#select"))) ev.preventDefault();
    return;
  }
  if (top) return;
  // Space = the highlighted button in the prompt bar (Go to combat / End turn / Continue / Let it resolve…)
  if (ev.key === " " && !(ev.target as HTMLElement).closest("input, select, button")) {
    const b = barArming() ? null : document.querySelector<HTMLButtonElement>(".promptbar .btn.primary:not([disabled])");
    if (b) { ev.preventDefault(); b.click(); }
  }
});

// AI speed (multiplies the pauses after AI actions), remembered between visits
const speedSel = $<HTMLSelectElement>("#speed");
speedSel.value = localStorage.getItem("rw.speed") ?? "1";
if (!speedSel.value) speedSel.value = "1";
duel.speed = Number(speedSel.value);
speedSel.addEventListener("change", () => { duel.speed = Number(speedSel.value); localStorage.setItem("rw.speed", speedSel.value); });

// Auto-pay (on unless the player turned it off), remembered between visits
const autoPay = $<HTMLInputElement>("#autoPay");
autoPay.checked = localStorage.getItem("rw.autoPay") !== "0";
autoPay.addEventListener("change", () => localStorage.setItem("rw.autoPay", autoPay.checked ? "1" : "0"));

// The large picture outside a duel (zoom.ts): on hover or while Ctrl is held
const zoomSel = $<HTMLSelectElement>("#zoom");
zoomSel.value = zoomMode();
zoomSel.addEventListener("change", () => setZoomMode(zoomSel.value as ZoomMode));
startZoom();

// Motion, volume, mute, ambience (motion.ts, sound.ts), remembered between visits
const motionSel = $<HTMLSelectElement>("#motion");
motionSel.value = motion();
motionSel.addEventListener("change", () => setMotion(motionSel.value as Motion));
const volume = $<HTMLInputElement>("#volume"), muteBtn = $<HTMLButtonElement>("#muteBtn"), ambientOn = $<HTMLInputElement>("#ambientOn"), effectsVol = $<HTMLInputElement>("#effectsVol"), ambientVol = $<HTMLInputElement>("#ambientVol");
const showSound = () => { const s = soundState(); volume.value = String(Math.round(s.volume * 100)); muteBtn.textContent = s.muted ? "Turn on" : "Mute"; ambientOn.checked = s.ambient; effectsVol.value = String(Math.round(s.effects * 100)); ambientVol.value = String(Math.round(s.ambience * 100)); ambientVol.disabled = !s.ambient; };
showSound();
volume.addEventListener("input", () => { setVolume(Number(volume.value) / 100); if (soundState().muted) setMuted(false); showSound(); sfx("click"); });
muteBtn.addEventListener("click", () => { setMuted(!soundState().muted); showSound(); });
ambientOn.addEventListener("change", () => { setAmbientOn(ambientOn.checked); showSound(); });
effectsVol.addEventListener("input", () => { setPart("effects", Number(effectsVol.value) / 100); sfx("click"); });
ambientVol.addEventListener("input", () => setPart("ambience", Number(ambientVol.value) / 100));

// The menu (Esc): over every screen; the title opens its options and credits directly
const pauseBox = $("#pause");
let pauseFrom: HTMLElement | null = null;
$("#pauseBtn").innerHTML = icon("gear");
function openPause(page: "menu" | "options" | "credits") {
  if (pauseBox.hidden) pauseFrom = document.activeElement as HTMLElement | null;
  hideMenu();
  pauseBox.hidden = false;
  pauseBox.dataset.page = page;
  pauseBox.querySelector<HTMLElement>(`.pm-${page} .btn:not(:disabled)`)?.focus({ focusVisible: false } as FocusOptions);
}
function closePause() { pauseBox.hidden = true; if (pauseFrom?.isConnected) pauseFrom.focus({ focusVisible: false } as FocusOptions); }
/** One step back: out of a window, out of a screen, or into the menu. */
function escape() {
  if (!pauseBox.hidden) return pauseBox.dataset.page !== "menu" && !(ui.screen === "select" && ui.title) ? openPause("menu") : closePause();
  if (menuEl) return hideMenu();
  if (ui.screen === "select") { const back = document.querySelector<HTMLElement>('#select .back'); if (back) back.click(); else openPause("options"); return; }
  if (ui.screen === "run" && runScreen.closeMap()) return;
  openPause("menu");
}
document.addEventListener("click", (ev) => {
  const t = ev.target as HTMLElement, what = t.closest<HTMLElement>("[data-pause]")?.dataset.pause;
  if (t === pauseBox) return closePause();
  if (!what) return;
  sfx("click");
  if (what === "options" || what === "credits") openPause(what);
  else if (what === "back") escape();
  else if (what === "fullscreen") void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast("This browser doesn't allow it here."));
  else closePause();
});
$("#pauseBtn").addEventListener("click", () => { sfx("click"); openPause("menu"); });
$("#newGameBtn").addEventListener("click", () => { closePause(); void newDuel(); });
$("#menuBtn").addEventListener("click", () => { sfx("click"); closePause(); void toMenu(); });
$("#concedeBtn").addEventListener("click", () => { closePause(); duel.concede(); });
$("#abandonBtn").addEventListener("click", () => { closePause(); runScreen.abandon(); });

// Playtest buttons (playtest.ts): shown by the option, on by default only on this computer
$("#winBtn").addEventListener("click", () => { hideMenu(); if (duel.coop) winTogether(); else duel.winNow(); });
$("#healBtn").addEventListener("click", () => {
  hideMenu();
  if (ui.screen === "duel") { const say = duel.healToFull(); if (say) toast(say); return; }
  const r = run();
  if (ui.screen !== "run" || !r || r.result) return;
  if (healRun(r)) { sfx("gain"); runScreen.render(); } else toast("You're already at full life.");
});
const playtestOn = $<HTMLInputElement>("#playtestOn");
playtestOn.checked = playtest();
playtestOn.addEventListener("change", () => { setPlaytest(playtestOn.checked); });

// ---- boot -------------------------------------------------------------------------------------------------------
// Look up and preload every card picture of both decks (and the portraits) up front, so art shows at once.
function preloadImages() {
  const cards = [
    ...OPPONENT_DECK.cards.map((c) => ({ name: c.name, set: c.setCode })),
    ...planeImages(run() && !run()!.result ? planeOf(run()!) : planeById(ui.startPlane)!),
    ...PLANES.map((p) => p.art),
    ...CHARACTERS.flatMap((ch) => [{ name: ch.portrait.name, set: ch.portrait.set },
      ...startingCards(ch).map(([name]) => ({ name, set: setOf(name) }))]),
  ];
  preloadCards(cards).then(() => { if (ui.screen === "select") renderSelect(); if (ui.screen === "run") runScreen.render(); }).catch(() => {});
}

// The engine loads in the background while the player looks at the character select screen.
let booting: Promise<void> | null = null;
function bootEngine() {
  booting ??= duel.boot().then(
    () => { wearSleeveNow(); render(); if (ui.screen === "select") renderSelect(); },
    (e) => { ui.bootError = (e as Error).message; console.error(e); render(); },
  );
  return booting;
}

/** The sleeve on your own library (a picture from a feat), or the ordinary back. */
function wearSleeveNow() {
  const f = sleeve(), a = f && sleeveArt(f), art = a && artCrop(a.name, a.set);
  document.body.classList.toggle("sleeved", !!art);
  if (art) document.body.style.setProperty("--sleeve", `url("${art}")`);
}
/** Tests and bookmarks skip the title with ?straight (remembered for this tab). */
const straight = (() => { if (new URLSearchParams(location.search).has("straight")) sessionStorage.setItem("rw.straight", "1"); return sessionStorage.getItem("rw.straight") === "1"; })();
function showTitle() { showSelect(!straight); }
function showSelect(title = false) {
  ui.title = title;
  ui.choosingPlane = false;
  ui.chronicle = null;
  playAmbient(null);
  ui.screen = "select";
  document.body.dataset.screen = "select";
  renderSelect();
}

// The collection & deck screen (deckbuilder.ts): only from the run screen, never during a duel.
const deckScreen = new DeckScreen($("#deckscreen"), { toast: (m) => toast(m) });
function showDeck(ch: Character) {
  const r = run();
  if (!r || r.result) return showTitle();
  const pool = collectionOf(r);
  cut();
  lastScene = "";
  const fresh = new Set([...pool.keys()].filter((n) => !ui.seenCollection.has(n)));
  ui.seenCollection = new Set(pool.keys());
  ui.screen = "deck";
  document.body.dataset.screen = "deck";
  document.body.classList.remove("in-run");
  $("#modal").hidden = true;
  deckScreen.open({
    title: `${ch.name} · collection & deck`,
    deckName: `${ch.name}'s deck`,
    color: ch.color,
    pool,
    deck: deckOf(r),
    starter: suggestedDeck(r, ch),
    minDeck: minDeckOf(r),
    fill: (deck) => filledDeck(r, ch, deck),
    doneLabel: "Done",
    fresh,
    save: (deck) => setDeck(r, deck),
    onDone: () => { ackDeck(r); showRun(); },
  });
}

/** "Begin run": an unfinished run is only given up after asking; then the first plane is chosen. */
function askFirstPlane(ch: Character) {
  if (!ch.playable) return;
  mayBegin(ch, () => { ui.choosingPlane = true; renderSelect(); });
}
/** An unfinished run ends when another begins: asks first. */
function mayBegin(ch: Character, go: () => void) {
  const old = run();
  sfx("click");
  if (!old || old.result) return go();
  void ask({ title: "Start a new run?", text: `${ch.name} sets out, and your unfinished run with ${CHARACTERS.find((c) => c.id === old.charId)?.name ?? "another character"} ends.`, yes: "Start it", no: "Keep the old one", danger: true }).then((yes) => { if (yes) go(); });
}
/** A new run with this character on the chosen plane. */
function beginRun(ch: Character, day?: ReturnType<typeof daily>) {
  ui.choosingPlane = false;
  ui.chronicle = null;
  const old = run();
  if (old && !old.result && old.stats.fights) record(old, true);
  const r = day ? newRun(ch, day.seed, day.plane.id, 0, day.day) : newRun(ch, undefined, ui.startPlane, Math.min(ui.level, openLevel(ch.id)));
  void preloadCards(planeImages(planeOf(r))).catch(() => {});
  if (!day) localStorage.removeItem("rw.startOffer");
  ui.character = ch;
  ui.seenCollection = new Set(collectionOf(r).keys());
  // the packs' pictures load while the first one is still sealed
  void preloadCards([...r.queue.flatMap((p) => (p.kind === "startPack" ? [p.wrap.art] : [])), ...[...collectionOf(r).keys()].map((name) => ({ name, set: setOf(name) }))]).catch(() => {});
  showRun();
}

wearSleeveNow();
render();
preloadImages();
bootEngine();
// an invitation comes first; an unfinished run picks up where it was left
const invite = new URLSearchParams(location.search).get("with");
if (invite && /^[A-Z0-9]{6}$/.test(invite)) { showSelect(); openCoop("guest", invite); } // the address keeps the code: reloading leads back to the table
else if (sessionStorage.getItem(TABLE)) { showSelect(); openCoop("host", sessionStorage.getItem(TABLE)!); }
else if (straight && run() && !run()!.result) showRun();
else showTitle();
