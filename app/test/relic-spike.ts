// Relic spike: a relic as our own Forge card script, injected into the asset bundle and started in the command zone
// (Commander variant, the relic as the "commander"). Prints both players' life, hand sizes and command zones in the
// first state after the mulligan, so we can see whether the relic's start-of-game effect happened.
// Run: node test/relic-spike.ts [aiRelic: none|inert]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { WHITE_TEST_DECK, toForgeDeck } from "../src/decks.ts";

const aiMode = process.argv[2] ?? "none";

const RELICS: Record<string, string> = {
  "Hearthward Pendant": [
    "Name:Hearthward Pendant",
    "ManaCost:no cost",
    "Types:Artifact",
    "T:Mode$ NewGame | TriggerZones$ Command | Execute$ TrigGain | Static$ True | TriggerDescription$ You start each duel with 3 extra life.",
    "SVar:TrigGain:DB$ GainLife | Defined$ You | LifeAmount$ 3",
    "Oracle:You start each duel with 3 extra life.",
  ].join("\n"),
  "Roguewalker Seal": ["Name:Roguewalker Seal", "ManaCost:no cost", "Types:Artifact", "Oracle:No effect."].join("\n"),
  // The Commander variant starts everyone at 40: a seat card sets the real starting life at the beginning of the game.
  "Seat of the Wanderer": [
    "Name:Seat of the Wanderer", "ManaCost:no cost", "Types:Artifact",
    "T:Mode$ NewGame | TriggerZones$ Command | Execute$ TrigLife | Static$ True | TriggerDescription$ Your starting life is 20.",
    "SVar:TrigLife:DB$ SetLife | Defined$ You | LifeAmount$ 20", "Oracle:Your starting life is 20.",
  ].join("\n"),
  "Seat of the Rival": [
    "Name:Seat of the Rival", "ManaCost:no cost", "Types:Artifact",
    "T:Mode$ NewGame | TriggerZones$ Command | Execute$ TrigLife | Static$ True | TriggerDescription$ Your starting life is 20.",
    "SVar:TrigLife:DB$ SetLife | Defined$ You | LifeAmount$ 20", "Oracle:Your starting life is 20.",
  ].join("\n"),
};
const framed = (name: string) => `res/cardsfolder/${name[0].toLowerCase()}/${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.txt\0${RELICS[name]}\0`;

const me = { ...toForgeDeck(WHITE_TEST_DECK), format: "commander", commanders: [{ identity: { name: "Seat of the Wanderer" }, count: 1 }, { identity: { name: "Hearthward Pendant" }, count: 1 }] };
const ai: any = { ...toForgeDeck(WHITE_TEST_DECK), format: "commander", commanders: [{ identity: { name: "Seat of the Rival" }, count: 1 }] };
if (aiMode === "inert") ai.commanders.push({ identity: { name: "Roguewalker Seal" }, count: 1 });

(globalThis as any).__mulls = 0;
let done = false;
const engine = await createForgeEngine({
  onState(state: any) {
    const v = state.gameView;
    if (done || v.turn < 1) return;
    done = true;
    for (const p of v.players) {
      const zones = v.zones.filter((z: any) => z.ownerId === p.id);
      const z = (k: string) => zones.find((x: any) => x.zone === k);
      const names = (x: any) => (x?.cards ?? []).map((c: any) => c.identity?.name ?? "hidden").join(", ");
      console.log(`${p.name}: life ${p.life}, hand ${z("hand")?.count}, library ${z("library")?.count}, command [${names(z("command"))}]`);
    }
    const relic = v.zones.flatMap((x: any) => x.cards).find((c: any) => c.identity?.name === "Hearthward Pendant");
    if (relic) console.log("relic card as the UI sees it:", JSON.stringify({ types: relic.types, text: relic.text }));
    engine.dispose();
    process.exit(0);
  },
  onPrompt(prompt: any) {
    const t = prompt.input.type;
    if (t === "mulligan") { const keep = (globalThis as any).__mulls++ > 0; console.log("mulligan prompt, count", prompt.input.mulliganCount, keep ? "-> keep" : "-> mulligan"); return engine.respond(prompt.promptId, { type: "mulligan", output: { type: "mulliganDecision", keep } } as any); }
    if (t === "mulliganPutBack") { console.log("put back", prompt.input.count, "card(s) (London rule = 1)"); return engine.respond(prompt.promptId, { type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: prompt.input.handCardIds.slice(0, prompt.input.count) } } as any); }
    if (t === "chooseAction") return engine.respond(prompt.promptId, { type: "chooseAction", output: { type: "pass", exhaustStack: false } } as any);
    if (t === "diceRolled") return engine.respond(prompt.promptId, { type: "diceRolled", output: { type: "diceRolledAcknowledged" } } as any);
    console.log("prompt", t, JSON.stringify(prompt.input).slice(0, 300));
  },
  onEvent(event: string, payload: any) {
    if (event === "forge:log" && /error|exception|unknown|not found|could not|commander/i.test(payload?.text ?? "")) console.log("forge:", payload.text.slice(0, 300));
    if (event === "game:forced_end") console.log("FORCED END", JSON.stringify(payload));
  },
});
const base = await engine.buildAssets([me, ai]);
// Forge only knows a card that is printed in some edition, so our relics get their own (custom) set.
const edition = ["[metadata]", "Code=RWR", "Date=2026-12-27", "Name=Roguewalker Relics", "Type=Other", "", "[cards]",
  "1 S Hearthward Pendant", "2 S Roguewalker Seal", "3 S Seat of the Wanderer", "4 S Seat of the Rival"].join("\n");
const assets = base + framed("Hearthward Pendant") + framed("Roguewalker Seal") + framed("Seat of the Wanderer") + framed("Seat of the Rival") + `res/editions/Roguewalker Relics.txt\0${edition}\0`;
await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: assets });
setTimeout(() => { console.log("timeout"); process.exit(1); }, 60000);


