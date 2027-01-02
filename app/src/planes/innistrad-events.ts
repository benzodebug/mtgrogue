// More of Innistrad's events (the first six are in innistrad.ts). Texts are our own. What they add to the first ones:
//  - stages: an event with `slots: []` is only reached from another one (ctx.nextStage), so you can push your luck;
//  - gambles: the odds are always written on the choice;
//  - boosters found or bought (ctx.openBooster), copies of a card, more maximum life.
import type { GameEvent, EventCtx } from "./types.ts";
import { cardInfo, majorType, powerOf } from "../cards.ts";

const P = "innistrad";
const kind = (n: string) => majorType(cardInfo(n)?.type ?? "");
const isCreature = (n: string) => kind(n) === "Creature";
const isSpell = (n: string) => /Instant|Sorcery/.test(cardInfo(n)?.type ?? "");
const isRare = (n: string) => ["R", "M"].includes(cardInfo(n)?.rarity ?? "");
/** Cards in the colours the deck is built on (5+ cards of them). */
const mine = (c: EventCtx, also: (n: string) => boolean = () => true) => (n: string) => {
  const cols = cardInfo(n)?.colors ?? [];
  return cols.length > 0 && cols.every((x) => c.deckColors[x] >= 5) && also(n);
};
const evenOdds = (c: EventCtx) => c.rnd() < 0.5;
const tooWeak = (n: number) => (c: EventCtx) => (c.life <= n ? "Too dangerous at your life." : null);
const needGold = (n: number) => (c: EventCtx) => (c.gold < n ? `You need ${n} gold.` : null);
/** The plane has one curse; carrying it twice isn't a thing. */
export const alreadyCursed = (c: EventCtx) => (c.curses.includes("graveyard_chill") ? "You already carry this curse." : null);

export const MORE_EVENTS: GameEvent[] = [
  // ---- push your luck: three stages ----
  {
    id: "sealed_crypt", planeId: P, category: "exploration", slots: [1, 2], title: "The Sealed Crypt",
    art: { name: "Cellar Door", set: "ISD" },
    text: "Rain has washed a hillside away and laid bare a door of black stone. The wax seals are broken from the inside. Stairs lead down, and the air that comes up them is warm.",
    choices: [
      { id: "descend", label: "Go down the stairs", detail: "Gain 20 gold from the first chamber. Then decide whether to go deeper.",
        run: (c) => { c.gainGold(20); c.nextStage("sealed_crypt_2"); return "The first chamber is a burial hall. You take the coins from the eyes of the dead and try not to count how many lids are open."; } },
      { id: "seal", label: "Seal it again", detail: "Heal 4.", run: (c) => { c.heal(4); return "You roll the stones back and rest against them until morning. Nothing knocks. Almost nothing."; } },
    ],
  },
  {
    id: "sealed_crypt_2", planeId: P, category: "exploration", slots: [], title: "The Lower Vault",
    art: { name: "Ghoulraiser", set: "ISD" },
    text: "A second stair, narrower. Down here the coffins stand upright along the walls like a guard of honour, and at the far end something glitters.",
    choices: [
      { id: "deeper", label: "Walk between the coffins", detail: "Lose 3 life. Choose one of three stronger cards. A last door waits behind them.",
        blocked: tooWeak(3),
        run: (c) => { c.loseLife(3); c.offerCards({ from: "plane", count: 3, power: [5, 7], filter: mine(c), title: "The lower vault" }); c.nextStage("sealed_crypt_3"); return "Hands reach out as you pass. You're quick, but not quick enough for all of them."; } },
      { id: "climb", label: "Climb back out", detail: "Keep what you have.", run: () => "You go back up two steps at a time. The rain has never felt so good." },
    ],
  },
  {
    id: "sealed_crypt_3", planeId: P, category: "risk", slots: [], title: "The Last Door",
    art: { name: "Grimoire of the Dead", set: "ISD" },
    text: "The last door has no lock, only a name you can't read. Behind it, something is breathing very slowly.",
    choices: [
      { id: "open", label: "Open it", detail: "Lose 5 life. Choose one of three rares.",
        blocked: tooWeak(5),
        run: (c) => { c.loseLife(5); c.offerCards({ from: "plane", count: 3, power: [6, 9], filter: mine(c, isRare), title: "Behind the last door" }); return "You take what lies on the altar and run. You never look at what was sleeping next to it."; } },
      { id: "climb", label: "Let it sleep", detail: "Keep what you have.", run: () => "You put the candle down, very gently, and leave." },
    ],
  },
  // ---- gambles ----
  {
    id: "devils_dice", planeId: P, category: "risk", slots: [1, 2], title: "The Devil's Dice",
    art: { name: "Forge Devil", set: "DKA" },
    text: "A small red devil sits on a milestone, rattling a cup of knucklebones. \"One throw,\" it says. \"I never cheat. I don't have to.\"",
    choices: [
      { id: "gold", label: "Stake your gold", detail: "Stake 25 gold. Even odds: win 50 gold, or lose the stake.",
        blocked: needGold(25),
        run: (c) => { if (evenOdds(c)) { c.gainGold(50); return "The bones fall your way. The devil shrieks, throws a purse at your head and vanishes in a puff of soot. You're 50 gold richer."; } c.gainGold(-25); return "The bones fall its way. It licks your 25 gold, coin by coin, and grins."; } },
      { id: "blood", label: "Stake your blood", detail: "Even odds: choose one of three rares, or lose 5 life.",
        blocked: tooWeak(5),
        run: (c) => { if (evenOdds(c)) { c.offerCards({ from: "both", count: 3, power: [6, 9], filter: mine(c, isRare), title: "The devil pays up" }); return "The bones fall your way. Sulking, the devil turns out its pockets."; } c.loseLife(5); return "The bones fall its way. It only takes a small bite. It feels like a big one."; } },
      { id: "leave", label: "Don't play", detail: "Nothing happens.", run: () => "\"Coward,\" it calls after you, quite cheerfully." },
    ],
  },
  {
    id: "masked_players", planeId: P, category: "risk", slots: [1], title: "The Masked Players",
    art: { name: "Mask of Avacyn", set: "ISD" },
    text: "Travelling players have put up their stage at the edge of a graveyard. Nobody is watching but you. Three masks are held out: a wolf, a moth and a skull. \"Choose your part,\" says a voice with no mouth.",
    choices: ([["wolf", "The wolf"], ["moth", "The moth"], ["skull", "The skull"]] as const).map(([id, label]) => ({
      id, label, detail: "One of these, equally likely: 40 gold, an Innistrad booster, or a bite (lose 4 life).",
      blocked: tooWeak(4),
      run: (c: EventCtx) => {
        const roll = Math.floor(c.rnd() * 3);
        if (roll === 0) { c.gainGold(40); return "You play a prince who gives his gold away, and at the end they insist you keep it: 40 gold."; }
        if (roll === 1) { c.openBooster("normal", "The players' gift"); return "You play a stranger with a secret. When the curtain falls there's a sealed booster in your hands."; }
        c.loseLife(4); return "You play the victim. They're very good actors. You lose 4 life before you find the way off the stage.";
      },
    })).concat([{ id: "leave", label: "Stay in the audience", detail: "Nothing happens.", blocked: () => null, run: () => "You clap politely, and back away while they bow." }] as any),
  },
  {
    id: "scarecrow", planeId: P, category: "treasure", slots: [1], title: "The Scarecrow's Field",
    art: { name: "One-Eyed Scarecrow", set: "ISD" },
    text: "No crows, no crops, only a scarecrow in a good coat. The earth at its feet has been dug up and filled in again, more than once.",
    choices: [
      { id: "dig", label: "Dig at its feet", detail: "Even odds: find an Innistrad booster, or lose 3 life.",
        blocked: tooWeak(3),
        run: (c) => { if (evenOdds(c)) { c.openBooster("normal", "Buried in the field"); return "Your spade hits a tin box. Somebody hid it here and never came back."; } c.loseLife(3); return "Your spade hits a hand. It hits back."; } },
      { id: "coat", label: "Take the coat", detail: "Gain 20 gold.", run: (c) => { c.gainGold(20); return "There are 20 gold pieces sewn into the lining. When you look back, the scarecrow is facing the other way."; } },
      { id: "mend", label: "Straighten its hat", detail: "Heal 4.", run: (c) => { c.heal(4); return "It's a small kindness. For the rest of the day, nothing follows you."; } },
    ],
  },
  // ---- people on the road ----
  {
    id: "stranded_coach", planeId: P, category: "character", slots: [1], title: "The Stranded Coach",
    art: { name: "Evolving Wilds", set: "DKA" },
    text: "A black coach lies in the ditch with a broken wheel. The horses are gone, the coachman is pale, and the passengers would like to be indoors before dark. So would you.",
    choices: [
      { id: "mend", label: "Mend the wheel", detail: "Heal 3 and gain 15 gold.", run: (c) => { c.heal(3); c.gainGold(15); return "It takes an hour. They share their supper with you and press a few coins into your hand."; } },
      { id: "ride", label: "Pay for a seat", detail: "Pay 15 gold: heal 8.", blocked: needGold(15), run: (c) => { c.gainGold(-15); c.heal(8); return "You sleep through the worst part of the road under somebody's fur blanket."; } },
      { id: "luggage", label: "Go through the luggage", detail: "Lose 2 life. Open an Innistrad booster.", blocked: tooWeak(2),
        run: (c) => { c.loseLife(2); c.openBooster("normal", "Lost luggage"); return "The third trunk was locked for a reason. You shut it again, a little too late, and run off with the fourth."; } },
    ],
  },
  {
    id: "hunters_camp", planeId: P, category: "character", slots: [1], title: "The Cathars' Camp",
    art: { name: "Hanweir Watchkeep", set: "ISD" },
    text: "A ring of torches, a pot of stew and a dozen of Thalia's cathars sharpening stakes. They make room at the fire. One of them looks at your cards and laughs. \"Show me what those do.\"",
    choices: [
      { id: "rest", label: "Rest by the fire", detail: "Heal 6.", run: (c) => { c.heal(6); return "For one night somebody else keeps the watch."; } },
      { id: "stories", label: "Trade stories", detail: "Choose one of three creatures in your colours.",
        run: (c) => { c.offerCards({ from: "both", count: 3, power: [4, 7], filter: mine(c, isCreature), title: "Stories by the fire" }); return "They tell you what they've fought, and how it moved. You remember the best one."; } },
      { id: "duel", label: "Accept the challenge", detail: "Fight Thalia's Cathars (LIFE life). Win: an Innistrad booster and 30 gold. Lose: the run ends.", foe: { id: "thalia", life: -6 },
        run: (c) => { c.fight("thalia", { gold: [30, 30], pack: "normal" }, -6); return "The others form a circle. Nobody here holds back, not even in practice."; } },
    ],
  },
  {
    id: "masquerade", planeId: P, category: "sacrifice", slots: [2], title: "The Crimson Masquerade",
    art: { name: "Rakish Heir", set: "ISD" },
    text: "Every window of the manor is lit. Vampires in silk are dancing, and the doorman takes your invitation, although you never had one. \"Dinner,\" he says, \"is about to arrive.\" He's looking at you.",
    choices: [
      { id: "toast", label: "Offer a glass of your blood", detail: "Lose 5 life. Gain 60 gold.", blocked: tooWeak(5), run: (c) => { c.loseLife(5); c.gainGold(60); return "The hostess tastes it and raises an eyebrow. \"Planeswalker. How exotic.\" You're paid very well."; } },
      { id: "silver", label: "Steal the silver", detail: "Even odds: gain 70 gold, or lose 6 life.", blocked: tooWeak(6),
        run: (c) => { if (evenOdds(c)) { c.gainGold(70); return "Vampires can't bear to touch the silver, so nobody has counted it for years. It brings you 70 gold."; } c.loseLife(6); return "Somebody was counting the silver after all. You leave through a window, bleeding, without it."; } },
      { id: "gift", label: "Accept the host's gift", detail: "Open a Blood-sealed booster, but the host curses you (Graveyard Chill).", blocked: alreadyCursed,
        run: (c) => { c.openBooster("elite", "The host's gift"); c.addCurse("graveyard_chill"); return "The package is sealed with something that isn't wax. As you take it, his cold fingers brush yours, and the cold stays."; } },
      { id: "leave", label: "Slip away", detail: "Nothing happens.", run: () => "You leave through the kitchen. The cooks don't look up. Neither do you." },
    ],
  },
  {
    id: "peddlers_crates", planeId: P, category: "shop", slots: [1], title: "The Peddler's Crates",
    art: { name: "Scroll of Griselbrand", set: "AVR" },
    text: "A peddler sells sealed crates off the back of a hearse. \"No looking, no shaking, no returning,\" she says. \"I don't know what's in them either. That's why I sleep so well.\"",
    choices: [
      { id: "small", label: "Buy a small crate", detail: "Pay 30 gold: open an Innistrad booster.", blocked: needGold(30), run: (c) => { c.gainGold(-30); c.openBooster("normal", "A small crate"); return "The lid comes off with a sigh that wasn't yours."; } },
      { id: "sealed", label: "Buy the sealed one", detail: "Pay 70 gold: open a Blood-sealed booster (one rare or mythic slot).", blocked: needGold(70), run: (c) => { c.gainGold(-70); c.openBooster("elite", "The sealed crate"); return "She seems relieved to be rid of it."; } },
      { id: "sell", label: "Sell her something", detail: "Remove up to 3 cards from your collection: 10 gold each.", run: (c) => { c.pickFromCollection({ purpose: "sell", count: 3, goldEach: 10, title: "Choose up to 3 cards to sell" }); return "\"Into the crate with it,\" she says. \"Somebody will love the surprise.\""; } },
      { id: "leave", label: "Leave", detail: "Nothing happens.", run: () => "One of the crates calls your name as you go. You keep walking." },
    ],
  },
  // ---- cards, copies and trade-ups ----
  {
    id: "restless_geist", planeId: P, category: "removal", slots: [1, 2], title: "The Restless Geist",
    art: { name: "Dearly Departed", set: "ISD" },
    text: "A geist walks beside you for a mile before it speaks. It has forgotten its name, but not its trade: it was a teacher once, and it can't leave while something is unfinished.",
    choices: [
      { id: "rest", label: "Lay it to rest", detail: "Remove up to 2 cards from your collection and heal 4.",
        run: (c) => { c.heal(4); c.pickFromCollection({ purpose: "remove", count: 2, title: "Choose up to 2 cards to bury with it" }); return "You dig a small grave for a big sorrow. There's room in it for something you'd like to forget, too."; } },
      { id: "lesson", label: "Take a last lesson", detail: "Choose one of three instants or sorceries in your colours.",
        run: (c) => { c.offerCards({ from: "both", count: 3, power: [5, 8], filter: mine(c, isSpell), title: "The last lesson" }); return "It teaches until sunrise. When the light comes, the chalk falls to the ground."; } },
      { id: "leave", label: "Walk faster", detail: "Nothing happens.", run: () => "It keeps up for a while. Then it's only fog." },
    ],
  },
  {
    id: "witch_cauldron", planeId: P, category: "special", slots: [1, 2], title: "The Witch's Cauldron",
    art: { name: "Bitterheart Witch", set: "ISD" },
    text: "The cottage smells of cloves and lightning. An old woman stirs without looking up. \"Drink, or put something in. I don't mind which. The pot does.\"",
    choices: [
      { id: "drink", label: "Drink from the ladle", detail: "One of these, equally likely: heal 8, 2 more maximum life, or lose 4 life.", blocked: tooWeak(4),
        run: (c) => {
          const roll = Math.floor(c.rnd() * 3);
          if (roll === 0) { c.heal(8); return "It tastes of summer. Your wounds close: you heal 8."; }
          if (roll === 1) { c.gainMaxLife(2); return "It tastes of iron. Your heart beats once, very hard, and then stronger than before: 2 more maximum life."; }
          c.loseLife(4); return "It tastes of pond. You lose 4 life and most of your dignity.";
        } },
      { id: "card", label: "Throw a card in", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card for the cauldron" }); return "The pot swallows it, burps, and gives something back."; } },
      { id: "buy", label: "Buy a plain remedy", detail: "Pay 20 gold: heal 7.", blocked: needGold(20), run: (c) => { c.gainGold(-20); c.heal(7); return "\"Boring,\" she says, and hands you a small brown bottle. It works perfectly."; } },
    ],
  },
  {
    id: "fogged_mirror", planeId: P, category: "card", slots: [2], title: "The Fogged Mirror",
    art: { name: "Evil Twin", set: "ISD" },
    text: "In an empty ballroom hangs a mirror covered in breath, on the inside. You wipe it clean. Your reflection is a moment late, and it's holding your cards.",
    choices: [
      { id: "copy", label: "Reach into the glass", detail: "Lose 3 life. Choose a card from your collection: gain two more copies of it.", blocked: tooWeak(3),
        run: (c) => { c.loseLife(3); c.pickFromCollection({ purpose: "duplicate", count: 1, title: "Choose the card your reflection hands you" }); return "The glass is cold as a lake. Your reflection holds out a card and, for a moment, won't let go."; } },
      { id: "swap", label: "Trade with your reflection", detail: "Choose a card from your collection: it becomes a stronger card of its colour.", run: (c) => { c.pickFromCollection({ purpose: "upgrade", count: 1, title: "Choose a card to trade" }); return "It takes your card and gives you another. It looks very pleased with the bargain."; } },
      { id: "break", label: "Break it", detail: "Gain 30 gold from the silver frame.", run: (c) => { c.gainGold(30); return "Every shard shows somebody running. The frame is real silver."; } },
    ],
  },
  {
    id: "abandoned_library", planeId: P, category: "card", slots: [1, 2], title: "The Abandoned Library",
    art: { name: "Curse of the Bloody Tome", set: "ISD" },
    text: "The scholars left in a hurry: the candles are still burning. Most shelves hold histories of older worlds. One book is chained to the floor, and the chain is new.",
    choices: [
      { id: "study", label: "Study the old worlds", detail: "Choose one of four cards from Magic's early sets, in your colours.",
        run: (c) => { c.offerCards({ from: "band", count: 4, power: [5, 8], filter: mine(c), title: "Histories of older worlds" }); return "You read until the candles drown. One page you know by heart now."; } },
      { id: "chained", label: "Break the chain", detail: "Choose one of three powerful rares, but the book curses you (Graveyard Chill).", blocked: alreadyCursed,
        run: (c) => { c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, isRare), title: "The chained book" }); c.addCurse("graveyard_chill"); return "The book opens by itself, at the page you wanted. It's very cold in here all of a sudden."; } },
      { id: "sell", label: "Take what's valuable", detail: "Gain 25 gold.", run: (c) => { c.gainGold(25); return "Leather bindings, gold leaf. You leave the histories on the floor."; } },
    ],
  },
  {
    id: "stitchers_workshop", planeId: P, category: "sacrifice", slots: [2], title: "The Stitcher's Workshop",
    art: { name: "Stitcher's Apprentice", set: "ISD" },
    text: "Jars, needles, thread by the mile. The stitcher is short of parts and long on ambition. \"Bring me something that has lived,\" he says, \"and I'll give you back something better.\"",
    choices: [
      { id: "parts", label: "Give him a creature", detail: "Give up a creature card from your collection. Choose one of three strong creatures in your colours.",
        blocked: (c) => ([...c.collection.keys()].some(isCreature) ? null : "You have no creature card."),
        run: (c) => { c.pickFromCollection({ purpose: "remove", count: 1, title: "Choose the creature card he takes", only: "creature", mandatory: true }); c.offerCards({ from: "both", count: 3, power: [7, 9], filter: mine(c, (n) => isCreature(n) && powerOf(n) >= 6), title: "It's alive" }); return "You wait outside. There's thunder, then laughter, then a third sound."; } },
      { id: "assist", label: "Hold the lamp", detail: "Lose 2 life. Gain 40 gold.", blocked: tooWeak(2), run: (c) => { c.loseLife(2); c.gainGold(40); return "He pays by the hour. The patient only bites you once."; } },
      { id: "leave", label: "Leave", detail: "Nothing happens.", run: () => "\"Everybody's a critic,\" he mutters." },
    ],
  },
  {
    id: "silver_monolith", planeId: P, category: "special", slots: [2], title: "The Silver Monolith",
    art: { name: "Helvault", set: "DKA" },
    text: "A pillar of moon-silver stands alone on the moor, twice your height. Whatever is locked inside leans against the surface when you come close, the way a cat leans against a door.",
    choices: [
      { id: "touch", label: "Lay your hand on it", detail: "Lose 6 life, then your maximum life and your life go up by 3.", blocked: tooWeak(6),
        run: (c) => { c.loseLife(6); c.gainMaxLife(3); return "It burns like ice. When you pull your hand away, there's a silver mark in the palm, and you feel you could walk for a week."; } },
      { id: "chip", label: "Chip off some silver", detail: "Gain 40 gold.", run: (c) => { c.gainGold(40); return "A few flakes are worth a small fortune. Something inside counts the blows."; } },
      { id: "cleanse", label: "Ask it to take the curse", detail: "Remove a curse.", showIf: (c) => c.curses.length > 0, run: (c) => { const gone = c.removeCurse(); return `The silver drinks it in. ${gone ?? "The curse"} is gone, and the pillar is a shade darker.`; } },
    ],
  },
];
