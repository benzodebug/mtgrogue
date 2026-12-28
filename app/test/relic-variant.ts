// Relic script experiment: run a character's deck with its starter relic's script replaced by the lines in a file
// (one script line per line), up to turn 3. Prints every prompt, the battlefield, and Forge log lines that mention
// the relic. Run: node test/relic-variant.ts <character> <scriptFile>
import { readFileSync } from "node:fs";
import { createForgeEngine } from "@manabrew/forge-wasm";
import { WHITE_TEST_DECK, toForgeDeck } from "../src/decks.ts";
import { CHARACTERS } from "../src/characters.ts";
import { relicSetup } from "../src/relics.ts";

const ch = CHARACTERS.find((c) => c.id === process.argv[2])!;
const script = readFileSync(process.argv[3], "utf8").split(/\r?\n/).filter(Boolean);
const relic = { ...ch.starterRelic!, script };
const { frames, myCommanders, aiCommanders } = relicSetup({ baseLife: 20, relics: [relic] }, { baseLife: 20, relics: [] });
const me = { ...toForgeDeck(ch.deck!), format: "commander", commanders: myCommanders };
const ai = { ...toForgeDeck(WHITE_TEST_DECK), format: "commander", commanders: aiCommanders };
let myId = "";
const engine = await createForgeEngine({
  onState(s: any) {
    const v = s.gameView;
    myId ||= v.players.find((p: any) => p.isHuman)?.id;
    const z = (k: string) => v.zones.find((x: any) => x.ownerId === myId && x.zone === k);
    console.log(`state turn ${v.turn} ${v.step}: command [${(z("command")?.cards ?? []).map((c: any) => c.identity.name).join(", ")}] battlefield [${(z("battlefield")?.cards ?? []).map((c: any) => c.identity.name).join(", ")}] hand ${z("hand")?.count} library ${z("library")?.count}`);
    if (v.turn >= 3) { engine.dispose(); process.exit(0); }
  },
  onPrompt(p: any) {
    const i = p.input;
    console.log("prompt", i.type, JSON.stringify(i).slice(0, 400));
    const r = (o: any) => engine.respond(p.promptId, { type: i.type, output: o } as any);
    if (i.type === "mulligan") return r({ type: "mulliganDecision", keep: true });
    if (i.type === "scry") return r({ type: "scryDecision", zoneCardIds: i.zones.map((zz: string, n: number) => n === 0 ? i.cards.slice(0, 1).map((c: any) => c.id) : i.cards.slice(1).map((c: any) => c.id)) });
    if (i.type === "chooseCards") return r({ type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) });
    if (i.type === "chooseFromSelection") return r({ type: "selectionDecision", chosenIndices: [0] });
    if (i.type === "chooseBoolean") return r({ type: "decision", value: true });
    if (i.type === "revealCards") return r({ type: "revealCardsAcknowledged" });
    if (i.type === "diceRolled") return r({ type: "diceRolledAcknowledged" });
    if (i.type === "chooseAttackers") return r({ type: "declareAttackers", assignments: [] });
    if (i.type === "chooseBlockers") return r({ type: "declareBlockers", assignments: [] });
    if (i.type === "chooseAction") return r({ type: "pass", exhaustStack: false });
  },
  onEvent(e: string, pl: any) {
    const t = String(pl?.text ?? "");
    if (process.env.ALL_LOG ? e !== "forge:journal" : e === "forge:log" && /scry|seer|stake|surveyor|error|exception/i.test(t) && !/network log/.test(t)) console.log("event", e, (t || JSON.stringify(pl) || "").slice(0, 400));
  },
});
await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: (await engine.buildAssets([me, ai])) + frames } as any);
setTimeout(() => { console.log("timeout"); process.exit(1); }, 90000);
