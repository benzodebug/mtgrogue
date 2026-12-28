// Event layer check (Node): diffEvents (src/events.ts) reports exactly what changed between two engine views, so
// the sounds and animations match the rules result. Built from small hand-made views (only the fields it reads).
// Run: node test/events-check.ts
export {};
const { diffEvents, keywordBadges, strikesIn, trackShields, grantedAbilities } = await import("../src/events.ts");

let fails = 0;
const ok = (c: boolean, s: string) => { if (!c) { fails++; console.log("FAIL " + s); } else console.log("ok   " + s); };

const card = (id: string, o: any = {}) => ({ visibility: "visible", id, identity: { name: o.name ?? id, setCode: "LEA", cardNumber: "1", isToken: !!o.token }, types: o.types ?? ["Creature"], controllerId: o.ctl ?? "me", ownerId: o.ctl ?? "me", tapped: !!o.tapped, isAttacking: !!o.att, damage: o.dmg ?? 0, counters: o.counters ?? {}, isTransformed: !!o.tf, keywords: [], power: "2", toughness: "2" });
const view = (o: any = {}) => ({
  turn: o.turn ?? 3, step: o.step ?? "main1", activePlayerId: "me", stack: o.stack ?? [], combatAssignments: o.blocks ?? [],
  players: [{ id: "me", life: o.myLife ?? 20 }, { id: "ai", life: o.aiLife ?? 20 }],
  zones: [
    { zone: "library", ownerId: "me", cards: o.lib ?? [] }, { zone: "hand", ownerId: "me", cards: o.hand ?? [] },
    { zone: "battlefield", ownerId: "me", cards: o.bf ?? [] }, { zone: "graveyard", ownerId: "me", cards: o.gy ?? [] },
    { zone: "exile", ownerId: "me", cards: o.ex ?? [] }, { zone: "battlefield", ownerId: "ai", cards: o.aibf ?? [] },
  ],
}) as any;
const kinds = (ev: any[]) => ev.map((e) => e.kind).sort().join(",");

// who deals combat damage when: [first-strike step, regular step]
{ const s = (...k: string[]) => `${strikesIn(k, "first")},${strikesIn(k, "regular")}`; ok(s("First Strike") === "true,false" && s("Double Strike") === "true,true" && s("First Strike", "Double Strike") === "true,true" && s("Flying") === "false,true", "first strike swings first, double strike twice, others once"); }
// a card drawn
{ const ev = diffEvents(view({ lib: [card("c1")] }), view({ hand: [card("c1")] })); ok(kinds(ev) === "draw" && (ev[0] as any).card === "c1", "draw from the library"); }
// a land played
{ const land = (z: any) => card("l1", { types: ["Land"], ...z }); const ev = diffEvents(view({ hand: [land({})] }), view({ bf: [land({})] })); ok(kinds(ev) === "land", "land from hand to battlefield"); }
// a spell cast from hand, then it resolves into a creature
{
  const s = { id: "s1", sourceId: "c2", controllerId: "me", identity: { name: "Grizzly Bears" }, text: "", targets: [], isCasting: false };
  const e1 = diffEvents(view({ hand: [card("c2")] }), view({ stack: [s] }));
  ok(e1.some((e: any) => e.kind === "cast" && e.fromHand === "c2" && !e.ability), "cast from hand onto the stack");
  const e2 = diffEvents(view({ stack: [s] }), view({ bf: [card("c2")] }));
  ok(e2.some((e: any) => e.kind === "resolve" && !e.countered) && e2.some((e: any) => e.kind === "summon" && e.from === "stack"), "resolves, creature arrives from the stack");
}
// a counterspell resolving counters the spell under it
{
  const bolt = { id: "s1", sourceId: "x", controllerId: "ai", identity: { name: "Lightning Bolt" }, text: "", targets: [], isCasting: false };
  const cs = { id: "s2", sourceId: "y", controllerId: "me", identity: { name: "Counterspell" }, text: "Counter target spell.", targets: [{ kind: "spell", id: "s1" }], isCasting: false };
  const ev = diffEvents(view({ stack: [bolt, cs] }), view({ stack: [] }));
  ok(ev.some((e: any) => e.kind === "resolve" && e.stackId === "s1" && e.countered), "the countered spell is marked countered");
}
// attack, block, damage, death, life
{
  const e1 = diffEvents(view({ bf: [card("a1")] }), view({ bf: [card("a1", { att: true, tapped: true })] }));
  ok(e1.some((e: any) => e.kind === "attack" && e.cards[0] === "a1"), "attackers declared");
  const e2 = diffEvents(view({ bf: [card("a1", { att: true })], aibf: [card("b1", { ctl: "ai" })] }), view({ bf: [card("a1", { att: true })], aibf: [card("b1", { ctl: "ai" })], blocks: [{ blockerId: "b1", attackerId: "a1" }] }));
  ok(e2.some((e: any) => e.kind === "block" && e.blocker === "b1" && e.player === "ai"), "block declared");
  const e3 = diffEvents(view({ bf: [card("a1")], aibf: [card("b1", { ctl: "ai" })] }), view({ bf: [card("a1", { dmg: 1 })], gy: [card("b1", { ctl: "ai" })], aiLife: 17 }));
  ok(e3.some((e: any) => e.kind === "damage" && e.amount === 1) && e3.some((e: any) => e.kind === "die" && e.card === "b1" && e.to === "graveyard") && e3.some((e: any) => e.kind === "life" && e.player === "ai" && e.delta === -3), "damage, death to the graveyard, life loss");
  const e4 = diffEvents(view({ bf: [card("t1", { token: true })] }), view({}));
  ok(e4.some((e: any) => e.kind === "die" && e.token && e.to === "graveyard"), "a token that dies (it vanishes) still counts as dying");
  const e5 = diffEvents(view({ bf: [card("x1")] }), view({ ex: [card("x1")] }));
  ok(e5.some((e: any) => e.kind === "die" && e.to === "exile"), "exiled");
}
// taps, transforms, counters; nothing at all when nothing changed
{
  const ev = diffEvents(view({ bf: [card("l1", { types: ["Land"] }), card("w1"), card("k1")] }), view({ bf: [card("l1", { types: ["Land"], tapped: true }), card("w1", { tf: true }), card("k1", { counters: { P1P1: 1 } })] }));
  ok(ev.some((e: any) => e.kind === "tap" && e.land) && ev.some((e: any) => e.kind === "transform") && ev.some((e: any) => e.kind === "counters" && e.delta === 1), "land tapped, transformed, counter added");
  const same = view({ bf: [card("a")], hand: [card("h")] });
  ok(diffEvents(same, same).length === 0, "no change, no events");
}
// regeneration shields: one per resolved ability, used up when the creature is pulled out of combat, gone next turn
{
  const re = { id: "r1", sourceId: "z1", controllerId: "me", identity: { name: "Zombie" }, text: "Zombie (6) - Regenerate Zombie (6).", targets: [], isCasting: false };
  const z = (o: any = {}) => card("z1", o), sh = new Map<string, number>();
  trackShields(sh, view({ bf: [z()] }), view({ bf: [z()], stack: [re] }));
  ok(!sh.size, "no shield while the ability is still on the stack");
  const pay = () => trackShields(sh, view({ bf: [z()], stack: [re] }), view({ bf: [z()] }));
  pay(); pay();
  ok(sh.get("z1") === 2, "two regenerations, two shields");
  trackShields(sh, view({ bf: [z()] }), view({ bf: [z({ att: true, tapped: true })], step: "combatDeclareAttackers" }));
  ok(sh.get("z1") === 2, "attacking doesn't use a shield");
  trackShields(sh, view({ bf: [z({ att: true, tapped: true })] }), view({ bf: [z({ tapped: true })], step: "combatDamage" }));
  ok(sh.get("z1") === 1, "regenerated in combat: one shield used");
  const terror = { id: "t1", sourceId: "x", controllerId: "ai", identity: { name: "Terror" }, text: "Destroy target creature. It can't be regenerated.", targets: [{ kind: "card", id: "z1" }], isCasting: false };
  trackShields(sh, view({ bf: [z()], stack: [terror] }), view({ bf: [z()] }));
  ok(sh.get("z1") === 1, "\"can't be regenerated\" gives no shield");
  trackShields(sh, view({ bf: [z()] }), view({ bf: [z()], turn: 4 }));
  ok(!sh.size, "shields end with the turn");
}
// abilities given by other permanents
{
  const mk = (id: string, sub: string[], text: string, ctl = "me") => ({ ...card(id, { ctl }), subtypes: sub, text }) as any;
  const master = mk("m", ["Zombie"], "Other Zombie creatures have swampwalk. (They can't be blocked.)\nOther Zombies have \"{B}: Regenerate this permanent.\""), cohort = mk("c", ["Zombie"], ""), elf = mk("e", ["Elf"], "");
  const f = [master, cohort, elf];
  ok(grantedAbilities(cohort, f).map((g: any) => g.text + "/" + g.from).join() === "{B}: Regenerate this permanent./m", "Zombie Master gives another Zombie its ability");
  ok(!grantedAbilities(master, f).length && !grantedAbilities(elf, f).length, "but not itself, and not an Elf");
}
// keyword icons: known keywords get a glyph and a word, unknown ones none, no duplicates
{
  const b = keywordBadges(["Flying", "Trample", "Flying", "Protection from red", "Banding"]);
  ok(b.map((x) => x.label).join(",") === "Flying,Trample,Protection", "keyword badges");
}
console.log(fails ? `\n${fails} FAILURES` : "\nall checks passed");
process.exit(fails ? 1 : 0);
