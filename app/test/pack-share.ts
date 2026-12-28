// How much of a normal booster is colourless, per starter deck (a quick look at the pack generator).
// Run: node test/pack-share.ts
export {};
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { PLANES } = await import("../src/planes/index.ts");
const RW = await import("../src/rewards.ts");
const { cardInfo } = await import("../src/cards.ts");
const { CHARACTERS } = await import("../src/characters.ts");
let s = 3;
const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
for (const ch of CHARACTERS.filter((c) => c.deck)) {
  const deck = new Map(ch.deck!.cards.map((c) => [c.name, c.count] as [string, number]));
  let cl = 0, all = 0, theme = 0;
  for (let i = 0; i < 200; i++) {
    const p = RW.openPack({ plane: PLANES[0], planeNo: 0, deck, collection: new Map(), cfg: PLANES[0].rewards.packs.normal }, rnd);
    all += p.length;
    cl += p.filter((n) => !cardInfo(n)!.colors.length).length;
    theme += p.filter((n) => RW.fitsTheme(n, PLANES[0].rewards.types, PLANES[0].rewards.mechanics)).length;
  }
  console.log(`${ch.id.padEnd(8)} colourless ${Math.round((100 * cl) / all)}% · on-theme ${Math.round((100 * theme) / all)}%`);
}
