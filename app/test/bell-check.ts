// Watchtower Bell: a creature that blocks gets +1/+1 until end of turn, so what it survived in combat it survives afterwards too.
// Bears attack into Bears: without the bell both die, with it the blocker lives. Run: node test/bell-check.ts
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { setOf } from "../src/cards.ts";
import { RELICS, relicSetup } from "../src/relics.ts";
const deck = { name: "t", cards: [["Grizzly Bears", 16], ["Forest", 24]].map(([name, count]) => ({ name: name as string, count: count as number, setCode: setOf(name as string) })) };
const { frames, myCommanders, aiCommanders } = relicSetup({ baseLife: 90, relics: [RELICS.watchtower_bell], openingLand: true }, { baseLife: 90, relics: [], press: ["Grizzly Bears"], openingLand: true, openingCreatures: [2] });
let v: any = null, blocks = 0, sizes: string[] = [], fell = 0; const ids = new Map<string, number>(), done = new Set<number>(), tried = new Set<string>();
const end = () => { console.log(`blocked ${blocks} times, sizes while blocking ${[...new Set(sizes)].join(" ")}, blockers lost that turn ${fell}`); const ok = blocks > 0 && sizes.every((s) => s === "3/3") && !fell; console.log(ok ? "bell OK" : "PROBLEM"); engine.dispose(); process.exit(ok ? 0 : 2); };
const all = () => v.zones.flatMap((z: any) => z.cards);
const engine: any = await createForgeEngine({
  onState(s: any) {
    v = s.gameView;
    const field = v.zones.filter((z: any) => z.zone === "battlefield").flatMap((z: any) => z.cards);
    for (const [id, turn] of ids) { const c = field.find((x: any) => x.id === id); if (turn === v.turn) { if (!c) { fell++; ids.delete(id); } else if (v.step === "combatDeclareBlockers" || v.step === "combatDamage") sizes.push(`${c.power}/${c.toughness}`); } }
    if (blocks >= 3 && v.step === "main1" && !done.size || v.turn > 24 || v.gameOver) { done.add(1); setTimeout(end); }
  },
  onPrompt(p: any) {
    const i = p.input, say = (output: any) => engine.respond(p.promptId, { type: i.type, output });
    if (i.type === "mulligan") return say({ type: "mulliganDecision", keep: true });
    if (i.type === "chooseAction") {
      const a = v.players.find((x: any) => x.id === v.activePlayerId)?.isHuman && !v.stack.length ? i.actions.find((x: any) => x.type === "cast" && !tried.has(v.turn + x.cardId)) : null;
      if (a) tried.add(v.turn + a.cardId);
      return say(a ? { type: "act", actionId: a.id } : { type: "pass", exhaustStack: false });
    }
    if (i.type === "payManaCost") { const k = "p" + v.turn + i.cardId; const again = tried.has(k + "2"); tried.add(tried.has(k) ? k + "2" : k); return say(again ? { type: "cancel" } : { type: "pay", auto: !i.canConfirmFromPool }); }
    if (i.type === "chooseAttackers") return say({ type: "declareAttackers", assignments: [] });
    if (i.type === "chooseBlockers") { const a = i.attackers.find((x: any) => x.validBlockerIds.length); if (!a || i.error) return say({ type: "declareBlockers", assignments: [] }); blocks++; ids.set(a.validBlockerIds[0], v.turn); return say({ type: "declareBlockers", assignments: [{ blockerId: a.validBlockerIds[0], attackerId: a.attackerId }] }); }
    if (i.type === "chooseCards") return say({ type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) });
    if (i.type === "revealCards") return say({ type: "revealCardsAcknowledged" });
    if (i.type === "diceRolled") return say({ type: "diceRolledAcknowledged" });
    console.log("unanswered", i.type); end();
  },
  onError(e: any) { console.log("ERROR", e?.message ?? e); },
} as any);
setTimeout(end, 55000);
const decks = [{ ...toForgeDeck(deck), format: "commander", commanders: myCommanders }, { ...toForgeDeck(deck), format: "commander", commanders: aiCommanders }];
await engine.startGame({ deck: decks[0], opponentDecks: [decks[1]], startingLife: 90, forgeAssets: (await engine.buildAssets(decks as any)) + frames } as any);
