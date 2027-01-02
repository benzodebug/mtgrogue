// Zendikar's events: expeditions, traps, bargains and a world that moves. Texts are our own. Odds are always written on
// the choice. The Floating Ruin gets riskier the further you climb (stages, ctx.nextStage).
import type { GameEvent, EventCtx } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare, textOf, mine, evenOdds, tooWeak, needGold, noCreature } from "./event-kit.ts";

const P = "zendikar";
const marked = (c: EventCtx) => (c.curses.includes("brood_mark") ? "You already carry this curse." : null);
const isLandCard = (n: string) => /landfall|whenever a land|land card|additional land|lands you control/.test(textOf(n));
const isGear = (n: string) => /Equipment|Aura/.test(cardInfo(n)?.type ?? "");

export const ZENDIKAR_EVENTS: GameEvent[] = [
  // ---- climb as far as you dare ----
  {
    id: "floating_ruin", planeId: P, category: "exploration", slots: [1, 2], title: "The Floating Ruin",
    art: { name: "Emeria, the Sky Ruin", set: "ZEN" },
    text: "A piece of a temple hangs in the air, held there by nothing. Somebody left ropes. Somebody also left a boot, still laced, a long way down.",
    choices: [
      { id: "climb", label: "Climb to the first ledge", detail: "Gain 20 gold. Then decide whether to go higher.",
        run: (c) => { c.gainGold(20); c.nextStage("floating_ruin_2"); return "Coins are wedged between the stones, thrown up here by people making wishes. The whole ruin hums under your hands."; } },
      { id: "camp", label: "Sleep in its shadow", detail: "Heal 5.", run: (c) => { c.heal(5); return "It rains upwards for a while. You sleep better than you have in weeks."; } },
    ],
  },
  {
    id: "floating_ruin_2", planeId: P, category: "exploration", slots: [], title: "The Tilting Hall",
    art: { name: "Hedron Matrix", set: "ROE" },
    text: "The hall leans one way, thinks about it, and leans the other. Across the floor stands a sealed chest.",
    choices: [
      { id: "cross", label: "Run for the chest", detail: "Open a Zendikar booster. 1 chance in 4: a stone hits you (lose 4 life). The top of the ruin is above.", blocked: tooWeak(4),
        run: (c) => { const hit = c.rnd() < 0.25; if (hit) c.loseLife(4); c.openBooster("normal", "The chest in the tilting hall"); c.nextStage("floating_ruin_3"); return hit ? "You get the chest open just as the ceiling lets go of a stone. You lose 4 life and keep the chest." : "Three steps, a slide, a jump. The chest isn't even locked."; } },
      { id: "down", label: "Climb down", detail: "Keep what you have.", run: () => "The rope is shorter than it was. You decide not to think about that." },
    ],
  },
  {
    id: "floating_ruin_3", planeId: P, category: "risk", slots: [], title: "The Top of the World",
    art: { name: "Eye of Ugin", set: "WWK" },
    text: "At the very top, a hedron turns slowly in an empty room. Inside it, something shines. The wind has stopped, which can't be good.",
    choices: [
      { id: "take", label: "Reach inside", detail: "Choose one of three rares in your colours. Even odds: the ruin falls with you on it (lose 7 life).", blocked: tooWeak(7),
        run: (c) => { const fall = evenOdds(c); if (fall) c.loseLife(7); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Inside the hedron" }); return fall ? "Your fingers close around it, and the ruin remembers that it's made of stone. You lose 7 life on the way down." : "Your fingers close around it. The hedron stops turning. Nothing else happens, and that's the frightening part."; } },
      { id: "down", label: "Leave it turning", detail: "Keep what you have.", run: () => "You climb down backwards, without taking your eyes off it." },
    ],
  },
  // ---- roads and risks ----
  {
    id: "rope_bridge", planeId: P, category: "risk", slots: [1], title: "The Rope Bridge",
    art: { name: "Kor Hookmaster", set: "ZEN" },
    text: "Four ropes and some planks, over a canyon that growls. On the far side lies a pack somebody dropped. On this side, a Kor is mending the knots and politely saying nothing.",
    choices: [
      { id: "run", label: "Run across", detail: "Even odds: gain 50 gold, or lose 4 life.", blocked: tooWeak(4),
        run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "The planks fall behind you one after another, but they fall behind you. There are 50 gold in the pack."; } c.loseLife(4); return "The bridge moves aside. You don't. You climb out an hour later with 4 life less and no pack."; } },
      { id: "guide", label: "Hire the Kor", detail: "Pay 15 gold: open a Zendikar booster from the pack.", blocked: needGold(15),
        run: (c) => { c.gainGold(-15); c.openBooster("normal", "The dropped pack"); return "The Kor walks across on one rope, humming, and is back before you've counted the money."; } },
      { id: "around", label: "Take the long way", detail: "Heal 4.", run: (c) => { c.heal(4); return "It costs half a day. There are berries, and none of them bite."; } },
    ],
  },
  {
    id: "roil_storm", planeId: P, category: "special", slots: [1, 2], title: "The Roil Comes",
    art: { name: "Roil Elemental", set: "ZEN" },
    text: "The birds leave first. Then the ground rolls over like a sleeper pulling at a blanket, and a hill you were going to climb goes for a walk.",
    choices: [
      { id: "ride", label: "Ride it out", detail: "One of these, equally likely: heal 8, 2 more maximum life, or lose 4 life.", blocked: tooWeak(4),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.heal(8); return "It sets you down in a meadow that wasn't there this morning. The grass closes your wounds: you heal 8."; }
          if (roll === 1) { c.gainMaxLife(2); return "For a moment you feel the whole world breathing, and you breathe with it: 2 more maximum life."; }
          c.loseLife(4); return "It sets you down hard, twice. You lose 4 life.";
        } },
      { id: "chase", label: "Chase the storm", detail: "Lose 3 life. Choose one of three land-magic cards.", blocked: tooWeak(3),
        run: (c) => { c.loseLife(3); c.offerCards({ from: "plane", count: 3, power: [5, 8], filter: isLandCard, title: "What the Roil turned up" }); return "You run where the ground is newest. It cuts your feet and shows you things nobody has seen yet."; } },
      { id: "wait", label: "Find solid rock", detail: "Heal 4.", run: (c) => { c.heal(4); return "The rock is solid. Mostly. You sit on it until the hills have settled."; } },
    ],
  },
  {
    id: "trapmakers_door", planeId: P, category: "risk", slots: [2], title: "The Trapmaker's Door",
    art: { name: "Pitfall Trap", set: "ZEN" },
    text: "The door says WELCOME in nine languages. The floor in front of it is very clean, and slightly the wrong colour.",
    choices: [
      { id: "force", label: "Walk in anyway", detail: "Lose 6 life. Choose one of three rares in your colours.", blocked: tooWeak(6),
        run: (c) => { c.loseLife(6); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Behind the door" }); return "Darts, then a pit, then a smaller pit inside the pit. The trapmaker has left a note at the end: \"Well done. Help yourself.\""; } },
      { id: "study", label: "Study the mechanism", detail: "Your deck has 5 or more blue cards: choose one of three rares in your colours and pay nothing.", showIf: (c) => c.deckColors.U >= 5,
        run: (c) => { c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Behind the door" }); return "Third tile, second tile, knock twice. The door opens and looks a little disappointed."; } },
      { id: "parts", label: "Sell the trap for parts", detail: "Gain 35 gold.", run: (c) => { c.gainGold(35); return "Good springs are worth money. You leave the sign."; } },
    ],
  },
  {
    id: "baloth_tracks", planeId: P, category: "exploration", slots: [1], title: "Baloth Tracks",
    art: { name: "Territorial Baloth", set: "ZEN" },
    text: "The footprints are fresh, and deep enough to bathe in. A tracker has nailed up a list of prices, and then, apparently, left in a hurry.",
    choices: [
      { id: "hunt", label: "Follow the tracks", detail: "Lose 4 life. Choose one of three strong creatures in your colours.", blocked: tooWeak(4),
        run: (c) => { c.loseLife(4); c.offerCards({ from: "plane", count: 3, power: [6, 8], filter: mine(c, isCreature), title: "The end of the trail" }); return "You find it. It finds you. By the end you've come to a sort of understanding."; } },
      { id: "snare", label: "Set a snare", detail: "Even odds: 45 gold, or nothing.", run: (c) => { if (evenOdds(c)) { c.gainGold(45); return "Something small and furious is in the snare by morning. The tracker's price for it is 45 gold."; } return "Something has eaten the snare."; } },
      { id: "water", label: "Follow them to water", detail: "Heal 6.", run: (c) => { c.heal(6); return "Animals know where the good springs are. You wait politely until it's your turn."; } },
    ],
  },
  // ---- people ----
  {
    id: "expedition_camp", planeId: P, category: "character", slots: [1, 2], title: "The Expedition's Fire",
    art: { name: "Ondu Cleric", set: "ZEN" },
    text: "Five adventurers, one fire, and an argument about whose fault the map is. They wave you over: a sixth opinion can't hurt.",
    choices: [
      { id: "join", label: "Join them for a day", detail: "Choose one of three creatures in your colours.",
        run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 8], filter: mine(c, isCreature), title: "One of them comes along" }); return "It was the map's fault. By evening you're friends, and one of them would like to see where you're going."; } },
      { id: "rest", label: "Rest by the fire", detail: "Heal 6.", run: (c) => { c.heal(6); return "Somebody plays a flute badly. It's the best music you've heard in days."; } },
      { id: "spar", label: "Challenge them", detail: "Fight The Sea Gate Expedition (LIFE life). Win: choose one of three rares and gain 30 gold. Lose: the run ends.", foe: { id: "expedition", life: -6 },
        run: (c) => { c.fight("expedition", { gold: [30, 30], curated: "rare" }, -6); return "\"Finally,\" says the one with the biggest axe."; } },
    ],
  },
  {
    id: "goblin_salvage", planeId: P, category: "shop", slots: [1], title: "Goblin Salvage",
    art: { name: "Goblin Shortcutter", set: "ZEN" },
    text: "A cave with a counter in it. Behind the counter sits a goblin with one eyebrow, and behind the goblin stands everything that ever fell off a cliff.",
    choices: [
      { id: "crate", label: "Buy a crate", detail: "Pay 25 gold: open a Zendikar booster.", blocked: needGold(25), run: (c) => { c.gainGold(-25); c.openBooster("normal", "A salvaged crate"); return "\"No refunds,\" says the goblin, before you've opened it."; } },
      { id: "swap", label: "Swap a card", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card to swap" }); return "The goblin bites your card, nods, and digs in the pile up to the ankles."; } },
      { id: "sell", label: "Sell cards", detail: "Remove up to 3 cards from your collection: 12 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 12, title: "Choose up to 3 cards to sell" }); return "\"Is it shiny? Does it explode? Could it?\""; } },
    ],
  },
  {
    id: "kor_pilgrims", planeId: P, category: "removal", slots: [1, 2], title: "The Kor Pilgrims",
    art: { name: "Kor Cartographer", set: "ZEN" },
    text: "A line of Kor walks past with everything they own on their backs, which is very little. \"What you carry, carries you,\" one of them signs. \"Usually downwards.\"",
    choices: [
      { id: "lighten", label: "Leave something behind", detail: "Remove up to 2 cards from your collection and heal 5.", run: (c) => { c.heal(5); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to leave behind" }); return "You add your burden to a cairn by the road. Your shoulders notice at once."; } },
      { id: "gear", label: "Ask about their gear", detail: "Choose one of three pieces of equipment or auras.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [4, 8], filter: (n) => isGear(n) && (cardInfo(n)!.colors.length === 0 || mine(c)(n)), title: "Kor gear" }); return "They show you how to tie it, how to throw it, and how not to hang from it."; } },
      { id: "walk", label: "Walk with them", detail: "2 more maximum life, but pay 30 gold for the shrine.", blocked: needGold(30), run: (c) => { c.gainGold(-30); c.gainMaxLife(2); return "You put your coins on a ledge over a drop with no bottom. The way back feels shorter, and you feel stronger."; } },
    ],
  },
  {
    id: "bloodchief_tithe", planeId: P, category: "sacrifice", slots: [2], title: "The Bloodchief's Tithe",
    art: { name: "Malakir Bloodwitch", set: "ZEN" },
    text: "The vampires of Malakir have set up a table on the road, with a clean white cloth. \"Everyone who passes gives something,\" says the lady at the table. \"We do pay.\"",
    choices: [
      { id: "blood", label: "Roll up your sleeve", detail: "Lose 6 life. Gain 70 gold.", blocked: tooWeak(6), run: (c) => { c.loseLife(6); c.gainGold(70); return "She's quick and very professional. You get 70 gold and a biscuit."; } },
      { id: "servant", label: "Offer a servant", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.", blocked: noCreature,
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card they keep", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "The bloodchief's exchange" }); return "\"A fair trade,\" she says, and snaps her fingers. Somebody larger steps out from behind the tent."; } },
      { id: "run", label: "Jump the table", detail: "Even odds: nothing happens, or lose 3 life.", blocked: tooWeak(3), run: (c) => { if (evenOdds(c)) return "They're too well dressed to run."; c.loseLife(3); return "They're not too well dressed to run. You lose 3 life."; } },
      { id: "wait", label: "Queue behind somebody richer", detail: "Heal 2.", run: (c) => { c.heal(2); return "It takes until dark, and then the table is folded up, and they wish you a pleasant evening. You've had a good sit."; } },
    ],
  },
  {
    id: "zulaport_race", planeId: P, category: "risk", slots: [1, 2], title: "The Lizard Race at Zulaport",
    art: { name: "Lagac Lizard", set: "ROE" },
    text: "Zulaport has no laws, but it does have a race track. Three saddled lizards look at the finish line with total indifference.",
    choices: [
      { id: "favourite", label: "Bet on the favourite", detail: "Stake 20 gold. Even odds: win 40 gold, or lose the stake.", blocked: needGold(20), run: (c) => { if (evenOdds(c)) { c.gainGold(40); return "The favourite wins by a tongue. You're 40 gold richer."; } c.gainGold(-20); return "The favourite stops halfway to eat a spectator's hat. There go your 20 gold."; } },
      { id: "outsider", label: "Bet on the outsider", detail: "Stake 20 gold. 1 chance in 4: win 100 gold, or lose the stake.", blocked: needGold(20), run: (c) => { if (c.rnd() < 0.25) { c.gainGold(100); return "Nobody has ever seen it run before. Neither has it. You win 100 gold and leave town quickly."; } c.gainGold(-20); return "The outsider goes outside. Your 20 gold go with it."; } },
      { id: "ride", label: "Ride one yourself", detail: "Lose 3 life. Gain 35 gold.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainGold(35); return "You come second and arrive in several places at once. The crowd throws money."; } },
      { id: "leave", label: "Keep your purse shut", detail: "Nothing happens.", run: () => "On the way out you check your purse. Then you check it again." },
    ],
  },
  // ---- knowledge, copies and trade-ups ----
  {
    id: "sea_gate_library", planeId: P, category: "card", slots: [1, 2], title: "The Lighthouse Library",
    art: { name: "Sea Gate Loremaster", set: "ZEN" },
    text: "The lighthouse at Sea Gate is full of books and people telling each other to be quiet. Everything that was ever dragged out of a ruin is written down here, and quite a lot from further away.",
    choices: [
      { id: "worlds", label: "Read about other worlds", detail: "Choose one of four cards from Magic's middle years, in your colours.", run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "Accounts of other worlds" }); return "Sky-ships, academies, a king with too many names. You copy out the page you'll need."; } },
      { id: "scribe", label: "Pay a scribe", detail: "Pay 35 gold. Choose a card from your collection: gain two more copies of it.", blocked: needGold(35), run: (c) => { c.gainGold(-35); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card the scribe copies" }); return "She doesn't look up once. The copies are better than the original."; } },
      { id: "notes", label: "Sell your travel notes", detail: "Gain 30 gold.", run: (c) => { c.gainGold(30); return "They pay by the page and extra for drawings. You draw a lot of small ones."; } },
    ],
  },
  {
    id: "walking_grove", planeId: P, category: "upgrade", slots: [1, 2], title: "The Grove That Walked",
    art: { name: "Vastwood Animist", set: "WWK" },
    text: "You fell asleep under a tree at the edge of a forest. You wake up under the same tree, in the middle of a different one. It seems to be waiting for you to say something.",
    choices: [
      { id: "offer", label: "Offer it a card", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the grove" }); return "A branch takes it, gently. Leaves move for a while. A different branch comes down."; } },
      { id: "fruit", label: "Eat its fruit", detail: "Heal 7.", run: (c) => { c.heal(7); return "It tastes like the first day of something. The tree looks proud."; } },
      { id: "spell", label: "Listen to it", detail: "Choose one of three instants or sorceries in your colours.", run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 8], filter: mine(c, isSpell), title: "What the grove said" }); return "It takes until noon to say one word. It's a very useful word."; } },
    ],
  },
  {
    id: "lullmage_pool", planeId: P, category: "card", slots: [2], title: "The Lullmage's Pool",
    art: { name: "Lullmage Mentor", set: "ZEN" },
    text: "A merfolk sits by a pool so still that it looks solid. \"I've talked the water into remembering,\" she says. \"Show it something. But don't make it nervous.\"",
    choices: [
      { id: "copy", label: "Show it a card", detail: "Lose 3 life. Choose a card from your collection: gain two more copies of it.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card you show the water" }); return "The water is colder than it looks, and it holds on a moment too long. But it remembers."; } },
      { id: "calm", label: "Learn to calm the Roil", detail: "Heal 5 and gain 15 gold.", run: (c) => { c.heal(5); c.gainGold(15); return "You hum the note she hums. Coins from old wishes float up around your feet."; } },
    ],
  },
  // ---- the thing underneath ----
  {
    id: "brood_nest", planeId: P, category: "sacrifice", slots: [2], title: "The Brood Nest",
    art: { name: "Dread Drone", set: "ROE" },
    text: "The valley is the colour of bone, and nothing in it casts a shadow. In the middle, pale things without faces are building something out of nothing. They haven't noticed you. They might not be able to.",
    choices: [
      { id: "steal", label: "Take what they're building", detail: "Gain a relic of Zendikar, but they mark you (Mark of the Brood).", blocked: marked,
        run: (c) => { const r = c.gainRelic(); c.addCurse("brood_mark"); return r ? `At the heart of the nest lies the ${r}. All the heads turn at once. From now on, some of them will always know where you are.` : "There's nothing at the heart of the nest but a hole. All the heads turn at once."; } },
      { id: "burn", label: "Burn it", detail: "Lose 4 life. Open a Hedron-sealed booster.", blocked: tooWeak(4), run: (c) => { c.loseLife(4); c.openBooster("elite", "Under the ashes"); return "They don't scream. That's worse. Under the ashes lies a sealed box that's much older than the nest."; } },
      { id: "back", label: "Back away", detail: "Gain 15 gold from an abandoned pack.", run: (c) => { c.gainGold(15); return "Somebody else backed away here, faster, and dropped a purse."; } },
    ],
  },
  {
    id: "healing_falls", planeId: P, category: "healing", slots: [2], title: "The Falls That Rise",
    art: { name: "Kabira Crossroads", set: "ZEN" },
    text: "The waterfall runs upwards here, and the pool at the bottom is warm. Pilgrims have hung ribbons on everything that would hold still.",
    choices: [
      { id: "bathe", label: "Bathe", detail: "Heal 10.", run: (c) => { c.heal(10); return "The current tries to lift you out. You hold on to a ribbon until you feel new."; } },
      { id: "cleanse", label: "Wash off a curse", detail: "Remove a curse and heal 4.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); c.heal(4); return `${gone ?? "The curse"} comes off like mud and rises away with the water.`; } },
      { id: "dive", label: "Dive for offerings", detail: "Lose 3 life. Gain 45 gold.", blocked: tooWeak(3), run: (c) => { c.loseLife(3); c.gainGold(45); return "The bottom is covered in coins, and so is the eel that lives there."; } },
    ],
  },
  {
    id: "unfinished_map", planeId: P, category: "treasure", slots: [1], title: "The Unfinished Map",
    art: { name: "Expedition Map", set: "ZEN" },
    text: "A map is pinned to a tree with a very good knife. Half of it is drawn in ink, the other half in something that has dried brown. An X marks a spot a day from here.",
    choices: [
      { id: "follow", label: "Follow it", detail: "One of these, equally likely: a Zendikar booster, 40 gold, or an ambush (lose 4 life).", blocked: tooWeak(4),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.openBooster("normal", "Under the X"); return "Under the X is a box, and in the box is another adventurer's last good idea."; }
          if (roll === 1) { c.gainGold(40); return "Under the X are 40 gold and an apology."; }
          c.loseLife(4); return "Under the X is a hole, and around the hole are goblins. You lose 4 life and learn who draws these maps.";
        } },
      { id: "finish", label: "Finish it and sell it", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "You add some mountains. They'll have moved by next week anyway."; } },
      { id: "knife", label: "Take the knife", detail: "Choose one of three pieces of equipment or auras.", run: (c) => { c.offerCards({ from: "plane", count: 3, power: [4, 7], filter: (n) => isGear(n) && (cardInfo(n)!.colors.length === 0 || mine(c)(n)), title: "A very good knife" }); return "The map blows away. The knife stays in your hand as if it had been waiting."; } },
    ],
  },
];
