// The test player: plays one duel in Node against Forge's AI, about as well as a careful beginner. It mulligans hands
// without a workable number of lands, plays a land and then its most expensive spells, keeps counterspells for the
// enemy's turn, aims removal at the biggest creature it can kill (burn goes to the head when nothing else is there),
// makes good blocks and trades, and attacks when it's safe or lethal. A person still plays better.
// Used by encounter-check.ts (one fight) and winrate.ts (whole planes).
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck, type Decklist } from "../src/decks.ts";
import { relicSetup, type Loadout, type Relic } from "../src/relics.ts";
import { cardInfo } from "../src/cards.ts";
import { tokenFace } from "../src/tokens.ts";

export interface Opponent { id: string; name: string; tier: string; life: number; deck: Decklist; curses: Relic[] }
const visible = (v: any) => v.zones.flatMap((z: any) => z.cards.filter((c: any) => c.visibility === "visible"));
const zone = (v: any, owner: string, k: string) => v.zones.find((z: any) => z.ownerId === owner && z.zone === k)?.cards ?? [];
const size = (c: any) => Number(c?.power ?? 0) + Number(c?.toughness ?? 0);
const REMOVAL = /destroy target (?!artifact|enchantment|land)|exile target (?!card)|return target creature to|enchanted creature|target creature/i;
/** What to put back after a mulligan: spare lands, then the most expensive cards. */
const putBackFirst = (id: string, v: any) => { const c = visible(v).find((x: any) => x.id === id); return /land/i.test((c?.types ?? []).join(" ")) ? 4.5 : cardInfo(c?.identity?.name ?? "")?.cmc ?? 0; };
const isCreature = (c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t));

export interface Result { won: boolean | null; turns: number; myLife: number; oppLife: number; unsupported: string[]; curseTriggers: number; attacks: number; /** Creatures on both sides and the bot's lands and hand when the duel ended. */ theirBoard: string[]; myBoard: string[]; myLands: number; myHand: number; note?: string }

export const tokensSeen = new Map<string, string>(), tokensAtStart = new Set<string>();
export const evidence = new Map<string, number>();
const note = (k: string) => evidence.set(k, (evidence.get(k) ?? 0) + 1);

export function playOne(opp: Opponent, myDeck: Decklist, meL: Loadout, maxSeconds: number): Promise<Result> {
  return new Promise(async (resolve) => {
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
    const boards = () => {
      const on = (o: string) => (last ? zone(last, o, "battlefield") : []), names = (o: string) => on(o).filter(isCreature).map((c: any) => c.identity?.name ?? "?");
      return { theirBoard: names(oppId), myBoard: names(myId), myLands: on(myId).filter((c: any) => /land/i.test((c.types ?? []).join(" "))).length, myHand: last ? zone(last, myId, "hand").length : 0 };
    };
    const finish = (r: Partial<Result>) => {
      if (done) return;
      done = true;
      const mine = last?.players.find((p: any) => p.id === myId), them = last?.players.find((p: any) => p.id === oppId);
      engine.dispose();
      resolve({ won: null, turns: last?.turn ?? 0, myLife: mine?.life ?? -1, oppLife: them?.life ?? -1, unsupported: [...unsupported], curseTriggers: curseSeen.size, attacks, ...boards(), ...r });
    };

    function decide(prompt: any): any {
      const input = prompt.input, v = last;
      if (v && v.turn !== refusedTurn) { refusedTurn = v.turn; refused = 0; }
      switch (input.type) {
        case "mulligan": {
          const lands = input.handCardIds.filter((id: string) => /land/i.test((visible(v).find((c: any) => c.id === id)?.types ?? []).join(" "))).length;
          return { type: "mulligan", output: { type: "mulliganDecision", keep: (input.mulliganCount ?? 0) >= 2 || (lands >= 2 && lands <= 5) } };
        }
        case "mulliganPutBack": return { type: "mulliganPutBack", output: { type: "mulliganPutBackDecision", cardIds: [...input.handCardIds].sort((a: string, b: string) => putBackFirst(b, v) - putBackFirst(a, v)).slice(0, input.count) } };
        case "chooseAction": {
          const info = (a: any) => cardInfo(visible(v).find((c: any) => c.id === a.cardId)?.identity?.name ?? "");
          const casts = input.actions.filter((a: any) => a.type === "cast" && (tries.get(`${v?.turn}|${a.cardId}`) ?? 0) < 2);
          const mainOfMine = v && v.activePlayerId === myId && (v.step === "main1" || v.step === "main2") && !v.stack.length;
          const isCounter = (a: any) => /counter target/i.test(info(a)?.text ?? "") && !/creature/i.test(info(a)?.type ?? "");
          const top = v?.stack?.[v.stack.length - 1];
          const theirCreatures = zone(v, oppId, "battlefield").filter(isCreature), myCreatures = zone(v, myId, "battlefield").filter(isCreature);
          // a removal spell without an enemy creature would have to hit the bot's own; a pump needs a creature to pump
          const sensible = (a: any) => {
            const c = info(a), t = c?.text ?? "";
            if (!c || /creature/i.test(c.type)) return true;
            if (isCounter(a)) return false;
            if (/destroy all creatures/i.test(t)) return theirCreatures.length >= myCreatures.length + 2;
            if (/target creature gets \+|enchanted creature gets \+|creatures you control (get|gain)/i.test(t)) return myCreatures.length > (/creatures you control/i.test(t) ? 1 : 0) && v.step === "main1";
            if (REMOVAL.test(t) && !/any target|target player|target opponent/i.test(t)) return theirCreatures.length > 0;
            return true;
          };
          const land = casts.find((a: any) => /land/i.test(info(a)?.type ?? "") || /\b(plains|island|swamp|mountain|forest)\b/i.test(String(a.label || "")));
          const spells = casts.filter(sensible).sort((a: any, b: any) => (info(b)?.cmc ?? 0) - (info(a)?.cmc ?? 0));
          const act = process.env.RW_ACTIVATE ? input.actions.find((a: any) => a.type === "activateAbility" && !a.isManaAbility && (tries.get(`${v?.turn}|${a.cardId}`) ?? 0) < 1) : null;
          const pick = mainOfMine ? land ?? spells[0] ?? act : top && top.controllerId !== myId ? casts.find(isCounter) : null;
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
          // everything when it's lethal even if every untapped creature of theirs stops one of the biggest
          const able = input.attackers.filter((a: any) => target && a.validTargetIds.includes(target.id));
          const power = able.map((a: any) => Number(card(a.attackerId)?.power ?? 0)).sort((x: number, y: number) => y - x);
          const through = power.slice(theirs.length).reduce((n: number, x: number) => n + x, 0);
          if (able.length && through >= (v.players.find((p: any) => p.id === oppId)?.life ?? 99)) return { type: "chooseAttackers", output: { type: "declareAttackers", assignments: able.map((a: any) => ({ attackerId: a.attackerId, targetId: target.id })) } };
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
              ?? a.validBlockerIds.find((id: string) => !used.has(id) && Number(card(id)?.power) >= Number(att?.toughness) && size(card(id)) <= size(att)) // a fair trade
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
          const dmg = Number(txt.match(/deals? (\d+) damage/i)?.[1] ?? 0);
          const seen = (t: any) => visible(v).find((c: any) => c.id === t.id);
          const killable = (t: any) => { const c = seen(t); return !!c && isCreature(c) && dmg > 0 && Number(c.toughness) - Number(c.damage ?? 0) <= dmg; };
          const worth = (t: any) => { const c = seen(t); return !c ? (dmg && !side.some(killable) ? 50 : -1) : size(c) + (killable(t) ? 20 : 0); };
          const pool = [...(side.length ? side : input.candidates)].sort((a: any, b: any) => worth(b) - worth(a));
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

