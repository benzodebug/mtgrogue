// Ixalan's events: everybody is looking for the same city. Texts are our own. Odds are always written on the choice.
// The torn map leads on in stages (ctx.nextStage).
import type { GameEvent, EventCtx } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare, mine, evenOdds, tooWeak, needGold, noCreature } from "./event-kit.ts";

const P = "ixalan";
const hasGold = (c: EventCtx) => (c.curses.includes("drowned_gold") ? "The drowned already follow you." : null);
const isDino = (n: string) => /Dinosaur/.test(cardInfo(n)?.type ?? "");

export const IXALAN_EVENTS: GameEvent[] = [
  // ---- the torn map ----
  {
    id: "torn_map", planeId: P, category: "exploration", slots: [1, 2], title: "Half a Map",
    art: { name: "Treasure Map", set: "XLN" },
    text: "It's nailed to a palm tree with a good knife. The left half shows a river, a skull, and a door. The right half has been eaten by something with opinions.",
    choices: [
      { id: "follow", label: "Follow the left half", detail: "Gain 20 gold. Then decide whether to go deeper.", run: (c) => { c.gainGold(20); c.nextStage("skull_2"); return "The river is where it should be. In the mud beside it lie a boot and somebody's travel money."; } },
      { id: "knife", label: "Just take the knife", detail: "Heal 5.", run: (c) => { c.heal(5); return "You use it to open mangoes all afternoon. It's a very good knife."; } },
    ],
  },
  {
    id: "skull_2", planeId: P, category: "exploration", slots: [], title: "The Skull",
    art: { name: "Silent Gravestone", set: "RIX" },
    text: "On the map the skull was small. In the jungle it's the size of a chapel, and there are packs and lanterns between the teeth. Nobody seems to have come back for them.",
    choices: [
      { id: "teeth", label: "Climb between the teeth", detail: "Open an Ixalan booster. 1 chance in 4: something lives here (lose 4 life). The way leads on.", blocked: tooWeak(4),
        run: (c) => { const hit = c.rnd() < 0.25; if (hit) c.loseLife(4); c.openBooster("normal", "Left between the teeth"); c.nextStage("door_3"); return hit ? "The skull is empty. The nest inside it isn't. You lose 4 life and get out through an eye with a pack." : "A family of small lizards watches you search the packs. They already took everything edible."; } },
      { id: "home", label: "Turn around", detail: "Keep what you have.", run: () => "On the way back you find the other half of the map. It only says: DON'T." },
    ],
  },
  {
    id: "door_3", planeId: P, category: "risk", slots: [], title: "The Door",
    art: { name: "Primal Amulet", set: "XLN" },
    text: "A golden door with no wall around it, standing in a clearing. It's warm to the touch. From the other side comes the sound of a great many people being very quiet.",
    choices: [
      { id: "open", label: "Open it", detail: "Choose one of three rares in your colours. Even odds: the guardians object (lose 7 life).", blocked: tooWeak(7),
        run: (c) => { const caught = evenOdds(c); if (caught) c.loseLife(7); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Behind the door" }); return caught ? "They were being quiet because they were waiting for you. You lose 7 life, but the door closes behind you and not in front." : "A golden street, a hundred golden statues, and one open window. You're quick about it."; } },
      { id: "polish", label: "Scratch off some gold", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "The door makes a small, offended noise."; } },
    ],
  },
  // ---- pirates ----
  {
    id: "parley", planeId: P, category: "character", slots: [1, 2], title: "Captain's Table",
    art: { name: "Dire Fleet Captain", set: "XLN" },
    text: "The captain cheats at cards, and so do the first mate, the cook, and the parrot. They've been playing honestly with each other for years this way.",
    choices: [
      { id: "play", label: "Join the game", detail: "Stake 25 gold. Even odds: win 55 gold, or lose the stake.", blocked: needGold(25), run: (c) => { if (evenOdds(c)) { c.gainGold(55); return "You win with five aces. The table is impressed: they had only four. 55 gold."; } c.gainGold(-25); return "The parrot had the winning hand. It bites your coin to check it."; } },
      { id: "fight", label: "Say out loud that they cheat", detail: "Fight The Brazen Coalition (LIFE life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.", foe: { id: "brazen_coalition", life: -4 }, run: (c) => { c.fight("brazen_coalition", { gold: [30, 30], curated: "rare" }, -4); return "The room goes quiet. Then all the chairs scrape at once."; } },
      { id: "cook", label: "Help the cook", detail: "Heal 6.", run: (c) => { c.heal(6); return "Stew of the day is stew of the week. It improves every evening, he says, and he's right."; } },
    ],
  },
  {
    id: "drowned_chest", planeId: P, category: "sacrifice", slots: [1, 2], title: "The Chest at Low Water",
    art: { name: "Depths of Desire", set: "XLN" },
    text: "At low water you can see it from the beach: a chest, wide open, full to the top. Around it, very neatly, sit eleven skeletons.",
    choices: [
      { id: "all", label: "Take all of it", detail: "Gain 95 gold, but the drowned want a share (curse: Gold of the Drowned).", blocked: hasGold, run: (c) => { c.gainGold(95); c.addCurse("drowned_gold"); return "Nobody stops you. That night you count twelve sets of wet footprints around your tent."; } },
      { id: "one", label: "Take one handful", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "You nod to all eleven. One of them seems to nod back, but that may have been a crab."; } },
      { id: "bury", label: "Bury them", detail: "Lose 2 life. 2 more maximum life.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.gainMaxLife(2); return "It's hot work, and you say a few words. The sea is calm for the rest of the week. 2 more maximum life."; } },
    ],
  },
  {
    id: "goblin_cannon", planeId: P, category: "risk", slots: [1], title: "A Shortcut, Says the Goblin",
    art: { name: "Goblin Trailblazer", set: "RIX" },
    text: "\"Over the cliff takes a day,\" says the goblin. \"By cannon, no time at all.\" He has already sewn a cushion for you.",
    choices: [
      { id: "cannon", label: "Climb into the cannon", detail: "One of these, equally likely: an Ixalan booster, 45 gold, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("normal", "In the crow's nest"); return "You land in the crow's nest of somebody else's ship. There's a parcel there, and nobody to ask."; }
          if (roll === 1) { c.gainGold(45); return "You go straight through a wall and into a counting house. You leave through the same hole with 45 gold."; }
          c.loseLife(5); return "The cushion arrives safely. You lose 5 life.";
        } },
      { id: "powder", label: "Buy the powder instead", detail: "Pay 20 gold. Choose one of three instants or sorceries in your colours.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.offerCards({ from: "both", count: 3, power: [5, 8], filter: mine(c, isSpell), title: "Handle with care" }); return "He shows you what else it can do. The cliff is a little lower afterwards."; } },
      { id: "walk", label: "Walk", detail: "Heal 5.", run: (c) => { c.heal(5); return "It's a lovely day for it. Around noon a goblin passes overhead and waves."; } },
    ],
  },
  // ---- vampires ----
  {
    id: "dusk_chapel", planeId: P, category: "sacrifice", slots: [1, 2], title: "A Chapel with No Windows",
    art: { name: "Bishop of Rebirth", set: "XLN" },
    text: "The bishop is polite, pale, and very interested in your health. \"We ask for only a small donation,\" she says, and lays out a clean cloth and a cup.",
    choices: [
      { id: "donate", label: "Donate", detail: "Lose 7 life. Gain a relic of Ixalan.", blocked: tooWeak(7), run: (c) => { c.loseLife(7); const r = c.gainRelic(); return r ? `"Excellent year," she says, holding the cup to a candle. In return you receive the ${r}.` : "\"Excellent year,\" she says. The reliquary, she regrets, is empty: you own it all already."; } },
      { id: "confess", label: "Ask for a blessing", detail: "Pay 15 gold. Heal 9.", blocked: needGold(15), run: (c) => { c.gainGold(-15); c.heal(9); return "It works surprisingly well. You keep your collar buttoned all the same."; } },
      { id: "curtain", label: "Pull back the curtain", detail: "Even odds: 50 gold, or lose 4 life.", blocked: tooWeak(4), run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "Sunlight! The chapel is empty at once, and the collection box stands there alone. 50 gold."; } c.loseLife(4); return "It's already evening. You lose 4 life and the bishop's good opinion."; } },
      { id: "leave", label: "Remember another appointment", detail: "Heal 2.", run: (c) => { c.heal(2); return "\"Of course,\" says the bishop. \"We're open all night.\" You walk until you can hear birds again."; } },
    ],
  },
  {
    id: "conquistador_camp", planeId: P, category: "removal", slots: [1, 2], title: "The Abandoned Camp",
    art: { name: "Legion Conquistador", set: "XLN" },
    text: "Forty tents in perfect rows, forty suits of armour, and no one inside them. The jungle has started to grow through the third row. A ledger lies open on the captain's desk.",
    choices: [
      { id: "leave", label: "Leave some weight behind", detail: "Remove up to 2 cards from your collection and heal 5.", run: (c) => { c.heal(5); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to leave here" }); return "The jungle takes what's left lying around. You walk on with a lighter pack."; } },
      { id: "trade", label: "Sell to the scavengers", detail: "Remove up to 3 cards from your collection: 12 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "They come out of the ferns when they see you're not wearing a helmet."; } },
      { id: "ledger", label: "Read the ledger", detail: "Choose one of three cards in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 7], filter: mine(c), title: "Listed under supplies" }); return "The last entry says \"All is well\" and is underlined four times."; } },
    ],
  },
  // ---- merfolk and river ----
  {
    id: "river_toll", planeId: P, category: "character", slots: [1, 2], title: "The River Asks a Question",
    art: { name: "Shapers of Nature", set: "XLN" },
    text: "The water stands up in front of your raft and takes on a face. A merfolk sits on its shoulder. \"She wants to know where you're going,\" they say. \"She'd rather it was somewhere else.\"",
    choices: [
      { id: "truth", label: "\"To the golden city.\"", detail: "Lose 5 life. Choose one of three rares in your colours.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "The river's respect" }); return "She turns the raft over. Twice. Then she sets it down again and leaves something in it: honest people are rare."; } },
      { id: "nowhere", label: "\"Wherever you are.\"", detail: "Heal 8.", run: (c) => { c.heal(8); return "The river laughs, which moves you about a mile. The rest of the day you just drift."; } },
      { id: "shape", label: "Ask the merfolk to teach you", detail: "Pay 20 gold. 2 more maximum life.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.gainMaxLife(2); return "You learn to breathe with the current. The gold goes into the river, one coin at a time. 2 more maximum life."; } },
    ],
  },
  {
    id: "jade_totem", planeId: P, category: "card", slots: [1, 2], title: "The Jade Watchers",
    art: { name: "Jade Guardian", set: "XLN" },
    text: "Stone figures stand along the bank, covered in moss and older than the empire. When you walk past, all of them have been looking at you the whole time.",
    choices: [
      { id: "worlds", label: "Ask what they've seen", detail: "Choose one of four cards from Magic's middle years, in your colours.", run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "Long memories" }); return "They've seen others like you, who came from nowhere and went back there. They remember what those carried."; } },
      { id: "copy", label: "Carve one more", detail: "Pay 35 gold. Choose a card from your collection: gain two more copies of it.", blocked: needGold(35), run: (c) => { c.gainGold(-35); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose what to carve in jade" }); return "The carver has very steady hands and never asks why. In the morning there are three of them."; } },
      { id: "moss", label: "Clean off the moss", detail: "Heal 5.", run: (c) => { c.heal(5); return "One of them seems to lean into the brush. You take your time."; } },
    ],
  },
  // ---- dinosaurs and the empire ----
  {
    id: "lost_hatchling", planeId: P, category: "treasure", slots: [1, 2], title: "It Thinks You're Its Mother",
    art: { name: "Raptor Hatchling", set: "XLN" },
    text: "It comes up to your knee, has just hatched, and has decided. Behind you the ferns are moving. Whoever is really its mother comes up to a great deal more than your knee.",
    choices: [
      { id: "keep", label: "Keep it", detail: "Lose 4 life. Choose one of three Dinosaurs.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [5, 9], filter: isDino, title: "They grow so fast" }); return "You run. It thinks this is a game, and it's faster than you. By the evening it has brought friends."; } },
      { id: "return", label: "Bring it back", detail: "Even odds: heal 10, or lose 3 life.", blocked: tooWeak(3), run: (c) => { if (evenOdds(c)) { c.heal(10); return "She sniffs at you, thinks about it, and lies down around both of you. It's the warmest night of your life."; } c.loseLife(3); return "She takes the little one very gently, and you a little less gently. You lose 3 life."; } },
      { id: "distract", label: "Throw your lunch and go", detail: "Gain 20 gold.", run: (c) => { c.gainGold(20); return "It was a good lunch. In the trampled ferns you find what the last person here threw away."; } },
    ],
  },
  {
    id: "raptor_race", planeId: P, category: "risk", slots: [1, 2], title: "The Races at Pachatupa",
    art: { name: "Otepec Huntmaster", set: "XLN" },
    text: "Eight raptors, eight riders, and a track straight through the market. One of the riders has just been eaten a little. They're looking for a replacement.",
    choices: [
      { id: "ride", label: "Ride", detail: "Even odds: win 60 gold, or fall (lose 5 life).", blocked: tooWeak(5), run: (c) => { if (evenOdds(c)) { c.gainGold(60); return "You win by a snout, mostly because you couldn't find the brake. 60 gold and a wreath, which the raptor eats."; } c.loseLife(5); return "You leave the race at the fruit stall. The raptor goes on and comes in third. You lose 5 life."; } },
      { id: "swap", label: "Trade with the breeder", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.", blocked: noCreature,
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card you trade", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "The breeder's best" }); return "He looks at its teeth, then at yours, and shakes your hand."; } },
      { id: "stands", label: "Watch from the stands", detail: "Heal 6.", run: (c) => { c.heal(6); return "Roasted maize, a good seat, and nobody is chasing you for once."; } },
    ],
  },
  {
    id: "sun_priest", planeId: P, category: "upgrade", slots: [1, 2], title: "Three Faces of the Sun",
    art: { name: "Priest of the Wakening Sun", set: "XLN" },
    text: "At noon the temple is so bright that you have to feel your way in. The priest holds a mirror up to the sky. \"Whatever stands in the light,\" she says, \"becomes more of what it is.\"",
    choices: [
      { id: "card", label: "Hold a card in the light", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the light" }); return "For a moment you can see right through it. Then you can't look at it at all."; } },
      { id: "self", label: "Step into it yourself", detail: "Lose 5 life. 3 more maximum life.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.gainMaxLife(3); return "You'll have that sunburn for a while. And the feeling of being taller. 3 more maximum life."; } },
      { id: "wait", label: "Wait for the evening", detail: "Heal 6.", run: (c) => { c.heal(6); return "The third face of the sun is the kind one. You sit on warm steps until it's gone."; } },
    ],
  },
  {
    id: "storm_plain", planeId: P, category: "special", slots: [2], title: "Something Is Walking in the Storm",
    art: { name: "Etali, Primal Storm", set: "RIX" },
    text: "The lightning isn't falling, it's walking. Every step leaves a black, smoking footprint as long as a boat, and in every footprint something glitters.",
    choices: [
      { id: "steps", label: "Walk in its footprints", detail: "One of these, equally likely: a Gold-sealed booster, 2 more maximum life, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("elite", "Melted out of the ground"); return "The heat has melted something out of the earth that was buried very carefully."; }
          if (roll === 1) { c.gainMaxLife(2); return "You're struck, briefly, by something that means no harm. Everything tastes of metal. 2 more maximum life."; }
          c.loseLife(5); return "It turns around. You've never seen the inside of a thunderclap before. You lose 5 life.";
        } },
      { id: "glass", label: "Collect the glass", detail: "Lose 2 life. Gain 45 gold.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.gainGold(45); return "Where it stepped on sand, there's green glass, still hot. In the city they'll pay 45 gold for it."; } },
      { id: "shelter", label: "Watch from a cave", detail: "Heal 5.", run: (c) => { c.heal(5); return "The cave is already taken by a very small and very frightened dinosaur. You look after each other."; } },
    ],
  },
  // ---- the jungle itself ----
  {
    id: "hot_spring", planeId: P, category: "healing", slots: [2], title: "The Warm Pool",
    art: { name: "Atzocan Seer", set: "RIX" },
    text: "Steam between the trees, water as blue as paint, and on the other side a pirate, a vampire knight and an imperial soldier, up to their necks and not speaking to each other.",
    choices: [
      { id: "bathe", label: "Get in", detail: "Heal 10.", run: (c) => { c.heal(10); return "There's an unspoken truce in warm water. After an hour, the pirate offers everybody soap."; } },
      { id: "curse", label: "Wash off a curse", detail: "Remove a curse and heal 4.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(4); return `${gone ?? "The curse"} floats on the water for a while and then dissolves. The knight moves over a bit.`; } },
      { id: "clothes", label: "Go through their clothes", detail: "Gain 40 gold and lose 2 life.", blocked: tooWeak(2), run: (c) => { c.gainGold(40); c.loseLife(2); return "Three peoples who agree on nothing chase you through the jungle together. 40 gold."; } },
    ],
  },
  {
    id: "singing_flowers", planeId: P, category: "exploration", slots: [1], title: "Don't Smell the Flowers",
    art: { name: "Blossom Dryad", set: "XLN" },
    text: "That's what it says on the sign. Behind the sign is a clearing full of flowers as big as umbrellas, and they smell, even from here, of something you'd forgotten.",
    choices: [
      { id: "smell", label: "Smell the flowers", detail: "Even odds: heal 10, or lose 3 life.", blocked: tooWeak(3), run: (c) => { if (evenOdds(c)) { c.heal(10); return "You sleep for a day and a night and wake up under a blanket of petals, ten years younger."; } c.loseLife(3); return "You wake up with one leg already inside. It's a patient plant. You lose 3 life."; } },
      { id: "creature", label: "See what lives on them", detail: "Choose one of three creatures in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 7], filter: mine(c, isCreature), title: "Among the petals" }); return "You hold your breath and look underneath. Somebody looks back."; } },
      { id: "sign", label: "Repaint the sign", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "You make the letters bigger. Under the old sign lie 25 gold that somebody owed to the sign painter."; } },
    ],
  },
  {
    id: "gilded_statue", planeId: P, category: "treasure", slots: [2], title: "The Woman Made of Gold",
    art: { name: "Gilded Sentinel", set: "XLN" },
    text: "She's standing in the middle of the road with one hand stretched out, golden to the last eyelash. In her hand is a card. She doesn't look like someone who meant to become a statue.",
    choices: [
      { id: "card", label: "Take the card from her hand", detail: "Lose 3 life. Choose one of three strong cards in your colours.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c), title: "From a golden hand" }); return "Two of your fingertips turn yellow and cold. It passes. You keep them in your pocket for a week."; } },
      { id: "chip", label: "Chip a bit off the pedestal", detail: "Gain 35 gold.", run: (c) => { c.gainGold(35); return "Only the pedestal. You do have some manners. 35 gold."; } },
      { id: "hat", label: "Give her your hat", detail: "Heal 6.", run: (c) => { c.heal(6); return "The sun is strong here. You walk on without a hat and feel strangely good about it."; } },
    ],
  },
  {
    id: "smugglers_auction", planeId: P, category: "card", slots: [1, 2], title: "An Auction at Midnight",
    art: { name: "Ruthless Knave", set: "XLN" },
    text: "A cave, thirty lanterns, thirty people in false beards. The auctioneer whispers. The bidders whisper. Anyone who sneezes has bought something.",
    choices: [
      { id: "bid", label: "Bid on the sealed crate", detail: "Pay 45 gold. Open a Gold-sealed booster.", blocked: needGold(45), run: (c) => { c.gainGold(-45); c.openBooster("elite", "Lot number seven"); return "\"Sold,\" whispers the auctioneer, \"to the one with the real beard.\""; } },
      { id: "sneeze", label: "Sneeze", detail: "Even odds: open an Ixalan booster for nothing, or pay up to 20 gold for a stuffed parrot.", run: (c) => { if (evenOdds(c)) { c.openBooster("normal", "Bought by accident"); return "You've bought a parcel, and the one who was meant to pay has fled. Nobody asks further."; } c.gainGold(-Math.min(20, c.gold)); return "You now own a stuffed parrot. Halfway home it flies away."; } },
      { id: "guard", label: "Hold a lantern", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "It's honest work, or at least it's near some. 30 gold."; } },
    ],
  },
];
