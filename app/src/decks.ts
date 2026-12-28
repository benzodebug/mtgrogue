// Prebuilt decks for the first version (the duel test, PLAN.md §2 "First version").
// Card names are Oracle names; set codes pin the Alpha printing (LEA) where it exists.

export interface DeckEntry {
  name: string;
  count: number;
  setCode?: string;
}

export interface Decklist {
  name: string;
  cards: DeckEntry[];
}

// 30 cards, the run's starting deck size. Both players use it in the white mirror test.
export const WHITE_TEST_DECK: Decklist = {
  name: "White Test Deck",
  cards: [
    { name: "Plains", count: 12, setCode: "LEA" },
    { name: "Benalish Hero", count: 3, setCode: "LEA" },
    { name: "Mesa Pegasus", count: 2, setCode: "LEA" },
    { name: "Samite Healer", count: 2, setCode: "LEA" },
    { name: "White Knight", count: 3, setCode: "LEA" },
    { name: "Pearled Unicorn", count: 2, setCode: "LEA" },
    { name: "Serra Angel", count: 2, setCode: "LEA" },
    { name: "Swords to Plowshares", count: 2, setCode: "LEA" },
    { name: "Holy Strength", count: 1, setCode: "LEA" },
    { name: "Healing Salve", count: 1, setCode: "LEA" },
  ],
};

// Fixed decks for the other four characters, for the engine tests (a run starts from startpacks.ts instead): 30 cards, 12 basics, all Alpha (checked on Scryfall 2026-12-27).
const lea = (cards: [string, number][]): DeckEntry[] => cards.map(([name, count]) => ({ name, count, setCode: "LEA" }));

export const BLUE_STARTER: Decklist = {
  name: "Jace's Tides",
  cards: lea([["Island", 12], ["Merfolk of the Pearl Trident", 4], ["Prodigal Sorcerer", 3], ["Phantom Monster", 2],
    ["Wall of Air", 1], ["Air Elemental", 1], ["Water Elemental", 1], ["Sea Serpent", 1], ["Counterspell", 2],
    ["Unsummon", 2], ["Psionic Blast", 1]]),
};
export const BLACK_STARTER: Decklist = {
  name: "Liliana's Bargain",
  cards: lea([["Swamp", 12], ["Scathe Zombies", 3], ["Frozen Shade", 2], ["Black Knight", 2], ["Hypnotic Specter", 2],
    ["Wall of Bone", 1], ["Sengir Vampire", 1], ["Dark Ritual", 2], ["Terror", 2], ["Animate Dead", 1],
    ["Drain Life", 1], ["Unholy Strength", 1]]),
};
export const RED_STARTER: Decklist = {
  name: "Chandra's Spark",
  cards: lea([["Mountain", 12], ["Mons's Goblin Raiders", 3], ["Goblin Balloon Brigade", 2], ["Gray Ogre", 3],
    ["Hurloon Minotaur", 2], ["Hill Giant", 2], ["Earth Elemental", 1], ["Lightning Bolt", 2], ["Fireball", 1],
    ["Disintegrate", 1], ["Firebreathing", 1]]),
};
export const GREEN_STARTER: Decklist = {
  name: "Nissa's Grove",
  cards: lea([["Forest", 12], ["Llanowar Elves", 3], ["Grizzly Bears", 3], ["Giant Spider", 2], ["Ironroot Treefolk", 2],
    ["Craw Wurm", 2], ["War Mammoth", 1], ["Giant Growth", 2], ["Wild Growth", 2], ["Stream of Life", 1]]),
};

/** The deck in the engine's shape ({ identity: { name, setCode }, count }). */
export function toForgeDeck(deck: Decklist) {
  return {
    name: deck.name,
    cards: deck.cards.map((c) => ({
      identity: { name: c.name, ...(c.setCode ? { setCode: c.setCode } : {}) },
      count: c.count,
    })),
  };
}

export function deckSize(deck: Decklist) {
  return deck.cards.reduce((n, c) => n + c.count, 0);
}
