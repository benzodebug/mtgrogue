// Two-Headed Giant on our own engine build (engine/patch.mjs): two people (simple bots) and two AIs, one life total per team.
// Every update must show equal life for teammates, nobody may be offered their partner as an attack target, no AI may attack
// its partner, both partners must win or lose together, and a team's turn is one turn: both draw (the starting team doesn't),
// both can play a land and cast spells, and the turn after it belongs to the other team.
// With "relics": every relic, curse, boss's signature and plane modifier takes part once (they were made for duels of two), for
// RELIC_TURNS turns each game; the engine mustn't complain and the team's life must start right and stay shared.
// RW_MOD=gold_fever|nothing_wasted: a plane's modifier that counts for each player; both friends must get their token, once a turn, and
// a token's death must not count.
// With "pairs": every pair of elites and every boss with each elite of its plane, as a co-op run seats them, for PAIR_TURNS turns.
// Run: node test/team-check.ts [games=4] [at once=2] [relics|pairs [part=0] [parts=1]]     RW_ENGINE=<folder with forgeharness.js and forgeharness.js.wasm>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { INNISTRAD } from "../src/planes/innistrad.ts";
import { PLANES, enemiesOf } from "../src/planes/index.ts";
import { CHARACTERS } from "../src/characters.ts";
import { neverBlocks, setOf } from "../src/cards.ts";
import { ABUNDANCE, allRelics, seatSetup, type Loadout, type Relic } from "../src/relics.ts";

(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { enemyLife, enemyRelics, HEAD_START } = await import("../src/run.ts");
const pairMode = process.argv[4] === "pairs", relicMode = process.argv[4] === "relics" || pairMode, PAIR_TURNS = 12, part = Number(process.argv[5] ?? 0), parts = Number(process.argv[6] ?? 1), RELIC_TURNS = 9, EACH = 5;
const foesCards = [...new Set(PLANES.flatMap((p) => [p.modifier, ...enemiesOf(p).flatMap((e) => [e.signature, ...(e.curses ?? [])]), ABUNDANCE]).filter((x): x is Relic => !!x))];
const oursCards = allRelics().filter((x) => !foesCards.includes(x) || x.curse).filter((_, i) => i % parts === part), theirCards = foesCards.filter((_, i) => i % parts === part);
const mod = process.env.RW_MOD ? PLANES.map((p) => p.modifier).find((m) => m.id === process.env.RW_MOD)! : null, MOD_TURNS = 14;
const pairs = PLANES.flatMap((p) => [[p.eliteEnemies[0], p.eliteEnemies[1]], ...p.bosses.flatMap((b) => p.eliteEnemies.map((e) => [b, e]))].map((foes) => ({ p, foes }))).filter((_, i) => i % parts === part);
const games = pairMode ? pairs.length : relicMode ? Math.ceil(oursCards.length / (2 * EACH)) : Number(process.argv[2] ?? 4), atOnce = Number(process.argv[3] ?? 2), LIFE = 30, SECONDS = 240;
const dir = process.env.RW_ENGINE ? path.resolve(process.env.RW_ENGINE) : "";
if (!dir || !fs.existsSync(path.join(dir, "forgeharness.js.wasm"))) throw new Error("Set RW_ENGINE to the folder of the engine build");
// the package's worker, with two AI seats and teams in the request
const src = fs.readFileSync(path.resolve("node_modules/@manabrew/forge-wasm/forge-engine.worker.js"), "utf8");
const at = src.indexOf("async function startMultiplayerGame");
const one = (s: string, a: string, b: string) => { if (s.split(a).length !== 2) throw new Error("the worker changed: " + a); return s.replace(a, () => b); };
let tail = one(src.slice(at), "ai: false,", "ai: index > 1, team: Math.floor(index / 2),");
tail = one(tail, "players: decks.map(", "sharedTeamLife: true, players: decks.map(");
const worker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rw-team-")), "worker.js");
fs.writeFileSync(worker, src.slice(0, at) + tail);

const isCreature = (c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t));
const isLand = (c: any) => /land/i.test((c?.types ?? []).join());
const team = (v: any, id: string) => Math.floor(v.players.findIndex((p: any) => p.id === id) / 2);

function play(n: number): Promise<{ text: string; wrong: string[]; attacks: number }> {
  return new Promise(async (resolve) => {
    const views = new Map<string, any>(), tried = new Set<string>(), wrong = new Set<string>(), landsSeen = new Set<string>();
    let done = false, attacks = 0, latest: any = null;
    // per turn: whose team it is, each player's lands played, cards in library at its beginning, attackers seen
    const turns = new Map<number, { team: number; lands: Set<string>; casts: Set<string>; library: number[]; end: number[]; attackers: Set<string> }>();
    const finish = (why: string, ok: boolean) => {
      if (done) return;
      done = true;
      const v = latest;
      if (!ok) wrong.add(why + "; asked last: " + trace.slice(-6).join(" / "));
      const lost = (v?.players ?? []).map((p: any) => p.status === "lost" || p.life <= 0);
      if (ok && v?.gameOver && !(lost[0] === lost[1] && lost[2] === lost[3] && lost[0] !== lost[2])) wrong.add("the partners didn't end together: " + v.players.map((p: any) => `${p.name} ${p.status}`).join(", "));
      engine.dispose();
      if (mod) { judgeMod(); return resolve({ text: `game ${n}: ${why}${note}`, wrong: [...wrong], attacks }); }
      let before: { team: number } | null = null, bothDrew = 0, bothPlayed = 0, together = 0;
      for (const [no, t] of [...turns].sort((x, y) => x[0] - y[0])) {
        if (before && before.team === t.team) wrong.add(`turn ${no} belongs to the same team as the one before`);
        before = t;
        const drew = [0, 1].map((k) => t.library[t.team * 2 + k] - t.end[t.team * 2 + k]);
        if (no === 1 && !relicMode && drew.some(Boolean)) wrong.add("the starting team drew on its first turn");
        if (no > 1 && no < turns.size && drew.some((d) => d < 1) && !relicMode) wrong.add(`turn ${no}: a player of the team didn't draw (${drew})`); else if (no > 1) bothDrew++;
        if (t.lands.size === 2) bothPlayed++;
        if (t.attackers.size === 2) together++;
      }
      if (ok && !relicMode && !bothPlayed) wrong.add("the two of a team never both played a land in one turn");
      note += `, ${turns.size} team turns: both drew in ${bothDrew}, both played a land in ${bothPlayed}, both attacked in ${together}, bots acted at the same time ${asked}`;
      resolve({ text: `game ${n}: ${why}, turn ${v?.turn}, ${v?.players.map((p: any) => `${p.name} ${p.life} ${p.status}`).join(" | ")}, over ${v?.gameOver}, winner ${v?.winnerId ?? "-"}, seen ${attacks} attackers${note}`, wrong: [...wrong], attacks });
    };
    const trace: string[] = [], began0 = Date.now(), put = (t: string) => { trace.push(`${((Date.now() - began0) / 1000).toFixed(1)}s ${latest?.turn} ${latest?.step} ${t}`); };
    const made = new Map<string, number>(), dead = new Map<string, { real: number; token: number }>(), known = new Set<string>();
    let field0 = new Map<string, any>();
    const watchMod = (v: any) => {
      const field = new Map<string, any>(v.zones.filter((z: any) => z.zone === "battlefield").flatMap((z: any) => z.cards).map((c: any) => [c.id, c])), at = (c: any) => `${v.turn}|${c.controllerId}`;
      for (const [id, c] of field0) if (!field.has(id) && isCreature(c)) { const d = dead.get(at(c)) ?? { real: 0, token: 0 }; / Token$/.test(c.identity?.name) ? d.token++ : d.real++; dead.set(at(c), d); }
      for (const [id, c] of field) if (!known.has(id)) { known.add(id); if ((mod!.id === "gold_fever" ? /^Treasure/ : /^Myr/).test(c.identity?.name)) made.set(at(c), (made.get(at(c)) ?? 0) + 1); }
      field0 = field;
    };
    const judgeMod = () => {
      for (const [k, n] of made) if (n > 1) wrong.add(`${mod!.name}: ${n} tokens for ${k}`);
      if (mod!.id === "nothing_wasted") for (const [k, n] of made) if (!dead.get(k)?.real) wrong.add(`a Myr without a nontoken creature dying: ${k} ${n} ${JSON.stringify(dead.get(k))}`);
      const mine = [0, 1].map((i) => [...made.keys()].filter((k) => k.endsWith("|" + latest.players[i].id)).length);
      if (mine.some((n) => !n)) wrong.add(`${mod!.name}: the friends got ${mine}`);
      note += `, ${mod!.name}: turns with a token ${mine} (enemies ${made.size - mine[0] - mine[1]}); turns where only tokens died ${[...dead.values()].filter((d) => d.token && !d.real).length}`;
    };
    let note = "", asked = 0, began = false, want = 0;
    const decide = (p: any, v: any): any => {
      const i = p.input, cards = v.zones.flatMap((z: any) => z.cards), card = (id: string) => cards.find((c: any) => c.id === id), me = p.decidingPlayerId, mine = team(v, me);
      const enemy = (t: any) => team(v, v.players.some((x: any) => x.id === t.id) ? t.id : card(t.id)?.controllerId) !== mine;
      switch (i.type) {
        case "mulligan": return { type: "mulliganDecision", keep: true };
        case "chooseAction": {
          const can = team(v, v.activePlayerId) === mine && /main/.test(v.step) && !v.stack.length ? i.actions.filter((x: any) => x.type === "cast" && !tried.has(v.turn + x.cardId)) : [];
          const a = can.sort((x: any, y: any) => Number(isLand(card(y.cardId))) - Number(isLand(card(x.cardId))))[0];
          if (a) tried.add(v.turn + a.cardId);
          return a ? { type: "act", actionId: a.id } : { type: "pass", exhaustStack: false };
        }
        case "payManaCost": { const k = "pay" + v.turn + i.cardId + i.manaCost; if (tried.has(k + "x")) return { type: "cancel" }; tried.add(tried.has(k) ? k + "x" : k); return { type: "pay", auto: !i.canConfirmFromPool }; }
        case "chooseAttackers": {
          if (i.attackTargets.some((t: any) => !enemy(t))) wrong.add("a player may attack their partner");
          const t = i.attackTargets[n % i.attackTargets.length];
          return { type: "declareAttackers", assignments: i.attackers.filter((a: any) => t && a.validTargetIds.includes(t.id)).map((a: any) => ({ attackerId: a.attackerId, targetId: t.id })) };
        }
        case "chooseBlockers": {
          attacks += i.attackers.length;
          const used = new Set<string>(), assignments: any[] = [];
          for (const a of i.error ? [] : i.attackers) { if (!enemy({ id: a.attackerId })) wrong.add("attacked by the partner"); const b = a.validBlockerIds.find((id: string) => !used.has(id) && Number(card(id)?.toughness) > Number(card(a.attackerId)?.power)); if (b) { used.add(b); assignments.push({ blockerId: b, attackerId: a.attackerId }); } }
          return { type: "declareBlockers", assignments };
        }
        case "chooseBoardTargets": { const foes = i.candidates.filter(enemy); return { type: "boardTargets", chosen: (foes.length >= Math.max(1, i.minTargets) ? foes : i.candidates).slice(0, Math.max(1, i.minTargets)) }; }
        case "chooseBoolean": return { type: "decision", value: true };
        case "chooseCards": return { type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, Math.max(1, i.min)).map((c: any) => c.id) };
        case "chooseFromSelection": return { type: "selectionDecision", chosenIndices: Array.from({ length: Math.max(1, i.minTotal) }, (_, k) => k) };
        case "chooseNumber": return { type: "numberDecision", chosenNumber: Math.min(i.max ?? i.min, Math.max(i.min ?? 0, 2)) };
        case "chooseColor": return { type: "colorDecision", chosenColors: { [i.validColors[0]]: i.amount } };
        case "chooseDamageAssignmentOrder": return { type: "damageAssignmentOrderDecision", orderedBlockerIds: i.blockerIds };
        case "chooseCombatDamageAssignment": return { type: "combatDamageAssignmentDecision", assignments: i.blockerIds.map((id: string, k: number) => ({ assigneeId: id, damage: k ? 0 : i.totalDamage })) };
        case "scry": return { type: "scryDecision", zoneCardIds: i.zones.map((z: string) => (z === "libraryTop" ? i.cards.map((c: any) => c.id) : [])) };
        case "revealCards": return { type: "revealCardsAcknowledged" };
        case "diceRolled": return { type: "diceRolledAcknowledged" };
        case "reorder": return { type: "reorderDecision", orderedIds: i.items.map((x: any) => x.id) };
        default: return null;
      }
    };
    const engine = await createForgeEngine({
      workerUrl: worker, launcherUrl: path.join(dir, "forgeharness.js"), wasmUrl: path.join(dir, "forgeharness.js.wasm"),
      onState(s: any, slot?: string) {
        const v = s.gameView; views.set(slot ?? "local", v); latest = v;
        const [a, b, c, d] = v.players;
        if (a.life !== b.life || c.life !== d.life) wrong.add(`life not shared: ${v.players.map((p: any) => p.life).join(", ")}`);
        if (a.teamNumber !== undefined && (a.teamNumber !== b.teamNumber || a.teamNumber === c.teamNumber)) wrong.add("teams reported wrongly");
        if (v.turn === 1 && (relicMode || mod) && team(v, v.activePlayerId) !== 0) wrong.add("the enemies had the first turn");
        if (v.turn > 0) {
          const zones = (kind: string) => v.players.map((p: any) => v.zones.find((z: any) => z.zone === kind && z.ownerId === p.id)?.count ?? 0);
          let t = turns.get(v.turn);
          if (!t) turns.set(v.turn, (t = { team: team(v, v.activePlayerId), lands: new Set(), casts: new Set(), library: zones("library"), end: [], attackers: new Set() }));
          if (t.team !== team(v, v.activePlayerId)) wrong.add("the turn changed teams halfway");
          t.end = zones("library");
          const field = v.zones.filter((z: any) => z.zone === "battlefield").flatMap((z: any) => z.cards);
          for (const x of field) {
            if (isLand(x) && !landsSeen.has(x.id)) { landsSeen.add(x.id); if (team(v, x.controllerId) === t.team) t.lands.add(x.controllerId); }
            if (x.isAttacking) t.attackers.add(x.controllerId);
          }
        }
        // an AI's creature attacking its partner
        for (const x of v.zones.flatMap((z: any) => z.cards)) { const t = x.attackingPlayerId ?? x.attacking?.targetId; if (t && v.players.some((p: any) => p.id === t) && team(v, t) === team(v, x.controllerId)) wrong.add("a creature attacks its own team"); }
        if (mod) { watchMod(v); if (v.turn > MOD_TURNS) return finish("played enough", true); }
        if (relicMode && v.turn === 1 && !began) { began = true; if (Math.abs(a.life - want) > 6) wrong.add(`the team starts with ${a.life} life instead of ${want}`); }
        if (relicMode && v.turn > (pairMode ? PAIR_TURNS : RELIC_TURNS)) return finish("played enough", true);
        if (v.gameOver) setTimeout(() => finish("game over", true), 1000);
      },
      onPrompt(p: any, slot?: string) {
        if (p.input.type === "gameOver") return void setTimeout(() => finish("game over", true), 1000);
        if (p.input.type === "teamAction") {
          // both are asked at once: the first who wants to act does, a pass is the pass of both
          asked++;
          const seats = ["local", "player-1"], outs = p.team.map((q: any, k: number) => decide(q, views.get(seats[k]) ?? latest));
          const k = asked % 2 && outs[1].type === "act" ? 1 : outs[0].type === "act" ? 0 : outs[1].type === "act" ? 1 : 0;
          put("team " + JSON.stringify(outs[k]) + " stack " + (latest?.stack ?? []).map((x: any) => x.identity?.name).join());
          try { return engine.respond(p.promptId, { type: "chooseAction", output: outs[k], teamPlayer: k } as any, slot); } catch (e) { return finish("respond failed " + e, false); }
        }
        const output = decide(p, views.get(slot ?? "local"));
        put((slot ?? "local") + " " + p.input.type + " " + (p.sourceCard?.identity?.name ?? "") + " " + JSON.stringify(output ?? null).slice(0, 160));
        if (!output) return finish("no answer for " + p.input.type, false);
        try { engine.respond(p.promptId, { type: p.input.type, output } as any, slot); } catch (e) { finish("respond failed " + e, false); }
      },
      onError(e: any) { const t = e?.message ?? JSON.stringify(e); console.log("ENGINE ERROR", t); if (relicMode) wrong.add("engine error: " + t); },
      onEvent(e: string, x: any) { if (e === "game:forced_end") finish("forced end " + JSON.stringify(x), false); },
    } as any);
    setTimeout(() => finish("not finished in time", false), SECONDS * 1000);
    if (pairMode) {
      const { p, foes } = pairs[n], life = foes.reduce((k, e) => k + enemyLife(e, p.ease[e.tier].lifeDelta), 0), every = p.modifier.everySeat ? [p.modifier] : [];
      want = LIFE + 20;
      const setup = seatSetup([0, 1].map((): Loadout => ({ baseLife: want, relics: every, openingCards: 1 })).concat(foes.map((e, k) => ({ baseLife: life, relics: [...(k ? every : [p.modifier]), ...enemyRelics(e)], press: neverBlocks(e.deck), ...HEAD_START }))));
      const all = CHARACTERS.filter((c) => c.deck).map((c) => c.deck!), decks = [all[n % all.length], all[(n + 2) % all.length], foes[0].deck, foes[1].deck].map((d, i) => ({ ...toForgeDeck(d), format: "commander", commanders: setup.commanders[i] }));
      note = ` [${foes.map((e) => e.name).join(" + ")}, ${life} life]`;
      return void (await engine.startMultiplayerGame({ decks, playerNames: ["You", "Friend", "AI One", "AI Two"], enginePlayerIndex: 0, startingLife: LIFE, forgeAssets: (await engine.buildAssets(decks as any)) + setup.frames } as any));
    }
    if (relicMode) {
      const mine = oursCards.slice(n * 2 * EACH, (n + 1) * 2 * EACH), two = [mine.filter((_, i) => i % 2 === 0), mine.filter((_, i) => i % 2)], theirs = [0, 1].map((k) => theirCards.filter((_, i) => i % (2 * games) === 2 * n + k));
      const extra = (rs: Relic[]) => rs.reduce((k, r) => k + (r.startLife ?? 0), 0);
      want = LIFE + extra(two[0]) + extra(two[1]);
      const loadouts: Loadout[] = [...two.map((rs) => ({ baseLife: want - extra(rs), relics: rs, openingCards: 1 })), ...theirs.map((rs) => ({ baseLife: 60, relics: rs, openingLand: true }))], setup = seatSetup(loadouts);
      // decks of all kinds, so that the relics find what they look for
      const all = CHARACTERS.filter((c) => c.deck).map((c) => c.deck!), foes = PLANES.flatMap(enemiesOf).map((e) => e.deck);
      const decks = [foes[(n * 7 + part) % foes.length], foes[(n * 11 + part + 3) % foes.length], foes[(n * 5 + 1) % foes.length], all[n % all.length]].map((d, i) => ({ ...toForgeDeck(d), format: "commander", commanders: setup.commanders[i] }));
      note = ` [${[...two.flat(), ...theirs.flat()].map((r) => r.id).join(" ")}]`;
      const forgeAssets = (await engine.buildAssets(decks as any)) + setup.frames;
      return void (await engine.startMultiplayerGame({ decks, playerNames: ["You", "Friend", "AI One", "AI Two"], enginePlayerIndex: 0, startingLife: LIFE, forgeAssets } as any));
    }
    if (mod) {
      const list = (cards: [string, number][]) => ({ name: "test", cards: cards.map(([name, count]) => ({ name, count, setCode: setOf(name) })) });
      const mine = mod.id === "gold_fever" ? list([["Savannah Lions", 16], ["Plains", 24]]) : list([["Doomed Traveler", 16], ["Savannah Lions", 6], ["Plains", 18]]), foe = mod.id === "gold_fever" ? list([["Forest", 40]]) : list([["Grizzly Bears", 22], ["Forest", 18]]);
      const setup = seatSetup([0, 1, 2, 3].map((i) => ({ baseLife: i < 2 ? 200 : 400, relics: [mod] })));
      const decks = [mine, mine, foe, foe].map((d, i) => ({ ...toForgeDeck(d), format: "commander", commanders: setup.commanders[i] }));
      return void (await engine.startMultiplayerGame({ decks, playerNames: ["You", "Friend", "AI One", "AI Two"], enginePlayerIndex: 0, startingLife: LIFE, forgeAssets: (await engine.buildAssets(decks as any)) + setup.frames } as any));
    }
    const pool = INNISTRAD.commonEnemies, deck = (k: number) => toForgeDeck(pool[(n + k) % pool.length].deck);
    await engine.startMultiplayerGame({ decks: [deck(0), deck(1), deck(2), deck(3)], playerNames: ["You", "Friend", "AI One", "AI Two"], enginePlayerIndex: 0, startingLife: LIFE } as any);
  });
}

let next = Number(process.env.RW_GAME ?? 0), bad = 0; // RW_GAME: begin with this one
await Promise.all(Array.from({ length: atOnce }, async () => {
  while (next < games) { const r = await play(next++); console.log(r.text); for (const w of r.wrong) { bad++; console.log("   PROBLEM:", w); } }
}));
console.log(bad ? `${bad} PROBLEMS` : `teams OK: ${games} games`);
process.exit(bad ? 2 : 0);
