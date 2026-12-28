// Character check (Node): a scripted bot plays one character's starter deck and starter relic against Forge's AI
// (white test deck, no relics), to the end of the game. Reports unsupported cards, the prompts the relic caused, and
// evidence that the relic did its thing (scry prompt, land on turn 1, +1/+0 on small creatures, drain on deaths).
// Run: node test/character-check.ts <ajani|jace|liliana|chandra|nissa> [maxSeconds]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { WHITE_TEST_DECK, toForgeDeck, deckSize } from "../src/decks.ts";
import { CHARACTERS } from "../src/characters.ts";
import { relicSetup, startingLifeOf } from "../src/relics.ts";

const who = process.argv[2] ?? "ajani";
const maxSeconds = Number(process.argv[3] ?? 240);
const ch = CHARACTERS.find((c) => c.id === who);
if (!ch?.deck || !ch.starterRelic) { console.log("no playable character", who); process.exit(2); }
const tag = `[${who}]`;
const say = (...a: any[]) => console.log(tag, ...a);

const meL = { baseLife: 20, relics: [ch.starterRelic] };
const aiL = { baseLife: 20, relics: [] };
const { frames, myCommanders, aiCommanders } = relicSetup(meL, aiL);
const me = { ...toForgeDeck(ch.deck), format: "commander", commanders: myCommanders };
const ai = { ...toForgeDeck(WHITE_TEST_DECK), format: "commander", commanders: aiCommanders };
say(`${ch.deck.name}: ${deckSize(ch.deck)} cards, relic ${ch.starterRelic.name}, expected start life ${startingLifeOf(meL)}`);

let last: any = null, myId = "", oppId = "", finished = false, turn1 = false, lastTurn = -1;
let payKey = "", payTries = 0;
const unsupported = new Set<string>();
const promptTypes = new Map<string, number>();
const stackSeen = new Set<string>(); let relicTriggers = 0;
const tries = new Map<string, number>();
const costsSeen = new Set<string>();
let oppLife = -1, myDeaths = 0, drainsSeen = 0, powerSeen = new Map<string, string>();
const visible = (v: any) => v.zones.flatMap((z: any) => z.cards.filter((c: any) => c.visibility === "visible"));
const zone = (v: any, owner: string, k: string) => v.zones.find((z: any) => z.ownerId === owner && z.zone === k)?.cards ?? [];
const names = (cs: any[]) => cs.map((c: any) => c.identity?.name ?? "?").join(", ");

function decide(prompt: any): any {
  const input = prompt.input;
  switch (input.type) {
    case "mulligan": return { type: "mulligan", output: { type: "mulliganDecision", keep: true } };
    case "mulliganPutBack": return { type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: input.handCardIds.slice(0, input.count) } };
    case "chooseAction": {
      // skip a card the bot already tried 3 times this turn (it can't pay for it, e.g. Fireball)
      const casts = input.actions.filter((a: any) => a.type === "cast" && (tries.get(`${last?.turn}|${a.cardId}`) ?? 0) < 3);
      const land = casts.find((a: any) => /\b(plains|island|swamp|mountain|forest)\b/i.test(String(a.label || "")));
      const pick = land ?? casts[0];
      if (pick) { const k = `${last?.turn}|${pick.cardId}`; tries.set(k, (tries.get(k) ?? 0) + 1); }
      return pick ? { type: "chooseAction", output: { type: "act", actionId: pick.id } } : { type: "chooseAction", output: { type: "pass", exhaustStack: false } };
    }
    case "payManaCost": {
      // what the engine asks for a big spell (Wurmroot Acorn should make mana value 5+ creatures cost {1} less)
      if (/Wurm|Elemental|Serpent|Angel|Vampire/.test(input.cardName ?? "") && !costsSeen.has(input.cardName)) { costsSeen.add(input.cardName); say(`cost asked for ${input.cardName}: ${input.manaCost}`); }
      const key = input.cardId + input.manaCost;
      payTries = payKey === key ? payTries + 1 : 0; payKey = key;
      if (payTries > 6) return { type: "payManaCost", output: { type: "cancel" } };
      return { type: "payManaCost", output: { type: "pay", auto: !input.canConfirmFromPool } };
    }
    case "chooseAttackers": {
      const target = input.attackTargets.find((t: any) => t.kind === "player");
      return { type: "chooseAttackers", output: { type: "declareAttackers", assignments: input.attackers.filter((a: any) => target && a.validTargetIds.includes(target.id)).map((a: any) => ({ attackerId: a.attackerId, targetId: target.id })) } };
    }
    case "chooseBlockers": {
      // block with everything we can, so our creatures die now and then (Spiteful Thorn needs that)
      const used = new Set<string>(), assignments: any[] = [];
      if (!input.error) for (const a of input.attackers) {
        const b = a.validBlockerIds.find((id: string) => !used.has(id));
        if (b) { used.add(b); assignments.push({ blockerId: b, attackerId: a.attackerId }); }
      }
      return { type: "chooseBlockers", output: { type: "declareBlockers", assignments } };
    }
    case "chooseBoardTargets": {
      const chosen = input.candidates.slice(0, Math.max(1, input.minTargets));
      if (!chosen.length && input.cancellable) return { type: "chooseBoardTargets", output: { type: "cancel" } };
      return { type: "chooseBoardTargets", output: { type: "boardTargets", chosen } };
    }
    case "chooseBoolean": return { type: "chooseBoolean", output: { type: "decision", value: true } };
    case "chooseFromSelection": return { type: "chooseFromSelection", output: { type: "selectionDecision", chosenIndices: Array.from({ length: Math.max(1, input.minTotal) }, (_, i) => i) } };
    case "chooseCards": return { type: "chooseCards", output: { type: "chooseCardsDecision", chosenCardIds: input.cards.slice(0, Math.max(1, input.min)).map((c: any) => c.id) } };
    case "chooseNumber": return { type: "chooseNumber", output: { type: "numberDecision", chosenNumber: input.max ?? input.min } };
    case "chooseColor": return { type: "chooseColor", output: { type: "colorDecision", chosenColors: { [input.validColors[0]]: input.amount } } };
    case "chooseDamageAssignmentOrder": return { type: "chooseDamageAssignmentOrder", output: { type: "damageAssignmentOrderDecision", orderedBlockerIds: input.blockerIds } };
    case "chooseCombatDamageAssignment": {
      const per = input.blockerIds.length ? Math.floor(input.totalDamage / input.blockerIds.length) : 0;
      return { type: "chooseCombatDamageAssignment", output: { type: "combatDamageAssignmentDecision", assignments: input.blockerIds.map((id: string, i: number) => ({ assigneeId: id, damage: i === 0 ? input.totalDamage - per * (input.blockerIds.length - 1) : per })) } };
    }
    case "reorder": return { type: "reorder", output: { type: "reorderDecision", orderedIds: input.items.map((i: any) => i.id) } };
    case "scry": {
      // one card on top, the rest to the bottom (exercises both zones)
      const ids = input.cards.map((c: any) => c.id);
      const out = input.zones.map((z: string) => z === "libraryTop" ? ids.slice(0, 1) : z === "libraryBottom" ? ids.slice(1) : []);
      return { type: "scry", output: { type: "scryDecision", zoneCardIds: out } };
    }
    case "revealCards": return { type: "revealCards", output: { type: "revealCardsAcknowledged" } };
    case "diceRolled": return { type: "diceRolled", output: { type: "diceRolledAcknowledged" } };
    default: return null;
  }
}

const engine = await createForgeEngine({
  onState(state: any) {
    const v = state.gameView; last = v;
    if (!myId) { myId = v.players.find((p: any) => p.isHuman)?.id; oppId = v.players.find((p: any) => !p.isHuman)?.id; }
    for (const c of visible(v)) if (/unsupported/i.test(c.text || "")) unsupported.add(c.identity.name);
    const opp = v.players.find((p: any) => p.id === oppId), mine = v.players.find((p: any) => p.id === myId);
    if (v.turn >= 1 && !turn1) {
      turn1 = true;
      say(`turn 1 start: my life ${mine.life}, opp life ${opp.life}; my battlefield [${names(zone(v, myId, "battlefield"))}], hand ${zone(v, myId, "hand").length}, library ${v.zones.find((x: any) => x.ownerId === myId && x.zone === "library")?.count}`);
    }
    if (v.turn >= 1) {
      const gy = zone(v, myId, "graveyard").filter((c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t))).length;
      if (gy > myDeaths && oppLife >= 0) say(`turn ${v.turn}: a creature of mine died (graveyard creatures ${gy}); opp life ${oppLife} -> ${opp.life}`);
      if (gy > myDeaths) myDeaths = gy;
      if (oppLife >= 0 && opp.life < oppLife) drainsSeen++;
      oppLife = opp.life;
      for (const c of zone(v, myId, "battlefield")) {
        if (!(c.types ?? []).some((t: string) => /creature/i.test(t))) continue;
        const k = c.identity.name + "#" + c.id, pt = `${c.power}/${c.toughness}`;
        if (powerSeen.get(k) !== pt) { powerSeen.set(k, pt); say(`turn ${v.turn}: ${k} on my battlefield is ${pt}`); }
      }
    }
    if (v.turn !== lastTurn) { lastTurn = v.turn; }
    for (const s of v.stack ?? []) {
      const txt = JSON.stringify(s);
      if (txt.includes(ch.starterRelic!.name) && !stackSeen.has(s.id ?? txt)) { stackSeen.add(s.id ?? txt); relicTriggers++; say(`turn ${v.turn}: relic trigger on the stack (opp life ${opp.life}):`, String(s.text ?? txt).slice(0, 160)); }
    }
    if (v.gameOver && !finished) {
      finished = true;
      const w = v.players.find((p: any) => p.id === v.winnerId);
      say(`GAME OVER turn ${v.turn}, winner ${w ? (w.isHuman ? "bot (" + ch.name + ")" : "AI") : "none"}, life ${mine.life} vs ${opp.life}`);
      report(0);
    }
  },
  onPrompt(prompt: any) {
    const t = prompt.input.type;
    promptTypes.set(t, (promptTypes.get(t) ?? 0) + 1);
    if (t === "gameOver") { if (!finished) { finished = true; report(0); } return; }
    if (["scry", "chooseCards", "chooseFromSelection"].includes(t)) say(`prompt ${t} (turn ${last?.turn ?? "?"}):`, JSON.stringify(prompt.input).slice(0, 500));
    const action = decide(prompt);
    if (!action) { say("UNHANDLED PROMPT", JSON.stringify(prompt.input).slice(0, 400)); report(2); return; }
    try { engine.respond(prompt.promptId, action); } catch (e) { say("respond failed", e); }
  },
  onError(error: any) { say("ENGINE ERROR", error?.message ?? error); },
  onEvent(event: string, payload: any) {
    if (event === "forge:log" && /error|exception|could not|not found/i.test(payload?.text ?? "")) say("forge:", String(payload.text).slice(0, 300));
    if (event === "game:forced_end") say("FORCED END", JSON.stringify(payload));
  },
});
const assets = (await engine.buildAssets([me, ai])) + frames;
await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: assets } as any);
setTimeout(() => { say(`TIMEOUT after ${maxSeconds}s`); report(1); }, maxSeconds * 1000);

function report(code: number) {
  say("unsupported cards:", unsupported.size ? [...unsupported].join(", ") : "none");
  say("my creature deaths:", myDeaths, "| relic triggers on the stack:", relicTriggers, "| prompts:", JSON.stringify(Object.fromEntries(promptTypes)));
  engine.dispose();
  process.exit(code);
}
