// Does Forge read the AI profile files from the asset bundle we pass to startGame? Patch every res/ai/*.ai with an
// impossible mulligan threshold and look at the AI's hand size when the game begins (it should mulligan).
// Run: node test/ai-profile-probe.ts
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck, WHITE_TEST_DECK } from "../src/decks.ts";

async function handSize(patch: Record<string, string> | null): Promise<number> {
  return new Promise(async (resolve) => {
    let last: any = null, aiId = "", done = false;
    const engine = await createForgeEngine({
      onState(s: any) { last = s.gameView; aiId ||= last.players.find((p: any) => !p.isHuman)?.id; },
      onPrompt(p: any) {
        const i = p.input;
        if (done) return;
        if (i.type === "mulligan") return engine.respond(p.promptId, { type: "mulligan", output: { type: "mulliganDecision", keep: true } } as any);
        if (i.type === "revealCards") return engine.respond(p.promptId, { type: "revealCards", output: { type: "revealCardsAcknowledged" } } as any);
        if (i.type === "diceRolled") return engine.respond(p.promptId, { type: "diceRolled", output: { type: "diceRolledAcknowledged" } } as any);
        // first real decision: read the AI's hand size
        done = true;
        const hand = last?.zones.find((z: any) => z.ownerId === aiId && z.zone === "hand");
        engine.dispose();
        resolve(hand?.count ?? hand?.cards?.length ?? -1);
      },
    });
    const d = toForgeDeck(WHITE_TEST_DECK);
    let assets = await engine.buildAssets([d, d]);
    if (patch) {
      const parts = assets.split("\0");
      for (let k = 0; k + 1 < parts.length; k += 2) if (/^res\/ai\/.+\.ai$/.test(parts[k]))
        parts[k + 1] = parts[k + 1].split("\n").map((l) => { const m = /^([A-Z0-9_]+)=/.exec(l); return m && m[1] in patch ? `${m[1]}=${patch[m[1]]}` : l; }).join("\n");
      assets = parts.join("\0");
    }
    await engine.startGame({ deck: d, opponentDecks: [d], startingLife: 20, forgeAssets: assets } as any);
  });
}

const base = [], patched = [];
for (let i = 0; i < 8; i++) base.push(await handSize(null));
for (let i = 0; i < 8; i++) patched.push(await handSize({ MULLIGAN_THRESHOLD: "99" }));
console.log("AI hand size at the first decision, stock profiles:", base.join(", "), "| MULLIGAN_THRESHOLD=99:", patched.join(", "));
process.exit(0);

