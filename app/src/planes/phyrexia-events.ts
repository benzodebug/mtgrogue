// New Phyrexia's events: a machine world with a few people left in it. Texts are our own. Odds are always written on the
// choice. The shaft to the core goes down in stages (ctx.nextStage).
import type { GameEvent, EventCtx } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare, mine, evenOdds, tooWeak, needGold, noCreature } from "./event-kit.ts";

const P = "phyrexia";
const hasOil = (c: EventCtx) => (c.curses.includes("drop_of_oil") ? "There's already a drop on you." : null);
const isMachine = (n: string) => /Artifact/.test(cardInfo(n)?.type ?? "");

export const PHYREXIA_EVENTS: GameEvent[] = [
  // ---- down the shaft ----
  {
    id: "lacuna", planeId: P, category: "exploration", slots: [1, 2], title: "The Shaft",
    art: { name: "Razorverge Thicket", set: "SOM" },
    text: "A perfectly round hole, a mile across. The world is hollow here, and far below something is glowing. An iron staircase runs down the wall. Someone has hung a lantern on every hundredth step.",
    choices: [
      { id: "down", label: "Go down", detail: "Gain 20 gold. Then decide whether to go deeper.", run: (c) => { c.gainGold(20); c.nextStage("shaft_2"); return "At the ninth lantern you find a pack, a cold fire, and 20 gold. Whoever it was went on without them."; } },
      { id: "edge", label: "Rest at the edge", detail: "Heal 5.", run: (c) => { c.heal(5); return "Warm air comes up from below. If you don't think about where it's from, it's pleasant."; } },
    ],
  },
  {
    id: "shaft_2", planeId: P, category: "exploration", slots: [], title: "The Sorting Hall",
    art: { name: "Phyrexian Digester", set: "MBS" },
    text: "Belts run in from all sides. Everything this world has lost ends up here and is sorted: metal to the left, meat to the right, and on a small belt in the middle everything they don't understand.",
    choices: [
      { id: "belt", label: "Grab something from the middle belt", detail: "Open a Scars booster. 1 chance in 4: you get sorted (lose 4 life). The way leads on.", blocked: tooWeak(4),
        run: (c) => { const hit = c.rnd() < 0.25; if (hit) c.loseLife(4); c.openBooster("normal", "From the middle belt"); c.nextStage("shaft_3"); return hit ? "A claw picks you up and hesitates between left and right. You lose 4 life while it makes up its mind." : "Between a teapot and a love letter lies a sealed parcel. You take the letter too. Somebody should."; } },
      { id: "up", label: "Climb back up", detail: "Keep what you have.", run: () => "A thousand steps. At each lantern you turn around, and there's never anyone there, and it's never quite convincing." },
    ],
  },
  {
    id: "shaft_3", planeId: P, category: "risk", slots: [], title: "The Empty Throne",
    art: { name: "Phyrexia's Core", set: "NPH" },
    text: "At the bottom stands a throne with nobody on it. Around it hang the things that seven praetors have laid down here as gifts, each hoping the others would see.",
    choices: [
      { id: "take", label: "Take one of the gifts", detail: "Choose one of three rares in your colours. Even odds: the others see (lose 7 life).", blocked: tooWeak(7),
        run: (c) => { const caught = evenOdds(c); if (caught) c.loseLife(7); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "A gift for nobody" }); return caught ? "All the lamps turn towards you. You've never climbed a thousand steps so fast. You lose 7 life." : "For a week, seven praetors accuse each other of the theft. It's the best thing you've done for this world."; } },
      { id: "sit", label: "Sit on the throne for a moment", detail: "Heal 4.", run: (c) => { c.heal(4); return "It's uncomfortable. That explains a great deal."; } },
    ],
  },
  // ---- the last free people ----
  {
    id: "mirran_campfire", planeId: P, category: "healing", slots: [1, 2], title: "A Fire with No Smoke",
    art: { name: "Peace Strider", set: "MBS" },
    text: "They check your eyes, your gums, and your blood. Then a woman with one arm puts a blanket around you and hands you a bowl. \"Sorry,\" she says. \"We used to just say hello.\"",
    choices: [
      { id: "stay", label: "Stay the night", detail: "Heal 9.", run: (c) => { c.heal(9); return "They sing a song about five suns. Each of them sings a different one. You sleep like a stone."; } },
      { id: "cure", label: "Ask the healer about a curse", detail: "Remove a curse and heal 4.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(4); return `She has cured worse than ${gone ?? "that"}, though not often. She burns the cloth afterwards.`; } },
      { id: "watch", label: "Take the night watch", detail: "Lose 2 life. Gain 40 gold.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.gainGold(40); return "Something comes at three o'clock and regrets it. In the morning they give you everything they can spare."; } },
    ],
  },
  {
    id: "resistance_test", planeId: P, category: "character", slots: [1, 2], title: "\"Prove You're Not One of Them\"",
    art: { name: "Accorder Paladin", set: "MBS" },
    text: "Six people with spears stand around you, and a seventh is asking questions. So far your answers have been wrong. The question was how you are.",
    choices: [
      { id: "fight", label: "Prove it the hard way", detail: "Fight The Mirran Resistance (LIFE life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.", foe: { id: "mirran_resistance", life: -4 }, run: (c) => { c.fight("mirran_resistance", { gold: [30, 30], curated: "rare" }, -4); return "\"Machines don't get angry,\" says the seventh, and lifts her spear. \"Show me.\""; } },
      { id: "bleed", label: "Show them your blood", detail: "Lose 3 life. Choose one of three creatures in your colours.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.offerCards({ from: "both", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "Someone believes you" }); return "It's red. They all look at it for a long time. Then one of them packs a bag."; } },
      { id: "joke", label: "Tell a joke", detail: "Heal 5.", run: (c) => { c.heal(5); return "It's a terrible joke. Someone in the back row laughs until she cries. They lower the spears."; } },
    ],
  },
  {
    id: "old_soldier", planeId: P, category: "card", slots: [1, 2], title: "The Man Who Remembers",
    art: { name: "Auriok Replica", set: "SOM" },
    text: "He's old enough to have seen the plane before the oil. He tells everyone who sits down what the grass sounded like. It was made of copper, and it rang.",
    choices: [
      { id: "worlds", label: "Listen to the end", detail: "Choose one of four cards from Magic's middle years, in your colours.", run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "The way it used to be" }); return "He tells you how they fought back then. You take notes. He pretends not to see it, and speaks more slowly."; } },
      { id: "copy", label: "Let him copy a card", detail: "Pay 35 gold. Choose a card from your collection: gain two more copies of it.", blocked: needGold(35), run: (c) => { c.gainGold(-35); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card to copy" }); return "His hands shake until he picks up the engraving tool. Then they don't."; } },
      { id: "sit", label: "Just sit with him", detail: "Heal 6.", run: (c) => { c.heal(6); return "Neither of you says anything. In the distance, a last patch of copper grass rings."; } },
    ],
  },
  // ---- machines, mostly harmless ----
  {
    id: "myr_parade", planeId: P, category: "treasure", slots: [1], title: "Little Machines in a Row",
    art: { name: "Myr Galvanizer", set: "SOM" },
    text: "Forty Myr are marching through the dust in a perfect line. The one in front has lost its head and is walking in a wide circle. The rest follow it with great trust.",
    choices: [
      { id: "lead", label: "Take the lead", detail: "Choose one of three artifact cards.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isMachine, title: "They found this for you" }); return "You walk straight ahead, and they follow. At the end of the day they line up and hand you what they were carrying."; } },
      { id: "repair", label: "Look for its head", detail: "Lose 2 life. 2 more maximum life.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.gainMaxLife(2); return "It was under a fallen beam. You cut your hand, and forty small machines take turns at bandaging it. 2 more maximum life."; } },
      { id: "scrap", label: "Pick up what they drop", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "They drop quite a lot. The last one in the line turns around and looks at you."; } },
    ],
  },
  {
    id: "golem_question", planeId: P, category: "character", slots: [1, 2], title: "A Golem with a Question",
    art: { name: "Precursor Golem", set: "SOM" },
    text: "It has been sitting at the crossroads for eighty years, and it speaks slowly. \"I was made to protect somebody,\" it says. \"I have forgotten who. Was it you?\"",
    choices: [
      { id: "yes", label: "\"Yes.\"", detail: "Even odds: heal 12, or lose 4 life.", blocked: tooWeak(4), run: (c) => { if (evenOdds(c)) { c.heal(12); return "It walks beside you for two days, and nothing dares to come near. Then it sits down again, very content."; } c.loseLife(4); return "It hugs you. It has been waiting for eighty years, and it's made of stone. You lose 4 life."; } },
      { id: "no", label: "\"No, but I'll ask around.\"", detail: "Gain 35 gold.", run: (c) => { c.gainGold(35); return "It gives you its travel money, which it never needed. You really do ask around."; } },
      { id: "trade", label: "Leave someone with it", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.", blocked: noCreature,
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card that stays", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "Who comes along instead" }); return "Now it has somebody to protect. The one it used to protect by mistake is glad to stretch their legs."; } },
    ],
  },
  {
    id: "scrap_field", planeId: P, category: "removal", slots: [1, 2], title: "The Ship Graveyard",
    art: { name: "Rusted Relic", set: "SOM" },
    text: "Broken war machines lie here as far as you can see. A family lives in the biggest one. They've hung curtains in the cannon ports and put up a sign: WE BUY EVERYTHING.",
    choices: [
      { id: "sell", label: "Sell cards", detail: "Remove up to 3 cards from your collection: 12 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "The youngest does the counting. She's very strict."; } },
      { id: "dump", label: "Unload what you don't need", detail: "Remove up to 2 cards from your collection and heal 5.", run: (c) => { c.heal(5); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to leave here" }); return "It'll be a lamp by tomorrow, or part of a bed. You're invited to supper."; } },
      { id: "dig", label: "Search the wrecks", detail: "Even odds: 50 gold, or lose 3 life.", blocked: tooWeak(3), run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "Behind a hatch marked DO NOT OPEN lies a whole crew's pay. 50 gold."; } c.loseLife(3); return "Behind the hatch marked DO NOT OPEN was a spring. You lose 3 life."; } },
    ],
  },
  {
    id: "beacon_tower", planeId: P, category: "risk", slots: [1, 2], title: "The Signal Tower",
    art: { name: "Glimmerpost", set: "SOM" },
    text: "The tower is still sending. Nobody has listened in years, but every hour a light runs up its side and jumps into the clouds. The door is open. That's either good or very bad.",
    choices: [
      { id: "climb", label: "Climb up and catch the light", detail: "One of these, equally likely: a Scars booster, 45 gold, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("normal", "From the signal room"); return "In the signal room lies a parcel with a stamp on it. It was going to be sent tomorrow, for eleven years."; }
          if (roll === 1) { c.gainGold(45); return "The light passes through you and leaves a pleasant ringing. The keeper's wages are still in the drawer: 45 gold."; }
          c.loseLife(5); return "You catch it. You wouldn't do it again. You lose 5 life.";
        } },
      { id: "message", label: "Send a message", detail: "Pay 25 gold. Choose one of three instants or sorceries in your colours.", blocked: needGold(25), run: (c) => { c.gainGold(-25); c.offerCards({ from: "both", count: 3, power: [6, 8], filter: mine(c, isSpell), title: "Somebody answers" }); return "You only write \"Is anybody there?\" An hour later, the light comes back down."; } },
      { id: "sleep", label: "Sleep in the keeper's bed", detail: "Heal 6.", run: (c) => { c.heal(6); return "Clean sheets. On this world. You nearly cry."; } },
    ],
  },
  // ---- the improvers ----
  {
    id: "oil_pool", planeId: P, category: "sacrifice", slots: [1, 2], title: "The Black Pool",
    art: { name: "Blackcleave Cliffs", set: "SOM" },
    text: "It doesn't reflect the sky. It reflects you, but taller, stronger, and without that scar. Things glitter on the bottom, not very deep.",
    choices: [
      { id: "reach", label: "Reach in up to the elbow", detail: "Gain 100 gold, but a drop stays on you (curse: A Single Drop of Oil).", blocked: hasOil, run: (c) => { c.gainGold(100); c.addCurse("drop_of_oil"); return "You wash your hand eleven times. On the back of it there's a black spot, no bigger than a freckle. It was probably there before."; } },
      { id: "stick", label: "Use a long stick", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "It takes the whole afternoon. Afterwards the stick tries to walk away."; } },
      { id: "burn", label: "Set it on fire", detail: "Lose 3 life. 2 more maximum life.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainMaxLife(2); return "It screams in a language you nearly know. You stand there with singed hair and feel wonderful. 2 more maximum life."; } },
    ],
  },
  {
    id: "splicer_shop", planeId: P, category: "upgrade", slots: [1, 2], title: "The Splicer Is Taking Patients",
    art: { name: "Master Splicer", set: "NPH" },
    text: "White tiles, white light, white porcelain hands. \"Nothing to worry about,\" says the splicer. \"We only take out what you don't need. You'll be surprised how much that is.\"",
    choices: [
      { id: "card", label: "Offer a card instead", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the splicer" }); return "\"Oh, with pleasure.\" It takes four minutes, and you'd rather not have watched."; } },
      { id: "arm", label: "A small procedure", detail: "Lose 6 life. 4 more maximum life.", blocked: tooWeak(6), run: (c) => { c.loseLife(6); c.gainMaxLife(4); return "You insist on staying awake. Afterwards everything works, one rib a little better than before. 4 more maximum life."; } },
      { id: "tools", label: "Steal the instruments", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "\"Has anybody seen my small saw?\" you hear behind you. You walk a little faster."; } },
    ],
  },
  {
    id: "core_smith", planeId: P, category: "sacrifice", slots: [1, 2], title: "The Smith Who Looks Away",
    art: { name: "Ogre Menial", set: "NPH" },
    text: "In the Furnace Layer there are orders to report every stranger. The huge smith looks at you. Then he looks at the wall. \"I see nobody,\" he says loudly. \"Nobody should hurry up.\"",
    choices: [
      { id: "work", label: "Work a shift for him", detail: "Lose 7 life. Gain a relic of New Phyrexia.", blocked: tooWeak(7), run: (c) => { c.loseLife(7); const r = c.gainRelic(); return r ? `Twelve hours at the furnace. At the end the ${r} lies on the anvil, and the smith is looking at the wall again.` : "Twelve hours at the furnace. He'd like to give you something, but you already own everything he can make."; } },
      { id: "refugees", label: "Ask who else he hasn't seen", detail: "Choose one of three creatures in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [5, 7], filter: mine(c, isCreature), title: "Nobody at all" }); return "Behind the wall he keeps looking at, forty people are living. One of them comes with you."; } },
      { id: "warm", label: "Dry your clothes", detail: "Heal 5.", run: (c) => { c.heal(5); return "\"Nobody's boots are wet,\" the smith grumbles, and pushes them closer to the fire."; } },
    ],
  },
  {
    id: "surgical_bay", planeId: P, category: "risk", slots: [2], title: "The Library of Improvements",
    art: { name: "Vedalken Anatomist", set: "MBS" },
    text: "Every creature that ever lived here is kept in this hall, in drawings, in jars, and in some cases in person. The librarians have four arms each and are all busy.",
    choices: [
      { id: "steal", label: "Take a file", detail: "Lose 5 life. Choose one of three rares in your colours.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "File found" }); return "An alarm like a cold needle goes through your head. You lose 5 life and get out with the right folder, or at least a folder."; } },
      { id: "own", label: "Look yourself up", detail: "Even odds: 3 more maximum life, or lose 4 life.", blocked: tooWeak(4), run: (c) => { if (evenOdds(c)) { c.gainMaxLife(3); return "The file is thick, and under \"weaknesses\" someone has listed solutions. 3 more maximum life."; } c.loseLife(4); return "The last page has tomorrow's date. You leave in a hurry and through glass. You lose 4 life."; } },
      { id: "jars", label: "Open a few jars", detail: "Heal 5.", run: (c) => { c.heal(5); return "Small wings, small feet, a great deal of gratitude. It does you more good than them, perhaps."; } },
    ],
  },
  {
    id: "white_choir", planeId: P, category: "special", slots: [2], title: "The Choir of One Voice",
    art: { name: "Suture Priest", set: "NPH" },
    text: "A thousand figures of porcelain and red sinew sing one single note in a hall as bright as snow. It's beautiful. You notice that you've taken two steps forward.",
    choices: [
      { id: "sing", label: "Sing a second note", detail: "One of these, equally likely: a Compleated booster, 2 more maximum life, or lose 5 life.", blocked: tooWeak(5),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("elite", "What the choir dropped"); return "Harmony! There's no word for it here. In the confusion the altar is left alone for a minute."; }
          if (roll === 1) { c.gainMaxLife(2); return "One of the thousand joins in with you, very softly. You carry that with you: 2 more maximum life."; }
          c.loseLife(5); return "A thousand heads turn around in the same second. You lose 5 life on the way out.";
        } },
      { id: "wax", label: "Cover your ears and search the pews", detail: "Gain 35 gold.", run: (c) => { c.gainGold(35); return "People used to come here to pray. They left hats, prayer books, and 35 gold."; } },
      { id: "hum", label: "Leave, humming something else", detail: "Heal 5.", run: (c) => { c.heal(5); return "It's a silly song about a goat. You've never loved it so much."; } },
    ],
  },
  {
    id: "tangle_heart", planeId: P, category: "exploration", slots: [1], title: "One Green Leaf",
    art: { name: "Copperline Gorge", set: "SOM" },
    text: "In the middle of the copper forest, between trees that bleed rust, grows a plant. A real one, soft and green. Three beetles made of metal are guarding it, and they look determined.",
    choices: [
      { id: "water", label: "Give it your water", detail: "Heal 7.", run: (c) => { c.heal(7); return "The beetles make room. You sit there until dark, all five of you, and look at a leaf."; } },
      { id: "guard", label: "Clear the rust away", detail: "Lose 4 life. Choose one of three strong creatures in your colours.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "Something saw you do that" }); return "The rust bites back. When you're finished, something large has come out of the forest and sat down next to you."; } },
      { id: "seed", label: "Take one seed", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "In the camps they'd give anything for it. You let them have it for 30 gold, and they plant it before you've gone."; } },
    ],
  },
  {
    id: "arena_pit", planeId: P, category: "risk", slots: [1, 2], title: "Fights for the Overseers",
    art: { name: "Dross Ripper", set: "MBS" },
    text: "Down in the Dross they let machines fight each other for fun, which is odd, because officially they don't have any. The overseers place bets. One of them pushes a chair towards you.",
    choices: [
      { id: "bet", label: "Bet on the smaller one", detail: "Stake 25 gold. Even odds: win 55 gold, or lose the stake.", blocked: needGold(25), run: (c) => { if (evenOdds(c)) { c.gainGold(55); return "The smaller one had a second pair of arms folded away. 55 gold, and one overseer very nearly smiles."; } c.gainGold(-25); return "The smaller one is now part of the bigger one. There go your 25 gold."; } },
      { id: "enter", label: "Get into the pit", detail: "Lose 5 life. Open a Compleated booster.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.openBooster("elite", "The winner's crate"); return "You win because you do something no machine would think of: you trip. You lose 5 life and get the crate."; } },
      { id: "free", label: "Open the cages", detail: "Heal 5.", run: (c) => { c.heal(5); return "For the rest of the night the overseers are busy running. You haven't laughed like that since you got here."; } },
    ],
  },
  {
    id: "five_suns", planeId: P, category: "card", slots: [2], title: "All Five Suns",
    art: { name: "Seachrome Coast", set: "SOM" },
    text: "It happens once in many years: all five suns stand in the sky together. For an hour nothing on this world has a shadow, and even the machines stop and look up.",
    choices: [
      { id: "gift", label: "Hold out your hands", detail: "Choose one of four cards in your colours.", run: (c) => { c.offerCards({ from: "plane", count: 4, power: [6, 8], filter: mine(c), title: "Light from five sides" }); return "Light collects in your palms like water. When you open your fingers, it has made up its mind."; } },
      { id: "mint", label: "Mint a coin in each light", detail: "Pay 15 gold. Even odds: gain 65 gold, or nothing.", blocked: needGold(15), run: (c) => { c.gainGold(-15); if (evenOdds(c)) { c.gainGold(65); return "White, blue, black, red and green: collectors go mad for them. You sell the set for 65 gold."; } return "The metal melts and runs away between the plates of the ground. It was very pretty."; } },
      { id: "look", label: "Look up with the rest", detail: "Heal 7.", run: (c) => { c.heal(7); return "Beside you stands something with too many legs, and it doesn't move either. For an hour you're simply neighbours."; } },
    ],
  },
];
