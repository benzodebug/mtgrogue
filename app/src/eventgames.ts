// The games an event can turn into: rules only, no DOM and no run (gameview.ts draws them, run.ts pays out). A game is plain data, so a
// saved run opens again in the middle of one. The events themselves, with each plane's own dressing: planes/played-events.ts.
//   dig     a field of covered spots; a number says how many traps touch it          pairs   find the two that match, and keep them
//   ladder  is the next card dearer or cheaper?                                       quiz    which card is this, which one isn't real…
//   cups    keep your eye on the right one                                            auction bid against two others who have limits
//   scales  cards from your own deck, up to a weight but not over it                  race    a stake on one of four, and two ways to help
//   steps   remember the safe way, then walk it                                       liar    five suspects, and only the guilty one lies
//   lock    find the code
import { cardInfo, majorType } from "./cards.ts";

// ---- prizes ----
export type Prize =
  | { k: "gold" | "heal" | "hurt" | "sturdy"; n: number }
  | { k: "pack"; tier: "normal" | "elite" }
  /** One of the plane's relics, or a certain one. */
  | { k: "relic"; id?: string }
  | { k: "card"; name: string }
  /** Choose one of three in your colours. */
  | { k: "cards"; power: [number, number]; rare?: boolean; creature?: boolean; title: string }
  | { k: "better" | "copy"; title: string }
  | { k: "curse"; id: string; name: string };
export const gold = (n: number): Prize => ({ k: "gold", n }), heal = (n: number): Prize => ({ k: "heal", n }), hurt = (n: number): Prize => ({ k: "hurt", n }), sturdy = (n: number): Prize => ({ k: "sturdy", n });
export const pack = (tier: "normal" | "elite" = "normal"): Prize => ({ k: "pack", tier }), relic: Prize = { k: "relic" };
export const cards = (title: string, power: [number, number] = [5, 8], more: { rare?: boolean; creature?: boolean } = {}): Prize => ({ k: "cards", power, title, ...more });
export function prizeText(p: Prize): string {
  switch (p.k) {
    case "gold": return `${p.n} gold`;
    case "heal": return `heal ${p.n}`;
    case "hurt": return `lose ${p.n} life`;
    case "sturdy": return `${p.n} more maximum life`;
    case "pack": return p.tier === "elite" ? "a rare booster" : "a booster";
    case "relic": return "a relic";
    case "card": return p.name;
    case "cards": return `a pick of three ${p.rare ? "rares" : p.creature ? "strong creatures" : "strong cards"}`;
    case "better": return "one of your cards becomes a stronger one";
    case "copy": return "two copies of one of your cards";
    case "curse": return `a curse (${p.name})`;
  }
}
const list = (xs: string[], word = "and") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${word} ${xs[xs.length - 1]}` : xs[0] ?? "nothing");
export const prizesText = (ps: Prize[]) => list(ps.map(prizeText));

// ---- what an event asks for ----
/** A name and the card whose picture stands for it. */
type Face = [name: string, card: string];
export type GameSpec =
  | { g: "dig"; digs: number; traps: number; bite: number; trap: string; hidden: Prize[][] }
  | { g: "pairs"; tries: number; power: [number, number]; gold: number; bite: number; bad: string }
  | { g: "ladder"; steps: Prize[][]; fall: Prize[] }
  | { g: "quiz"; ask: Ask[]; prizes: Prize[][]; wrong: Prize[] }
  | { g: "cups"; rounds: Prize[][]; what: string }
  | { g: "auction"; rivals: [Face, Face]; lots: ("card" | "pack" | "relic")[] }
  | { g: "scales"; tiers: [number, Prize[]][]; bust: Prize[] }
  | { g: "race"; runners: [Face, Face, Face, Face]; stakes: number[]; help: [string, string] }
  | { g: "steps"; rows: number; bite: number; prize: Prize[]; clean: Prize[] }
  | { g: "liar"; who: [Face, Face, Face, Face, Face]; right: Prize[]; wrong: Prize[] }
  | { g: "lock"; tries: number; quick: Prize[]; slow: Prize[]; fail: Prize[] };
type Ask = "picture" | "dearest" | "fake" | "strongest";
/** One line under the choice: what the player is getting into. */
export function ruleOf(s: GameSpec): string {
  switch (s.g) {
    case "dig": return `Dig up to ${s.digs} times. There are ${s.traps} traps (${s.bite} life each), and hidden here: ${list(s.hidden.map(prizesText))}.`;
    case "pairs": return `Turn over two at a time, ${s.tries} times. What matches is yours: cards, ${s.gold} gold, and one pair that costs ${s.bite} life.`;
    case "ladder": return `Will the next card cost more or less mana? Every right answer raises the prize, up to ${prizesText(s.steps[s.steps.length - 1])}. One wrong answer: ${s.fall.length ? prizesText(s.fall) + " and " : ""}nothing won.`;
    case "quiz": return `${s.ask.length} questions about cards. Right: ${list(s.prizes.map(prizesText), "then")}. Wrong: ${prizesText(s.wrong)}.`;
    case "cups": return `Keep your eye on it. ${s.rounds.length} rounds, each faster: ${list(s.rounds.map(prizesText), "then")}. Stop when you like; a wrong guess loses what you've won.`;
    case "auction": return `Bid gold against two others for ${s.lots.length} things. You only pay for what you win.`;
    case "scales": return `Draw from your own deck and add up the mana costs. ${s.tiers.map(([n, p], i) => `${i === s.tiers.length - 1 ? "Exactly " : ""}${n}${i === s.tiers.length - 1 ? "" : " or more"}: ${prizesText(p)}`).join(". ")}. Too much: ${prizesText(s.bust)}.`;
    case "race": return `Stake ${list(s.stakes.map(String), "or")} gold on one of four. The slower ones pay more, and twice you can help yours along.`;
    case "steps": return `You see the safe way once, then you walk it. Every wrong step: lose ${s.bite} life. The other side: ${prizesText(s.prize)}; without a wrong step also ${prizesText(s.clean)}.`;
    case "liar": return `Five suspects. Only the guilty one lies. Name the right one: ${prizesText(s.right)}. The wrong one: ${prizesText(s.wrong)}.`;
    case "lock": return `Three out of five colours, ${s.tries} tries. In three tries or fewer: ${prizesText(s.quick)}. Later: ${prizesText(s.slow)}. Never: ${prizesText(s.fail)}.`;
  }
}
/** The most life a single mistake can cost: with less than that the event doesn't let you begin. */
export const riskOf = (s: GameSpec) => {
  const worst = (ps: Prize[]) => ps.reduce((n, p) => n + (p.k === "hurt" ? p.n : 0), 0);
  return s.g === "dig" || s.g === "pairs" || s.g === "steps" ? s.bite : s.g === "ladder" ? worst(s.fall) : s.g === "scales" ? worst(s.bust) : s.g === "quiz" || s.g === "liar" ? worst(s.wrong) : s.g === "lock" ? worst(s.fail) : 0;
};

// ---- the games while they're played ----
interface Base { /** What just happened. */ say: string; /** It's over, and this is how it ended. */ over?: string }
export interface Dig extends Base { g: "dig"; spec: Extract<GameSpec, { g: "dig" }>; w: number; cells: { trap?: true; has?: Prize[]; near: number; open?: true }[]; digs: number }
export interface Pairs extends Base { g: "pairs"; spec: Extract<GameSpec, { g: "pairs" }>; tiles: { key: string; prize: Prize; done?: true }[]; up: number[]; tries: number }
export interface Ladder extends Base { g: "ladder"; spec: Extract<GameSpec, { g: "ladder" }>; row: string[]; at: number }
export interface Question { ask: Ask; q: string; card: string; options: string[]; right: number }
export interface Quiz extends Base { g: "quiz"; spec: Extract<GameSpec, { g: "quiz" }>; qs: Question[]; at: number; chose: number | null; score: number }
export interface Cups extends Base { g: "cups"; spec: Extract<GameSpec, { g: "cups" }>; round: number; /** Where it lies before the swaps. */ at: number; swaps: [number, number][]; phase: "show" | "watch" | "guess" | "found"; end: number }
export interface Lot { prize: Prize; name: string; limits: [number, number]; /** The second bid of the one who wants it most may jump. */ won?: number }
export interface Auction extends Base { g: "auction"; spec: Extract<GameSpec, { g: "auction" }>; lots: Lot[]; at: number; bid: number; /** 0 you, 1 and 2 the others, -1 nobody yet. */ lead: number; out: [boolean, boolean]; tells: [string, string]; closed: boolean }
export interface Scales extends Base { g: "scales"; spec: Extract<GameSpec, { g: "scales" }>; deck: string[]; drawn: string[]; sum: number }
export interface Race extends Base { g: "race"; spec: Extract<GameSpec, { g: "race" }>; pos: number[]; bet: number | null; stake: number; helps: number; turn: number; /** Who stumbles this turn. */ moved: number[] }
export interface Steps extends Base { g: "steps"; spec: Extract<GameSpec, { g: "steps" }>; way: number[]; at: number; bad: string[]; phase: "ready" | "watch" | "walk"; slips: number }
export interface Claim { kind: "not" | "either" | "neither" | "is"; of: number[] }
export interface Liar extends Base { g: "liar"; spec: Extract<GameSpec, { g: "liar" }>; guilty: number; claims: Claim[]; named: number | null }
export interface Lock extends Base { g: "lock"; spec: Extract<GameSpec, { g: "lock" }>; code: string; now: string; past: { guess: string; hit: number; near: number }[] }
export type Game = Dig | Pairs | Ladder | Quiz | Cups | Auction | Scales | Race | Steps | Liar | Lock;

/** What the games need from the run. */
export interface Kit {
  rnd: () => number;
  /** Cards of the plane in the deck's colours, of this strength. */
  cards: (power: [number, number]) => string[];
  /** Any cards of the plane. */
  locals: string[];
  /** A relic of the plane the player doesn't have. */
  relic: () => { id: string; name: string } | null;
  deck: string[];
}
const int = (rnd: () => number, n: number) => Math.floor(rnd() * n);
const mixed = <T,>(xs: T[], rnd: () => number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cost = (n: string) => cardInfo(n)?.cmc ?? 0;
const isLand = (n: string) => majorType(cardInfo(n)?.type ?? "") === "Land";

/** Names that sound right and aren't on any card. */
export const FAKES = ["Porcelain Wolfhound", "Seven-Fingered Notary", "Uncle of Thorns", "Borrowed Thunderhead", "Sexton of Second Thoughts", "Moth-Lit Cartographer", "The Quiet Ironmonger", "Unpaid Gravedigger", "Lullaby for a Hydra", "Weeping Turnstile",
  "Apprentice of the Wrong Door", "Saltwater Magistrate", "Kneel Before the Kettle", "Oath of the Left Hand", "Reluctant Basilisk", "Bonfire Accountant", "Nine Lanterns Down", "Duchess of Small Bones", "Hour of the Empty Saddle", "Thistledown Executioner"];

function question(ask: Ask, kit: Kit, used: Set<string>): Question {
  const { rnd } = kit, all = mixed(kit.locals.filter((n) => !used.has(n)), rnd), take = (xs: string[], n: number) => { const t = xs.slice(0, n); t.forEach((x) => used.add(x)); return t; };
  const shuffle = (right: string, others: string[]) => { const options = mixed([right, ...others], rnd); return { options, right: options.indexOf(right) }; };
  if (ask === "picture") {
    const [c] = take(all, 1), kind = majorType(cardInfo(c)!.type), cols = cardInfo(c)!.colors.join(), same = all.filter((n) => n !== c && majorType(cardInfo(n)!.type) === kind);
    const others = take([...same.filter((n) => cardInfo(n)!.colors.join() === cols), ...same.filter((n) => cardInfo(n)!.colors.join() !== cols), ...all.filter((n) => n !== c && !same.includes(n))], 3);
    return { ask, q: "Which card is this a picture of?", card: c, ...shuffle(c, others) };
  }
  if (ask === "fake") { const f = mixed(FAKES.filter((x) => !used.has(x)), rnd)[0]; used.add(f); return { ask, q: "Three of these are real cards. Which one never was?", card: "", ...shuffle(f, take(all, 3)) }; }
  const of = ask === "dearest" ? cost : (n: string) => Number(cardInfo(n)!.power);
  const pool = all.filter((n) => (ask === "dearest" ? !isLand(n) : majorType(cardInfo(n)!.type) === "Creature" && /^\d+$/.test(cardInfo(n)!.power ?? "")));
  const best = pool.find((n) => of(n) >= (ask === "dearest" ? 4 : 3)) ?? pool[0], less = pool.filter((n) => of(n) < of(best)).sort((a, b) => of(b) - of(a)), near = mixed(less.slice(0, 24), rnd);
  take([best], 1);
  return { ask, q: ask === "dearest" ? "Which of these costs the most mana?" : "Which of these creatures has the most power?", card: "", ...shuffle(best, take(near, 3)) };
}

const claimHolds = (c: Claim, guilty: number) => (c.kind === "is" || c.kind === "either" ? c.of.includes(guilty) : !c.of.includes(guilty));
/** Who could have done it, if only the guilty one lies. */
export const suspectsLeft = (claims: Claim[]) => claims.map((_, g) => g).filter((g) => claims.every((c, i) => claimHolds(c, g) === (i !== g)));
export function claimText(c: Claim, names: string[]) {
  const [a, b] = c.of.map((i) => names[i]);
  return c.kind === "not" ? `It wasn't ${a}.` : c.kind === "is" ? `It was ${a}.` : c.kind === "either" ? `It was ${a} or ${b}. I'd swear to it.` : `Neither ${a} nor ${b} did it.`;
}
function mystery(rnd: () => number) {
  for (;;) {
    const guilty = int(rnd, 5), claims = [0, 1, 2, 3, 4].map((i): Claim => {
      const others = mixed([0, 1, 2, 3, 4].filter((x) => x !== i), rnd), roll = rnd();
      return roll < 0.35 ? { kind: "not", of: [others[0]] } : roll < 0.65 ? { kind: "either", of: others.slice(0, 2) } : roll < 0.9 ? { kind: "neither", of: others.slice(0, 2) } : { kind: "is", of: [others[0]] };
    });
    if (claims.some((c, i) => claimHolds(c, guilty) !== (i !== guilty)) || suspectsLeft(claims).length !== 1) continue;
    if (claims.some((c, i) => i !== guilty && c.kind === "is") || new Set(claims.map((c) => c.kind)).size < 2) continue; // (nobody honest simply points at the right one)
    return { guilty, claims };
  }
}

/** The chance of an extra step each turn, and what one gold on it pays. Measured with test/eventgames-check.ts. */
export const RUNNERS = [{ edge: 0.9, pays: 2 }, { edge: 0.65, pays: 3 }, { edge: 0.4, pays: 5 }, { edge: 0.25, pays: 10 }], TRACK = 18, HELP = 1;
const UP = 5;
/** How a rival looks with this much left to spend. */
const tell = (left: number) => (left < UP ? "looks at their shoes" : left < 15 ? "is counting their coins again" : left < 30 ? "frowns a little" : "hasn't even looked up");

/** Lays the game out. Null when this run has nothing to play it with. */
export function startGame(s: GameSpec, kit: Kit): Game | null {
  const { rnd } = kit;
  switch (s.g) {
    case "dig": {
      const w = 6, h = 4, spots = mixed(Array.from({ length: w * h }, (_, i) => i), rnd), cells: Dig["cells"] = spots.map(() => ({ near: 0 }));
      spots.slice(0, s.traps).forEach((i) => { cells[i].trap = true; });
      s.hidden.forEach((p, k) => { cells[spots[s.traps + k]].has = p; });
      const d: Dig = { g: "dig", spec: s, w, cells, digs: s.digs, say: "The first spot is always safe. A number tells you how many of the spots around it hold a trap." };
      count(d);
      return d;
    }
    case "pairs": {
      const names = mixed(kit.cards(s.power), rnd).slice(0, 4);
      if (names.length < 4) return null;
      const kinds: Pairs["tiles"] = [...names.map((n) => ({ key: n, prize: { k: "card", name: n } as Prize })), { key: "gold", prize: gold(s.gold) }, { key: "bad", prize: hurt(s.bite) }];
      return { g: "pairs", spec: s, tiles: mixed(kinds.flatMap((k) => [{ ...k }, { ...k }]), rnd), up: [], tries: s.tries, say: "Six pairs lie face down." };
    }
    case "ladder": {
      const byCost = new Map<number, string[]>();
      for (const n of mixed(kit.locals.filter((x) => !isLand(x) && cost(x) > 0), rnd)) { const k = Math.min(7, cost(n)); byCost.set(k, [...(byCost.get(k) ?? []), n]); }
      const row: string[] = [];
      for (let last = -1; row.length <= s.steps.length;) { // every cost is as likely as any other, and no two in a row cost the same
        const open = [...byCost.keys()].filter((k) => k !== last && byCost.get(k)!.length && (row.length || (k > 2 && k < 6)));
        const k = open[int(rnd, open.length)];
        row.push(byCost.get(k)!.pop()!); last = k;
      }
      return { g: "ladder", spec: s, row, at: 0, say: "Look at the card. Does the next one cost more mana, or less?" };
    }
    case "quiz": { const used = new Set<string>(); return { g: "quiz", spec: s, qs: s.ask.map((a) => question(a, kit, used)), at: 0, chose: null, score: 0, say: "" }; }
    case "cups": { const c: Cups = { g: "cups", spec: s, round: 0, at: 1, swaps: [], phase: "show", end: 1, say: `${s.what[0].toUpperCase()}${s.what.slice(1)} is under this one.` }; shuffleCups(c, rnd); return c; }
    case "auction": {
      const lots: Lot[] = [];
      for (const what of s.lots) {
        const r = what === "relic" ? kit.relic() : null, c = what === "card" ? mixed(kit.cards([6, 9]).filter((n) => !lots.some((l) => l.name === n)), rnd)[0] : null;
        const worth = r ? 45 : c ? 26 : 24, limit = () => Math.round((worth * (0.35 + rnd() * 0.85)) / UP) * UP;
        lots.push({ prize: r ? { k: "relic", id: r.id } : c ? { k: "card", name: c } : pack(), name: r?.name ?? c ?? "A sealed booster", limits: [limit(), limit()] });
      }
      const a: Auction = { g: "auction", spec: s, lots, at: 0, bid: 0, lead: -1, out: [false, false], tells: ["", ""], closed: false, say: "The first lot. Who opens?" };
      tells(a);
      return a;
    }
    case "scales": return kit.deck.some((n) => cost(n)) ? { g: "scales", spec: s, deck: mixed(kit.deck, rnd), drawn: [], sum: 0, say: "Lands weigh nothing. Everything else weighs what it costs." } : null;
    case "race": return { g: "race", spec: s, pos: [0, 0, 0, 0], bet: null, stake: 0, helps: 2, turn: 0, moved: [0, 0, 0, 0], say: "Who do you like the look of?" };
    case "steps": {
      const way = [int(rnd, 4)];
      while (way.length < s.rows) { const from = way[way.length - 1], can = [0, 1, 2, 3].filter((x) => Math.abs(x - from) <= 2 && (way.length < 2 || x !== from || way[way.length - 2] !== from)); way.push(can[int(rnd, can.length)]); }
      return { g: "steps", spec: s, way, at: 0, bad: [], phase: "ready", slips: 0, say: "You'll see the way once. Look closely." };
    }
    case "liar": return { g: "liar", spec: s, ...mystery(rnd), named: null, say: "Four of them tell the truth. The one who did it lies." };
    case "lock": return { g: "lock", spec: s, code: Array.from({ length: 3 }, () => "WUBRG"[int(rnd, 5)]).join(""), now: "", past: [], say: "Three places, five colours. A colour can come more than once." };
  }
}
function count(d: Dig) {
  d.cells.forEach((c, i) => { c.near = around(i, d.w, d.cells.length).filter((j) => d.cells[j].trap).length; });
}
const around = (i: number, w: number, n: number) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [(i % w) + dx, Math.floor(i / w) + dy])).filter(([x, y]) => x >= 0 && x < w && y >= 0 && y < n / w).map(([x, y]) => y * w + x).filter((j) => j !== i);
function shuffleCups(c: Cups, rnd: () => number) {
  c.swaps = []; c.at = int(rnd, 3); c.end = c.at;
  for (let i = 0; i < 5 + c.round * 2; i++) {
    const a = int(rnd, 3), b = (a + 1 + int(rnd, 2)) % 3;
    c.swaps.push([a, b]);
    c.end = c.end === a ? b : c.end === b ? a : c.end;
  }
}
const tells = (a: Auction) => { const l = a.lots[a.at], next = a.bid + UP; a.tells = [0, 1].map((i) => (a.out[i] ? "is out" : tell(l.limits[i] - next + UP))) as [string, string]; };

/**
 * One move. Returns what it gives (or costs), or null when it isn't possible now. `life` and `gold` are the player's.
 * The moves: dig "3" or "stop" · pairs "3" · ladder "more", "less", "stop" · quiz "2", "next" · cups "start", "seen", "2", "on", "stop" · auction
 * "5", "15" (on top of the bid), "pass", "next" · scales "draw", "stop" · race "bet:2:10", "go", "help" · steps "start", "seen", "2", "stop" · liar "3" · lock "W", "back".
 */
export function move(g: Game, m: string, you: { life: number; gold: number; rnd: () => number }): Prize[] | null {
  if (g.over != null) return null;
  const at = /^\d+$/.test(m) ? Number(m) : -1;
  switch (g.g) {
    case "dig": {
      const found = () => list(g.cells.filter((c) => c.open && c.has).map((c) => prizesText(c.has!)));
      if (m === "stop") { g.over = `You put the spade down. Found: ${found()}.`; return []; }
      let c = g.cells[at];
      if (!c || c.open || you.life <= g.spec.bite) return null;
      if (c.trap && !g.cells.some((x) => x.open)) { const free = g.cells.findIndex((x) => !x.trap && !x.has); delete c.trap; g.cells[free].trap = true; count(g); c = g.cells[at]; }
      c.open = true; g.digs--;
      const got = c.trap ? [hurt(g.spec.bite)] : c.has ?? [];
      g.say = c.trap ? `${g.spec.trap} You lose ${g.spec.bite} life.` : c.has ? `You found something: ${prizesText(c.has)}.` : c.near ? "Nothing here." : "Nothing here, and nothing dangerous beside it.";
      if (!g.digs || !g.cells.some((x) => x.has && !x.open)) g.over = `${g.say} ${g.digs ? "There's nothing left to find." : "You're too tired to go on."} Found: ${found()}.`;
      return got;
    }
    case "pairs": {
      const t = g.tiles[at];
      if (g.up.length === 2) g.up = [];
      if (!t || t.done || g.up.includes(at)) return null;
      g.up.push(at);
      if (g.up.length < 2) { g.say = "And where is the other one?"; return []; }
      g.tries--;
      const [a, b] = g.up.map((i) => g.tiles[i]), match = a.key === b.key;
      if (match) { a.done = b.done = true; g.up = []; }
      g.say = !match ? "They don't match." : a.key === "bad" ? g.spec.bad : a.prize.k === "card" ? `${a.prize.name} is yours.` : `${prizesText([a.prize])}!`;
      if (!g.tries || g.tiles.every((x) => x.done)) { const got = g.tiles.filter((x, i) => x.done && x.key !== "bad" && g.tiles.findIndex((y) => y.key === x.key) === i).map((x) => prizeText(x.prize)); g.over = `${g.say} ${g.tries ? "The table is empty." : "That was your last turn."} You keep: ${list(got)}.`; }
      return match ? [a.prize] : [];
    }
    case "ladder": {
      const won = g.at ? g.spec.steps[g.at - 1] : [];
      if (m === "stop") { g.over = won.length ? `You stop while you're ahead: ${prizesText(won)}.` : "You'd rather not."; return won; }
      if (m !== "more" && m !== "less") return null;
      const a = cost(g.row[g.at]), b = cost(g.row[g.at + 1]), right = m === "more" ? b >= a : b <= a;
      g.at++;
      if (!right) { g.over = `${g.row[g.at]} costs ${b}. Wrong, and everything you'd won is gone.`; return g.spec.fall; }
      g.say = `${g.row[g.at]} costs ${b}. Right!`;
      if (g.at === g.spec.steps.length) { g.over = `${g.say} There's nobody left to beat: ${prizesText(g.spec.steps[g.at - 1])}.`; return g.spec.steps[g.at - 1]; }
      return [];
    }
    case "quiz": {
      const q = g.qs[g.at];
      if (m === "next") {
        if (g.chose == null) return null;
        g.chose = null; g.say = "";
        if (++g.at >= g.qs.length) { g.at--; g.chose = -1; g.over = `${g.score} of ${g.qs.length} right.`; }
        return [];
      }
      if (g.chose != null || !q.options[at]) return null;
      g.chose = at;
      const right = at === q.right, got = right ? g.spec.prizes[g.score++] : g.spec.wrong;
      const why = q.ask === "dearest" ? ` It costs ${cost(q.options[q.right])}.` : q.ask === "strongest" ? ` Its power is ${cardInfo(q.options[q.right])!.power}.` : "";
      g.say = right ? `Right.${why} You get: ${prizesText(got)}.` : `No. It was ${q.options[q.right]}.${why} ${got.length ? `You ${prizesText(got)}.` : ""}`;
      return got;
    }
    case "cups": {
      const won = g.round || g.phase === "found" ? g.spec.rounds[g.phase === "found" ? g.round : g.round - 1] : [];
      if (m === "start" && g.phase === "show") { g.phase = "watch"; g.say = "Watch closely."; return []; }
      if (m === "seen" && g.phase === "watch") { g.phase = "guess"; g.say = "Well? Where is it?"; return []; }
      if (m === "stop" && (g.phase === "found" || g.phase === "show")) { g.over = won.length ? `You take what you've won: ${prizesText(won)}.` : "You'd rather not."; return won; }
      if (m === "on" && g.phase === "found" && g.round < g.spec.rounds.length - 1) { g.round++; shuffleCups(g, you.rnd); g.phase = "show"; g.say = "Again, and faster. It starts here."; return []; }
      if (g.phase !== "guess" || at < 0 || at > 2) return null;
      if (at !== g.end) { g.phase = "found"; g.swaps = []; g.over = `Empty. It was under the ${["left", "middle", "right"][g.end]} one all along, and what you'd won goes with it.`; return []; }
      g.phase = "found"; g.say = `There it is! So far you've won: ${prizesText(g.spec.rounds[g.round])}.`;
      if (g.round === g.spec.rounds.length - 1) { g.over = `There it is, every single time! You win: ${prizesText(g.spec.rounds[g.round])}.`; return g.spec.rounds[g.round]; }
      return [];
    }
    case "auction": {
      const l = g.lots[g.at], name = (i: number) => g.spec.rivals[i][0];
      const close = (who: number): Prize[] => {
        l.won = who; g.closed = true;
        g.say = who === 0 ? `Sold to you, for ${g.bid} gold.` : who > 0 ? `Sold to ${name(who - 1)}, for ${g.bid} gold.` : "Nobody wants it. It goes back into the box.";
        if (g.at === g.lots.length - 1) { const mine = g.lots.filter((x) => x.won === 0).map((x) => x.name); g.over = `${g.say} That was the last lot. ${mine.length ? `You go home with ${list(mine)}.` : "You go home with your gold."}`; }
        return who === 0 ? [gold(-g.bid), l.prize] : [];
      };
      if (m === "next") { if (!g.closed) return null; g.at++; g.bid = 0; g.lead = -1; g.out = [false, false]; g.closed = false; g.say = "The next lot. Who opens?"; tells(g); return []; }
      if (g.closed) return null;
      /** The others, in turn. False: both have had enough. */
      const others = () => { let any = false; for (const i of int(you.rnd, 2) ? [0, 1] : [1, 0]) if (g.lead !== i + 1) { if (!g.out[i] && l.limits[i] >= g.bid + UP) { const jump = l.limits[i] >= g.bid + 3 * UP && you.rnd() < 0.3; g.bid += jump ? 2 * UP : UP; g.lead = i + 1; any = true; } else g.out[i] = true; } return any; };
      if (m === "pass") { while (others()); return close(g.lead); }
      if (![UP, 3 * UP].includes(at) || you.gold < g.bid + at) return null;
      g.bid += at; g.lead = 0;
      const mine = g.bid;
      if (!others()) return close(0);
      tells(g); g.say = `You say ${mine}. ${name(g.lead - 1)} says ${g.bid}.`;
      return [];
    }
    case "scales": {
      const top = g.spec.tiers[g.spec.tiers.length - 1];
      if (m === "stop") { const t = [...g.spec.tiers].reverse().find(([n]) => g.sum >= n); g.over = t ? `The scales settle at ${g.sum}: ${prizesText(t[1])}.` : `The scales barely move. ${g.sum} isn't enough for anything.`; return t?.[1] ?? []; }
      if (m !== "draw" || !g.deck.length) return null;
      const c = g.deck.pop()!; g.drawn.push(c); g.sum += cost(c);
      g.say = cost(c) ? `${c} weighs ${cost(c)}.` : `${c} weighs nothing.`;
      if (g.sum > top[0]) { g.over = `${g.say} ${g.sum} is too much, and the scales crash down. You ${prizesText(g.spec.bust)}.`; return g.spec.bust; }
      if (g.sum === top[0]) { g.over = `${g.say} Exactly ${g.sum}! The scales stand perfectly still: ${prizesText(top[1])}.`; return top[1]; }
      return [];
    }
    case "race": {
      if (g.bet == null) {
        const [, who, stake] = m.match(/^bet:([0-3]):(\d+)$/) ?? [];
        if (!who || !g.spec.stakes.includes(Number(stake)) || you.gold < Number(stake)) return null;
        g.bet = Number(who); g.stake = Number(stake); g.say = `${stake} gold on ${g.spec.runners[g.bet][0]}. They're at the line.`;
        return [gold(-g.stake)];
      }
      if (m !== "go" && !(m === "help" && g.helps)) return null;
      g.turn++;
      g.moved = RUNNERS.map((r) => 1 + int(you.rnd, 3) + (you.rnd() < r.edge ? 1 : 0));
      if (m === "help") { g.helps--; g.moved[g.bet] += HELP; }
      g.moved.forEach((n, i) => { g.pos[i] += n; });
      const far = Math.max(...g.pos), name = (i: number) => g.spec.runners[i][0];
      if (far < TRACK) { g.say = m === "help" ? `${g.spec.help[1]} ${name(g.pos.indexOf(far))} is in front.` : `${name(g.pos.indexOf(far))} is in front.`; return []; }
      // whoever is furthest over the line; of equals the one who was further behind
      const first = g.pos.map((p, i) => ({ i, p, was: p - g.moved[i] })).sort((a, b) => b.p - a.p || a.was - b.was || b.i - a.i)[0].i, win = first === g.bet;
      g.over = win ? `${name(first)} wins, and so do you: ${g.stake * RUNNERS[first].pays} gold!` : `${name(first)} wins. Yours comes in ${["first", "second", "third", "last"][Math.max(1, g.pos.filter((p) => p > g.pos[g.bet!]).length)]}, and your ${g.stake} gold is gone.`;
      return win ? [gold(g.stake * RUNNERS[first].pays)] : [];
    }
    case "steps": {
      const end = (s: string) => { g.over = s; };
      if (m === "start" && g.phase === "ready") { g.phase = "watch"; g.say = "Remember it."; return []; }
      if (m === "seen" && g.phase === "watch") { g.phase = "walk"; g.say = "Now walk. Start with the lowest row."; return []; }
      if (m === "stop") { end("You turn back. Some things can stay on the other side."); return []; }
      if (g.phase !== "walk" || at < 0 || at > 3 || g.bad.includes(`${g.at}.${at}`)) return null;
      if (at !== g.way[g.at]) {
        g.bad.push(`${g.at}.${at}`); g.slips++; g.say = `Not that one. You lose ${g.spec.bite} life.`;
        if (you.life - g.spec.bite <= g.spec.bite) end("Not that one. You can't afford another mistake, so you crawl back the way you came.");
        return [hurt(g.spec.bite)];
      }
      g.say = "It holds.";
      if (++g.at < g.spec.rows) return [];
      const got = g.slips ? g.spec.prize : [...g.spec.prize, ...g.spec.clean];
      end(`You're across${g.slips ? "" : " without a single wrong step"}: ${prizesText(got)}.`);
      return got;
    }
    case "liar": {
      if (at < 0 || at > 4) return null;
      g.named = at;
      const right = at === g.guilty, name = g.spec.who[g.guilty][0];
      g.over = right ? `${name} goes pale. You were right: ${prizesText(g.spec.right)}.` : `It wasn't ${g.spec.who[at][0]}. It was ${name}, who is gone by the time anybody notices. You ${prizesText(g.spec.wrong)}.`;
      return right ? g.spec.right : g.spec.wrong;
    }
    case "lock": {
      if (m === "back") { if (!g.now) return null; g.now = g.now.slice(0, -1); return []; }
      if (!/^[WUBRG]$/.test(m)) return null;
      g.now += m;
      if (g.now.length < 3) return [];
      const guess = g.now, hit = [...guess].filter((c, i) => c === g.code[i]).length, both = [..."WUBRG"].reduce((n, c) => n + Math.min([...guess].filter((x) => x === c).length, [...g.code].filter((x) => x === c).length), 0);
      g.past.push({ guess, hit, near: both - hit }); g.now = "";
      if (hit === 3) { const won = g.past.length <= 3 ? g.spec.quick : g.spec.slow; g.over = `It opens, at the ${["first", "second", "third", "fourth", "fifth", "sixth"][g.past.length - 1]} try: ${prizesText(won)}.`; return won; }
      if (g.past.length >= g.spec.tries) { g.over = `It locks for good. ${prizesText(g.spec.fail)[0].toUpperCase()}${prizesText(g.spec.fail).slice(1)}.`; return g.spec.fail; }
      g.say = `${hit} in the right place, ${both - hit} of the right colour somewhere else.`;
      return [];
    }
  }
}

/** Every move that's possible now (the checks play with it, and so does the test player). */
export function movesOf(g: Game, you: { life: number; gold: number }): string[] {
  if (g.over != null) return [];
  const n = (k: number) => Array.from({ length: k }, (_, i) => String(i));
  switch (g.g) {
    case "dig": return [...(you.life > g.spec.bite ? g.cells.flatMap((c, i) => (c.open ? [] : [String(i)])) : []), "stop"];
    case "pairs": return g.tiles.flatMap((t, i) => (t.done || (g.up.length === 1 && g.up.includes(i)) ? [] : [String(i)]));
    case "ladder": return ["more", "less", "stop"];
    case "quiz": return g.chose == null ? n(g.qs[g.at].options.length) : ["next"];
    case "cups": return g.phase === "show" ? ["start", "stop"] : g.phase === "watch" ? ["seen"] : g.phase === "guess" ? n(3) : ["on", "stop"];
    case "auction": return g.closed ? ["next"] : [...[UP, 3 * UP].filter((x) => you.gold >= g.bid + x).map(String), "pass"];
    case "scales": return g.deck.length ? ["draw", "stop"] : ["stop"];
    case "race": return g.bet == null ? g.spec.stakes.filter((s) => you.gold >= s).flatMap((s) => n(4).map((i) => `bet:${i}:${s}`)) : ["go", ...(g.helps ? ["help"] : [])];
    case "steps": return g.phase === "ready" ? ["start", "stop"] : g.phase === "watch" ? ["seen"] : [...n(4).filter((i) => !g.bad.includes(`${g.at}.${i}`)), "stop"];
    case "liar": return n(5);
    case "lock": return [..."WUBRG"];
  }
}
/** What a person with average luck and attention would do; for the test player and for measuring what a game gives. */
export function sensibleMove(g: Game, you: { life: number; gold: number; rnd: () => number }): string {
  const all = movesOf(g, you), any = (xs: string[]) => xs[int(you.rnd, xs.length)];
  switch (g.g) {
    case "dig": { const safe = new Set(g.cells.flatMap((c, i) => (c.open && !c.near && !c.trap ? around(i, g.w, g.cells.length) : []))), can = all.filter((x) => x !== "stop"), sure = can.filter((x) => safe.has(Number(x))); return sure.length ? any(sure) : can.length ? any(can) : "stop"; }
    case "pairs": { const open = g.up.length === 1 ? g.tiles[g.up[0]] : null, twin = open ? g.tiles.findIndex((t, i) => t.key === open.key && !g.up.includes(i)) : -1; return twin >= 0 && you.rnd() < 0.5 ? String(twin) : any(all); } // (remembers every other one)
    case "ladder": return g.at >= 3 && you.rnd() < 0.5 ? "stop" : cost(g.row[g.at]) <= 4 ? "more" : "less";
    case "quiz": return g.chose != null ? "next" : you.rnd() < 0.55 ? String(g.qs[g.at].right) : any(all);
    case "cups": return g.phase === "guess" ? (you.rnd() < 0.8 - g.round * 0.15 ? String(g.end) : any(all)) : g.phase === "found" ? (g.round ? "stop" : "on") : all[0];
    case "auction": { const worth = g.lots[g.at].prize.k === "relic" ? 50 : 25; return g.closed ? "next" : all.includes("5") && g.bid + 5 <= worth ? "5" : "pass"; }
    case "scales": return g.sum < g.spec.tiers[0][0] && g.deck.length ? "draw" : "stop";
    case "race": return g.bet == null ? any(all) : all.includes("help") ? "help" : "go";
    case "steps": return g.phase === "walk" ? (you.rnd() < 0.85 ? String(g.way[g.at]) : any(all.filter((x) => x !== "stop"))) : all[0];
    case "liar": return you.rnd() < 0.7 ? String(g.guilty) : any(all);
    case "lock": return g.past.length >= 3 && you.rnd() < 0.8 ? g.code[g.now.length] : any(all);
    default: return any(all);
  }
}
