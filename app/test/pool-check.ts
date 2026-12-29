// Pool check (Node): for each character, starts a game with everything a few new runs give them (signature cards + packs,
// plus 12 basics) and reports any card Forge doesn't support. Forge removes unknown/unsupported cards from the deck
// at the start and says so in a "Removed from your deck" reveal, so one game start covers every card.
// Run: node test/pool-check.ts [characterId]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { WHITE_TEST_DECK, toForgeDeck } from "../src/decks.ts";
import { CHARACTERS } from "../src/characters.ts";
import { BASICS, setOf } from "../src/cards.ts";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { newRun, collectionOf } = await import("../src/run.ts");
const poolOf = (ch: (typeof CHARACTERS)[number]) => new Map([...ch.pack.cards.map((n) => [n, 1] as [string, number]), ...[1, 2, 3, 4, 5, 6].flatMap((seed) => [...collectionOf(newRun(ch, seed))])]);
const only = process.argv[2];
let bad = 0;
for (const ch of CHARACTERS.filter((c) => !only || c.id === only)) {
  const pool = poolOf(ch);
  const basic = BASICS.find((b) => b.color === ch.color[0])!.name;
  const deck = { name: ch.name + " pool", cards: [...[...pool].map(([name, n]) => ({ name, count: Math.min(4, n), setCode: setOf(name) })), { name: basic, count: 12, setCode: "LEA" }] };
  const size = deck.cards.reduce((a, c) => a + c.count, 0);
  const result = await new Promise<string>(async (resolve) => {
    const problems: string[] = [];
    const engine = await createForgeEngine({
      onPrompt(p: any) {
        const i = p.input;
        if (i.type === "revealCards" && /removed/i.test(i.presentation?.title ?? "")) problems.push(i.presentation.title);
        if (i.type === "mulligan") { engine.dispose(); resolve(problems.join("; ")); return; }
        const r = (o: any) => engine.respond(p.promptId, { type: i.type, output: o } as any);
        if (i.type === "revealCards") return r({ type: "revealCardsAcknowledged" });
        if (i.type === "diceRolled") return r({ type: "diceRolledAcknowledged" });
      },
      onEvent(e: string, pl: any) {
        const t = String(pl?.text ?? "");
        if (e === "forge:log" && /unsupported|could not find/i.test(t)) problems.push(t.trim().slice(0, 160));
      },
    });
    const me = toForgeDeck(deck), ai = toForgeDeck(WHITE_TEST_DECK);
    await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: await engine.buildAssets([me, ai]) } as any);
    setTimeout(() => resolve("TIMEOUT"), 60000);
  });
  if (result) bad++;
  console.log(`${ch.name}: pool ${pool.size} different cards, test deck ${size} cards -> ${result || "all supported"}`);
}
process.exit(bad ? 1 : 0);
