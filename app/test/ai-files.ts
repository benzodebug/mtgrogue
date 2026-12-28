// Lists the non-card files in the engine's asset bundle (to see whether Forge's AI profiles res/ai/*.ai are in it).
// Run: node test/ai-files.ts [pathRegex]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck, WHITE_TEST_DECK } from "../src/decks.ts";

const re = new RegExp(process.argv[2] ?? "^res/(?!cardsfolder)");
const engine = await createForgeEngine({});
const assets = await engine.buildAssets([toForgeDeck(WHITE_TEST_DECK)]);
const parts = assets.split("\0");
for (let i = 0; i + 1 < parts.length; i += 2) if (re.test(parts[i])) console.log(parts[i], parts[i + 1].length, process.argv[3] ? "\n" + parts[i + 1].slice(0, Number(process.argv[3])) : "");
engine.dispose();
process.exit(0);
