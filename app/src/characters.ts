// Playable characters (PLAN.md D7: five mono-colour planeswalkers; 7c: ten two-colour characters), each with signature cards, a booster of their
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
  /** One or two of W U B R G ("WU"). */
  color: string;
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
  /** Dual lands every run starts with (two-colour characters). */
  lands: [string, number][];
  /** Their own booster and the cards it's made of (ownpacks.ts). */
  pack: { name: string; cards: string[] };
  playable: boolean;
  /** Replaced by another character: not offered any more, but runs begun with them go on. */
  retired?: boolean;
}

export const AJANI_STARTER: Decklist = { ...WHITE_TEST_DECK, name: "Ajani's Pride" };

export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id);
export const CHARACTERS: Character[] = [
  {
    id: "ajani", name: "Ajani", color: "W", colorName: "White",
    tagline: "The Pride's Guardian",
    blurb: "Lead the pride: cats and knights that grow with every point of life you gain, and Swords to Plowshares for whatever gets through.",
    portrait: { name: "Ajani Goldmane", set: "LRW" },
    deck: AJANI_STARTER, starterRelic: RELICS.hearthward_pendant,
    signature: OWN_CARDS.ajani.signature, lands: [],
    pack: { name: "Pride booster", cards: OWN_CARDS.ajani.pack },
    playable: true,
  },
  {
    id: "jace", name: "Jace", color: "U", colorName: "Blue",
    tagline: "The Mind's Eye",
    blurb: "Nothing is what it seems: illusions hit hard for their cost, Man-o'-War buys time, and Counterspell says no to the rest.",
    portrait: { name: "Jace Beleren", set: "LRW" },
    deck: BLUE_STARTER, starterRelic: RELICS.seers_lens,
    signature: OWN_CARDS.jace.signature, lands: [],
    pack: { name: "Mindscape booster", cards: OWN_CARDS.jace.pack },
    playable: true,
  },
  {
    id: "liliana", name: "Liliana", color: "B", colorName: "Black",
    tagline: "The Price of Power",
    blurb: "Every loss is a lesson. Specters empty the rival's hand, killing spells clear the way, and nothing that dies stays buried.",
    portrait: { name: "Liliana Vess", set: "LRW" },
    deck: BLACK_STARTER, starterRelic: RELICS.spiteful_thorn,
    signature: OWN_CARDS.liliana.signature, lands: [],
    pack: { name: "Gravebound booster", cards: OWN_CARDS.liliana.pack },
    playable: true,
  },
  {
    id: "chandra", name: "Chandra", color: "R", colorName: "Red",
    tagline: "The Flame Unbound",
    blurb: "Burn everything. Lightning Bolt clears the road, and Spitfire and Phoenix feed on every spark that hits the rival.",
    portrait: { name: "Chandra Nalaar", set: "LRW" },
    deck: RED_STARTER, starterRelic: RELICS.rusty_training_sword,
    signature: OWN_CARDS.chandra.signature, lands: [],
    pack: { name: "Wildfire booster", cards: OWN_CARDS.chandra.pack },
    playable: true,
  },
  {
    id: "nissa", name: "Nissa", color: "G", colorName: "Green",
    tagline: "The Voice of the Wilds",
    blurb: "Grow big, fast. Elves make the mana, baloths spend it, and one Overrun ends the game.",
    portrait: { name: "Nissa Revane", set: "ZEN" },
    deck: GREEN_STARTER, starterRelic: RELICS.wurmroot_acorn,
    signature: OWN_CARDS.nissa.signature, lands: [],
    pack: { name: "Wildwood booster", cards: OWN_CARDS.nissa.pack },
    playable: true,
  },
  // ---- two colours, each built around one mechanic ----
  {
    id: "teferi", name: "Teferi", color: "WU", colorName: "White · Blue",
    tagline: "The Keeper of Moments",
    blurb: "Time bends for you. Send your own creatures out of the moment and back in, and everything they do on arrival happens again.",
    portrait: { name: "Teferi, Hero of Dominaria", set: "DOM" },
    deck: null, starterRelic: RELICS.borrowed_hourglass,
    signature: OWN_CARDS.teferi.signature, lands: OWN_CARDS.teferi.lands!,
    pack: { name: "Timebend booster", cards: OWN_CARDS.teferi.pack },
    playable: true,
  },
  {
    id: "yuriko", name: "Yuriko", color: "UB", colorName: "Blue · Black",
    tagline: "The Unseen Blade",
    blurb: "Attack with what nobody can block. Before the damage lands, swap it for a ninja from your hand: the blow falls, and the secret is yours.",
    portrait: { name: "Yuriko, the Tiger's Shadow", set: "C18" },
    deck: null, starterRelic: RELICS.paper_lantern,
    signature: OWN_CARDS.yuriko.signature, lands: OWN_CARDS.yuriko.lands!,
    pack: { name: "Shadowstep booster", cards: OWN_CARDS.yuriko.pack },
    playable: true,
  },
  {
    id: "rakdos", name: "Rakdos", color: "BR", colorName: "Black · Red",
    tagline: "The Master of Revels",
    blurb: "Everyone is part of the show, once. Sacrifice goblins, devils and creatures borrowed from the rival, and make each exit hurt.",
    portrait: { name: "Rakdos, Lord of Riots", set: "RTR" },
    deck: null, starterRelic: RELICS.ringmasters_whip,
    signature: OWN_CARDS.rakdos.signature, lands: OWN_CARDS.rakdos.lands!,
    pack: { name: "Carnival booster", cards: OWN_CARDS.rakdos.pack },
    playable: true,
  },
  {
    id: "wrenn", name: "Wrenn and Six", color: "RG", colorName: "Red · Green",
    tagline: "The Dryad and the Tree",
    blurb: "Every step takes root. Each land that enters wakes your elementals, feeds your beasts and burns the rival, so never stop planting.",
    portrait: { name: "Wrenn and Six", set: "MH1" },
    deck: null, starterRelic: RELICS.restless_taproot,
    signature: OWN_CARDS.wrenn.signature, lands: OWN_CARDS.wrenn.lands!,
    pack: { name: "Landfall booster", cards: OWN_CARDS.wrenn.pack },
    playable: true,
  },
  {
    // (replaced by Wrenn and Six, user, 2026-12-30)
    id: "arlinn", name: "Arlinn", color: "RG", colorName: "Red · Green",
    tagline: "The Moon's Own",
    blurb: "Hold your spells for a turn and night falls: your werewolves turn, and the hunt begins. Strike before the rival brings back the day.",
    portrait: { name: "Arlinn Kord", set: "SOI" },
    deck: null, starterRelic: RELICS.moon_worn_collar,
    signature: OWN_CARDS.arlinn.signature, lands: OWN_CARDS.arlinn.lands!,
    pack: { name: "Moonrise booster", cards: OWN_CARDS.arlinn.pack },
    playable: false, retired: true,
  },
  {
    id: "trostani", name: "Trostani", color: "GW", colorName: "Green · White",
    tagline: "The Voice of the Grove",
    blurb: "One becomes many. Fill the field with tokens, then populate: every copy of your biggest one is another problem for the rival.",
    portrait: { name: "Trostani, Selesnya's Voice", set: "RTR" },
    deck: null, starterRelic: RELICS.conclave_seedpod,
    signature: OWN_CARDS.trostani.signature, lands: OWN_CARDS.trostani.lands!,
    pack: { name: "Conclave booster", cards: OWN_CARDS.trostani.pack },
    playable: true,
  },
  {
    id: "sorin", name: "Sorin", color: "WB", colorName: "White · Black",
    tagline: "The Last of the Bloodline",
    blurb: "Your life goes up, theirs goes down. Vampires drain the rival sip by sip, until every point you gain is a wound.",
    portrait: { name: "Sorin, Solemn Visitor", set: "KTK" },
    deck: null, starterRelic: RELICS.cracked_chalice,
    signature: OWN_CARDS.sorin.signature, lands: OWN_CARDS.sorin.lands!,
    pack: { name: "Bloodline booster", cards: OWN_CARDS.sorin.pack },
    playable: true,
  },
  {
    id: "niv_mizzet", name: "Niv-Mizzet", color: "UR", colorName: "Blue · Red",
    tagline: "The Dracogenius",
    blurb: "Knowledge burns. Draw more than your share every turn, and let faeries, insects and one very clever dragon turn cards into damage.",
    portrait: { name: "Niv-Mizzet, the Firemind", set: "GPT" },
    deck: null, starterRelic: RELICS.overcharged_coil,
    signature: OWN_CARDS.niv_mizzet.signature, lands: OWN_CARDS.niv_mizzet.lands!,
    pack: { name: "Firemind booster", cards: OWN_CARDS.niv_mizzet.pack },
    playable: true,
  },
  {
    id: "meren", name: "Meren", color: "BG", colorName: "Black · Green",
    tagline: "The Gravecaller",
    blurb: "Death is a pantry. Send creatures to your graveyard early, and call the best of them back again and again.",
    portrait: { name: "Meren of Clan Nel Toth", set: "C15" },
    deck: null, starterRelic: RELICS.boneyard_lantern,
    signature: OWN_CARDS.meren.signature, lands: OWN_CARDS.meren.lands!,
    pack: { name: "Rot and Bloom booster", cards: OWN_CARDS.meren.pack },
    playable: true,
  },
  {
    id: "nahiri", name: "Nahiri", color: "RW", colorName: "Red · White",
    tagline: "The Lithomancer",
    blurb: "A blade in every hand. Quick fighters pick up weapons far too big for them, and Bonesplitter does what its name says.",
    portrait: { name: "Nahiri, the Harbinger", set: "SOI" },
    deck: null, starterRelic: RELICS.masons_chisel,
    signature: OWN_CARDS.nahiri.signature, lands: OWN_CARDS.nahiri.lands!,
    pack: { name: "Stoneforge booster", cards: OWN_CARDS.nahiri.pack },
    playable: true,
  },
  {
    id: "zegana", name: "Zegana", color: "GU", colorName: "Green · Blue",
    tagline: "The Prime Speaker",
    blurb: "Life finds the next step. Each bigger creature makes the others evolve, and creatures with counters bring you cards.",
    portrait: { name: "Prime Speaker Zegana", set: "GTC" },
    deck: null, starterRelic: RELICS.tidepool_vial,
    signature: OWN_CARDS.zegana.signature, lands: OWN_CARDS.zegana.lands!,
    pack: { name: "Evolution booster", cards: OWN_CARDS.zegana.pack },
    playable: true,
  },
];
/** Everything a run of this character starts with before the boosters. */
export const startingCards = (ch: Character): [string, number][] => [...ch.signature, ...ch.lands];
