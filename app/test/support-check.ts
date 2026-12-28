// Support check (Node): which cards of src/data/cards.json Forge can't play. Starts games with decks of 100 cards
// (one copy each); Forge removes unknown/unsupported cards at the start and shows them in a "Removed" reveal.
// Writes src/data/unsupported.json (card names), which cards.ts leaves out of rewards and shops.
// Run: node test/support-check.ts [ZEN,WWK]   (with sets: only their cards; the other names in the list stay)
import fs from "node:fs";
import { createForgeEngine } from "@manabrew/forge-wasm";
import CARDS from "../src/data/cards.json" with { type: "json" };
import { toForgeDeck, WHITE_TEST_DECK } from "../src/decks.ts";

const sets = process.argv[2]?.split(",");
const names = (CARDS as { name: string; type: string; set: string }[]).filter((c) => !/Basic Land/.test(c.type) && (!sets || sets.includes(c.set))).map((c) => c.name);
const CHUNK = 100;
const unsupported = new Set<string>();

async function check(chunk: string[]): Promise<string[]> {
  return new Promise(async (resolve) => {
    const removed: string[] = [];
    let done = false;
    const finish = () => { if (done) return; done = true; engine.dispose(); resolve(removed); };
    const engine = await createForgeEngine({
      onPrompt(p: any) {
        const i = p.input;
        if (i.type === "revealCards" && /removed/i.test(i.presentation?.title ?? "")) {
          // "These ante cards were removed from your deck: Darkpact, Contract from Below"
          const listed = String(i.presentation.title).split(":").slice(1).join(":").split(",").map((s: string) => s.trim()).filter(Boolean);
          removed.push(...listed);
        }
        if (i.type === "mulligan") return finish();
        const r = (o: any) => engine.respond(p.promptId, { type: i.type, output: o } as any);
        if (i.type === "revealCards") return r({ type: "revealCardsAcknowledged" });
        if (i.type === "diceRolled") return r({ type: "diceRolledAcknowledged" });
      },
      onEvent(e: string, pl: any) {
        const t = String(pl?.text ?? "");
        const m = e === "forge:log" && t.match(/(?:unsupported|could not find)[^:]*:\s*(.+)/i);
        if (m) removed.push("log: " + m[1].trim().slice(0, 120));
      },
    });
    const me = toForgeDeck({ name: "check", cards: [...chunk.map((name) => ({ name, count: 1 })), { name: "Plains", count: 20 }] });
    const ai = toForgeDeck(WHITE_TEST_DECK);
    await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: await engine.buildAssets([me, ai]) } as any);
    setTimeout(finish, 90000);
  });
}

for (let i = 0; i < names.length; i += CHUNK) {
  const chunk = names.slice(i, i + CHUNK);
  const bad = await check(chunk);
  for (const b of bad) unsupported.add(b);
  console.log(`${i + chunk.length}/${names.length}: ${bad.length} removed${bad.length ? " (" + bad.slice(0, 8).join(", ") + (bad.length > 8 ? ", …" : "") + ")" : ""}`);
}
const file = new URL("../src/data/unsupported.json", import.meta.url);
const kept = sets ? (JSON.parse(fs.readFileSync(file, "utf8")) as string[]).filter((n) => !names.includes(n)) : [];
const list = [...kept, ...[...unsupported].filter((n) => names.includes(n))].sort();
const odd = [...unsupported].filter((n) => !names.includes(n));
fs.writeFileSync(file, JSON.stringify(list, null, 1) + "\n");
console.log(`unsupported: ${list.length} cards -> src/data/unsupported.json${odd.length ? `; other messages: ${odd.slice(0, 10).join(" | ")}` : ""}`);
process.exit(0);
