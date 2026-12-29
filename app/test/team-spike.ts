// What the engine can do for Two-Headed Giant (a finding, not a game feature): a table of four, two human seats and two AI
// seats, with every plausible team field in the request. Prints whether the engine reports teams, whom a human may attack,
// who loses life to whom, and how the game ends.
// Run: node test/team-spike.ts [seconds]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck, WHITE_TEST_DECK } from "../src/decks.ts";

const seconds = Number(process.argv[2] ?? 150);
const pkg = path.resolve("node_modules/@manabrew/forge-wasm");
const src = fs.readFileSync(path.join(pkg, "forge-engine.worker.js"), "utf8");
const cut = src.indexOf("async function startMultiplayerGame");
const patched = src.slice(0, cut) + src.slice(cut).replace("ai: false,", "ai: index % 2 === 1, team: index % 2, teamNumber: index % 2, teamId: index % 2,");
if (patched === src) throw new Error("the worker changed: nothing to patch");
const worker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rw-team-")), "worker.js");
fs.writeFileSync(worker, patched);

const isCreature = (c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t));
const views = new Map<string, any>(), tried = new Set<string>(), targetsSeen = new Set<string>(), unanswered = new Set<string>();
let prompts: Record<string, number> = {}, lastLife = "", ended = false;
const names = (v: any, id: string) => v.players.find((p: any) => p.id === id)?.name ?? id;
const decide = (p: any, v: any): any => {
  const i = p.input, cards = v.zones.flatMap((z: any) => z.cards), card = (id: string) => cards.find((c: any) => c.id === id), me = p.decidingPlayerId;
  switch (i.type) {
    case "mulligan": return { type: "mulliganDecision", keep: true };
    case "chooseAction": {
      const a = v.activePlayerId === me && /main/.test(v.step) && !v.stack.length ? i.actions.filter((x: any) => x.type === "cast" && !tried.has(v.turn + x.cardId)).sort((x: any, y: any) => Number(/land/i.test((card(y.cardId)?.types ?? []).join())) - Number(/land/i.test((card(x.cardId)?.types ?? []).join())))[0] : null;
      if (a) tried.add(v.turn + a.cardId);
      return a ? { type: "act", actionId: a.id } : { type: "pass", exhaustStack: false };
    }
    case "payManaCost": { const k = "pay" + v.turn + i.cardId + i.manaCost; if (tried.has(k + "x")) return { type: "cancel" }; tried.add(tried.has(k) ? k + "x" : k); return { type: "pay", auto: !i.canConfirmFromPool }; }
    case "chooseAttackers": {
      targetsSeen.add(`${names(v, me)} may attack: ${i.attackTargets.map((t: any) => names(v, t.id)).join(", ")}`);
      const t = i.attackTargets.find((x: any) => /AI/.test(names(v, x.id)));
      return { type: "declareAttackers", assignments: t ? i.attackers.filter((a: any) => a.validTargetIds.includes(t.id)).map((a: any) => ({ attackerId: a.attackerId, targetId: t.id })) : [] };
    }
    case "chooseBlockers": return { type: "declareBlockers", assignments: [] };
    case "chooseBoardTargets": return { type: "boardTargets", chosen: i.candidates.slice(0, Math.max(1, i.minTargets)) };
    case "chooseBoolean": return { type: "decision", value: true };
    case "chooseCards": return { type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) };
    case "chooseFromSelection": return { type: "selectionDecision", chosenIndices: Array.from({ length: Math.max(1, i.minTotal) }, (_, n) => n) };
    case "revealCards": return { type: "revealCardsAcknowledged" };
    case "diceRolled": return { type: "diceRolledAcknowledged" };
    case "reorder": return { type: "reorderDecision", orderedIds: i.items.map((x: any) => x.id) };
    default: unanswered.add(i.type); return null;
  }
};
const finish = (why: string) => {
  if (ended) return;
  ended = true;
  const v = [...views.values()].pop();
  console.log("\nended:", why);
  console.log("players:", v?.players.map((p: any) => `${p.name} (human ${p.isHuman}, team ${p.teamNumber ?? "not reported"}, life ${p.life}, ${p.status})`).join(" | "));
  console.log("winner:", v?.winnerId ? names(v, v.winnerId) : "none", "· turn", v?.turn, "· seats that were asked:", JSON.stringify(prompts));
  console.log([...targetsSeen].join("\n"));
  if (unanswered.size) console.log("unanswered:", [...unanswered].join(", "));
  engine.dispose();
  process.exit(0);
};
const engine = await createForgeEngine({
  workerUrl: worker,
  onState(s: any, slot?: string) {
    const v = s.gameView; views.set(slot ?? "local", v);
    const life = v.players.map((p: any) => `${p.name} ${p.life}`).join(", ");
    if (life !== lastLife) { lastLife = life; console.log(`turn ${v.turn} (${names(v, v.activePlayerId)}): ${life}`); }
    if (v.gameOver) setTimeout(() => finish("the engine says game over"), 200);
  },
  onPrompt(p: any, slot?: string) {
    const k = slot ?? "local"; prompts[k] = (prompts[k] ?? 0) + 1;
    if (p.input.type === "gameOver") return finish("game over prompt");
    const output = decide(p, views.get(k));
    if (output) engine.respond(p.promptId, { type: p.input.type, output } as any, slot); else finish("no answer for " + p.input.type);
  },
  onError(e: any) { console.log("ENGINE ERROR", e?.message ?? JSON.stringify(e)); },
  onEvent(e: string, x: any) { if (e === "game:forced_end") finish("forced end: " + JSON.stringify(x)); if (e === "forge:log" && /exception|unknown|unrecognized/i.test(String(x?.text))) console.log("log:", String(x.text).slice(0, 200)); },
} as any);
const deck = toForgeDeck(WHITE_TEST_DECK);
setTimeout(() => finish("time is up"), seconds * 1000);
await engine.startMultiplayerGame({ decks: [deck, deck, deck, deck], playerNames: ["You", "AI One", "Friend", "AI Two"], enginePlayerIndex: 0, startingLife: 20 } as any);
