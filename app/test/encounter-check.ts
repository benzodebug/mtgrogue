// Encounter check (Node): a simple bot plays a character's starting deck (a new run's packs, a new
// start each game; RW_FIXED=1 uses the old fixed deck) + relic against an act-1 opponent (its deck,
// life and curses), several games, and reports wins, turns and the bot's life at the end (how much a fight costs).
// Also reports cards Forge doesn't support and how often a curse triggered.
// The bot is weaker than a person (it casts whatever it can, attacks when it's safe-ish, blocks when it survives), so
// read the numbers as a floor: a fight the bot wins easily is easy.
// Run: node test/encounter-check.ts <characterId|all> <opponentId,opponentId|all|tier:elite> [games=3] [maxSeconds=300]
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck, deckSize, WHITE_TEST_DECK } from "../src/decks.ts";
import { CHARACTERS } from "../src/characters.ts";
import { relicSetup, startingLifeOf, relicById, type Loadout } from "../src/relics.ts";
import { cardInfo, setOf } from "../src/cards.ts";
import { tokenFace } from "../src/tokens.ts";
import { PLANES, enemiesOf } from "../src/planes/index.ts";
import type { Relic } from "../src/relics.ts";
import type { Decklist } from "../src/decks.ts";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { easedDeck, newRun, deckOf, toDecklist } = await import("../src/run.ts");
let seed = Number(process.env.RW_SEED ?? 1);
// RW_PLANE=2: the deck (and relics) of a run that just beat the first plane, elite path, built by the game's own
// deck suggestion from everything it gained on the way (test/later-deck.ts)
const { laterRun } = await import("./later-deck.ts");
let laterRelics: Relic[] = [], laterLife = 20;
const startDeck = (ch: (typeof CHARACTERS)[number]) => {
  if (process.env.RW_FIXED) return ch.deck!;
  if (Number(process.env.RW_PLANE ?? 1) < 2) return toDecklist(ch.name, deckOf(newRun(ch, seed++)));
  const r = laterRun(ch, seed++);
  laterRelics = r.relics.map((id) => relicById(id)!); laterLife = r.maxLife;
  return toDecklist(ch.name, deckOf(r));
};
const [whoArg = "all", oppArg = "all", gamesArg = "3", secArg = "300"] = process.argv.slice(2);
const games = Number(gamesArg), maxSeconds = Number(secArg);
const chars = CHARACTERS.filter((c) => c.playable && (whoArg === "all" || c.id === whoArg));
// An opponent as the run would seat it: deck, life, and on its side the plane modifier + signature + curses.
// "<id>@first" plays the enemy as the plane's eased first fight (fewer life, strongest cards cut).
interface Opponent { id: string; name: string; tier: string; life: number; deck: Decklist; curses: Relic[] }
const opponents: Opponent[] = PLANES.flatMap((p) => enemiesOf(p).flatMap((e) => {
  const seat = [p.modifier, ...(e.signature ? [e.signature] : []), ...(e.curses ?? [])];
  const base = { id: e.id, name: e.name, tier: e.tier, life: e.life, deck: e.deck, curses: seat };
  return e.tier === "common"
    ? [base, { ...base, id: e.id + "@first", name: e.name + " (first fight)", life: e.life + p.firstFight.lifeDelta, deck: easedDeck(e, p.firstFight.cutCards) }]
    : [base];
}));
// "baseline": the white test deck at 20 life (the duel-test opponent), to compare the fights with
const BASELINE: Opponent = { id: "baseline", name: "White Test Deck", tier: "-", life: 20, deck: WHITE_TEST_DECK, curses: [] };
const opps = [...opponents, BASELINE].filter((o) => (oppArg === "all" && o !== BASELINE) || oppArg.split(",").includes(o.id) || (oppArg === "tier:" + o.tier));

const visible = (v: any) => v.zones.flatMap((z: any) => z.cards.filter((c: any) => c.visibility === "visible"));
const zone = (v: any, owner: string, k: string) => v.zones.find((z: any) => z.ownerId === owner && z.zone === k)?.cards ?? [];
const isCreature = (c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t));

interface Result { won: boolean | null; turns: number; myLife: number; oppLife: number; unsupported: string[]; curseTriggers: number; attacks: number; note?: string }

// Script testing: RW_ME_RELICS=id,id gives the bot these relics (instead of the starter relic), RW_ME_DECK=<enemy id>
// gives it that enemy's deck; every trigger from a relic/curse on either side and every creature whose P/T differs
// from the printed one is logged (evidence the scripts work).
const meRelics = (process.env.RW_ME_RELICS ?? "").split(",").filter(Boolean).map((id) => { const r = relicById(id); if (!r) throw new Error("no relic " + id); return r; });
// RW_ME_CARDS="The Hive:4,Swamp:16" gives it those cards; RW_ACTIVATE=1 lets it use activated abilities
const meCards = process.env.RW_ME_CARDS?.split(",").map((s) => { const [name, n] = s.split(":"); return { name, count: Number(n ?? 1), setCode: setOf(name) }; });
const meDeck = meCards ? { name: "Test cards", cards: meCards } : process.env.RW_ME_DECK ? PLANES.flatMap(enemiesOf).find((e) => e.id === process.env.RW_ME_DECK)?.deck : null;
const tokensSeen = new Map<string, string>(), tokensAtStart = new Set<string>();
const evidence = new Map<string, number>();
const note = (k: string) => evidence.set(k, (evidence.get(k) ?? 0) + 1);

function playOne(ch: (typeof CHARACTERS)[number], opp: Opponent): Promise<Result> {
  return new Promise(async (resolve) => {
    const myDeck = meDeck ?? startDeck(ch);
    const meL: Loadout = { baseLife: laterLife, relics: meRelics.length ? meRelics : laterRelics.length ? laterRelics : ch.starterRelic ? [ch.starterRelic] : [] };
    const aiL: Loadout = { baseLife: opp.life, relics: opp.curses ?? [] };
    const watched = [...meL.relics, ...aiL.relics].map((x) => x.name);
    const { frames, myCommanders, aiCommanders } = relicSetup(meL, aiL);
    const me = { ...toForgeDeck(myDeck), format: "commander", commanders: myCommanders };
    const ai = { ...toForgeDeck(opp.deck), format: "commander", commanders: aiCommanders };
    let asked: any = null, answered: any = null;
    let last: any = null, myId = "", oppId = "", done = false;
    let payKey = "", payTries = 0, attacks = 0, refused = 0, refusedTurn = 0;
    const stackSeen = new Set<string>();
    const table = (v: any) => [myId, oppId].map((o) => { const p = v.players.find((x: any) => x.id === o); return { life: p?.life ?? 0, tokens: zone(v, o, "battlefield").filter((c: any) => c.identity?.isToken).length, hand: p?.handCount ?? zone(v, o, "hand").length, library: p?.libraryCount ?? zone(v, o, "library").length }; });
    let watching: { name: string; id: string; was: any } | null = null;
    const tries = new Map<string, number>();
    const unsupported = new Set<string>();
    const curseSeen = new Set<string>();
    const curseNames = (opp.curses ?? []).map((c) => c.name);
    const finish = (r: Partial<Result>) => {
      if (done) return;
      done = true;
      const mine = last?.players.find((p: any) => p.id === myId), them = last?.players.find((p: any) => p.id === oppId);
      engine.dispose();
      resolve({ won: null, turns: last?.turn ?? 0, myLife: mine?.life ?? -1, oppLife: them?.life ?? -1, unsupported: [...unsupported], curseTriggers: curseSeen.size, attacks, ...r });
    };

    function decide(prompt: any): any {
      const input = prompt.input, v = last;
      if (v && v.turn !== refusedTurn) { refusedTurn = v.turn; refused = 0; }
      switch (input.type) {
        case "mulligan": return { type: "mulligan", output: { type: "mulliganDecision", keep: true } };
        case "mulliganPutBack": return { type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: input.handCardIds.slice(0, input.count) } };
        case "chooseAction": {
          const casts = input.actions.filter((a: any) => a.type === "cast" && (tries.get(`${v?.turn}|${a.cardId}`) ?? 0) < 2);
          // only on its own turn's main phases (no instant-speed tricks at odd moments), lands first
          const mainOfMine = v && v.activePlayerId === myId && (v.step === "main1" || v.step === "main2") && !v.stack.length;
          const land = casts.find((a: any) => /\b(plains|island|swamp|mountain|forest)\b/i.test(String(a.label || "")));
          const act = process.env.RW_ACTIVATE ? input.actions.find((a: any) => a.type === "activateAbility" && !a.isManaAbility && (tries.get(`${v?.turn}|${a.cardId}`) ?? 0) < 1) : null;
          const pick = mainOfMine ? land ?? casts[0] ?? act : null;
          if (pick) { const k = `${v?.turn}|${pick.cardId}`; tries.set(k, (tries.get(k) ?? 0) + 1); }
          return pick ? { type: "chooseAction", output: { type: "act", actionId: pick.id } } : { type: "chooseAction", output: { type: "pass", exhaustStack: false } };
        }
        case "payManaCost": {
          const key = input.cardId + input.manaCost;
          // RW_COSTS=1: what each spell really costs (evidence for cost relics)
          if (process.env.RW_COSTS) note(`cost: ${prompt.sourceCard?.identity?.name ?? visible(v).find((c: any) => c.id === input.cardId)?.identity.name ?? input.cardId} ${cardInfo(prompt.sourceCard?.identity?.name ?? "")?.cost ?? ""} -> ${input.manaCost}`);
          payTries = payKey === key ? payTries + 1 : 0; payKey = key;
          if (payTries > 4) return { type: "payManaCost", output: { type: "cancel" } };
          return { type: "payManaCost", output: { type: "pay", auto: !input.canConfirmFromPool } };
        }
        case "chooseAttackers": {
          // the last declaration was refused (a creature must attack, or can't alone): all of them, then none
          if (refused) {
            const t = input.attackTargets.find((x: any) => x.kind === "player");
            const all = refused === 1 ? input.attackers.map((a: any) => ({ attackerId: a.attackerId, targetId: a.validTargetIds.includes(t?.id) ? t.id : a.validTargetIds[0] })) : [];
            return { type: "chooseAttackers", output: { type: "declareAttackers", assignments: all } };
          }
          // attack with a creature unless an untapped enemy creature could block it and survive
          const target = input.attackTargets.find((t: any) => t.kind === "player");
          const theirs = zone(v, oppId, "battlefield").filter((c: any) => isCreature(c) && !c.tapped);
          const card = (id: string) => visible(v).find((c: any) => c.id === id);
          const assignments = input.attackers.filter((a: any) => {
            const c = card(a.attackerId);
            if (!c || !target || !a.validTargetIds.includes(target.id)) return false;
            return !theirs.some((b: any) => Number(b.toughness) > Number(c.power) && Number(b.power) >= Number(c.toughness));
          }).map((a: any) => ({ attackerId: a.attackerId, targetId: target.id }));
          return { type: "chooseAttackers", output: { type: "declareAttackers", assignments } };
        }
        case "chooseBlockers": {
          attacks += input.attackers.length;
          // block when the blocker survives, or chump when the hit would leave the bot at 4 or less
          const card = (id: string) => visible(v).find((c: any) => c.id === id);
          const myLife = v.players.find((p: any) => p.id === myId)?.life ?? 20;
          const incoming = input.attackers.reduce((n: number, a: any) => n + Number(card(a.attackerId)?.power ?? 0), 0);
          const used = new Set<string>(), assignments: any[] = [];
          if (!input.error) for (const a of input.attackers) {
            const att = card(a.attackerId);
            const b = a.validBlockerIds.find((id: string) => !used.has(id) && Number(card(id)?.toughness) > Number(att?.power))
              ?? (myLife - incoming <= 4 ? a.validBlockerIds.find((id: string) => !used.has(id)) : undefined);
            if (b) { used.add(b); assignments.push({ blockerId: b, attackerId: a.attackerId }); }
          }
          return { type: "chooseBlockers", output: { type: "declareBlockers", assignments } };
        }
        case "chooseBoardTargets": {
          // pump spells and friendly auras on its own things, everything else at the opponent's
          const txt = `${prompt.sourceCard?.text ?? ""} ${prompt.sourceAbilityText ?? ""} ${input.presentation?.title ?? ""}`;
          const friendly = /gets \+|\+\d+\/\+\d+|gains? |untap|enchant land|prevent|regenerate|return target creature card/i.test(txt) && !/-\d+\/-\d+|destroy|damage to any|deals? \d+ damage/i.test(txt);
          const owner = friendly ? myId : oppId;
          const side = input.candidates.filter((t: any) => t.id === owner || visible(v).find((c: any) => c.id === t.id)?.controllerId === owner);
          const pool = side.length ? side : input.candidates;
          const chosen = pool.slice(0, Math.max(1, input.minTargets));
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
          const ids = input.cards.map((c: any) => c.id);
          return { type: "scry", output: { type: "scryDecision", zoneCardIds: input.zones.map((z: string) => z === "libraryTop" ? ids : []) } };
        }
        case "revealCards": if (/attack declaration invalid/i.test(input.presentation?.title ?? "")) { refused++; note("attack refused, declared again"); } return { type: "revealCards", output: { type: "revealCardsAcknowledged" } };
        case "diceRolled": return { type: "diceRolled", output: { type: "diceRolledAcknowledged" } };
        default: return null;
      }
    }

    const engine = await createForgeEngine({
      onState(state: any) {
        const v = state.gameView; last = v;
        if (!myId) { myId = v.players.find((p: any) => p.isHuman)?.id; oppId = v.players.find((p: any) => !p.isHuman)?.id; }
        for (const c of visible(v)) if (/unsupported/i.test(c.text || "")) unsupported.add(c.identity.name);
        for (const s of v.stack ?? []) if (curseNames.some((n) => JSON.stringify(s).includes(n))) curseSeen.add(s.id);
        for (const s of v.stack ?? []) {
          if (stackSeen.has(s.id)) continue;
          stackSeen.add(s.id);
          const js = JSON.stringify(s);
          const w = watched.find((n) => js.includes(n));
          if (w) { note(`trigger: ${w}`); if (process.env.RW_EFFECTS) watching ??= { name: w, id: s.id, was: table(v) }; }
        }
        // RW_EFFECTS=1: what changed on the table once a relic's trigger had resolved
        if (watching && !(v.stack ?? []).some((s: any) => s.id === watching!.id)) {
          const now: any = table(v), d = ["mine", "theirs"].map((side, i) => Object.keys(now[i]).filter((k) => now[i][k] !== watching!.was[i][k]).map((k) => `${side} ${k} ${now[i][k] - watching!.was[i][k] > 0 ? "+" : ""}${now[i][k] - watching!.was[i][k]}`)).flat().join(", ");
          note(`effect of ${watching.name}: ${d || "no change in life, tokens, hand, library"}`);
          watching = null;
        }
        for (const c of zone(v, myId, "battlefield").concat(zone(v, oppId, "battlefield"))) {
          if (c.visibility === "visible" && c.identity.isToken) { const f = tokenFace(c); tokensSeen.set(`${c.identity.name} ${c.basePower}/${c.baseToughness} ${c.color}${f?.kind === "print" ? ` #${f.num}` : ""}`, f ? `${f.kind} ${f.name} ${f.set}` : "NO PICTURE"); }
          if (c.visibility !== "visible" || !isCreature(c)) continue;
          const info = cardInfo(c.identity?.name ?? "");
          if (!info || info.power == null || c.power == null) continue;
          const dp = Number(c.power) - Number(info.power), dt = Number(c.toughness) - Number(info.toughness);
          if ((dp || dt) && !c.counters?.length) note(`${c.controllerId === myId ? "mine" : "theirs"} ${(c.types ?? []).concat(c.subtypes ?? []).filter((t: string) => /vampire|zombie|werewolf|wolf/i.test(t)).join("/") || "other"} ${dp >= 0 ? "+" : ""}${dp}/${dt >= 0 ? "+" : ""}${dt}`);
          if (c.counters?.length) note(`${c.controllerId === myId ? "mine" : "theirs"} counters`);
        }
        // tokens on the table before anyone has played a card (start-of-duel relics and curses)
        if (v.turn === 1 && !tokensAtStart.has(opp.id)) { const n = (o: string) => zone(v, o, "battlefield").filter((c: any) => c.identity?.isToken).length; if (n(myId) + n(oppId)) { tokensAtStart.add(opp.id); note(`tokens at the start: mine ${n(myId)}, theirs ${n(oppId)}`); } }
        if (v.gameOver) finish({ won: v.winnerId ? v.winnerId === myId : null });
      },
      onPrompt(prompt: any) {
        asked = prompt;
        if (prompt.input.type === "gameOver") return finish({ won: last?.winnerId ? last.winnerId === myId : null });
        if (prompt.input.type === "revealCards" && /removed/i.test(prompt.input.presentation?.title ?? "")) unsupported.add(prompt.input.presentation.title);
        const action = decide(prompt);
        answered = action;
        if (!action) return finish({ note: "unhandled prompt " + prompt.input.type });
        try { engine.respond(prompt.promptId, action); } catch (e) { finish({ note: "respond failed " + e }); }
      },
      onError(error: any) { console.log("ENGINE ERROR", error?.message ?? error); },
      onEvent(event: string, payload: any) {
        const t = String(payload?.text ?? "");
        if (event === "forge:log" && /unsupported|could not find/i.test(t)) unsupported.add(t.trim().slice(0, 120));
      },
    });
    const assets = (await engine.buildAssets([me, ai])) + frames;
    await engine.startGame({ deck: me, opponentDecks: [ai], startingLife: 20, forgeAssets: assets } as any);
    setTimeout(() => finish({ note: `timeout; last prompt ${asked?.input.type} for ${asked?.sourceCard?.identity?.name ?? "-"}: ${JSON.stringify(asked?.input).slice(0, 500)} -> ${JSON.stringify(answered?.output).slice(0, 300)}` }), maxSeconds * 1000);
  });
}

for (const opp of opps) console.log(`${opp.name} [${opp.tier}]: ${deckSize(opp.deck)} cards, ${opp.life} life${opp.curses.length ? ", seat " + opp.curses.map((c) => c.name).join(", ") : ""}`);
for (const ch of chars) {
  for (const opp of opps) {
    const rs: Result[] = [];
    for (let g = 0; g < games; g++) rs.push(await playOne(ch, opp));
    const wins = rs.filter((r) => r.won).length;
    const start = startingLifeOf({ baseLife: 20, relics: ch.starterRelic ? [ch.starterRelic] : [] });
    console.log(`${ch.name} vs ${opp.name}: ${wins}/${games} wins | games: ${rs.map((r) => `${r.won ? "W" : r.won === false ? "L" : "-"} t${r.turns} ${r.myLife}/${start} atk${r.attacks}${r.note ? " " + r.note : ""}`).join(", ")}` +
      `${rs.some((r) => r.unsupported.length) ? " | UNSUPPORTED " + [...new Set(rs.flatMap((r) => r.unsupported))].join("; ") : ""}` +
      `${opp.curses?.length ? " | curse triggers " + rs.map((r) => r.curseTriggers).join("/") : ""}`);
  }
}
if (evidence.size) console.log("evidence:", Object.fromEntries([...evidence].sort((a, b) => b[1] - a[1])));
if (tokensSeen.size) console.log("tokens and their pictures:", Object.fromEntries(tokensSeen));
process.exit(0);
