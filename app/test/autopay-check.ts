// Auto-pay (src/autopay.ts) picks the least flexible lands: first by itself, then in a real duel with the rules engine.
// Run: node test/autopay-check.ts
import { createForgeEngine } from "@manabrew/forge-wasm";
import { nextTap } from "../src/autopay.ts";
import { cardInfo } from "../src/cards.ts";
import { toForgeDeck } from "../src/decks.ts";

const problems: string[] = [];
const check = (ok: boolean, s: string) => { console.log(ok ? "ok      " : "PROBLEM ", s); if (!ok) problems.push(s); };

// ---- by itself: each letter is an ability of its own, "2" is {C}{C}
const LANDS: Record<string, string> = { Plains: "W", Island: "U", Tundra: "WU", Scrubland: "WB", Wastes: "CWU", Tower: "WUBRG", Bird: "WUBRG", Ring: "2" };
function pays(cost: string, lands: string[], hand: string[] = []): string[] {
  const left = [...lands.entries()], pool: Record<string, number> = {}, tapped: string[] = [];
  for (;;) {
    const actions = left.flatMap(([i, n]) => [...LANDS[n]].map((c) => ({ id: `${i}:${c}`, type: "activateManaAbility", cardId: String(i), cost: "{T}", producedMana: c === "2" ? [{ color: "C", amount: 2 }] : [{ color: c, amount: 1 }] })));
    const id = nextTap({ manaCost: cost, actions }, { pool, hand, card: (x) => ({ creature: lands[+x] === "Bird", text: lands[+x] === "Wastes" ? "{T}: Add {W} or {U}. This land deals 1 damage to you." : "" }) });
    if (!id) return tapped.sort();
    const [i, c] = id.split(":"), mana = c === "2" ? "C" : c;
    tapped.push(lands[+i] + (c === "2" ? "" : ">" + c));
    pool[mana] = (pool[mana] ?? 0) + (c === "2" ? 2 : 1);
    left.splice(left.findIndex(([x]) => x === +i), 1);
  }
}
function same(what: string, got: string[], want: string[]) {
  const ok = got.join() === [...want].sort().join();
  check(ok, `${what}: ${got.join(", ") || "left to Forge"}${ok ? "" : ` (expected ${want.join(", ")})`}`);
}
// (when only sources of one kind are left, Forge finishes the payment: any of them is right)
same("{W}, dual played first", pays("{W}", ["Tundra", "Plains"]), ["Plains>W"]);
same("{1}{W}", pays("{1}{W}", ["Tundra", "Plains", "Scrubland", "Plains"]), ["Plains>W", "Plains>W"]);
same("{W}{U}, the dual is needed", pays("{W}{U}", ["Tundra", "Plains", "Plains", "Scrubland"]), ["Plains>W", "Tundra>U"]);
same("{2}{U}, only the dual makes blue", pays("{2}{U}", ["Tundra", "Plains", "Plains", "Scrubland"]), ["Plains>W", "Plains>W", "Tundra>U"]);
same("{1}, blue still wanted by the hand", pays("{1}", ["Island", "Plains"], ["{U}{U}"]), ["Plains>W"]);
same("{1}, white still wanted by the hand", pays("{1}", ["Plains", "Island"], ["{1}{W}"]), ["Island>U"]);
same("{1}{W}, Tower and Bird last", pays("{1}{W}", ["Bird", "Tower", "Tundra", "Plains"]), ["Plains>W", "Tundra>W"]);
same("{2}{W} with a Ring", pays("{2}{W}", ["Tundra", "Plains", "Ring", "Island"]), ["Plains>W", "Ring"]);
same("{1}{U}, a pain land gives its colourless side", pays("{1}{U}", ["Wastes", "Island", "Bird"]), ["Island>U", "Wastes>C"]);
same("{W/U}{W/U}", pays("{W/U}{W/U}", ["Tundra", "Island", "Plains"]), ["Island>U", "Plains>W"]);
same("{W/P} is Forge's", pays("{W/P}", ["Tundra", "Plains"]), []);
same("can't be paid", pays("{B}", ["Tundra", "Plains"]), []);

// ---- in the engine: white spells only, with old duals (two abilities), a newer dual (one ability) and basics
const LIST: [string, number][] = [["Tundra", 6], ["Glacial Fortress", 4], ["Plains", 9], ["Savannah Lions", 7], ["White Knight", 7], ["Pearled Unicorn", 7]];
const deck = { name: "Duals", cards: LIST.map(([name, count]) => ({ name, count, setCode: cardInfo(name)!.set })) };
let view: any = null, key = "", spell = "", before: string[] = [], tapsLeft = -1, over = false;
const tried = new Set<string>();
const seen = { spells: 0, choice: 0, taps: 0, forge: 0, cancelled: 0, wrong: [] as string[] };
const card = (id: string) => view.zones.flatMap((z: any) => z.cards).find((c: any) => c.visibility === "visible" && c.id === id);
const human = () => view.players.find((p: any) => p.isHuman);
const mine = (z: string) => view.zones.find((x: any) => x.zone === z && x.ownerId === human().id)?.cards ?? [];
const isLand = (c: any) => !!c?.types.includes("Land");
const lands = (): string[] => mine("battlefield").filter((c: any) => isLand(c) && !c.tapped).map((c: any) => c.identity.name);
function end() {
  if (over) return;
  over = true;
  check(seen.spells >= 3 && seen.taps >= 2, `in a duel: ${seen.spells} spells paid, ${seen.taps} lands picked, ${seen.forge} payments left to Forge, ${seen.cancelled} given up`);
  check(seen.choice >= 1, `${seen.choice} of them with both a dual and a Plains to choose from`);
  check(!seen.wrong.length && !seen.cancelled, `no dual tapped while a Plains was free ${seen.wrong.join(" | ")}`);
  console.log(problems.length ? `${problems.length} PROBLEMS` : "autopay OK");
  process.exit(problems.length ? 2 : 0);
}
function answer(i: any): any {
  switch (i.type) {
    case "mulligan": return { type: "mulliganDecision", keep: true };
    case "mulliganPutBack": return { type: "mulliganPutBackDecision", cardIds: i.handCardIds.slice(0, i.count) };
    case "chooseAction": {
      if (spell) { // paid: were duals tapped although a Plains stayed?
        const now = lands(), used = [...before];
        for (const n of now) used.splice(used.indexOf(n), 1);
        if (used.length) {
          seen.spells++;
          if (before.includes("Plains") && before.some((n) => n !== "Plains")) seen.choice++;
          if (used.some((n) => n !== "Plains") && now.includes("Plains")) seen.wrong.push(`${spell}: tapped ${used.join(", ")}, left ${now.join(", ")}`);
        }
        spell = "";
      }
      const casts = view.step === "main1" ? i.actions.filter((a: any) => a.type === "cast" && !tried.has(view.turn + a.cardId)) : [];
      const a = casts.find((x: any) => isLand(card(x.cardId)) && card(x.cardId).identity.name !== "Plains") ?? casts.find((x: any) => isLand(card(x.cardId))) ?? casts[0];
      if (!a) return { type: "pass", exhaustStack: false };
      tried.add(view.turn + a.cardId);
      if (!isLand(card(a.cardId))) { spell = card(a.cardId)?.identity.name ?? "?"; before = lands(); }
      return { type: "act", actionId: a.id };
    }
    case "payManaCost": {
      if (i.canConfirmFromPool) { key = ""; return { type: "pay", auto: false }; }
      const taps = i.actions.filter((a: any) => a.type === "activateManaAbility").length;
      if (key === i.cardId && taps >= tapsLeft) { seen.cancelled++; key = spell = ""; return { type: "cancel" }; }
      key = i.cardId; tapsLeft = taps;
      const id = nextTap(i, {
        pool: human().manaPool ?? {},
        card: (x) => { const c = card(x); return c ? { creature: c.types.includes("Creature"), text: c.text ?? "" } : null; },
        hand: mine("hand").filter((c: any) => c.id !== i.cardId).map((c: any) => cardInfo(c.identity?.name ?? "")?.cost ?? ""),
      });
      if (id) seen.taps++; else seen.forge++;
      return id ? { type: "act", actionId: id } : { type: "pay", auto: true };
    }
    case "chooseAttackers": return { type: "declareAttackers", assignments: [] };
    case "chooseBlockers": return { type: "declareBlockers", assignments: [] };
    case "chooseBoolean": return { type: "decision", value: true };
    case "chooseCards": return { type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, i.min).map((c: any) => c.id) };
    case "revealCards": return { type: "revealCardsAcknowledged" };
    case "diceRolled": return { type: "diceRolledAcknowledged" };
    default: check(false, "unexpected question " + i.type); return end();
  }
}
const engine: any = await createForgeEngine({
  onState(s: any) { view = s.gameView; },
  onError(e: any) { check(false, "engine: " + (e?.message ?? e)); },
  onPrompt(p: any) {
    if (over) return;
    if (p.input.type === "gameOver" || (view?.turn ?? 0) > 18) return end();
    engine.respond(p.promptId, { type: p.input.type, output: answer(p.input) });
  },
} as any);
setTimeout(end, 90000);
const calm = { name: "Calm", cards: [{ name: "Forest", count: 40, setCode: "LEA" }] };
await engine.startGame({ deck: toForgeDeck(deck as any), opponentDecks: [toForgeDeck(calm as any)], startingLife: 20 });
