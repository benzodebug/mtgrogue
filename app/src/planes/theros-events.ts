// Theros's events: gods with opinions, and the mortals who live underneath them. Texts are our own. Odds are always
// written on the choice. The road to the Underworld goes in stages (ctx.nextStage).
import type { GameEvent, EventCtx } from "./types.ts";
import { powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare, textOf, mine, evenOdds, tooWeak, needGold, noCreature } from "./event-kit.ts";

const P = "theros";
const owesFerryman = (c: EventCtx) => (c.curses.includes("ferrymans_due") ? "The ferryman already knows your name." : null);
const isBlessing = (n: string) => /enchantment/i.test(textOf(n)) || /bestow|heroic|constellation/.test(textOf(n));

export const THEROS_EVENTS: GameEvent[] = [
  // ---- the way to the Underworld and back ----
  {
    id: "river_bank", planeId: P, category: "exploration", slots: [1, 2], title: "The Five Rivers",
    art: { name: "Returned Centaur", set: "THS" },
    text: "The path ends at a black river. A line of quiet people is waiting on the bank, each with a coin in hand. At the end of the line somebody has dropped quite a lot of coins.",
    choices: [
      { id: "coins", label: "Pick them up and queue", detail: "Gain 20 gold. Then decide whether to cross.", run: (c) => { c.gainGold(20); c.nextStage("ferry_2"); return "Nobody minds. Nobody here minds much of anything. The line moves up by one."; } },
      { id: "sit", label: "Sit in the grass for a while", detail: "Heal 5.", run: (c) => { c.heal(5); return "On this side of the river there are still crickets. You listen to them with new interest."; } },
    ],
  },
  {
    id: "ferry_2", planeId: P, category: "exploration", slots: [], title: "The Ferryman",
    art: { name: "Scholar of Athreos", set: "THS" },
    text: "He looks at your coin, then at your chest, which is going up and down. \"You're early,\" he says. It doesn't sound like a refusal.",
    choices: [
      { id: "cross", label: "Cross anyway", detail: "Open a Theros booster. 1 chance in 4: the water splashes you (lose 4 life). The way leads on.", blocked: tooWeak(4),
        run: (c) => { const hit = c.rnd() < 0.25; if (hit) c.loseLife(4); c.openBooster("normal", "Left on the ferry"); c.nextStage("underworld_3"); return hit ? "A wave comes over the side. It isn't wet, it's just very sad. You lose 4 life and hold on to a forgotten bag." : "Somebody left a bag on the bench. They won't be back for it."; } },
      { id: "back", label: "\"I'll come back later.\"", detail: "Keep what you have.", run: () => "\"Everybody does,\" says the ferryman." },
    ],
  },
  {
    id: "underworld_3", planeId: P, category: "risk", slots: [], title: "A Seat at His Table",
    art: { name: "Erebos, God of the Dead", set: "THS" },
    text: "The god of the dead eats alone. He points to the other chair. \"You may take one thing with you,\" he says. \"I have never let anybody do that. I would like to see what happens.\"",
    choices: [
      { id: "take", label: "Take one thing", detail: "Choose one of three rares in your colours. Even odds: he changes his mind (lose 7 life).", blocked: tooWeak(7),
        run: (c) => { const caught = evenOdds(c); if (caught) c.loseLife(7); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "One thing from below" }); return caught ? "\"No,\" he says, when you're nearly at the door. You keep running. It costs you 7 life." : "He watches you go. It's the first time in an age that he looks curious."; } },
      { id: "nothing", label: "Take nothing, and thank him", detail: "Heal 4.", run: (c) => { c.heal(4); return "He nods slowly. \"Later, then.\" The way up is shorter than the way down."; } },
    ],
  },
  // ---- gods and their moods ----
  {
    id: "heliod_temple", planeId: P, category: "sacrifice", slots: [1, 2], title: "The Temple of the Sun",
    art: { name: "Heliod, God of the Sun", set: "THS" },
    text: "The statue is thirty feet high and has a look of mild disappointment. A priest explains that the god prefers a gift that hurts a little.",
    choices: [
      { id: "blood", label: "Give something that hurts", detail: "Lose 7 life. Gain a relic of Theros.", blocked: tooWeak(7), run: (c) => { c.loseLife(7); const r = c.gainRelic(); return r ? `The statue now looks slightly less disappointed. At its feet lies the ${r}.` : "The statue looks satisfied, but the treasury is empty: you already own everything in it."; } },
      { id: "gold", label: "Give gold", detail: "Pay 25 gold. 2 more maximum life.", blocked: needGold(25), run: (c) => { c.gainGold(-25); c.gainMaxLife(2); return "A sunbeam finds you and stays with you all day. 2 more maximum life."; } },
      { id: "shade", label: "Enjoy the shade", detail: "Heal 5.", run: (c) => { c.heal(5); return "Say what you like about the sun god: his temple is wonderfully cool."; } },
    ],
  },
  {
    id: "purphoros_forge", planeId: P, category: "upgrade", slots: [1, 2], title: "The Forge Under the Mountain",
    art: { name: "Purphoros, God of the Forge", set: "THS" },
    text: "The mountain is hammering. Inside, a god with bronze in his skin throws a finished sword on a heap of finished swords and sighs. \"Boring,\" he says. \"Bring me something to fix.\"",
    choices: [
      { id: "forge", label: "Hand him a card", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the forge" }); return "He looks at it with real interest, and then hits it with a hammer."; } },
      { id: "bellows", label: "Work the bellows", detail: "Lose 3 life. Gain 45 gold.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainGold(45); return "Your eyebrows are gone. He pays you in gold drops that fell on the floor: 45."; } },
      { id: "scrap", label: "Melt down old cards", detail: "Remove up to 2 cards from your collection.", run: (c) => { c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to melt down" }); return "They burn blue and green. He hums while he watches."; } },
    ],
  },
  {
    id: "thassa_tide", planeId: P, category: "risk", slots: [1, 2], title: "Low Tide",
    art: { name: "Thassa, God of the Sea", set: "THS" },
    text: "The sea has gone out much further than it should, and it's in no hurry. Between the rocks lie shipwrecks that nobody has seen for three hundred years.",
    choices: [
      { id: "wreck", label: "Run for the wrecks", detail: "Even odds: 55 gold, or the sea comes back (lose 4 life).", blocked: tooWeak(4), run: (c) => { if (evenOdds(c)) { c.gainGold(55); return "You run back with full pockets, and the sea waits politely until you're out. 55 gold."; } c.loseLife(4); return "It was only breathing in. You lose 4 life and both shoes."; } },
      { id: "listen", label: "Wait for the goddess", detail: "Choose one of three instants or sorceries in your colours.", run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 7], filter: mine(c, isSpell), title: "What the tide says" }); return "She doesn't come. But the wave that rolls in at your feet knows a few things."; } },
      { id: "shells", label: "Collect shells", detail: "Heal 5.", run: (c) => { c.heal(5); return "You find a very good one. You can hear the city in it."; } },
    ],
  },
  {
    id: "oracle_smoke", planeId: P, category: "card", slots: [1, 2], title: "The Oracle Has Visitors",
    art: { name: "Omenspeaker", set: "THS" },
    text: "She sits on a stool above a crack in the floor and breathes in the smoke. \"You'll ask me about your future,\" she says. \"Then you'll ask me what that meant.\"",
    choices: [
      { id: "future", label: "Ask about your future", detail: "Choose one of four cards in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 4, power: [5, 7], filter: mine(c), title: "The oracle's answer" }); return "\"A great deck will fall,\" she says. You ask her what that means."; } },
      { id: "past", label: "Ask about the past", detail: "Pay 35 gold. Choose a card from your collection: gain two more copies of it.", blocked: needGold(35), run: (c) => { c.gainGold(-35); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card she remembers" }); return "\"That's easy,\" she says. \"That has already happened. Twice, if you like.\""; } },
      { id: "window", label: "Open a window", detail: "Heal 6.", run: (c) => { c.heal(6); return "She blinks. \"Oh,\" she says. \"That's much better.\" You spend a clear and pleasant afternoon."; } },
    ],
  },
  {
    id: "nyx_window", planeId: P, category: "special", slots: [2], title: "A Hole in the Night",
    art: { name: "Celestial Archon", set: "THS" },
    text: "On a hilltop, a piece of the night sky has come loose and is hanging at the height of a door. Stars drift behind it. Something in there is looking for a way to be real.",
    choices: [
      { id: "reach", label: "Reach in", detail: "One of these, equally likely: a Nyx-sealed booster, 2 more maximum life, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("elite", "From behind the stars"); return "Your fingers close on something that is mostly an idea. It comes out as a parcel."; }
          if (roll === 1) { c.gainMaxLife(2); return "Your arm comes back full of stars. They fade, but not completely. 2 more maximum life."; }
          c.loseLife(5); return "Something shakes your hand. It doesn't know its own strength yet. You lose 5 life.";
        } },
      { id: "dream", label: "Dream something for it", detail: "Choose one of three enchanted or heroic cards.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isBlessing, title: "Dreamed into being" }); return "You think of it as clearly as you can. It steps out and looks nearly right."; } },
      { id: "sleep", label: "Sleep under it", detail: "Heal 7.", run: (c) => { c.heal(7); return "You've never had such expensive dreams for free."; } },
    ],
  },
  // ---- mortals ----
  {
    id: "akros_games", planeId: P, category: "character", slots: [1, 2], title: "The Games of Akros",
    art: { name: "Arena Athlete", set: "THS" },
    text: "Forty thousand people are shouting, and one of the wrestlers hasn't turned up. The referee looks you over. \"You've got shoulders,\" he says.",
    choices: [
      { id: "wrestle", label: "Wrestle the soldiers", detail: "Fight The Akroan Phalanx (LIFE life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.", foe: { id: "akros_phalanx", life: -2 }, run: (c) => { c.fight("akros_phalanx", { gold: [30, 30], curated: "rare" }, -2); return "It turns out that \"wrestling\" is a loose term here. They've brought spears."; } },
      { id: "race", label: "Run the long race", detail: "Lose 3 life. 2 more maximum life.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainMaxLife(2); return "You come in ninth. The first eight had wings or hooves. 2 more maximum life."; } },
      { id: "bet", label: "Bet on the minotaur", detail: "Stake 20 gold. Even odds: win 45 gold, or lose the stake.", blocked: needGold(20), run: (c) => { if (evenOdds(c)) { c.gainGold(45); return "He wins the wrestling. Also, by accident, the discus. You collect 45 gold."; } c.gainGold(-20); return "It was the poetry round. There go your 20 gold."; } },
    ],
  },
  {
    id: "philosophers_porch", planeId: P, category: "character", slots: [1], title: "The Philosophers' Porch",
    art: { name: "Traveling Philosopher", set: "THS" },
    text: "Six people have been arguing since the morning about whether you can own a thing. They're delighted that somebody has come who owns things.",
    choices: [
      { id: "prove", label: "Prove them right", detail: "Remove up to 2 cards from your collection and heal 5.", run: (c) => { c.heal(5); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to give up" }); return "You give something away and feel lighter. Three of them applaud. The other three say that proves nothing."; } },
      { id: "sell", label: "Prove them wrong", detail: "Remove up to 3 cards from your collection: 12 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "You sell them something, and now they own it. A long silence follows."; } },
      { id: "wine", label: "Pour the wine", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "They tip well when they're winning, and by now everybody thinks they are."; } },
    ],
  },
  {
    id: "satyr_party", planeId: P, category: "healing", slots: [1, 2], title: "You're Invited",
    art: { name: "Satyr Hedonist", set: "THS" },
    text: "Pipes, torches, and a very long table in the middle of the wood. A satyr presses a cup into your hand. \"It's nobody's birthday!\" he shouts. \"We're celebrating that!\"",
    choices: [
      { id: "dance", label: "Dance", detail: "Heal 8.", run: (c) => { c.heal(8); return "You dance until the torches go out, and wake up in a hammock with a garland on. Nothing hurts."; } },
      { id: "drink", label: "Drink what's in the cup", detail: "One of these, equally likely: 3 more maximum life, 45 gold, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.gainMaxLife(3); return "It tastes of thunder and honey. You feel larger than before, and you are: 3 more maximum life."; }
          if (roll === 1) { c.gainGold(45); return "You don't remember what you bet on, but you won. 45 gold."; }
          c.loseLife(5); return "The table is as hard as it looks. You lose 5 life and one friend.";
        } },
      { id: "guest", label: "Ask who's leaving with you", detail: "Pay 20 gold. Choose one of three creatures in your colours.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: mine(c, isCreature), title: "New friends" }); return "Three hands go up. The 20 gold are for the barrel you broke."; } },
    ],
  },
  {
    id: "sirens_rock", planeId: P, category: "treasure", slots: [2], title: "Somebody Is Singing",
    art: { name: "Siren of the Fanged Coast", set: "BNG" },
    text: "The song is about you. It mentions your best qualities and gets most of them right. The rocks below are full of ships whose captains also had best qualities.",
    choices: [
      { id: "swim", label: "Swim closer", detail: "Lose 5 life. Open a Nyx-sealed booster.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.openBooster("elite", "From the wrecks"); return "You come to your senses on a pile of cargo, with a siren chewing on your sleeve. You lose 5 life and take a crate."; } },
      { id: "wax", label: "Put wax in your ears", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "In the great silence you search two of the wrecks. She keeps singing, and you wave."; } },
      { id: "sing", label: "Sing back", detail: "Heal 5.", run: (c) => { c.heal(5); return "She stops. She has never been answered before. You teach her the second voice."; } },
    ],
  },
  {
    id: "stone_garden", planeId: P, category: "risk", slots: [1, 2], title: "Remarkable Statues",
    art: { name: "Keepsake Gorgon", set: "THS" },
    text: "The statues in this garden are extremely lifelike. Most of them are running. Several are still holding their purses.",
    choices: [
      { id: "purses", label: "Collect the purses", detail: "Even odds: 50 gold, or she's home (lose 5 life).", blocked: tooWeak(5), run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "You apologise to each of them. It comes to 50 gold."; } c.loseLife(5); return "You leave with your eyes shut, through a rose bed. It's the right decision and costs 5 life."; } },
      { id: "free", label: "Try to free one", detail: "Lose 3 life. Choose one of three creatures in your colours.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.offerCards({ from: "both", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "Not stone any more" }); return "The stone cracks. Someone inside takes a breath they've waited forty years for."; } },
      { id: "leave", label: "Leave, looking at your feet", detail: "Heal 3.", run: (c) => { c.heal(3); return "You notice for the first time how nice your feet are."; } },
    ],
  },
  {
    id: "hydra_eggs", planeId: P, category: "exploration", slots: [1], title: "A Very Large Nest",
    art: { name: "Nemesis of Mortals", set: "THS" },
    text: "Each egg is the size of a barrel, and each one has more than one heartbeat. The mother is out. You can tell from the trees that she left in that direction.",
    choices: [
      { id: "egg", label: "Take an egg", detail: "Lose 4 life. Choose one of three strong creatures in your colours.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "It hatches" }); return "It hatches on the way and bites you in three places at once. Then it decides that you're its mother."; } },
      { id: "scales", label: "Gather lost scales", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "In the city they make shields from them. In the city they don't ask how you got them."; } },
      { id: "warm", label: "Warm your hands", detail: "Heal 5.", run: (c) => { c.heal(5); return "It's like sitting by a stove that is dreaming."; } },
    ],
  },
  {
    id: "setessa_gate", planeId: P, category: "character", slots: [1, 2], title: "The Gate of Setessa",
    art: { name: "Setessan Battle Priest", set: "THS" },
    text: "The city in the forest takes in every orphan and hardly any adults. The guard lowers her spear a little. \"You may come in if you can teach something,\" she says.",
    choices: [
      { id: "teach", label: "Teach a spell", detail: "Choose one of three instants or sorceries in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: mine(c, isSpell), title: "What they taught you back" }); return "Forty children learn it in an hour and then show you how to do it better."; } },
      { id: "falcon", label: "Train with the falcons", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.", blocked: noCreature,
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card that stays in Setessa", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "Who goes with you" }); return "One stays to look after the little ones. Another has waited years for a chance to leave."; } },
      { id: "supper", label: "Teach them a lullaby", detail: "Heal 7.", run: (c) => { c.heal(7); return "It works on you first."; } },
    ],
  },
  {
    id: "curse_lifter", planeId: P, category: "removal", slots: [2], title: "The Healer of Meletis",
    art: { name: "Battlewise Valor", set: "THS" },
    text: "The waiting room is full: a man with a tail, a woman who can only speak in rhyme, and somebody who used to be a goat. The healer waves you to the front. \"You look simple.\"",
    choices: [
      { id: "curse", label: "Show the curse", detail: "Remove a curse and heal 4.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(4); return `\"${gone ?? "That"}? We get that a lot.\" It comes off like a plaster.`; } },
      { id: "treat", label: "Get treated", detail: "Pay 20 gold. Heal 12.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.heal(12); return "Honey, linen, and a stern talk about gorgons. You feel new."; } },
      { id: "help", label: "Help in the waiting room", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "You hold the tail while she works. The former goat eats your hat."; } },
    ],
  },
  {
    id: "phenax_dice", planeId: P, category: "risk", slots: [1, 2], title: "A Game with a Stranger",
    art: { name: "Disciple of Phenax", set: "THS" },
    text: "The stranger wears a golden mask and has very quick hands. \"The god of lies has never cheated anybody,\" they say, and put three cups on the table.",
    choices: [
      { id: "loan", label: "Borrow the stake", detail: "Gain 85 gold, but the ferryman hears about it (curse: The Ferryman's Due).", blocked: owesFerryman, run: (c) => { c.gainGold(85); c.addCurse("ferrymans_due"); return "You win every round. Only outside do you read what you signed, and who signed for the other side."; } },
      { id: "cups", label: "Follow the middle cup", detail: "Stake 25 gold. 1 chance in 3: win 90 gold. Otherwise lose the stake.", blocked: needGold(25), run: (c) => { if (c.rnd() < 1 / 3) { c.gainGold(90); return "It's there. The stranger seems more surprised than you are. 90 gold."; } c.gainGold(-25); return "It isn't under any of the three. Your 25 gold aren't either."; } },
      { id: "watch", label: "Watch the hands", detail: "Lose 2 life. Choose one of three cards in your colours.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c), title: "Up their sleeve" }); return "You catch the wrist. A small knife, a short scuffle, and three cards fall out of the sleeve."; } },
    ],
  },
  {
    id: "forgotten_god", planeId: P, category: "treasure", slots: [2], title: "A Very Small Shrine",
    art: { name: "Karametra's Acolyte", set: "THS" },
    text: "It stands behind a stable. Somebody still brings a bowl of grain. When you bend down, a voice as thin as a hair asks whether you've come to believe in it.",
    choices: [
      { id: "believe", label: "Believe in it", detail: "Lose 4 life. 3 more maximum life.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.gainMaxLife(3); return "It costs you a little, as it does with all of them. But this one says thank you. 3 more maximum life."; } },
      { id: "band", label: "Ask what it remembers", detail: "Choose one of four cards from Magic's middle years, in your colours.", run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "Older prayers" }); return "It remembers other worlds, from when it was bigger. It tells you about them until dawn."; } },
      { id: "grain", label: "Fill the bowl", detail: "Pay 10 gold. Heal 8.", blocked: needGold(10), run: (c) => { c.gainGold(-10); c.heal(8); return "The next field you sleep in turns out to be the softest one in the country."; } },
    ],
  },
];
