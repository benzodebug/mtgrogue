// What the engine asks, word for word, while spells with targets, sacrifices and discards are cast: the action box is built on it.
// Run: node test/ask-probe.ts "Bone Splinters:8,Grizzly Bears:10,Swamp:8,Forest:6" [turns=12]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { cardInfo, setOf } from "../src/cards.ts";
const list = (s: string) => ({ name: "test", cards: s.split(",").map((x) => { const [name, n] = x.trim().split(":"); if (!cardInfo(name)) throw new Error("unknown card " + name); return { name, count: Number(n), setCode: setOf(name) }; }) });
const deck = list(process.argv[2]), turns = Number(process.argv[3] ?? 12);
let v: any = null;
const tries = new Map<string, number>(), stop = () => { engine.dispose(); process.exit(0); };
const card = (id: string) => v.zones.flatMap((z: any) => z.cards).find((c: any) => c.id === id);
const engine = await createForgeEngine({
  onState(s: any) { v = s.gameView; if (v.turn > turns || v.gameOver) stop(); },
  onPrompt(p: any) {
    const i = p.input;
    const say = (o: any) => engine.respond(p.promptId, { type: i.type, output: o } as any);
    if (["chooseBoardTargets", "chooseCards", "chooseFromSelection", "chooseBoolean"].includes(i.type)) console.log(JSON.stringify({ turn: v.turn, src: p.sourceCard?.identity?.name, ability: p.sourceAbilityText, ...i, candidates: i.candidates?.length, cards: i.cards?.length, stack: v.stack.map((x: any) => [x.identity?.name, x.isCasting, x.text, x.targets]) }));
    const n = (k: string) => { const c = tries.get(k) ?? 0; tries.set(k, c + 1); return c; };
    switch (i.type) {
      case "mulligan": return say({ type: "mulliganDecision", keep: true });
      case "chooseAction": {
        const land = i.actions.find((a: any) => a.type === "cast" && /land/i.test((card(a.cardId)?.types ?? []).join()));
        const a = land ?? i.actions.find((x: any) => (x.type === "cast" || (x.type === "activateAbility" && !x.isManaAbility)) && n(v.turn + x.cardId) < 1);
        return say(a ? { type: "act", actionId: a.id } : { type: "pass", exhaustStack: false });
      }
      case "payManaCost": return say(n("pay" + v.turn + i.cardId + i.manaCost) > 3 ? { type: "cancel" } : { type: "pay", auto: !i.canConfirmFromPool });
      case "chooseAttackers": return say({ type: "declareAttackers", assignments: [] });
      case "chooseBlockers": return say({ type: "declareBlockers", assignments: [] });
      case "chooseBoardTargets": return say({ type: "boardTargets", chosen: i.candidates.slice(0, Math.max(1, i.minTargets)) });
      case "chooseCards": return say({ type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) });
      case "chooseFromSelection": return say({ type: "selectionDecision", chosenIndices: [0] });
      case "chooseBoolean": return say({ type: "decision", value: true });
      case "revealCards": return say({ type: "revealCardsAcknowledged" });
      case "diceRolled": return say({ type: "diceRolledAcknowledged" });
      case "scry": return say({ type: "scryDecision", zoneCardIds: i.zones.map((z: string) => (z === "libraryTop" ? i.cards.map((c: any) => c.id) : [])) });
      case "chooseNumber": return say({ type: "numberDecision", chosenNumber: i.min });
      case "chooseColor": return say({ type: "colorDecision", chosenColors: { [i.validColors[0]]: i.amount } });
      case "chooseDamageAssignmentOrder": return say({ type: "damageAssignmentOrderDecision", orderedBlockerIds: i.blockerIds });
      case "reorder": return say({ type: "reorderDecision", orderedIds: i.items.map((x: any) => x.id) });
      default: console.log("UNANSWERED", i.type); stop();
    }
  },
  onError(e: any) { console.log("ERROR", e?.message ?? e); },
} as any);
setTimeout(stop, 100000);
await engine.startGame({ deck: toForgeDeck(deck), opponentDecks: [toForgeDeck(list("Grizzly Bears:16,Forest:14"))], startingLife: 60 } as any);
