// What enemies start with and what elites and bosses get each turn (run.ts HEAD_START, enemyRelics): against a player who only passes,
// a land and no creature in play when the duel begins; elites and bosses draw an extra card each turn while more than ten cards are
// left in their library and none after that, and sometimes play two lands in a turn; ordinary enemies do neither.
// Run: node test/start-check.ts [at once=6] [enemy ids]
import { createForgeEngine } from "@manabrew/forge-wasm";
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { toForgeDeck } = await import("../src/decks.ts");
const { PLANES, enemiesOf } = await import("../src/planes/index.ts");
const { relicSetup } = await import("../src/relics.ts");
const R = await import("../src/run.ts");
const only = process.argv[3], all = PLANES.flatMap(enemiesOf), foes = [...all.filter((e) => e.tier !== "common"), ...all.filter((e) => e.tier === "common").slice(0, 2)].filter((e) => !only || only.split(",").includes(e.id));
type Turn = { from: number; to: number; lands: Set<string> };

function watch(e: (typeof all)[number]): Promise<{ text: string; wrong: string[]; two: number }> {
  return new Promise(async (resolve) => {
    const wrong: string[] = [], turns = new Map<number, Turn>(), found = new Set<string>(), known = new Set<string>();
    let v: any = null, done = false, atStart: string[] | null = null, before = 0;
    const end = (why: string) => {
      if (done) return;
      done = true; clearTimeout(timer); engine.dispose();
      const strong = e.tier !== "common", late4 = R.enemyRelics(e).some((x) => x.id === "rivals_hunger"), list = [...turns.values()].slice(0, why === "enough" ? -1 : undefined);
      // cards drawn in the draw step only (a deck's own card draw comes later in the turn)
      const draws = list.map((t, i) => ({ more: strong && (!late4 || i + 1 >= 4) ? 1 : 0, had: t.from, n: t.from - t.to })), early = draws.filter((d) => d.had > 11 + (e.id === "sidisi" ? 1 : 0)), late = draws.filter((d) => d.had <= 10 && d.had > 1);
      const own = e.id === "griselbrand" || e.id === "sidisi" ? 1 : 0, buys = e.id === "erebos", // (Sidisi puts one into her graveyard each upkeep; Erebos can pay for cards at any time)
        two = list.filter((t) => t.lands.size > 1).length;
      if (!atStart) wrong.push("never began"); else if (atStart.length) wrong.push("creatures in play at the start: " + atStart.join());
      if (early.length < 3) wrong.push("too few turns: " + why);
      if (early.some((d) => (buys ? d.n < 1 + d.more : d.n !== 1 + own + d.more))) wrong.push("draws " + early.map((d) => d.n));
      if (late.some((d) => (buys ? d.n < 1 : d.n !== 1 + own))) wrong.push("draws with a small library " + late.map((d) => d.n));
      const ramps = e.deck.cards.some((c) => ["Harrow", "Growth Spasm", "Ondu Giant"].includes(c.name)); // (these put a second land into play themselves)
      if (late4 && !ramps && list.slice(0, 3).some((t) => t.lands.size > 1)) wrong.push("two lands in a turn before its fourth");
      if (!strong && two) wrong.push("an ordinary enemy played two lands in a turn");
      resolve({ text: `${e.tier} ${e.name}: draws ${early.map((d) => d.n).join("")}${late.length ? " then " + late.map((d) => d.n).join("") : ""}, turns with two lands ${two} of ${list.length}`, wrong, two });
    };
    const timer = setTimeout(() => end("time is up"), 50000);
    const engine = await createForgeEngine({
      onState(s: any) {
        v = s.gameView;
        const foe = v.players.find((p: any) => !p.isHuman), field = v.zones.filter((z: any) => z.zone === "battlefield").flatMap((z: any) => z.cards).filter((c: any) => c.controllerId === foe.id);
        const library = v.zones.find((z: any) => z.zone === "library" && z.ownerId === foe.id)?.count ?? 0;
        if (v.turn === 1 && v.activePlayerId !== foe.id) atStart = field.filter((c: any) => c.types.includes("Creature")).map((c: any) => c.identity.name);
        const fresh = field.filter((c: any) => c.types.includes("Land") && !known.has(c.id));
        for (const c of fresh) known.add(c.id);
        if (v.turn > 1 && v.activePlayerId === foe.id) {
          let t = turns.get(v.turn);
          if (!t) turns.set(v.turn, (t = { from: before, to: library, lands: new Set() }));
          if (["untap", "upkeep", "draw"].includes(v.step)) { for (const c of fresh) found.add(v.turn + c.id); t.to = library + [...found].filter((x) => x.startsWith(v.turn + "engine")).length; } // (lands it searched for weren't drawn)
          for (const c of fresh) t.lands.add(c.id);
        } else before = library;
        if (v.turn > 24) end("enough");
        if (v.gameOver) end("over");
      },
      onPrompt(p: any) {
        const i = p.input, say = (output: any) => { try { engine.respond(p.promptId, { type: i.type, output } as any); } catch {} };
        switch (i.type) {
          case "mulligan": return say({ type: "mulliganDecision", keep: true });
          case "chooseAction": return say({ type: "pass", exhaustStack: false });
          case "chooseAttackers": return say({ type: "declareAttackers", assignments: [] });
          case "chooseBlockers": return say({ type: "declareBlockers", assignments: [] });
          case "chooseCards": return say({ type: "chooseCardsDecision", chosenCardIds: i.cards.slice(0, i.min).map((c: any) => c.id) });
          case "chooseBoolean": return say({ type: "decision", value: false });
          case "revealCards": return say({ type: "revealCardsAcknowledged" });
          case "gameOver": return end("over");
          default: end("asked " + i.type);
        }
      },
      onError(x: any) { wrong.push("engine error: " + (x?.message ?? x)); },
    } as any);
    const { frames, myCommanders, aiCommanders } = relicSetup({ baseLife: 900, relics: [] }, { baseLife: 40, relics: R.enemyRelics(e), ...R.HEAD_START });
    const mine = { ...toForgeDeck({ name: "forests", cards: [{ name: "Forest", count: 60, setCode: "LEA" }] } as any), format: "commander", commanders: myCommanders }, ai = { ...toForgeDeck(e.deck), format: "commander", commanders: aiCommanders };
    await engine.startGame({ deck: mine, opponentDecks: [ai], startingLife: 20, forgeAssets: (await engine.buildAssets([mine, ai] as any)) + frames } as any);
  });
}
if (!process.env.RW_PART) { // the duels run in helper processes: node can hang on leaving after many engines, so they're closed from here
  const { spawn } = await import("node:child_process"), n = Math.min(4, foes.length);
  const texts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise<string>((res) => {
    const p = spawn(process.execPath, ["test/start-check.ts", "2", foes.filter((_, i) => i % n === k).map((e) => e.id).join()], { env: { ...process.env, RW_PART: "1" }, stdio: ["ignore", "pipe", "inherit"] });
    let t = "";
    const over = () => { p.kill(); res(t); }, late = setTimeout(() => { t += "PROBLEM: a helper took too long"; over(); }, 240000);
    p.stdout.on("data", (d) => { t += d; if (/^(start OK|\d+ PROBLEMS)$/m.test(t)) { clearTimeout(late); over(); } });
    p.on("exit", () => { clearTimeout(late); res(/^(start OK|\d+ PROBLEMS)$/m.test(t) ? t : t + "PROBLEM: a helper stopped early"); });
  })));
  const all = texts.join("\n").split("\n").filter((l) => l && !/^(start OK|\d+ PROBLEMS)/.test(l)), wrong = all.filter((l) => /PROBLEM/.test(l)).length;
  console.log(all.join("\n") + "\n" + (wrong ? `${wrong} PROBLEMS` : "start OK"));
  process.exit(wrong ? 1 : 0);
}
let next = 0, bad = 0, two = 0;
await Promise.all(Array.from({ length: Number(process.argv[2] ?? 6) }, async () => { while (next < foes.length) { const r = await watch(foes[next++]); two += r.two; console.log(r.text); for (const w of r.wrong) { bad++; console.log("   PROBLEM:", w); } } }));
if (!two) { bad++; console.log("PROBLEM: nobody ever played two lands in a turn"); }
console.log(bad ? `${bad} PROBLEMS` : "start OK");
await new Promise((r) => setTimeout(r, 2000)); // the engines' workers have to be gone, or leaving can hang
process.exit(bad ? 1 : 0);
