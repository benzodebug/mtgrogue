// Playable characters (PLAN.md D7: five mono-colour planeswalkers), each with signature cards, a booster of their
// own and a starter relic. A run's deck is built from those and three more boosters (startpacks.ts).
// Taglines and blurbs are our own text.
import { RELICS, type Relic } from "./relics.ts";
import { OWN_CARDS } from "./ownpacks.ts";
import {
  WHITE_TEST_DECK, BLUE_STARTER, BLACK_STARTER, RED_STARTER, GREEN_STARTER,
  type Decklist,
} from "./decks.ts";

export interface Character {
  id: string;
  name: string;
  color: "W" | "U" | "B" | "R" | "G";
  colorName: string;
  tagline: string;
  blurb: string;
  /** Card whose art is the portrait (Scryfall art crop). */
  portrait: { name: string; set: string };
  /** A fixed deck for the engine tests and duels outside a run. Runs don't use it. */
  deck: Decklist | null;
  starterRelic: Relic | null;
  /** The cards every run of this character starts with. */
  signature: [string, number][];
  /** Their own booster and the cards it's made of (ownpacks.ts). */
  pack: { name: string; cards: string[] };
  playable: boolean;
}

export const AJANI_STARTER: Decklist = { ...WHITE_TEST_DECK, name: "Ajani's Pride" };

export const CHARACTERS: Character[] = [
  {
    id: "ajani", name: "Ajani", color: "W", colorName: "White",
    tagline: "The Pride's Guardian",
    blurb: "Lead the pride: cats and knights that grow with every point of life you gain, and Swords to Plowshares for whatever gets through.",
    portrait: { name: "Ajani Goldmane", set: "LRW" },
    deck: AJANI_STARTER, starterRelic: RELICS.hearthward_pendant,
    signature: OWN_CARDS.ajani.signature,
    pack: { name: "Pride booster", cards: OWN_CARDS.ajani.pack },
    playable: true,
  },
  {
    id: "jace", name: "Jace", color: "U", colorName: "Blue",
    tagline: "The Mind's Eye",
    blurb: "Nothing is what it seems: illusions hit hard for their cost, Man-o'-War buys time, and Counterspell says no to the rest.",
    portrait: { name: "Jace Beleren", set: "LRW" },
    deck: BLUE_STARTER, starterRelic: RELICS.seers_lens,
    signature: OWN_CARDS.jace.signature,
    pack: { name: "Mindscape booster", cards: OWN_CARDS.jace.pack },
    playable: true,
  },
  {
    id: "liliana", name: "Liliana", color: "B", colorName: "Black",
    tagline: "The Price of Power",
    blurb: "Every loss is a lesson. Specters empty the rival's hand, killing spells clear the way, and nothing that dies stays buried.",
    portrait: { name: "Liliana Vess", set: "LRW" },
    deck: BLACK_STARTER, starterRelic: RELICS.spiteful_thorn,
    signature: OWN_CARDS.liliana.signature,
    pack: { name: "Gravebound booster", cards: OWN_CARDS.liliana.pack },
    playable: true,
  },
  {
    id: "chandra", name: "Chandra", color: "R", colorName: "Red",
    tagline: "The Flame Unbound",
    blurb: "Burn everything. Lightning Bolt clears the road, and Spitfire and Phoenix feed on every spark that hits the rival.",
    portrait: { name: "Chandra Nalaar", set: "LRW" },
    deck: RED_STARTER, starterRelic: RELICS.rusty_training_sword,
    signature: OWN_CARDS.chandra.signature,
    pack: { name: "Wildfire booster", cards: OWN_CARDS.chandra.pack },
    playable: true,
  },
  {
    id: "nissa", name: "Nissa", color: "G", colorName: "Green",
    tagline: "The Voice of the Wilds",
    blurb: "Grow big, fast. Elves make the mana, baloths spend it, and one Overrun ends the game.",
    portrait: { name: "Nissa Revane", set: "ZEN" },
    deck: GREEN_STARTER, starterRelic: RELICS.wurmroot_acorn,
    signature: OWN_CARDS.nissa.signature,
    pack: { name: "Wildwood booster", cards: OWN_CARDS.nissa.pack },
    playable: true,
  },
];
