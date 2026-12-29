// Two-Headed Giant on our own engine build (engine/patch.mjs): two people (simple bots) and two AIs, one life total per team.
// Every update must show equal life for teammates, nobody may be offered their partner as an attack target, no AI may attack
// its partner, and both partners must win or lose together.
// Run: node test/team-check.ts [games=4] [at once=2]     RW_ENGINE=<folder with forgeharness.js and forgeharness.js.wasm>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createForgeEngine } from "@manabrew/forge-wasm";
import { toForgeDeck } from "../src/decks.ts";
import { INNISTRAD } from "../src/planes/innistrad.ts";

const games = Number(process.argv[2] ?? 4), atOnce = Number(process.argv[3] ?? 2), LIFE = 30, SECONDS = 240;
const dir = process.env.RW_ENGINE ? path.resolve(process.env.RW_ENGINE) : "";
if (!dir || !fs.existsSync(path.join(dir, "forgeharness.js.wasm"))) throw new Error("Set RW_ENGINE to the folder of the engine build");
// the package's worker, with two AI seats and teams in the request
const src = fs.readFileSync(path.resolve("node_modules/@manabrew/forge-wasm/forge-engine.worker.js"), "utf8");
const at = src.indexOf("async function startMultiplayerGame");
const one = (s: string, a: string, b: string) => { if (s.split(a).length !== 2) throw new Error("the worker changed: " + a); return s.replace(a, () => b); };
let tail = one(src.slice(at), "ai: false,", "ai: index % 2 === 1, team: index % 2,");
tail = one(tail, "players: decks.map(", "sharedTeamLife: true, players: decks.map(");
const worker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rw-team-")), "worker.js");
fs.writeFileSync(worker, src.slice(0, at) + tail);

const isCreature = (c: any) => (c.types ?? []).some((t: string) => /creature/i.test(t));
const isLand = (c: any) => /land/i.test((c?.types ?? []).join());
const team = (v: any, id: string) => v.players.findIndex((p: any) => p.id === id) % 2;

function play(n: number): Promise<{ text: string; wrong: string[]; attacks: number }> {
  return new Promise(async (resolve) => {
    const views = new Map<string, any>(), tried = new Set<string>(), wrong = new Set<string>();
    let done = false, attacks = 0, latest: any = null;
    const finish = (why: string, ok: boolean) => {
      if (done) return;
      done = true;
      const v = latest;
      if (!ok) wrong.add(why);
      const lost = (v?.players ?? []).map((p: any) => p.status === "lost" || p.life <= 0);
      if (ok && v && !(lost[0] === lost[2] && lost[1] === lost[3] && lost[0] !== lost[1])) wrong.add("the partners didn't end together: " + v.players.map((p: any) => `${p.name} ${p.status}`).join(", "));
      engine.dispose();
      resolve({ text: `game ${n}: ${why}, turn ${v?.turn}, ${v?.players.map((p: any) => `${p.name} ${p.life} ${p.status}`).join(" | ")}, over ${v?.gameOver}, winner ${v?.winnerId ?? "-"}, seen ${attacks} attackers`, wrong: [...wrong], attacks });
    };
    const decide = (p: any, v: any): any => {
      const i = p.input, cards = v.zones.flatMap((z: any) => z.cards), card = (id: string) => cards.find((c: any) => c.id === id), me = p.decidingPlayerId, mine = team(v, me);
      const enemy = (t: any) => team(v, v.players.some((x: any) => x.id === t.id) ? t.id : card(t.id)?.controllerId) !== mine;
      switch (i.type) {
        case "mulligan": return { type: "mulliganDecision", keep: true };
        case "chooseAction": {
          const can = v.activePlayerId === me && /main/.test(v.step) && !v.stack.length ? i.actions.filter((x: any) => x.type === "cast" && !tried.has(v.turn + x.cardId)) : [];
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
        case "chooseNumber": return { type: "numberDecision", chosenNumber: i.max ?? i.min };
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
        if (a.life !== c.life || b.life !== d.life) wrong.add(`life not shared: ${v.players.map((p: any) => p.life).join(", ")}`);
        if (a.teamNumber !== undefined && (a.teamNumber !== c.teamNumber || a.teamNumber === b.teamNumber)) wrong.add("teams reported wrongly");
        // an AI's creature attacking its partner
        for (const x of v.zones.flatMap((z: any) => z.cards)) { const t = x.attackingPlayerId ?? x.attacking?.targetId; if (t && v.players.some((p: any) => p.id === t) && team(v, t) === team(v, x.controllerId)) wrong.add("a creature attacks its own team"); }
        if (v.gameOver) setTimeout(() => finish("game over", true), 1000);
      },
      onPrompt(p: any, slot?: string) {
        if (p.input.type === "gameOver") return void setTimeout(() => finish("game over", true), 1000);
        const output = decide(p, views.get(slot ?? "local"));
        if (!output) return finish("no answer for " + p.input.type, false);
        try { engine.respond(p.promptId, { type: p.input.type, output } as any, slot); } catch (e) { finish("respond failed " + e, false); }
      },
      onError(e: any) { console.log("ENGINE ERROR", e?.message ?? JSON.stringify(e)); },
      onEvent(e: string, x: any) { if (e === "game:forced_end") finish("forced end " + JSON.stringify(x), false); },
    } as any);
    setTimeout(() => finish("not finished in time", false), SECONDS * 1000);
    const pool = INNISTRAD.commonEnemies, deck = (k: number) => toForgeDeck(pool[(n + k) % pool.length].deck);
    await engine.startMultiplayerGame({ decks: [deck(0), deck(1), deck(2), deck(3)], playerNames: ["You", "AI One", "Friend", "AI Two"], enginePlayerIndex: 0, startingLife: LIFE } as any);
  });
}

let next = 0, bad = 0;
await Promise.all(Array.from({ length: atOnce }, async () => {
  while (next < games) { const r = await play(next++); console.log(r.text); for (const w of r.wrong) { bad++; console.log("   PROBLEM:", w); } }
}));
console.log(bad ? `${bad} PROBLEMS` : `teams OK: ${games} games`);
process.exit(bad ? 2 : 0);
