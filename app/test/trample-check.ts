// Combat damage of a creature with trample, in the engine: which answers it takes, and what it says when it doesn't.
// Every creature of ours has trample and +3/+3 and has to be blocked by all; theirs are Bears, or creatures nothing can kill.
//   auto   an empty answer (what the page sends when the suggested split is kept): must always work and kill the blockers first
//   split  the page's own split for blockers with ordinary toughness (src/assign.ts)
//   bad    everything to the player: the engine gives the game up, and must be noticed (a "gameOver" prompt in a game that isn't over)
// Run: node test/trample-check.ts <auto|split|bad> [bears|myr]     RW_ENGINE=public/engine: the co-op build
import path from "node:path";
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { setOf } from "../src/cards.ts";
import { relicSetup, type Relic } from "../src/relics.ts";
import { assignmentFor } from "../src/assign.ts";

const style = process.argv[2] ?? "auto", foe = process.argv[3] ?? "bears", dir = process.env.RW_ENGINE;
const list = (cards: [string, number][]) => ({ name: "t", cards: cards.map(([name, count]) => ({ name, count, setCode: setOf(name) })) });
const horn: Relic = { id: "t_horn", name: "Trample Test Horn", rarity: "S", text: "test", glyph: "x", script: [
  "S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddPower$ 3 | AddToughness$ 3 | AddKeyword$ Trample | AddHiddenKeyword$ All creatures able to block CARDNAME do so. | EffectZone$ Command | Description$ test"] };
const steel: Relic = { id: "t_steel", name: "Steel Test Plate", rarity: "S", text: "test", glyph: "x", script: ["S:Mode$ Continuous | Affected$ Creature.YouCtrl | AddKeyword$ Indestructible | EffectZone$ Command | Description$ test"] };
const { frames, myCommanders, aiCommanders } = relicSetup({ baseLife: 90, relics: [horn], openingLand: true }, { baseLife: 90, relics: foe === "myr" ? [steel] : [], openingLand: true });
const deck = list([["Grizzly Bears", 18], ["Forest", 22]]);
let v: any = null, asked = 0, before = 0, notes: string[] = [], odd = "", problem = "";
const tried = new Set<string>(), t0 = Date.now();
const end = () => { console.log(`${style} ${foe}: ${asked} splits; ${notes.join("; ")}${odd ? `; ${odd}` : ""}`); const ok = !problem && asked > 0 && (style === "bad" ? /gameOver/.test(odd) : !odd); console.log(ok ? "trample OK" : "PROBLEM " + problem); engine.dispose(); process.exit(ok ? 0 : 2); };
const cards = () => v.zones.flatMap((z: any) => z.cards), card = (id: string) => cards().find((c: any) => c.id === id), them = () => v.players.find((p: any) => !p.isHuman);
let judged: any = null;
const engine: any = await createForgeEngine({
  ...(dir ? { workerUrl: path.resolve("node_modules/@manabrew/forge-wasm/forge-engine.worker.js"), launcherUrl: path.resolve(dir, "forgeharness.js"), wasmUrl: path.resolve(dir, "forgeharness.js.wasm") } : {}),
  onState(s: any) {
    v = s.gameView;
    if (judged && (v.step === "main2" || v.step === "endOfTurn")) {
      const dead = judged.blockers.filter((id: string) => !cards().some((c: any) => c.id === id && v.zones.find((z: any) => z.zone === "battlefield" && z.cards.includes(c)))).length, lost = before - them().life;
      notes.push(`${judged.total} damage on ${judged.blockers.length} blockers: ${dead} died, ${lost} went through (expected ${judged.through})`);
      if (lost !== judged.through) problem = "wrong damage went through";
      judged = null;
      if (asked >= 3) setTimeout(end);
    }
    if (v.turn > 24) setTimeout(end);
  },
  onPrompt(p: any) {
    const i = p.input, say = (output: any) => engine.respond(p.promptId, { type: i.type, output });
    if (i.type === "gameOver") { odd = `gameOver prompt while gameOver=${v.gameOver}`; return void setTimeout(end, 300); }
    if (i.type === "mulligan") return say({ type: "mulliganDecision", keep: true });
    if (i.type === "chooseAction") {
      const a = v.players.find((x: any) => x.id === v.activePlayerId)?.isHuman && !v.stack.length ? i.actions.find((x: any) => x.type === "cast" && !tried.has(v.turn + x.cardId)) : null;
      if (a) tried.add(v.turn + a.cardId);
      return say(a ? { type: "act", actionId: a.id } : { type: "pass", exhaustStack: false });
    }
    if (i.type === "payManaCost") { const k = "p" + v.turn + i.cardId; const again = tried.has(k + "2"); tried.add(tried.has(k) ? k + "2" : k); return say(again ? { type: "cancel" } : { type: "pay", auto: !i.canConfirmFromPool }); }
    if (i.type === "chooseAttackers") { const a = i.attackers[0]; return say({ type: "declareAttackers", assignments: a ? [{ attackerId: a.attackerId, targetId: i.attackTargets[0].id }] : [] }); }
    if (i.type === "chooseBlockers") return say({ type: "declareBlockers", assignments: [] });
    if (i.type === "chooseCombatDamageAssignment") {
      asked++;
      before = them().life;
      const plan = assignmentFor(i, card), sum = plan.give.reduce((a: number, b: number) => a + b, 0), through = foe === "myr" ? 0 : i.totalDamage - sum;
      judged = { blockers: i.blockerIds, total: i.totalDamage, through };
      if (foe === "myr" && plan.through) problem = "the page would send damage past creatures nothing can kill";
      const assignments = style === "auto" ? [] : style === "bad" ? [{ assigneeId: i.defenderId, damage: i.totalDamage }] : [...i.blockerIds.map((id: string, n: number) => ({ assigneeId: id, damage: plan.give[n] })), ...(plan.through ? [{ assigneeId: i.defenderId, damage: plan.through }] : [])];
      return say({ type: "combatDamageAssignmentDecision", assignments });
    }
    if (i.type === "chooseCards") return say({ type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) });
    if (i.type === "revealCards") return say({ type: "revealCardsAcknowledged" });
    if (i.type === "diceRolled") return say({ type: "diceRolledAcknowledged" });
    if (i.type === "chooseDamageAssignmentOrder") return say({ type: "damageAssignmentOrderDecision", orderedBlockerIds: i.blockerIds });
    odd = "unanswered " + i.type; end();
  },
  onError(e: any) { odd += " ERROR " + (e?.message ?? JSON.stringify(e)); },
  onEvent(e: string, x: any) { if (e === "game:forced_end") { odd += " forced_end " + JSON.stringify(x).slice(0, 120); setTimeout(end, 500); } },
} as any);
setTimeout(() => { odd ||= `out of time at turn ${v?.turn} after ${Math.round((Date.now() - t0) / 1000)} s`; end(); }, 80000);
const decks = [{ ...toForgeDeck(deck), format: "commander", commanders: myCommanders }, { ...toForgeDeck(deck), format: "commander", commanders: aiCommanders }];
await engine.startGame({ deck: decks[0], opponentDecks: [decks[1]], startingLife: 90, forgeAssets: (await engine.buildAssets(decks as any)) + frames } as any);
