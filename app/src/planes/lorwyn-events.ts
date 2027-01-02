// Lorwyn's events: nobody here means any harm, and that's what makes it dangerous. Texts are our own; the odds are always written on the choice.
// The fairy ring leads on in stages. How events are written: craft-kit.ts.
import type { GameEvent } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare } from "./event-kit.ts";
import { eventsOf, does, coin, wheel, duel, heal, gold, pay, hurt, sturdy, copy, better, drop, sell, giveCreature, pick, relicOf, pack, cursed, uncurse, onward, withCurse } from "./craft-kit.ts";
import { cursedEvents } from "./cursed-events.ts";
import { LORWYN_CURSED_RELICS } from "./lorwyn-relics.ts";

const event = eventsOf("lorwyn");
const BOOSTER = "a Lorwyn booster", BETTER = "a Dawn-dewed booster";
const isA = (type: string) => (n: string) => new RegExp(`${type}|Shapeshifter`).test(cardInfo(n)?.type ?? "");
const SICK = cursed("glamer_sickness", "Glamer-Sick", "You smell of violets already.");

export const LORWYN_EVENTS: GameEvent[] = [
  // ---- the fairy ring ----
  event("fairy_ring", "exploration", [1, 2], "A Ring of Mushrooms", "Faerie Tauntings",
    "Nineteen white mushrooms in a perfect circle, and the grass inside is shorter, as if somebody danced there every night. In the middle lies a single very small shoe.", [
      does("Step inside", [gold(20), onward("fairy_ring_2")], "Nothing happens, for just long enough. Then you're somewhere else, and there are coins in the grass."),
      does("Leave the shoe's owner a note", [heal(6)], "By the evening there's an answer under your pillow. You can't read it, but it's clearly been kissed."),
    ]),
  event("fairy_ring_2", "exploration", [], "The Other Side of the Ring", "Glen Elendra Pranksters",
    "The same meadow, but the flowers are as tall as you are. Or you aren't. Three faeries sit on a clover and eat something that used to be your lunch.", [
      does("Ask for it back", [hurt(4), pack(BOOSTER, "normal", "Instead of lunch"), onward("fairy_ring_3")], "They're very sorry. They give you something else instead, and bite you, and both seem to be meant kindly."),
      does("Climb out between the mushrooms", [heal(4)], "You're your own size again. Your hat isn't."),
    ]),
  event("fairy_ring_3", "risk", [], "Whose Dream Is This?", "Faerie Harbinger",
    "At the end of the clover there's a bed, and somebody asleep in it: you. Something is sitting on the headboard and drawing thin silver threads out of your ear.", [
      coin("Snatch the threads", [], [pick("rares in your colours", "Silver threads", [6, 9], isRare)], "You wind them round your fist and run. It was a good dream, and now you have it in writing.", [hurt(6)], "You wake up, which from that side is a long way down. You lose 6 life."),
      does("Wake yourself", [sturdy(2)], "You sit up in the grass with your heart pounding. Something unhappy flutters away. You feel more real than you have in weeks."),
    ]),
  // ---- kithkin ----
  event("harvest_fair", "character", [1, 2], "The Harvest Fair", "Cenn's Heir",
    "Everyone in the village already knows your name, your shoe size and how you slept. They've entered you in three competitions. It would be rude to say no.", [
      coin("The greased springjack", [], [gold(55)], "You hold on. Nobody has ever held on before. There's a silence, then a purse of 55 gold, and a goat that respects you.", [hurt(5)], "You hold on for a while. The goat enjoys it more than you do. You lose 5 life."),
      does("The pie table", [heal(8)], "You don't win. You don't even finish. But nobody at this table has ever truly lost."),
      does("The card stall", [pay(25), copy("Choose a card to have copied")], "\"I think it, she cuts it,\" says the man at the press, and nods at his sister across the square. There are two more before you've paid."),
    ]),
  event("bridge_warden", "risk", [1, 2], "The Warden of the Bridge", "Burrenton Shield-Bearers",
    "The bridge is two planks long and the brook is one foot deep. The warden is three feet tall, in full armour, and has been waiting for someone to ask since spring.", [
      duel("Say you don't pay tolls", "goldmeadow", "The Goldmeadow Militia", -4, "choose one of three rares and gain 30 gold", { gold: [30, 30], curated: "rare" }, "He blows a horn. It turns out that the whole village was in the barley."),
      does("Pay the toll", [pay(15), heal(9)], "He stamps your hand, gives you a receipt, a cup of tea, and a chair. It's the best-run bridge you've ever seen."),
      does("Wade", [hurt(2), gold(30)], "The water's cold and the stones are sharp. Between two of them is what everyone else dropped while counting out the toll."),
    ]),
  // ---- merrow ----
  event("river_postman", "card", [1, 2], "Letters for Downstream", "Merrow Witsniper",
    "A merrow leans on the bank with a dripping satchel. \"I've letters for people who aren't born yet,\" she says, \"and one for you, but I've read it and I wouldn't.\"", [
      does("Take your letter", [hurt(3), pick("strong cards in your colours", "Addressed to you", [6, 8])], "It's in your own handwriting. The first line says: SORRY ABOUT THIS. The rest is very useful."),
      does("Buy somebody else's", [pay(20), pick("instants or sorceries in your colours", "Opened by accident", [5, 8], isSpell, "both")], "It's a love letter, with instructions. You learn a good deal."),
      does("Help her carry them", [gold(25)], "You walk a mile along the bank. She pays in river-coins, which are ordinary coins, but wet."),
    ]),
  event("lanes_of_dark", "healing", [2], "The River Under the River", "Deeptread Merrow",
    "Beneath the river runs another river, slow and warm and without any light. The merrow use it for thinking. You may float here, they say, if you don't splash.", [
      does("Float", [heal(10)], "After an hour you can't say where you end. After two, you don't mind."),
      does("Let it take a curse", [uncurse, heal(4)], "Something lets go of you and sinks. A long time later you hear it reach the bottom and apologise.", withCurse),
      does("Search the riverbed", [hurt(2), gold(40)], "You splash. They're very polite about it. They throw you out politely too, but by then your pockets are full."),
    ]),
  // ---- boggarts ----
  event("boggart_feast", "character", [1, 2], "You're Just in Time", "Squeaking Pie Grubfellows",
    "Eleven boggarts round a pot. They stop talking when they see you, and one of them moves over to make room. Then another looks at you, and at the pot, and moves over a little further.", [
      wheel("Eat what they give you", [], [[heal(10), "It's wonderful. You ask what's in it, they tell you, and you find that you don't mind."], [pack(BOOSTER, "normal", "Found in the stew"), "You bite on something hard. Everybody cheers. Whoever finds the parcel keeps the parcel."], [hurt(5), "It was fine until it moved. You lose 5 life and some illusions."]]),
      does("Bring something for the pot", [drop(2, "Choose up to 2 cards for the pot"), heal(5)], "\"Needs paper,\" the cook has been saying all day. You're the hero of the evening."),
      does("Run", [gold(20)], "One of them runs after you for a mile. You dropped your purse, he says. It isn't yours, but he insists."),
    ]),
  event("aunties_lesson", "sacrifice", [1, 2], "Auntie Tells It Properly", "Mad Auntie",
    "She's missing an ear, three fingers, and the thread of the story. All the little ones sit in a circle with their mouths open. \"And THEN,\" says Auntie, and looks straight at you, \"then somebody has to put a hand in the hole.\"", [
      does("Put your hand in the hole", [hurt(6), relicOf("Lorwyn")], "It hurts exactly as much as she said. When you pull it out there's something in it, and the little ones have a new hero."),
      does("Tell a story of your own", [heal(6)], "You tell them about the sea. They don't believe a word of it, and they want it again from the beginning."),
      does("Trade with the little ones", [sell(3, 12, "Choose up to 3 cards to swap")], "They pay in buttons, teeth and gold, in that order. You make sure you get to the third."),
    ]),
  // ---- elves ----
  event("beauty_contest", "upgrade", [1, 2], "The Judges of the Golden Wood", "Lys Alana Scarblade",
    "An elf on a white stag looks you up and down. It takes her a long time and it costs her something. \"We could,\" she says at last, \"do something about the cards.\"", [
      does("Show her one", [better("Choose a card to be made presentable")], "She holds it with two fingers and breathes on it. When you get it back, it's ashamed of the others."),
      does("Ask about yourself", [hurt(5), sturdy(3)], "They have methods. They involve nettles. In the evening you don't look any better, but it'd take a good deal to hurt you now."),
      coin("Tell her what you think of her hat", [], [gold(50)], "Silence. Then a single, tinkling laugh. She's been waiting four hundred years for someone to mention it. 50 gold.", [hurt(4)], "The stag has opinions about that as well. You lose 4 life."),
    ]),
  event("unsightly", "risk", [2], "The Ones Who Weren't Invited", "Nath's Buffoon",
    "At the edge of the golden wood a dozen creatures huddle under a bush: crooked, scarred, and one of them simply rather short. In the wood you can hear the hunting horns tuning up.", [
      does("Hide them under your cloak", [hurt(4), pick("creatures in your colours", "One of them stays with you", [6, 8], isCreature)], "The arrows are beautifully made. You have time to notice that. Afterwards, one of them won't leave your side."),
      does("Blow a horn the other way", [gold(35)], "The whole hunt thunders off to the east. They lose a good deal of jewellery in the brambles."),
      does("Sit with them for a while", [heal(7)], "They have cheese. They also have the best jokes you've heard since you got here."),
    ]),
  // ---- giants and trees ----
  event("sleeping_giant", "treasure", [1, 2], "That Isn't a Hill", "Hillcomber Giant",
    "There are sheep grazing on it and someone has built a small chapel near the top. It's breathing. From a fold in its waistcoat, about halfway up, something glitters.", [
      coin("Climb for the glitter", [], [gold(60)], "It's a pocket watch, the size of a cartwheel, and it's stopped. You take the small change beside it: 60 gold.", [hurt(6)], "He scratches. You see the hand coming for quite a while. You lose 6 life."),
      does("Whisper a question in his ear", [pick("cards from Magic's early years, in your colours", "What the giant remembers", [5, 8], undefined, "band", false, 4)], "He answers without waking up. It takes until the afternoon, and every word is worth it."),
      does("Nap against his shoulder", [heal(7)], "It's warm, and it goes up and down. The sheep come and lie down beside you."),
    ]),
  event("talking_tree", "character", [1, 2], "It Took Him All Day to Say Hello", "Leaf-Crowned Elder",
    "You sat down against an oak. Around noon the oak said \"Good\". It's nearly evening now and he's just got to \"morning\". He seems pleased to have company.", [
      does("Wait for the rest", [hurt(3), sturdy(3)], "It takes three days. You get hungry and a bird nests on you. But what he has to say about standing firm, you'll never forget."),
      does("Ask if you may take a branch", [pay(20), better("Choose a card to graft")], "He thinks about it, and one falls down. You leave the coins between his roots, where he's always wanted some."),
      does("Carve your initials", [gold(70), SICK], "Under the bark there's gold, of all things. Behind you, all the birds have stopped. Something has taken a dislike to you."),
    ]),
  event("seed_debt", "sacrifice", [1, 2], "A Seed That Wants to Be Carried", "Treefolk Harbinger",
    "It's as big as your head and it hums. If you put it down, it rolls after you. It wants to go to a place two valleys further on, and you appear to have been chosen.", [
      does("Carry it", [hurt(6), pack(BETTER, "elite", "At the foot of a sapling")], "It gets heavier with every mile. When you finally plant it, it's up to your shoulder by nightfall, and there's something wrapped in the roots for you."),
      does("Give it to one of yours to carry", [giveCreature("Choose the creature card that carries the seed"), pick("strong creatures in your colours", "What came up", [7, 9], (n) => isCreature(n) && powerOf(n) >= 6, "both")], "They walk off together, humming. What comes back a week later has leaves, and remembers you."),
      does("Roll it downhill", [heal(4)], "It goes off singing. You sit down for the first time today."),
    ]),
  // ---- flamekin and shapes ----
  event("flamekin_road", "special", [2], "The Path of Burnt Footprints", "Flamekin Harbinger",
    "Somebody has walked across this meadow and set it on fire with every step. The footprints are small and evenly spaced. She wasn't in a hurry. At the last one, the ground is still glowing.", [
      wheel("Follow in her footsteps", [], [[pack(BETTER, "elite", "Left by the pilgrim"), "At the top of the hill she's left everything she no longer needs, neatly folded and hardly singed."], [sturdy(2), "Halfway along it stops hurting, and after that so do a number of other things."], [hurt(5), "You last for eleven steps. It's a personal best, and it costs you 5 life."]]),
      does("Roast chestnuts", [heal(6)], "It seems a shame to waste it. A hedgehog joins you."),
      does("Rake through the ashes", [hurt(2), gold(45)], "Where she stood still, sand has become glass and ore has become gold. It's all rather hot."),
    ]),
  event("wrong_face", "card", [1, 2], "Your Twin", "Amoeboid Changeling",
    "You meet yourself on the road. It's a good likeness, apart from the feet, which are still goose feet. It raises its hand when you do and looks at you so hopefully that you can't bring yourself to shout.", [
      does("Teach it something", [pay(35), copy("Choose a card to show it")], "It practises all night. In the morning it has the feet right, and it gives you its homework."),
      does("Play along", [pick("locals", "It knows a few people", [5, 9], isA("Kithkin|Merfolk|Goblin|Elf|Faerie|Giant|Treefolk"), "plane", true)], "You introduce it to people as your cousin. In return, it introduces you to its own."),
      does("Lend it your name for a day", [gold(30)], "It collects three of your debts and pays two. You come out ahead and don't ask how."),
    ]),
  event("market_of_names", "card", [1, 2], "Names, Nearly New", "Thieving Sprite",
    "A stall the size of a walnut. Each of the tiny jars on it holds a whisper. \"Names,\" says the faerie behind the counter. \"Nobody was using them. Nobody is now.\"", [
      does("Buy a jar", [pay(45), pack(BETTER, "elite", "From a walnut")], "You open it outside. Somebody says a name, very softly, and then there's a good deal more in the jar than could possibly fit."),
      does("Sell her a few of yours", [sell(3, 13, "Choose up to 3 names to sell")], "She writes them out on slips of petal. You try to remember what you just sold, and can't."),
      coin("Shake the table", [], [pack(BOOSTER, "normal", "Off the back of the stall")], "All the jars fall over and nobody is anybody for a moment. You leave with a parcel and, you're fairly sure, your own name.", [hurt(4)], "She's faster than she looks. So is her big sister, who isn't on the table. You lose 4 life."),
    ]),
  event("springjack_inn", "healing", [1, 2], "Mind Your Head", "Springjack Knight",
    "The inn is built for people half your height. The landlord has put two beds end to end, two dinners on one plate, and a cushion on the beam where you'll hit your head.", [
      does("Stay the night", [pay(10), heal(10)], "You hit your head on the other beam. Otherwise it's perfect."),
      does("Wash the dishes instead", [heal(5), gold(10)], "The plates are the size of coins. They let you keep one that turns out to be one."),
      does("Read the noticeboard", [drop(1, "Choose a card to leave on the noticeboard"), pick("cards in your colours", "Pinned to the noticeboard", [5, 7])], "Everybody who passes through leaves something and takes something. It's been going on for three hundred years."),
    ]),
  ...cursedEvents("lorwyn", (id) => LORWYN_CURSED_RELICS.find((x) => x.id === id)!.name, [
    ["three_bad_gifts", "Gifts from the Queen of Somewhere", "Nectar Faerie",
      "Three parcels hang from a branch, each tied with a hair. The card says FOR YOU, and nothing else. All around you, in the leaves, there's a great deal of very quiet giggling.",
      [["borrowed_dream", "Open the one that sighs", "You know at once that this was the best night of somebody's life. They'll be missing it about now."],
        ["fairy_contract", "Open the one with writing on it", "It's an excellent offer. There's some more text at the bottom, which at first you took for a border."],
        ["mirror_of_flaws", "Open the flat one", "It shows you as you could be. Then it shows you the difference, and keeps showing you."]],
      "Tie them on again", "The giggling stops. It's replaced by something much more interested. But you've slept well, strangely."],
    ["ashes_of_auntie", "What the Warren Threw Away", "Footbottom Feast",
      "Boggarts never throw anything away, so three things lying in a neat row outside a warren ought to make you think. A very small boggart is guarding them. From a distance.",
      [["boggart_stew", "Lift the lid of the pot", "It's still warm. It's been warm since before the warren was here. Somebody climbs out of it and salutes."],
        ["ever_burning_candle", "Pick up the candle", "It won't go out. You try water, then sand, then asking. At least you can see where you're going."],
        ["thorn_ring", "Try on the ring", "It fits perfectly and doesn't come off. You have a strong wish to walk straight at something."]],
      "Share your bread with the guard", "He eats half, buries the other half, and tells you which of the three ate his uncle."],
  ]),
];
