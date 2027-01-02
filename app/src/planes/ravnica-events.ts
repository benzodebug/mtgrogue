// Ravnica's events: ten guilds, and every one of them wants something. Texts are our own. Odds are always written on the
// choice. The Undercity gets darker the deeper you go (stages, ctx.nextStage).
import type { GameEvent, EventCtx } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare, textOf, mine, evenOdds, tooWeak, needGold, noCreature } from "./event-kit.ts";

const P = "ravnica";
const indebted = (c: EventCtx) => (c.curses.includes("unpaid_debt") ? "You already owe them." : null);
const isGold = (n: string) => (cardInfo(n)?.colors.length ?? 0) > 1;
const isGrower = (n: string) => isCreature(n) && /\+1\/\+1 counter|graft|bloodthirst/.test(textOf(n));
/** The deck is built on two colours or more, so there are multicoloured cards to offer. */
const twoColours = (c: EventCtx) => Object.values(c.deckColors).filter((n) => n >= 5).length > 1;

export const RAVNICA_EVENTS: GameEvent[] = [
  // ---- down, and further down ----
  {
    id: "undercity_stairs", planeId: P, category: "exploration", slots: [1, 2], title: "The Stairs Down",
    art: { name: "Duskmantle, House of Shadow", set: "RAV" },
    text: "Between two bakeries, a staircase leads down to an older street. Below that street, you can see the roofs of another one. Somebody has chalked an arrow on the wall and then tried to rub it out.",
    choices: [
      { id: "down", label: "Follow the arrow", detail: "Gain 20 gold. Then decide whether to go deeper.",
        run: (c) => { c.gainGold(20); c.nextStage("undercity_2"); return "Down here people still pay with coins from three treaties ago. You find a handful in a dry fountain."; } },
      { id: "bakery", label: "Go to the bakery instead", detail: "Heal 5.", run: (c) => { c.heal(5); return "Warm bread, a window seat, and nobody following you. Probably nobody."; } },
    ],
  },
  {
    id: "undercity_2", planeId: P, category: "exploration", slots: [], title: "The Street Under the Street",
    art: { name: "Wizened Snitches", set: "RAV" },
    text: "Small winged things sit along the gutters, whispering your name to each other and getting it nearly right. At the end of the street stands a crate with four different guild seals on it, all broken.",
    choices: [
      { id: "crate", label: "Open the crate", detail: "Open a Ravnica booster. 1 chance in 4: it was a trap (lose 4 life). The way on leads deeper.", blocked: tooWeak(4),
        run: (c) => { const hit = c.rnd() < 0.25; if (hit) c.loseLife(4); c.openBooster("normal", "The crate with four seals"); c.nextStage("undercity_3"); return hit ? "Four guilds, four traps. Three of them had already gone off. You lose 4 life and keep what's inside." : "Four guilds, four traps, and every one already sprung by somebody less lucky."; } },
      { id: "up", label: "Climb back up", detail: "Keep what you have.", run: () => "The whispering stops when you reach the sunlight. You don't look back to see why." },
    ],
  },
  {
    id: "undercity_3", planeId: P, category: "risk", slots: [], title: "The Door Without a Guild",
    art: { name: "Dimir Machinations", set: "RAV" },
    text: "Nine guilds have offices in the city. This is a tenth door. Behind it, on shelves that go on for a very long way, stand other people's memories in glass jars.",
    choices: [
      { id: "take", label: "Take a jar", detail: "Choose one of three rares in your colours. Even odds: somebody is home (lose 7 life).", blocked: tooWeak(7),
        run: (c) => { const caught = evenOdds(c); if (caught) c.loseLife(7); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Somebody's memory" }); return caught ? "\"That one,\" says a voice right behind you, \"is a favourite of mine.\" You lose 7 life before you find the stairs, but you don't drop the jar." : "You remember, very clearly, a spell you've never learned. Nobody stops you. You wonder whether you'll forget that part."; } },
      { id: "leave", label: "Close the door quietly", detail: "Keep what you have.", run: () => "When you look for the door again, there's a wall. When you ask about it, there has always been a wall." },
    ],
  },
  // ---- the guilds at work ----
  {
    id: "azorius_forms", planeId: P, category: "character", slots: [1], title: "The Queue at Prahv",
    art: { name: "Droning Bureaucrats", set: "GPT" },
    text: "To cross this square you need a permit. To get a permit you need a number. The number machine has a queue of its own, and an official is explaining the rules for queueing.",
    choices: [
      { id: "wait", label: "Wait your turn", detail: "Heal 7.", run: (c) => { c.heal(7); return "You sleep through most of it. Somebody has stamped your sleeve: APPROVED."; } },
      { id: "forge", label: "Forge a permit", detail: "Even odds: sell copies for 50 gold, or get caught (lose 4 life).", blocked: tooWeak(4),
        run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "It's better than the real one. The whole queue wants a copy, and you leave with 50 gold."; } c.loseLife(4); return "You spelled \"Azorius\" wrong. The arresters are very thorough about it. You lose 4 life."; } },
      { id: "study", label: "Read the law books", detail: "Choose one of three instants or sorceries in your colours.", run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 7], filter: mine(c, isSpell), title: "From the law books" }); return "Most spells turn out to be illegal. The books describe exactly how they're done."; } },
    ],
  },
  {
    id: "orzhov_loan", planeId: P, category: "sacrifice", slots: [1, 2], title: "A Loan from the Church",
    art: { name: "Orzhova, the Church of Deals", set: "GPT" },
    text: "The priest has kind eyes and a contract. \"We believe in you,\" he says, and turns the page to where you sign. The small print moves away when you try to read it.",
    choices: [
      { id: "sign", label: "Sign it", detail: "Gain 90 gold, but the church will want it back (curse: Unpaid Debt).", blocked: indebted,
        run: (c) => { c.gainGold(90); c.addCurse("unpaid_debt"); return "The gold is real. So is the thin grey spirit that now floats a few steps behind you, keeping count."; } },
      { id: "relic", label: "Pledge your blood", detail: "Lose 7 life. Gain a relic of Ravnica.", blocked: tooWeak(7),
        run: (c) => { c.loseLife(7); const r = c.gainRelic(); return r ? `They only take what they need, and they need quite a lot. From the vault they bring you the ${r}.` : "They take what they need, look through the vault, and apologise: nothing is left that you don't already own."; } },
      { id: "confess", label: "Just confess", detail: "Pay 10 gold: heal 7.", blocked: needGold(10), run: (c) => { c.gainGold(-10); c.heal(7); return "You feel lighter afterwards. So does your purse."; } },
    ],
  },
  {
    id: "izzet_test", planeId: P, category: "upgrade", slots: [1, 2], title: "Volunteers Wanted",
    art: { name: "Izzet Boilerworks", set: "GPT" },
    text: "The laboratory door has been replaced many times. A mage with no eyebrows is delighted to see you. \"It worked twice!\" she says. \"Different things happened, but it worked!\"",
    choices: [
      { id: "card", label: "Put a card in the machine", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the machine" }); return "It goes in flat and comes out humming. The mage writes down \"three times\"."; } },
      { id: "self", label: "Get in yourself", detail: "One of these, equally likely: 3 more maximum life, 50 gold, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.gainMaxLife(3); return "Every hair on your body stands up and stays up. You have 3 more maximum life."; }
          if (roll === 1) { c.gainGold(50); return "Your buttons have turned to gold. You sell them for 50 and hold your coat shut."; }
          c.loseLife(5); return "\"Ah,\" says the mage. \"That's a new one.\" You lose 5 life and one boot.";
        } },
      { id: "wires", label: "Pocket some copper wire", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "Nobody notices. A ceiling comes down somewhere, and nobody notices that either."; } },
    ],
  },
  {
    id: "rakdos_circus", planeId: P, category: "risk", slots: [1, 2], title: "Tonight Only",
    art: { name: "Rakdos Carnarium", set: "DIS" },
    text: "A tent has gone up where a courthouse stood yesterday. The posters promise fire, knives, and a prize for anybody who's still on stage at the end.",
    choices: [
      { id: "stage", label: "Go up on stage", detail: "Lose 6 life. Choose one of three rares in your colours.", blocked: tooWeak(6),
        run: (c) => { c.loseLife(6); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "The prize" }); return "You're still on stage at the end. So is most of your coat. The crowd wants you back tomorrow."; } },
      { id: "knives", label: "Bet on the knife thrower", detail: "Stake 20 gold. Even odds: win 45 gold, or lose the stake.", blocked: needGold(20), run: (c) => { if (evenOdds(c)) { c.gainGold(45); return "He hits every apple, and one of them was even on somebody's head. You win 45 gold."; } c.gainGold(-20); return "He was aiming for the apple. There go your 20 gold, and the apple's owner."; } },
      { id: "outside", label: "Pick up lost purses outside", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "People leave that tent in a hurry. You tidy up after them."; } },
    ],
  },
  {
    id: "selesnya_song", planeId: P, category: "healing", slots: [2], title: "The Singing Garden",
    art: { name: "Selesnya Sanctuary", set: "RAV" },
    text: "Behind a wall, in the middle of all that stone, there's a garden. Forty people sit in the grass and hum one note. They move up to make room before you've asked.",
    choices: [
      { id: "hum", label: "Hum along", detail: "Heal 10.", run: (c) => { c.heal(10); return "For an hour you're forty-one people. Every one of them feels better."; } },
      { id: "cleanse", label: "Let them take your burden", detail: "Remove a curse and heal 4.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(4); return `${gone ?? "The curse"} is shared among forty people, and so there's hardly any left of it.`; } },
      { id: "friend", label: "Ask who'd like to travel", detail: "Choose one of three creatures in your colours.", run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 8], filter: mine(c, isCreature), title: "One of them stands up" }); return "The note changes a little when one of them stands up. Then it finds its way back."; } },
    ],
  },
  {
    id: "simic_tank", planeId: P, category: "special", slots: [2], title: "The Growth Tank",
    art: { name: "Simic Growth Chamber", set: "DIS" },
    text: "Behind thick glass, something with too many good ideas is swimming in circles. \"We only improve,\" says the biomancer. \"We've never had a complaint in words.\"",
    choices: [
      { id: "graft", label: "Accept an improvement", detail: "Lose 4 life. 3 more maximum life.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.gainMaxLife(3); return "It itches for a day and then you forget which part of you is new. 3 more maximum life."; } },
      { id: "creature", label: "Take a specimen", detail: "Pay 25 gold. Choose one of three creatures that grow.", blocked: needGold(25), run: (c) => { c.gainGold(-25); c.offerCards({ from: "plane", count: 3, power: [4, 8], filter: isGrower, title: "Specimens" }); return "It comes in a jar. The biomancer recommends a bigger jar by Thursday."; } },
      { id: "pet", label: "Tap on the glass", detail: "Heal 4.", run: (c) => { c.heal(4); return "It taps back. You do this for some time, and it's surprisingly restful."; } },
    ],
  },
  {
    id: "boros_drill", planeId: P, category: "character", slots: [1, 2], title: "The Recruiting Sergeant",
    art: { name: "Sunhome, Fortress of the Legion", set: "RAV" },
    text: "\"You!\" shouts the sergeant. \"You look like somebody who gets hit a lot!\" She means it as praise. Behind her, a patrol is warming up.",
    choices: [
      { id: "spar", label: "Take on the patrol", detail: "Fight The Wojek Patrol (LIFE life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.", foe: { id: "boros_legion", life: -5 },
        run: (c) => { c.fight("boros_legion", { gold: [30, 30], curated: "rare" }, -5); return "\"That's the spirit!\" The patrol forms a line. It's a very straight line."; } },
      { id: "train", label: "Join the morning drill", detail: "Lose 3 life. 2 more maximum life.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainMaxLife(2); return "Two hundred push-ups, a speech, and two hundred more. You've never been so tired or so upright."; } },
      { id: "canteen", label: "Find the canteen", detail: "Heal 6.", run: (c) => { c.heal(6); return "The stew is grey, hot and endless. An army marches on it, and now you see how."; } },
    ],
  },
  {
    id: "golgari_market", planeId: P, category: "removal", slots: [1, 2], title: "Nothing Goes to Waste",
    art: { name: "Golgari Rot Farm", set: "RAV" },
    text: "The market is lit by mushrooms. Everything on sale here was once something else. \"Give us what you don't need,\" says the trader, who might be growing a little. \"We'll find a use.\"",
    choices: [
      { id: "compost", label: "Give up some cards", detail: "Remove up to 2 cards from your collection and heal 5.", run: (c) => { c.heal(5); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards for the compost" }); return "By evening something green is growing where you dropped them. The soup is free for donors."; } },
      { id: "sell", label: "Sell cards", detail: "Remove up to 3 cards from your collection: 12 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "The trader sniffs at each one and pays by the smell."; } },
      { id: "swap", label: "Trade a creature", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.", blocked: noCreature,
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card they keep", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "What grew from it" }); return "They plant it with great respect. You're told not to watch, and you hear why."; } },
    ],
  },
  {
    id: "gruul_bonfire", planeId: P, category: "exploration", slots: [1], title: "The Bonfire in the Ruins",
    art: { name: "Skarrg, the Rage Pits", set: "GPT" },
    text: "Whole streets have fallen in here, and nobody has come to sweep up. Around a fire as high as a house, the clans are hitting each other and laughing. A place in the circle is free.",
    choices: [
      { id: "brawl", label: "Step into the circle", detail: "Lose 4 life. Choose one of three strong creatures in your colours.", blocked: tooWeak(4),
        run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "Respect" }); return "You lose three teeth's worth of dignity and win a friend. That's how it's done here."; } },
      { id: "feast", label: "Eat what's on the fire", detail: "Heal 6.", run: (c) => { c.heal(6); return "You don't ask what it was. It had been a big one, and it's very good."; } },
      { id: "rubble", label: "Dig in the rubble", detail: "Even odds: 45 gold, or nothing.", run: (c) => { if (evenOdds(c)) { c.gainGold(45); return "Under the bricks lies a bank, or at least the important part of one. You find 45 gold."; } return "Bricks. Under the bricks, more bricks."; } },
    ],
  },
  // ---- the city itself ----
  {
    id: "rooftop_race", planeId: P, category: "risk", slots: [1, 2], title: "The Rooftop Couriers",
    art: { name: "Silkwing Scout", set: "DIS" },
    text: "Letters travel over the roofs, because the streets take a week. A courier with a twisted ankle holds out her satchel. \"Four districts. Before the bell. Don't look down, it goes on.\"",
    choices: [
      { id: "run", label: "Take the satchel", detail: "Even odds: gain 55 gold, or fall (lose 4 life).", blocked: tooWeak(4), run: (c) => { if (evenOdds(c)) { c.gainGold(55); return "You land on the last sill with the first stroke of the bell. The letter says \"thank you\", and so do 55 gold."; } c.loseLife(4); return "You looked down. It goes on. Three awnings and a fruit stall later you've lost 4 life and the satchel."; } },
      { id: "read", label: "Read the letters first", detail: "Lose 2 life. Choose one of three instants or sorceries in your colours.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: mine(c, isSpell), title: "Somebody else's mail" }); return "One of the envelopes bites. Another one is worth it."; } },
      { id: "carry", label: "Carry the courier home", detail: "Heal 5.", run: (c) => { c.heal(5); return "Her grandmother won't let you leave before the third helping."; } },
    ],
  },
  {
    id: "two_guild_wedding", planeId: P, category: "card", slots: [1, 2], title: "A Wedding Between Guilds",
    art: { name: "Selesnya Evangel", set: "RAV" },
    text: "The families are from different guilds and sit on different sides. Nobody has drawn a weapon yet, and the cake is enormous. They need a guest who belongs to neither.",
    choices: [
      { id: "speech", label: "Make a speech", detail: "Your deck is built on two colours: choose one of three multicoloured cards in your colours.", showIf: twoColours,
        run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 9], filter: mine(c, isGold), title: "A gift from both families" }); return "You talk about two things becoming better together. Both sides think you mean them. Both sides send a present, for once the same one."; } },
      { id: "gifts", label: "Guard the gift table", detail: "Open a Ravnica booster. Pay 20 gold for a present of your own.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.openBooster("normal", "From the gift table"); return "Nothing is stolen all evening. The couple insist that you take one home."; } },
      { id: "cake", label: "Eat cake", detail: "Heal 6.", run: (c) => { c.heal(6); return "You have a slice from each side, to be fair. Then another round, to be sure."; } },
    ],
  },
  {
    id: "city_archive", planeId: P, category: "card", slots: [1, 2], title: "The Archive of Everything",
    art: { name: "Prahv, Spires of Order", set: "DIS" },
    text: "Ten thousand years of paper. The archivist hasn't seen a visitor since spring and has prepared a short tour, which lasts until the evening.",
    choices: [
      { id: "worlds", label: "Ask about other worlds", detail: "Choose one of four cards from Magic's middle years, in your colours.", run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "Filed under: elsewhere" }); return "\"Officially there are none,\" says the archivist, and unlocks a cabinet marked NONE."; } },
      { id: "copy", label: "Order a copy", detail: "Pay 35 gold. Choose a card from your collection: gain two more copies of it.", blocked: needGold(35), run: (c) => { c.gainGold(-35); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card to be copied" }); return "In triplicate, as the law demands. One copy was the one you came with."; } },
      { id: "dust", label: "Help with the dusting", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "You do the letter A. The archivist pays you and cries a little."; } },
    ],
  },
  {
    id: "tin_street_thief", planeId: P, category: "treasure", slots: [1], title: "A Hand in Your Pocket",
    art: { name: "Tin Street Hooligan", set: "GPT" },
    text: "Tin Street is crowded, and one of the hands in your pocket isn't yours. It belongs to a goblin, who looks at you as if you'd caught him doing you a favour.",
    choices: [
      { id: "chase", label: "Chase him home", detail: "One of these, equally likely: a Ravnica booster, 40 gold, or an ambush (lose 4 life).", blocked: tooWeak(4),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("normal", "The goblin's collection"); return "He lives in a chimney with a very fine collection. You let him keep the spoons."; }
          if (roll === 1) { c.gainGold(40); return "He drops everything he took today to run faster. It comes to 40 gold, and very little of it is yours."; }
          c.loseLife(4); return "He has brothers. You lose 4 life and learn all their names.";
        } },
      { id: "hire", label: "Hire him", detail: "Pay 25 gold. Choose one of three cards that somebody will miss.", blocked: needGold(25), run: (c) => { c.gainGold(-25); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c), title: "Slightly used" }); return "\"What colour do you like?\" he asks, and is back before you've finished answering."; } },
      { id: "teach", label: "Show him how it's done", detail: "Gain 20 gold.", run: (c) => { c.gainGold(20); return "It turns out his own pockets aren't safe either. He applauds."; } },
    ],
  },
  {
    id: "agyrem_ghosts", planeId: P, category: "healing", slots: [2], title: "The Ghost Quarter",
    art: { name: "Souls of the Faultless", set: "GPT" },
    text: "The dead of this city don't leave it. They have their own district, with their own street lamps. An old woman you can see through asks if you'd carry her shopping, for company.",
    choices: [
      { id: "carry", label: "Carry the basket", detail: "Heal 8.", run: (c) => { c.heal(8); return "It weighs nothing. She tells you about a summer four hundred years ago, and you walk out into the evening feeling rested."; } },
      { id: "debt", label: "Ask about lifting a curse", detail: "Remove a curse and heal 3.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(3); return `"Oh, that," she says, and unpicks ${gone ?? "the curse"} from your shoulder like a loose thread.`; } },
      { id: "grave", label: "Look for unclaimed estates", detail: "Lose 3 life. Gain 50 gold.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainGold(50); return "One of the estates turns out to be claimed after all. You leave through a wall that wasn't meant for the living."; } },
    ],
  },
  {
    id: "nephilim_wakes", planeId: P, category: "special", slots: [2], title: "Something Older Than the City",
    art: { name: "Witch-Maw Nephilim", set: "GPT" },
    text: "The square bulges. Then it breaks, and something climbs out that was asleep before there were guilds, or streets, or people to name it. It doesn't seem to be angry. It's just very large.",
    choices: [
      { id: "ride", label: "Climb onto it", detail: "One of these, equally likely: a Guild-sealed booster, 2 more maximum life, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("elite", "From a broken vault"); return "It walks through a guild vault without slowing down. You reach out as you pass."; }
          if (roll === 1) { c.gainMaxLife(2); return "From up there you see that the city really has no end. Something in you stretches to fit: 2 more maximum life."; }
          c.loseLife(5); return "It scratches its back on a cathedral. You were on its back. You lose 5 life.";
        } },
      { id: "help", label: "Get people out of the way", detail: "Lose 3 life. Gain 45 gold.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainGold(45); return "You carry out children, two cats, and a banker, who insists on paying for all of them."; } },
      { id: "watch", label: "Watch from a balcony", detail: "Heal 5.", run: (c) => { c.heal(5); return "Somebody brings out chairs, and somebody else brings tea. This isn't the strangest thing to happen this week."; } },
    ],
  },
];
