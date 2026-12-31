// The player always goes first: starts duels (Node) and looks whose turn 1 is, that the first player doesn't draw then, and that
// the hidden card that arranges it is known to Forge.  Run: node test/first-check.ts [duels=16] [at once=4]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { PLANES, enemiesOf } from "../src/planes/index.ts";
import { CHARACTERS } from "../src/characters.ts";
import { relicSetup, isSeatCard } from "../src/relics.ts";

const games = Number(process.argv[2] ?? 16), atOnce = Number(process.argv[3] ?? 4), foes = PLANES.flatMap(enemiesOf), heroes = CHARACTERS.filter((c) => c.playable !== false);
function start(n: number): Promise<string> {
  return new Promise(async (resolve) => {
    let view: any = null, done = false, errors = "";
    const end = (s: string) => { if (!done) { done = true; clearTimeout(t); engine.dispose(); resolve(s); } };
    const t = setTimeout(() => end("no turn 1 in 30 s " + errors), 30000);
    const engine = await createForgeEngine({
      onState(s: any) { view = s.gameView; },
      onPrompt(p: any) {
        const i = p.input;
        if (view?.turn >= 1) {
          const who = view.players.find((x: any) => x.id === view.activePlayerId), me = view.players.find((x: any) => x.isHuman);
          const zone = (k: string) => view.zones.find((z: any) => z.ownerId === me.id && z.zone === k);
          const hidden = zone("command").cards.filter((c: any) => isSeatCard(c.identity?.name)).length;
          return end(who.isHuman && view.turn === 1 && hidden === 2 && !errors && zone("hand").count === 7 ? "" : `turn ${view.turn} is ${who.name}'s, hidden cards ${hidden}, hand ${zone("hand").count} ${errors}`);
        }
        if (i.type === "mulligan") return engine.respond(p.promptId, { type: "mulligan", output: { type: "mulliganDecision", keep: true } } as any);
        if (i.type === "scry") return engine.respond(p.promptId, { type: "scry", output: { type: "scryDecision", zoneCardIds: i.zones.map((z: string) => (z === "libraryTop" ? i.cards.map((c: any) => c.id) : [])) } } as any);
        if (i.type === "revealCards") return engine.respond(p.promptId, { type: "revealCards", output: { type: "revealCardsAcknowledged" } } as any);
        end("asked before turn 1: " + i.type);
      },
      onError(e: any) { errors += " " + (e?.message ?? JSON.stringify(e)); },
    } as any);
    const c = heroes[n % heroes.length], foe = foes[(n * 7) % foes.length], deck = CHARACTERS.filter((x) => x.deck)[n % 3].deck!;
    const setup = relicSetup({ baseLife: 20, relics: c.starterRelic ? [c.starterRelic] : [], healTo: 20 }, { baseLife: 40, relics: foe.signature ? [foe.signature] : [] });
    const mine = { ...toForgeDeck(deck), format: "commander", commanders: setup.myCommanders }, ai = { ...toForgeDeck(foe.deck), format: "commander", commanders: setup.aiCommanders };
    await engine.startGame({ deck: mine, opponentDecks: [ai], startingLife: 20, forgeAssets: (await engine.buildAssets([mine, ai] as any)) + setup.frames } as any);
  });
}
let next = 0, bad = 0;
await Promise.all(Array.from({ length: atOnce }, async () => { while (next < games) { const n = next++, wrong = await start(n); if (wrong) { bad++; console.log("PROBLEM", n, wrong); } } }));
console.log(bad ? `${bad} PROBLEMS of ${games}` : `first OK: the player began all ${games} duels`);
await new Promise((r) => setTimeout(r, 2000)); // the engines' workers have to be gone, or leaving can hang
process.exit(bad ? 1 : 0);
