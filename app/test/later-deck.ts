// A run that has just arrived on the second plane, for balance tests: it walks the first plane without duels (elite
// path, the strongest card of every offer, sensible event choices, spends its gold in the shop) and then lets the game suggest the
// deck from everything it owns. The run rules are the game's own (run.ts).
import { CHARACTERS, type Character } from "../src/characters.ts";
import { cardInfo, powerOf } from "../src/cards.ts";
import * as R from "../src/run.ts";
import { PLANES } from "../src/planes/index.ts";

/** The road: RW_VIA=theros,ixalan names the planes to take where there's a choice (else the first of each act). */
const VIA = (process.env.RW_VIA ?? "").split(",");
export const viaStart = () => PLANES.find((p) => p.act === 1 && VIA.includes(p.id))?.id;

/** planes: how many planes the run has already crossed (1 = it just arrived on the second). */
export function laterRun(ch: Character, seed: number, planes = 1) {
  const r = R.newRun(ch, seed, viaStart());
  walk(r, ch, seed, true, () => r.planeNo >= planes);
  if (r.planeNo !== planes) throw new Error(`the run never reached plane ${planes + 1} (step ${r.step})`);
  R.setDeck(r, R.suggestedDeck(r, CHARACTERS.find((c) => c.id === r.charId)!));
  return r;
}

/** Goes on without duels (every fight is won) until there: elite or normal road, the strongest card of every offer. */
export function walk(r: R.Run, ch: Character, seed: number, elite: boolean, there: () => boolean) {
  const own = (n: string) => { const c = cardInfo(n)!; return c.colors.every((x) => ch.color.includes(x)); };
  const best = (xs: string[]) => [...xs].sort((a, b) => Number(own(b)) - Number(own(a)) || powerOf(b) - powerOf(a))[0];
  for (let guard = 0; !r.result && guard < 600; guard++) {
    R.settle(r);
    const h = r.queue[0];
    if (!h && there()) return;
    if (r.step === 0 && there()) return;
    if (h) {
      if (h.kind === "text") R.ackText(r);
      else if (h.kind === "reward") R.takeReward(r, h.offer.length ? [best(h.offer)] : []);
      else if (h.kind === "deck") { R.setDeck(r, R.filledDeck(r, ch)); R.ackDeck(r); }
      else if (h.kind === "relic") R.ackRelic(r);
      else if (h.kind === "pickCollection") R.resolvePick(r, h.mandatory ? [R.pickable(r, h)[0]] : []);
      else if (h.kind === "shop") {
        for (const x of h.relics) R.buy(r, { relic: x.id });
        for (const c of h.cards) if (own(c.name)) R.buy(r, { card: c.name });
        if (r.queue[0] === h) R.leaveShop(r);
      } else if (h.kind === "planeSelect") R.choosePlane(r, h.destinations.find((id) => VIA.includes(id)) ?? h.destinations[0]);
      else R.ackPack(r);
    } else if (r.fight) R.finishFight(r, true, Math.max(8, r.life - 4));
    else if (r.node.kind === "choice" && !r.node.done) R.chooseRoute(r, elite);
    else if (r.node.kind === "event" && !r.node.done) { const open = R.eventChoices(r).filter((c) => !c.blocked); R.chooseEvent(r, open[seed % open.length].id); }
  }
  throw new Error(`never got there (plane ${r.planeId}, step ${r.step})`);
}
