// Which picture a token shows. Forge calls them "Zombie Token" and names no printing, so the picture is chosen by name,
// printed size and colour from data/tokens.json (scripts/fetch-tokens.mjs). A token with several pictures (Innistrad has
// four Zombies) takes one by its id, so a horde isn't all the same card and each token keeps its picture.
// Tokens of the 1990s sets that never got a printed card use the art of the card that makes them, in a plain frame.
import TOKENS from "./data/tokens.json" with { type: "json" };

interface TokenPrint { name: string; pt: string; colors: string; set: string; num: string }

/** What identifies a token on the table (a part of Forge's card view). */
export interface TokenLike {
  id: string;
  identity: { name: string; isToken: boolean };
  color: string;
  basePower?: number;
  baseToughness?: number;
}
export type TokenFace =
  | { kind: "print"; name: string; set: string; num: string }
  | { kind: "art"; name: string; set: string };

/** Forge's name -> the printed token that looks the part. */
const ALIAS: Record<string, { set: string; num: string }> = {
  "Bird|4/4": { set: "P03", num: "7" }, // Rukh Egg's bird, printed as "Rukh"
  "Snake|1/1": { set: "TZEN", num: "10" },
  "Wolves of the Hunt|1/1": { set: "TISD", num: "12" },
};
/** No printed token at all: the art of its maker. */
const MAKER: Record<string, { name: string; set: string }> = {
  "Minor Demon": { name: "Boris Devilboon", set: "LEG" },
  "Djinn": { name: "Bottle of Suleiman", set: "ARN" },
  "Caribou": { name: "Caribou Range", set: "ICE" },
  "Camarid": { name: "Homarid Spawning Bed", set: "FEM" },
  "Eldrazi": { name: "Ulamog's Crusher", set: "ROE" },
  "Eldrazi Scion": { name: "Emrakul's Hatcher", set: "ROE" },
  "Tetravite": { name: "Tetravus", set: "ATQ" },
  "Moaning Wall": { name: "Moaning Wall", set: "HOU" }, // (back from the dead; its token was never printed)
};
/** Our own tokens that look like no printed one: name, size and colour. */
const OURS: Record<string, { name: string; set: string }> = { "Zombie|1/1|W": { name: "Binding Mummy", set: "AKH" } };

export const tokenName = (name: string) => name.replace(/ Token$/, "");
const sorted = (colors: string) => [...colors.replace(/[^WUBRG]/g, "")].sort().join("");

/** The token's face, or null when it has none of its own (a token copy of a real card uses that card's picture). */
export function tokenFace(c: TokenLike): TokenFace | null {
  if (!c.identity.isToken) return null;
  const name = tokenName(c.identity.name), pt = `${c.basePower}/${c.baseToughness}`;
  const alias = ALIAS[`${name}|${pt}`];
  if (alias) return { kind: "print", name, ...alias };
  const ours = OURS[`${name}|${pt}|${sorted(c.color)}`];
  if (ours) return { kind: "art", ...ours };
  const named = (TOKENS as TokenPrint[]).filter((t) => t.name === name);
  if (named.length) {
    // the closest match: colour first, then size (an Ooze or a grown token has no fixed one)
    const score = (t: TokenPrint) => (sorted(t.colors) === sorted(c.color) ? 2 : 0) + (t.pt === pt ? 1 : 0);
    const top = Math.max(...named.map(score));
    const best = named.filter((t) => score(t) === top);
    const t = best[Number(c.id.match(/\d+/)?.[0] ?? 0) % best.length];
    return { kind: "print", name, set: t.set, num: t.num };
  }
  return MAKER[name] ? { kind: "art", ...MAKER[name] } : null;
}

/** The pictures to load ahead: every token of these sets ("TISD"…). */
export const tokenPrints = (sets: string[]) => (TOKENS as TokenPrint[]).filter((t) => sets.includes(t.set)).map(({ name, set, num }) => ({ name, set, num }));
