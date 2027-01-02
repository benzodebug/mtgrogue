// Amonkhet's events: a city that's looking forward to its own end, and the desert that remembers what it was before. Texts are our own; the odds
// are always written on the choice. The buried stair leads on in stages. How events are written: craft-kit.ts.
import type { GameEvent } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare } from "./event-kit.ts";
import { eventsOf, does, coin, wheel, duel, heal, gold, pay, hurt, sturdy, copy, better, drop, sell, giveCreature, pick, relicOf, pack, cursed, uncurse, onward, withCurse } from "./craft-kit.ts";
import { cursedEvents } from "./cursed-events.ts";
import { AMONKHET_CURSED_RELICS } from "./amonkhet-relics.ts";

const event = eventsOf("amonkhet");
const BOOSTER = "an Amonkhet booster", BETTER = "a Gilded booster";
const isZombie = (n: string) => /Zombie/.test(cardInfo(n)?.type ?? "") || /embalm|eternalize/i.test(cardInfo(n)?.text ?? "");
const SAND = cursed("sand_in_the_lungs", "Sand in the Lungs", "You're coughing already.");

export const AMONKHET_EVENTS: GameEvent[] = [
  // ---- the buried stair ----
  event("buried_stair", "exploration", [1, 2], "A Stair Going Down", "Desert of the Mindful",
    "The wind has uncovered three steps. By the time you've reached them it's seven. They're worn in the middle, as if a great many people had gone down here, and only at the edges as if anyone had come up.", [
      does("Go down", [gold(25), onward("buried_stair_2")], "On every step lies a coin. People used to pay to get in. You take it as a discount."),
      does("Wait out the wind here", [heal(6)], "It's cool and quiet. An hour later the stair's gone again, and you're sitting on a dune."),
    ]),
  event("buried_stair_2", "exploration", [], "The Names They Scratched Out", "Graven Abomination",
    "A hall full of carvings. Five gods you know from the city; then three more, whose faces somebody has chiselled off. It took them a long time, and they were afraid: the chisel slipped again and again.", [
      does("Dig through the rubble", [hurt(5), pack(BOOSTER, "normal", "Under the three faces"), onward("buried_stair_3")], "You cut your hands on the chips. Someone before you hid a bundle here, under the largest of the scratched-out faces."),
      does("Draw what's left of the faces", [heal(5)], "You sit in front of them until you could draw them in your sleep. That'll happen, too."),
    ]),
  event("buried_stair_3", "risk", [], "Older Than the Pharaoh", "Hour of Revelation",
    "At the bottom is a small room, and in it the city as it used to be, in clay: no dome, no horns, no second sun. People are having a picnic on the temple stairs. In the middle stands a jar, and it's still warm.", [
      does("Open the jar", [hurt(7), pick("rares in your colours", "From before the trials", [6, 9], isRare)], "Everything in it was meant for somebody who never came. That'll have to be you."),
      does("Sit with them a while", [sturdy(3)], "You put a little clay figure of yourself on the stairs, at the edge of the blanket. It feels as though somebody moved over."),
    ]),
  // ---- the city ----
  event("morning_drill", "upgrade", [1, 2], "Drill at Both Sunrises", "Trueheart Duelist",
    "Forty initiates are practising one stroke. The trainer is about nineteen and the oldest person here. \"Again,\" she says, and it takes you a moment to notice that she means you.", [
      does("Again", [hurt(4), better("Choose a card to practise with")], "And again. By noon you can't lift your arms, but the stroke comes out by itself."),
      does("Ask for the hard course", [hurt(8), sturdy(6)], "Nobody's ever asked for it. They applaud when you start. They're a little disappointed when you finish."),
      does("Carry the water", [heal(6), gold(10)], "It's the only job here that nobody envies. You can drink as much as you like."),
    ]),
  event("embalmers_table", "card", [1, 2], "Measured for Linen", "Anointer Priest",
    "\"Arms out,\" says the priest, and has the tape round you already. \"We like to have everything ready.\" Behind him a row of wrapped figures folds sheets. One of them waves.", [
      does("Let him show you his best work", [pick("cards that come back from the dead", "Wrapped and waiting", [5, 8], isZombie, "plane", true)], "He's proud of every single one. He introduces them by name, and they nod when it's their turn."),
      does("Order a second one of something", [pay(35), copy("Choose the card to have wrapped")], "\"Two more? Very wise,\" he says. \"One always gets lost on the way.\""),
      does("Ask for a rest instead", [heal(8)], "He lays you out on the table, very carefully. It's extremely comfortable. That's the unsettling part."),
    ]),
  event("gods_shadow", "character", [1, 2], "A God Stops to Look at You", "Oketra the True",
    "The crowd opens, and she's there, as tall as the gate, with the head of a cat. In this city the gods walk about like everyone else. She bends down. It takes a while, because it's a long way.", [
      does("Bow", [heal(10)], "A hand the size of a door touches your head. Nothing hurts any more, including two things that you'd got used to."),
      does("Look up", [pick("strong creatures in your colours", "She has made up her mind", [7, 9], (n) => isCreature(n) && powerOf(n) >= 6)], "She seems pleased, or amused. With cats it's hard to tell. In the evening somebody's standing at your door with a letter of recommendation from a god."),
      does("Ask her who scratched out the others", [hurt(6), relicOf("Amonkhet")], "She stops. She puts a hand to her forehead like someone who has walked into a room and forgotten why. The thing she was carrying falls down beside you, and it's some time before you can hear again."),
    ]),
  event("crop_bet", "risk", [1, 2], "Last One Across Is a Mummy", "Gust Walker",
    "The crop races over the rooftops, from the granary to the temple, with a jump in the middle that nobody talks about. \"You don't have to,\" they say. They've already drawn a chalk line for you.", [
      coin("Run", [], [gold(75)], "You jump, and for a while there's only sky. Then there's a roof again. They carry you around the square and press 75 gold on you.", [hurt(6)], "You jump, and for a while there's only sky. Then there's an awning, and a fruit stall. You lose 6 life."),
      duel("\"Why run? I'll take you on here.\"", "tah_crop", "The Tah Crop", -4, "choose one of three rares and gain 30 gold", { gold: [30, 30], curated: "rare" }, "There's a cheer. Somebody runs to fetch the good sand."),
      does("Wait at the finish with towels", [gold(20), heal(3)], "You're very popular. You get a tip from everyone and a melon from the man with the stall."),
    ]),
  event("forbidden_question", "sacrifice", [2], "What's Under the Second Sun", "Seeker of Insight",
    "She's been sitting on the temple roof with a stick and a shadow for eleven years. \"It doesn't go round,\" she whispers. \"It only goes one way. And it's nearly there.\" Downstairs, somebody's asking which way she went.", [
      does("Give them someone else to look for", [giveCreature("Choose the creature card that runs the other way"), pick("rares in your colours", "Eleven years of notes", [6, 9], isRare)], "One of yours knocks over a stall and runs. It's very convincing. She presses the whole bundle into your hand."),
      does("Help her down the back stairs", [hurt(5), gold(50)], "It's less a stair than a gutter. She'd saved up for a boat. \"There's nowhere to sail to,\" she says, and gives you the money."),
      does("Hold the stick", [pick("instants or sorceries in your colours", "Read off the shadow", [5, 8], isSpell)], "You hold it, she counts. When you get the same number she cries, and then she teaches you what she knows."),
    ]),
  event("river_crossing", "risk", [1, 2], "The Ferryman Wants to Know One Thing", "Binding Mummy",
    "The river's the only thing here that has never been told what to do. The ferryman is wrapped up to the chin, and can't speak, so he's written it on a board: WHAT HAVE YOU GOT THAT YOU DON'T NEED?", [
      does("Be honest", [drop(2, "Choose up to 2 cards for the river"), heal(3)], "He lets them slide into the water without a splash. The boat's lighter, and so are you."),
      wheel("Swim", [], [[gold(60), "Halfway across you put your foot on something. It's a boat that wasn't so lucky, with its cash box."], [heal(8), "The water's warm and carries you along. You float past the ferry on your back. He raises a hand."], [hurt(6), "That wasn't a log. You lose 6 life."]]),
      does("Pay like everybody else", [pay(25), pack(BOOSTER, "normal", "Left on the seat")], "On the seat lies a parcel. He shrugs, in linen. Nobody's going to come back for it."),
    ]),
  // ---- the desert ----
  event("sandstorm_wall", "risk", [1, 2], "The Dome Has a Hole in It", "Wall of Forgotten Pharaohs",
    "It's about as big as a hand, just above the ground. Sand is trickling in, and there's something outside that's trickling in as well, one finger at a time. The nearest guard is a long way off.", [
      does("Put your pack against it", [hurt(3), gold(50)], "The fingers give up at sunset. So do your knees. The city pays you, on condition that you never saw any hole."),
      does("Reach through and see what's there", [relicOf("Amonkhet"), SAND], "You feel something smooth. You pull. Something feels you, and pulls as well. You win, just, and breathe in half the desert doing it."),
      does("Run and get somebody", [heal(5)], "You run. By the time you're back there are nine people there, and someone has brought soup. It's turned into quite a nice afternoon."),
    ]),
  event("oasis_hippo", "healing", [1, 2], "Somebody's in the Oasis Already", "Rampaging Hippo",
    "Palms, shade, blue water. In the middle of the water, two ears. They turn towards you, slowly, like a door that's being locked.", [
      does("Drink from the far side", [heal(9)], "You never take your eyes off the ears. They never take theirs off you, in so far as ears can."),
      coin("Get in", [], [sturdy(6)], "Nothing happens. You float, side by side, for an hour. You've never felt so entirely accepted.", [hurt(7)], "You really should have known. You lose 7 life, and after that the way up the palm tree's remarkably short."),
      does("Pick up what it's left of the others", [gold(35)], "There's a surprising amount, on the bank. Hippos don't care for purses."),
    ]),
  event("dead_caravan", "treasure", [1, 2], "The Caravan That Kept Going", "Wayward Servant",
    "They're walking in step, one behind the other, and have been for about a hundred years. The camels too. Nobody told them that the town they're going to isn't there any more.", [
      does("Walk along and unload a little", [hurt(3), pack(BETTER, "elite", "Undelivered")], "They don't stop, so you have to do it at a trot. The last one in line turns round and holds the strap for you."),
      does("Give them something to carry", [sell(3, 13, "Choose up to 3 cards to send along")], "The leader counts out coins from a purse that's been ready for a century, and hands you a receipt."),
      does("Tell them they can stop", [sturdy(2)], "It takes a moment. Then they put everything down, all at once, and sit. One of them pats the sand beside them."),
    ]),
  event("sunken_monument", "upgrade", [1, 2], "An Obelisk, Point Down", "Desert of the True",
    "It's stuck in the sand the wrong way round, as if somebody had thrown it. All along its sides there are instructions: how to sharpen, how to polish, how to win. The last line is under the ground.", [
      does("Read the top half", [pay(30), better("Choose a card to sharpen by the instructions")], "You need oil, good cloth and a whole afternoon. A boy comes by and sells you all three."),
      does("Dig for the last line", [hurt(5), copy("Choose the card the last line is about")], "It says: AND AGAIN. You'd expected more, but it does work."),
      does("Sleep in its shadow", [heal(7)], "The shadow moves. So do you, without waking up. In the evening you've gone once round the obelisk."),
    ]),
  event("jackal_choir", "card", [1, 2], "They Only Sing at Noon", "Khenra Scrapper",
    "Two jackal-headed children are sitting on a wall, singing in two voices about a third. There were three of them, they explain, but the trials take one. They say it cheerfully. Then they look at you as if they'd like to be contradicted.", [
      does("Sing the third part", [pick("creatures in your colours", "They've brought friends", [6, 9], isCreature)], "You don't know the words, and there aren't any. By the end half the street's standing there."),
      does("Tell them about other worlds", [pick("cards from Magic's middle years, in your colours", "From the stories you told", [5, 8], undefined, "band", false, 4)], "You tell them about snow. They don't believe a word, and ask for more of it until it gets dark."),
      does("Share your lunch", [heal(5), gold(10)], "They share theirs as well. It's dates. You all agree that it's always dates."),
    ]),
  event("weighing_hall", "removal", [2], "The Scales Are Only for Hearts", "Trial of Ambition",
    "The hall is empty apart from a pair of scales and a clerk who doesn't look up. \"Heart on the left, feather on the right,\" says the clerk. \"Or whatever you've got on your mind. Most people bring that.\"", [
      does("Put down what weighs on you", [drop(3, "Choose up to 3 cards for the left-hand scale")], "The scales rise. The clerk makes a note and blows on the ink. \"Next,\" says the clerk, though there's nobody else."),
      does("Put down a curse", [uncurse, heal(3)], "It clatters into the pan and sits there sulking. \"Oh, one of those,\" says the clerk, and fetches a lid.", withCurse),
      does("Lean on the feather", [hurt(4), gold(60)], "The clerk does look up at that. Then the clerk slides over the money for a clear conscience, 60 gold, and adds: \"You'll be hearing from your heart about this.\""),
    ]),
  event("hour_glass", "risk", [2], "The Horns on the Horizon", "Approach of the Second Sun",
    "From this dune you can see them: two horns of stone, and between them a gap, exactly as wide as a sun. The little sun's nearly in it. All over the city people have come out with cushions, to get a good seat.", [
      wheel("Stay and watch with them", [], [[pack(BETTER, "elite", "Passed along the row"), "It doesn't happen today. To comfort each other, people hand round presents, and you get a big one."], [sturdy(3), "It doesn't happen today. You've been holding your breath for an hour, and it turns out you can do that now."], [hurt(6), "It doesn't happen today. But you looked straight into it the whole time. You lose 6 life."]]),
      does("Use the time while the streets are empty", [gold(65), SAND], "There's nobody at home, and nobody locks up here. Only the wind's out, and you breathe in a lot of it."),
      does("Pack", [heal(4), drop(1, "Choose a card to leave behind")], "You're the only one in the whole city who does. It feels sensible."),
    ]),
  ...cursedEvents("amonkhet", (id) => AMONKHET_CURSED_RELICS.find((x) => x.id === id)!.name, [
    ["pharaohs_envoy", "An Envoy with No Shadow", "Vizier of the Anointed",
      "He's been expecting you, he says, and unrolls a carpet in the middle of the desert. On it he puts three gifts from someone whose name he says only very quietly. \"He remembers you,\" he adds. You've never been here before.",
      [["pharaohs_invitation", "Accept the letter", "It's addressed to you, in your own handwriting. The date's a day you haven't had yet."],
        ["lazotep_gauntlet", "Try on the gauntlet", "It fits perfectly. It fits so perfectly that you can no longer find where it stops."],
        ["hour_candle", "Take the candle", "It's been lit already. It burns down by exactly as much as you do."]],
      "Say that there's been a mistake", "\"Not yet,\" he agrees, and rolls everything up. Under the carpet the sand's cool and damp, and you drink until you can't any more."],
    ["open_tomb", "The Tomb with Your Size on It", "Cradle of the Accursed",
      "The door's open, the lamps are lit, and everything inside is exactly as tall as you are. It isn't quite finished. The tools are still lying about, next to three things that are meant to go in with you.",
      [["unfinished_tomb", "Take the key", "It locks from the inside. You find that oddly considerate, and then you stop thinking about it."],
        ["locust_jar", "Take the jar", "It hums when you hold it to your ear. When you take it away from your ear, the humming stays."],
        ["curse_of_dust", "Drink from the cup", "There's only dust in it. You swallow it anyway; you're not sure why. Everything you say from now on sounds a little dry."]],
      "Blow out the lamps and go", "You close the door behind you and push some sand against it. It's the best night's sleep you've had in the whole desert."],
  ]),
];
