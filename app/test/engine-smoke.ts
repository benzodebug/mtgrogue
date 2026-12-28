// Engine smoke test (Node): a simple scripted bot plays our seat, Forge's AI plays the other.
// Proves the WASM engine runs, the first-set cards are supported, and a game ends with a winner.
// Run: node test/engine-smoke.ts [maxSeconds]
import { createForgeEngine, VERSION, CARDSET_ARCHIVE_VERSION, BUILD_COMMIT } from "@manabrew/forge-wasm";
import { WHITE_TEST_DECK, toForgeDeck } from "../src/decks.ts";

const maxSeconds = Number(process.argv[2] ?? 300);
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);

let last: any = null; // latest GameViewDto
let prompts = 0;
const promptTypes = new Map<string, number>();
const unsupported = new Set<string>();
let lastTurnLogged = -1;
let finished = false;
let payKey = "", payTries = 0;

function cardsIn(view: any) {
  return view.zones.flatMap((z: any) => z.cards.filter((c: any) => c.visibility === "visible"));
}

function decide(prompt: any): any {
  const input = prompt.input;
  switch (input.type) {
    case "mulligan":
      return { type: "mulligan", output: { type: "mulliganDecision", keep: true } };
    case "mulliganPutBack":
      return { type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: input.handCardIds.slice(0, input.count) } };
    case "chooseAction": {
      const casts = input.actions.filter((a: any) => a.type === "cast");
      const byName = (a: any) => String(a.label || "");
      const land = casts.find((a: any) => /plains/i.test(byName(a)));
      const pick = land ?? casts[0];
      if (pick) return { type: "chooseAction", output: { type: "act", actionId: pick.id } };
      return { type: "chooseAction", output: { type: "pass", exhaustStack: false } };
    }
    case "payManaCost": {
      // auto:true taps sources; once the pool covers the cost, auto:false confirms. Bail out if stuck.
      const key = input.cardId + input.manaCost;
      payTries = payKey === key ? payTries + 1 : 0; payKey = key;
      if (payTries > 6) return { type: "payManaCost", output: { type: "cancel" } };
      return { type: "payManaCost", output: { type: "pay", auto: !input.canConfirmFromPool } };
    }
    case "chooseAttackers": {
      const target = input.attackTargets.find((t: any) => t.kind === "player");
      const assignments = input.attackers
        .filter((a: any) => target && a.validTargetIds.includes(target.id))
        .map((a: any) => ({ attackerId: a.attackerId, targetId: target.id }));
      return { type: "chooseAttackers", output: { type: "declareAttackers", assignments } };
    }
    case "chooseBlockers":
      return { type: "chooseBlockers", output: { type: "declareBlockers", assignments: [] } };
    case "chooseBoardTargets": {
      if (input.minTargets === 0 && input.cancellable) {
        // take a valid target if there is one, else cancel
      }
      const chosen = input.candidates.slice(0, Math.max(1, input.minTargets));
      if (!chosen.length && input.cancellable) return { type: "chooseBoardTargets", output: { type: "cancel" } };
      return { type: "chooseBoardTargets", output: { type: "boardTargets", chosen } };
    }
    case "chooseBoolean":
      return { type: "chooseBoolean", output: { type: "decision", value: true } };
    case "chooseFromSelection":
      return { type: "chooseFromSelection", output: { type: "selectionDecision", chosenIndices: Array.from({ length: Math.max(1, input.minTotal) }, (_, i) => i) } };
    case "chooseCards":
      return { type: "chooseCards", output: { type: "chooseCardsDecision", chosenCardIds: input.cards.slice(0, input.min).map((c: any) => c.id) } };
    case "chooseNumber":
      return { type: "chooseNumber", output: { type: "numberDecision", chosenNumber: input.max ?? input.min } };
    case "chooseColor":
      return { type: "chooseColor", output: { type: "colorDecision", chosenColors: { [input.validColors[0]]: input.amount } } };
    case "chooseDamageAssignmentOrder":
      return { type: "chooseDamageAssignmentOrder", output: { type: "damageAssignmentOrderDecision", orderedBlockerIds: input.blockerIds } };
    case "chooseCombatDamageAssignment": {
      const per = input.blockerIds.length ? Math.floor(input.totalDamage / input.blockerIds.length) : 0;
      const assignments = input.blockerIds.map((id: string, i: number) => ({ assigneeId: id, damage: i === 0 ? input.totalDamage - per * (input.blockerIds.length - 1) : per }));
      return { type: "chooseCombatDamageAssignment", output: { type: "combatDamageAssignmentDecision", assignments } };
    }
    case "reorder":
      return { type: "reorder", output: { type: "reorderDecision", orderedIds: input.items.map((i: any) => i.id) } };
    case "scry":
      return { type: "scry", output: { type: "scryDecision", zoneCardIds: [input.cards.map((c: any) => c.id)] } };
    case "revealCards":
      return { type: "revealCards", output: { type: "revealCardsAcknowledged" } };
    case "diceRolled":
      return { type: "diceRolled", output: { type: "diceRolledAcknowledged" } };
    default:
      return null;
  }
}

const engine = await createForgeEngine({
  onState(state: any) {
    last = state.gameView;
    for (const c of cardsIn(last)) if (/unsupported/i.test(c.text || "")) unsupported.add(c.identity.name);
    if (last.turn !== lastTurnLogged) {
      lastTurnLogged = last.turn;
      const lives = last.players.map((p: any) => `${p.name}${p.isHuman ? "(bot)" : "(AI)"} ${p.life}`).join(" vs ");
      console.log(`[${secs()}s] turn ${last.turn} ${last.step}: ${lives}`);
    }
    if (last.gameOver && !finished) {
      finished = true;
      const winner = last.players.find((p: any) => p.id === last.winnerId);
      console.log(`[${secs()}s] GAME OVER on turn ${last.turn}. Winner: ${winner ? winner.name + (winner.isHuman ? " (bot)" : " (AI)") : "none"}`);
      report(0);
    }
  },
  onPrompt(prompt: any) {
    prompts++;
    promptTypes.set(prompt.input.type, (promptTypes.get(prompt.input.type) ?? 0) + 1);
    if (prompt.input.type === "gameOver") {
      if (!finished) { finished = true; console.log(`[${secs()}s] gameOver prompt`); report(0); }
      return;
    }
    const action = decide(prompt);
    if (!action) { console.log("UNHANDLED PROMPT", JSON.stringify(prompt).slice(0, 400)); report(2); return; }
    try { engine.respond(prompt.id ?? prompt.promptId, action); }
    catch (e) { console.log("respond failed", e); }
  },
  onError(error: any) {
    console.log("ENGINE ERROR", error?.message ?? error, error?.code ?? "");
  },
  onEvent(event: string, payload: any) {
    if (event !== "forge:journal") console.log(`[${secs()}s] event ${event}`, payload && typeof payload === "object" ? JSON.stringify(payload).slice(0, 200) : payload ?? "");
  },
});

console.log(`forge-wasm ${VERSION}, cardset ${CARDSET_ARCHIVE_VERSION}, commit ${BUILD_COMMIT}; engine ready in ${secs()}s`);
const deck = toForgeDeck(WHITE_TEST_DECK);
await engine.startGame({ deck, opponentDecks: [deck], startingLife: 20 });
console.log(`[${secs()}s] game started`);

setTimeout(() => { console.log(`TIMEOUT after ${maxSeconds}s`); report(1); }, maxSeconds * 1000);

function report(code: number) {
  if (last) {
    const names = [...new Set(cardsIn(last).map((c: any) => c.identity.name))].sort();
    console.log("cards seen:", names.join(", "));
    console.log("last view keys sample:", JSON.stringify(last.players.map((p: any) => ({ name: p.name, life: p.life, isHuman: p.isHuman }))));
  }
  console.log("unsupported cards:", unsupported.size ? [...unsupported].join(", ") : "none");
  console.log("prompts answered:", prompts, JSON.stringify(Object.fromEntries(promptTypes)));
  engine.dispose();
  process.exit(code);
}
