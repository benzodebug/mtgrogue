// Sound: real recordings (cards, cloth, stone, steel, wind; all CC0) mixed by scripts/build-sounds.py into
// public/sounds. Most sounds have several takes; each play picks another one and varies it slightly, so nothing
// repeats like a machine. Volume and mute are kept in localStorage.
// Nothing here affects the game: the UI calls sfx() after the engine has decided what happened.
import TAKES from "./data/sounds.json";

export type Sfx =
  | "draw" | "land" | "cast" | "summon" | "attack" | "block" | "damage" | "destroy" | "counter" | "gain" | "lose"
  | "pack" | "reveal" | "rare" | "mythic" | "relic" | "bossRelic" | "victory" | "defeat" | "click";

const KEY = "rw.sound";
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } })();
const state = { volume: typeof saved?.volume === "number" ? saved.volume : 0.5, muted: !!saved?.muted, ambient: saved?.ambient !== false,
  effects: typeof saved?.effects === "number" ? saved.effects : 1, ambience: typeof saved?.ambience === "number" ? saved.ambience : 1 };
const persist = () => localStorage.setItem(KEY, JSON.stringify(state));

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Effects and ambience each have a volume of their own under the overall one. */
const parts: Partial<Record<"effects" | "ambience", GainNode>> = {};
function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = level();
    // several sounds at once are held together instead of clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.2;
    master.connect(limiter).connect(ctx.destination);
    for (const p of ["effects", "ambience"] as const) { const g = (parts[p] = ctx.createGain()); g.gain.value = state[p] ** 2; g.connect(master); }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
/** The ear hears loudness in steps of a ratio: squared, the slider's lower half isn't all "loud". (Half way is as loud as it always was.) */
const level = () => (state.muted ? 0 : state.volume ** 2 * 2.8);
function applyVolume() { if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); }

export const soundState = () => ({ ...state });
export function setVolume(v: number) { state.volume = Math.max(0, Math.min(1, v)); applyVolume(); persist(); }
export function setPart(p: "effects" | "ambience", v: number) { state[p] = Math.max(0, Math.min(1, v)); if (ctx) parts[p]?.gain.setTargetAtTime(state[p] ** 2, ctx.currentTime, 0.02); persist(); }
export function setMuted(m: boolean) { state.muted = m; applyVolume(); persist(); updateAmbient(); }
export function setAmbientOn(on: boolean) { state.ambient = on; persist(); updateAmbient(); }

// ---- the recordings ---------------------------------------------------------------------------------------------
const buffers = new Map<string, Promise<AudioBuffer | null>>();
function buffer(file: string): Promise<AudioBuffer | null> {
  let b = buffers.get(file);
  if (!b) {
    b = (async () => {
      const a = audio(); if (!a) return null;
      const r = await fetch(`${import.meta.env.BASE_URL}sounds/${file}.mp3`);
      if (!r.ok) throw new Error(`${r.status}`);
      return a.decodeAudioData(await r.arrayBuffer());
    })().catch((e) => { console.warn(`sound ${file}:`, e); return null; }); // a missing sound is silence, never an error
    buffers.set(file, b);
  }
  return b;
}
const takes = TAKES as Record<string, number>;

// Browsers only allow sound after the first click or key, so that is when every effect is loaded.
if (typeof window !== "undefined") {
  const preload = () => {
    removeEventListener("pointerdown", preload, true); removeEventListener("keydown", preload, true);
    for (const [name, n] of Object.entries(takes)) for (let i = 0; i < n; i++) void buffer(`${name}-${i}`);
  };
  addEventListener("pointerdown", preload, true); addEventListener("keydown", preload, true);
}

const lastTake = new Map<string, number>();
let lastClick = -1000;
/** Play an effect. `variant` picks a special version when there is one (a spell's colour: "cast" + "R"). */
export function sfx(name: Sfx, variant?: string) {
  if (state.muted || state.volume <= 0) return;
  if (name === "click") { if (performance.now() - lastClick < 80) return; lastClick = performance.now(); } // one click, one sound
  const key = variant && takes[`${name}.${variant}`] ? `${name}.${variant}` : name;
  const n = takes[key];
  let i = Math.floor(Math.random() * n);
  if (n > 1 && i === lastTake.get(key)) i = (i + 1) % n; // never the same take twice in a row
  lastTake.set(key, i);
  const asked = performance.now();
  void buffer(`${key}-${i}`).then((b) => {
    const a = audio();
    if (!b || !a || !master || performance.now() - asked > 400) return; // loaded too late: the moment has passed
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = b;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    g.gain.value = 0.85 + Math.random() * 0.15;
    src.connect(g).connect(parts.effects!);
    src.start();
  });
}

// ---- ambience: one seamless loop per plane ----------------------------------------------------------------------
let ambientWant: string | null = null;
let ambientNow: { name: string; stop: () => void } | null = null;

/** The ambience for this screen; it keeps playing unbroken when the next screen asks for the same one. */
export function playAmbient(name: string | null) { ambientWant = name; updateAmbient(); }

function updateAmbient() {
  const want = state.ambient && !state.muted ? ambientWant : null;
  if (ambientNow?.name === want) return;
  ambientNow?.stop();
  ambientNow = null;
  const a = want ? audio() : null;
  if (!want || !a || !master) return;
  const out = a.createGain();
  out.gain.value = 0;
  out.connect(parts.ambience!);
  let src: AudioBufferSourceNode | null = null, stopped = false;
  ambientNow = {
    name: want,
    stop: () => {
      stopped = true;
      out.gain.cancelScheduledValues(a.currentTime);
      out.gain.setTargetAtTime(0, a.currentTime, 0.5);
      setTimeout(() => { src?.stop(); out.disconnect(); }, 3000);
    },
  };
  void buffer(`ambient-${want}`).then((b) => {
    if (!b || stopped) return;
    src = a.createBufferSource();
    src.buffer = b; src.loop = true;
    src.connect(out);
    src.start();
    out.gain.setTargetAtTime(0.5, a.currentTime, 1.5); // fades in under everything else
  });
}
