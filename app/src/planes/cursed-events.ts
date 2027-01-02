// Two events per plane that put its cursed relics on the table: three to choose from, all of them helpful and none of them kind.
// Texts are our own. Every relic named in a detail line shows its picture and rules under the choice (relicsIn).
import type { GameEvent, EventCtx } from "./types.ts";
import { setOf } from "../cards.ts";

interface Offer { relic: string; name: string; label: string; says: string }
const take = (o: Offer, i: number) => ({
  id: "take" + (i + 1), label: o.label, detail: `You take it with you: ${o.name}.`,
  showIf: (c: EventCtx) => !c.relics.includes(o.relic), run: (c: EventCtx) => { c.gainRelic(o.relic); return o.says; },
});
const event = (planeId: string, id: string, title: string, art: GameEvent["art"], text: string, offers: Offer[], leave: { label: string; says: string }): GameEvent => ({
  id, planeId, category: "risk", slots: [1, 2], title, art, text,
  choices: [...offers.map(take), { id: "leave", label: leave.label, detail: "Heal 4.", run: (c) => { c.heal(4); return leave.says; } }],
});

export const INNISTRAD_CURSED_EVENTS: GameEvent[] = [
  event("innistrad", "nursery_attic", "The Attic Nursery", { name: "Creepy Doll", set: "ISD" },
    "The house has been empty for sixty years, and somebody has been dusting the attic. Three things are laid out on a small table, as if for a tea party. There's a fourth chair, just your size.",
    [
      { relic: "doll_of_forgotten_children", name: "The Doll of Forgotten Children", label: "Pick up the doll", says: "She's warm. By the time you reach the stairs, you've stopped wondering whose voice that is." },
      { relic: "the_mirror_that_lies", name: "The Mirror That Lies", label: "Look in the mirror", says: "You look wonderful. You look rested. You decide to keep it, although your reflection had already nodded." },
      { relic: "the_unholy_wedding_ring", name: "The Unholy Wedding Ring", label: "Try on the ring", says: "It fits. Somewhere under the floor somebody says, \"I do.\"" },
    ], { label: "Stay on the stairs", says: "You rest on the third step, which is as far up as you're going. Behind you a small chair scrapes back in disappointment." }),
  event("innistrad", "gallows_market", "The Gallows Market", { name: "Village Cannibals", set: "ISD" },
    "On the night before a hanging, the condemned sell what they won't need. The guard holds the lantern and takes a share. \"All sales are final,\" he says. Nobody laughs.",
    [
      { relic: "still_beating_heart", name: "The Still-Beating Heart", label: "Buy the wet parcel", says: "It's wrapped in newspaper, and it's keeping time. Your own heart quickly falls into step." },
      { relic: "shackles_of_the_damned", name: "Shackles of the Damned", label: "Take the shackles", says: "They come off the seller with a sigh and go into your pack with another. The second one wasn't the seller's." },
      { relic: "the_widows_coin", name: "The Widow's Coin", label: "Accept the coin", says: "She pays you to take it. That should have told you something." },
    ], { label: "Share your bread instead", says: "You all eat together and nobody mentions the morning. It does you more good than it should." }),
];

export const THEROS_CURSED_EVENTS: GameEvent[] = [
  event("theros", "three_weavers", "Three Sisters at a Loom", { name: "Scholar of Athreos", set: "THS" },
    "Three old women share a loom, a pair of scissors and one cup of tea. \"You're not due,\" says the first. \"But you may have a leftover,\" says the second. The third is measuring you.",
    [
      { relic: "thread_of_the_fates", name: "Thread of the Fates", label: "Take the thread", says: "It's exactly as long as you are. You can see a little way ahead along it, and you wish you couldn't." },
      { relic: "stone_of_sisyphus", name: "Stone of Sisyphus", label: "Take the pebble", says: "It's a very small stone. By the first hill you've noticed that it's always at the bottom." },
      { relic: "crown_of_hubris", name: "Crown of Hubris", label: "Take the crown", says: "\"Oh, that one,\" they say together, and giggle. It suits you. It really does. Everyone else is just jealous." },
    ], { label: "Hold the wool for them", says: "You sit there for an hour with your hands out. They tie a knot in something and won't say what, but you feel better." }),
  event("theros", "empty_pedestals", "The Empty Pedestals", { name: "Returned Phalanx", set: "THS" },
    "The shrine belongs to a god nobody remembers. Three gifts still lie before the empty pedestals. As you come nearer, there's a strong feeling of being counted.",
    [
      { relic: "sirens_silver_comb", name: "Siren's Silver Comb", label: "Take the comb", says: "There's a song caught in its teeth. It makes other people stop. It also makes you forget what you were holding." },
      { relic: "midas_tarnished_ring", name: "Midas' Tarnished Ring", label: "Take the ring", says: "Your purse grows heavier at once. Your lunch has also turned to gold, which is less practical." },
      { relic: "mask_of_the_false_god", name: "Mask of the False God", label: "Put on the mask", says: "You hear prayers now. Most of them are complaints." },
    ], { label: "Leave a flower", says: "It's the first in four hundred years. Something large and forgotten sleeps a little better, and so do you." }),
];

export const ZENDIKAR_CURSED_EVENTS: GameEvent[] = [
  event("zendikar", "last_camp", "The Last Camp", { name: "Pilgrim's Eye", set: "WWK" },
    "The tents are still up and the kettle is full. The expedition's journal ends in the middle of a word. Their best finds are packed and labelled: DO NOT TAKE.",
    [
      { relic: "map_of_the_endless_wilds", name: "Map of the Endless Wilds", label: "Take the map", says: "It shows a great many paths. As soon as you choose one, the others are gone, and they weren't only on the map." },
      { relic: "roil_twisted_compass", name: "Roil-Twisted Compass", label: "Take the compass", says: "The needle points at something, then at something else. Whatever it points at grows. You try to hold it very still." },
      { relic: "expeditioners_burden", name: "Expeditioner's Burden", label: "Take the biggest pack", says: "It holds everything you could need. You keep finding a hole in it, always somewhere new." },
    ], { label: "Drink the tea", says: "It's still hot. You decide not to think about that, and it's very good tea." }),
  event("zendikar", "whispering_dig", "The Whispering Dig", { name: "Pawn of Ulamog", set: "ROE" },
    "The digging stopped when the diggers began to hum. They're sitting around the pit, smiling at nothing, and they've lined up what they found. \"It's for you,\" they say, in one voice.",
    [
      { relic: "eldrazi_spawn_husk", name: "Eldrazi Spawn Husk", label: "Pick up the husk", says: "It's empty, and it weighs nothing. Colours look a little further away than they did before." },
      { relic: "unstable_hedron", name: "Unstable Hedron", label: "Pick up the hedron", says: "The first touch hurts. After that everything is much too easy." },
      { relic: "nullstone_fragment", name: "Nullstone Fragment", label: "Pick up the grey stone", says: "The humming stops wherever you hold it. So do the birds." },
    ], { label: "Lead the diggers away", says: "An hour down the path they blink and ask what day it is. They cook you dinner out of pure relief." }),
];

export const IXALAN_CURSED_EVENTS: GameEvent[] = [
  event("ixalan", "captains_wreck", "The Captain Who Stayed", { name: "Sleek Schooner", set: "XLN" },
    "The ship lies on its side in the jungle, two days from any water. The captain is still at the wheel, and has been for about ninety years. The hold is open, and the gold in it is very clean.",
    [
      { relic: "greedy_captains_hoard", name: "The Greedy Captain's Hoard", label: "Take the captain's share", says: "You can carry all of it. It's only when you try to run that you notice what it costs." },
      { relic: "sunken_treasure_map", name: "The Sunken Treasure Map", label: "Take the wet map", says: "It won't dry. Every morning it shows you two ways, and one of them washes off." },
      { relic: "false_golden_idol", name: "The False Golden Idol", label: "Take the idol", says: "You bite it. It isn't gold. It bites back, and that isn't gold either." },
    ], { label: "Bury the captain", says: "It's hot work, but the jungle goes quiet, almost polite. You sleep well for the first time in days." }),
  event("ixalan", "flooded_shrine", "The Flooded Shrine", { name: "Depths of Desire", set: "XLN" },
    "The water in the shrine is warm and clear, and three things lie at the bottom, just within reach. The carvings on the wall show people reaching. There are no carvings of what happens next.",
    [
      { relic: "idol_of_the_drowned_city", name: "Idol of the Drowned City", label: "Reach for the idol", says: "Machines hum when you carry it past. Living things step back." },
      { relic: "raptors_jealous_totem", name: "Raptor's Jealous Totem", label: "Reach for the totem", says: "It approves of anything with big teeth. It has already looked at your smaller friends, and sighed." },
      { relic: "conquistadors_heavy_armor", name: "Conquistador's Heavy Armor", label: "Reach for the armour", says: "Nothing will ever get through it. It takes you a while to stand up, and longer to stop falling over." },
    ], { label: "Wash your face and go", says: "The water does you good. Behind you something sinks slowly back to the bottom." }),
];

/** The same for the planes written with craft-kit.ts: id, title, picture, text, three times relic, label and what it says, then the way out. */
type CursedEvent = [id: string, title: string, art: string, text: string, offers: [relic: string, label: string, says: string][], leave: string, left: string];
export const cursedEvents = (planeId: string, nameOf: (relic: string) => string, list: CursedEvent[]): GameEvent[] => list.map(([id, title, art, text, offers, label, says]) =>
  event(planeId, id, title, { name: art, set: setOf(art) }, text, offers.map(([relic, way, told]) => ({ relic, name: nameOf(relic), label: way, says: told })), { label, says }));
