// A run that has just arrived on the second plane, for balance tests: it walks the first plane without duels (elite
// path, the strongest card of every offer, sensible event choices, spends its gold in the shop) and then lets the game suggest the
// deck from everything it owns. The run rules are the game's own (run.ts).
import { CHARACTERS, type Character } from "../src/characters.ts";
import { cardInfo, powerOf } from "../src/cards.ts";
import * as R from "../src/run.ts";

export function laterRun(ch: Character, seed: number) {
  const r = R.newRun(ch, seed);
  const own = (n: string) => { const c = cardInfo(n)!; return c.colors.every((x) => ch.color.includes(x)); };
  const best = (xs: string[]) => [...xs].sort((a, b) => Number(own(b)) - Number(own(a)) || powerOf(b) - powerOf(a))[0];
  for (let guard = 0; r.planeNo === 0 && !r.result && guard < 200; guard++) {
    R.settle(r);
    const h = r.queue[0];
    if (h) {
      if (h.kind === "text") R.ackText(r);
      else if (h.kind === "reward") R.takeReward(r, h.offer.length ? [best(h.offer)] : []);
      else if (h.kind === "deck") R.ackDeck(r);
      else if (h.kind === "relic") R.ackRelic(r);
      else if (h.kind === "pickCollection") R.resolvePick(r, h.mandatory ? [R.pickable(r, h)[0]] : []);
      else if (h.kind === "shop") {
        for (const x of h.relics) R.buy(r, { relic: x.id });
        for (const c of h.cards) if (own(c.name)) R.buy(r, { card: c.name });
        if (r.queue[0] === h) R.leaveShop(r);
      } else if (h.kind === "planeSelect") R.choosePlane(r, h.destinations[0]);
      else R.ackPack(r);
    } else if (r.fight) R.finishFight(r, true, Math.max(8, r.life - 4));
    else if (r.node.kind === "choice" && !r.node.done) R.chooseRoute(r, true);
    else if (r.node.kind === "event" && !r.node.done) { const open = R.eventChoices(r).filter((c) => !c.blocked); R.chooseEvent(r, open[seed % open.length].id); }
  }
  if (r.planeNo !== 1) throw new Error(`the run never reached the second plane (step ${r.step})`);
  R.setDeck(r, R.suggestedDeck(r, CHARACTERS.find((c) => c.id === r.charId)!));
  return r;
}
