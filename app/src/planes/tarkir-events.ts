// Tarkir's events: five clans, five kinds of hospitality, and something large overhead. Texts are our own; the odds are always written on the
// choice. The frozen canyon leads on in stages. How events are written: craft-kit.ts.
import type { GameEvent } from "./types.ts";
import { cardInfo, powerOf } from "../cards.ts";
import { isCreature, isSpell, isRare } from "./event-kit.ts";
import { eventsOf, does, coin, wheel, duel, heal, gold, pay, hurt, sturdy, copy, better, drop, sell, giveCreature, pick, relicOf, pack, cursed, uncurse, onward, withCurse } from "./craft-kit.ts";
import { cursedEvents } from "./cursed-events.ts";
import { TARKIR_CURSED_RELICS } from "./tarkir-relics.ts";

const event = eventsOf("tarkir");
const BOOSTER = "a Tarkir booster", BETTER = "a Scale-bound booster";
const isDragon = (n: string) => /Dragon/.test(cardInfo(n)?.type ?? "");
const WANTED = cursed("blood_price", "A Price on Your Head", "They're looking for you already.");

export const TARKIR_EVENTS: GameEvent[] = [
  // ---- the frozen canyon ----
  event("frozen_canyon", "exploration", [1, 2], "A Canyon Full of Whispers", "Crucible of the Spirit Dragon",
    "The walls are covered in glowing writing, and the writing is muttering. The shaman who brought you here won't go any further. \"It's only the one voice,\" she says. \"But it's been talking to itself for a very long time.\"", [
      does("Go in", [gold(20), onward("frozen_canyon_2")], "The first pilgrims left coins. So did the second. You seem to be the first who's picked any up."),
      does("Share her fire", [heal(6)], "She throws in a handful of something and you both look at the smoke. \"Huh,\" she says, and won't explain."),
    ]),
  event("frozen_canyon_2", "exploration", [], "The Bones", "Scion of Ugin",
    "What you took for a bridge is a rib. What you took for the hill behind it is the rest. Frost has grown over all of it like moss, and inside the frost, far down, there's a slow light.", [
      does("Climb down to the light", [hurt(4), pack(BOOSTER, "normal", "Frozen in, a long time ago"), onward("frozen_canyon_3")], "The cold bites. On a ledge sits a pilgrim who came for the same thing, about six hundred years ago. You take over his luggage."),
      does("Go back up", [heal(4)], "The whispering follows you for a while. It sounds a bit disappointed, but not with you."),
    ]),
  event("frozen_canyon_3", "risk", [], "It Opens One Eye", "Tomb of the Spirit Dragon",
    "The light is an eye. It isn't looking at you; it's looking at a place where you'll be standing in a minute. \"You aren't from here either,\" says a voice, in your head and very politely.", [
      does("Answer", [hurt(7), pick("rares in your colours", "What it has been keeping", [6, 9], isRare)], "You talk for what feels like a minute. Your beard is longer afterwards, if you have one. If you haven't, you have now."),
      does("Tuck it in again", [sturdy(2)], "You pull the frost up to its chin. Something enormous and very tired is grateful to you."),
    ]),
  // ---- the clans ----
  event("abzan_table", "character", [1, 2], "A Seat at the Long Table", "Abzan Guide",
    "An Abzan family moves house with the house. In the evening they fold out a table forty paces long. The place at the end is always laid, and today it's yours: they don't ask, they pass the bread.", [
      does("Eat with them", [heal(9)], "You're told about eleven generations. By the dessert you know which of your great-uncles you'd have been."),
      does("Put your name on the tree", [pay(20), sturdy(2)], "They carve it in low down, next to the dog's. It's an honour. It was a very good dog."),
      does("Leave something for the dead", [drop(2, "Choose up to 2 cards to lay at the roots"), heal(3)], "The roots take it quickly. You feel lighter, and somebody's grandmother approves."),
    ]),
  event("jeskai_stairs", "upgrade", [1, 2], "Nine Hundred and Ninety-Nine Steps", "Mystic Monastery",
    "At the top is a monastery. At the bottom, a novice with a broom. \"People think the last step is the hard one,\" says the novice. \"It's the second-to-last. It's loose.\"", [
      does("Climb", [hurt(4), better("Choose a card to meditate on")], "It was the second-to-last. At the top, an old monk looks at your card for an hour, and then there's nothing unnecessary left on it."),
      does("Take the broom for a while", [heal(7)], "You sweep four hundred steps. Your head is as empty as the stairs, and about as clean."),
      does("Listen at the bottom", [pick("instants or sorceries in your colours", "Overheard", [5, 8], isSpell)], "Everything they say up there rolls down eventually. You only have to sort it."),
    ]),
  event("sultai_banquet", "risk", [1, 2], "Dinner at the Edge of the Pit", "Sultai Soothsayer",
    "Gold plates, silk cushions, and a hole in the middle of the floor that nobody mentions. The waiters are dead and very attentive. Your host smiles with more teeth than is usual.", [
      coin("Propose a toast", [], [gold(60)], "It's so flattering that she has you weighed in gold. Only the right arm, but still: 60 gold.", [hurt(6)], "You mention the hole. There's a silence, and then a gust of wind. You lose 6 life on the way down and more dignity on the way up."),
      does("Trade with the host", [giveCreature("Choose the creature card your host keeps"), pick("strong creatures in your colours", "From the host's own guard", [7, 9], (n) => isCreature(n) && powerOf(n) >= 6, "both")], "\"A fair exchange,\" she says, and waves. Somebody fetches yours. You try not to look which way they go."),
      does("Pocket a plate", [gold(85), WANTED], "They notice as you reach the gate. Somebody writes down a number, and under it a fairly good drawing of you."),
    ]),
  event("mardu_wager", "risk", [1, 2], "They've Saddled One for You", "Mardu Roughrider",
    "Fifty riders, one goat's head, and no rules that anybody can name. They've saddled a horse for you already. It's looking at you as if it had drawn the short straw.", [
      coin("Ride", [], [gold(65)], "You have no idea how, but at the end you have the goat's head, and everyone is shouting your name, or something like it. 65 gold.", [hurt(5)], "The horse comes second. You arrive later. You lose 5 life."),
      duel("Say that you could take all of them", "kolaghan_riders", "Riders of the Storm", -4, "choose one of three rares and gain 30 gold", { gold: [30, 30], curated: "rare" }, "Nobody's offended. They're delighted. They draw lots for who goes first, and everybody wins."),
      does("Hold the coats", [gold(25)], "There are a lot of coats. What falls out of them is yours, by tradition."),
    ]),
  event("temur_silence", "healing", [1, 2], "The Bear Lets You Pass", "Alpine Grizzly",
    "You've been walking behind a bear for an hour, because the path is narrow and it was here first. Now it has stopped, turned round, and sat down. Behind it you see smoke, tents, and no people who seem worried.", [
      does("Sit down as well", [heal(9)], "After a while somebody brings you both soup. The bear gets the larger bowl, and you don't argue."),
      does("Look at its tracks", [pick("creatures in your colours", "Followed through the snow", [6, 8], isCreature)], "They lead to another set, and those to a third. By the evening you've met everyone who lives on this mountain."),
      does("Offer it your pack", [drop(3, "Choose up to 3 cards the bear may have")], "It's thorough. It gives back the straps."),
    ]),
  // ---- dragons ----
  event("dragon_shadow", "risk", [1, 2], "A Shadow That Doesn't Match", "Shockmaw Dragon",
    "Your shadow has wings. It takes you a moment to work out why, and by then the grass is already lying flat and everybody else on this road is under a cart.", [
      wheel("Stand perfectly still", [], [[pack(BETTER, "elite", "Dropped from a great height"), "It wasn't interested in you, only in the caravan. It drops most of it again. Right here."], [sturdy(2), "It lands, looks you over, and snorts. You smell of smoke for weeks, and nothing else scares you any more."], [hurt(6), "It was the shadow's fault, really. It was pointing straight at you. You lose 6 life."]]),
      does("Get under the cart", [heal(4)], "It's crowded. Somebody hands round dried apricots."),
      does("Search the carts while nobody's looking", [hurt(2), gold(45)], "Technically you're under one of them. There's a hole in its floor."),
    ]),
  event("nest_robbers", "treasure", [2], "Three Eggs, No Mother", "Dragon Hunter",
    "The hunter next to you has been lying on this ledge for two days. \"She's away until sundown,\" he says. Then he looks at the sun, then at you. \"How fast are you?\"", [
      coin("Very fast", [], [pick("Dragons", "Not quite hatched", [6, 9], isDragon, "plane", true), gold(20)], "You are. He isn't, but she likes him less. You share what was under the eggs.", [hurt(7)], "Not fast enough. You lose 7 life, your eyebrows, and most of your coat."),
      does("Buy his spare scales", [pay(30), better("Choose a card to plate with scales")], "He has a sack full. You spend the night sewing, and in the morning one of your cards has an armoured back."),
      does("Keep watch for him", [gold(30)], "You whistle twice. He comes down the cliff faster than is healthy, and pays you before he's finished falling."),
    ]),
  event("dragon_speaker", "card", [1, 2], "He Says They Talk to Him", "Sarkhan's Triumph",
    "A man in burnt rags is arguing with the sky. He loses, bows to it, and comes over to you. \"They say you're early,\" he reports. \"Or late. Their word for it is the same.\"", [
      does("Ask what else they say", [pick("cards from Magic's middle years, in your colours", "The dragons remember", [5, 8], undefined, "band", false, 4)], "He tells you about worlds neither of you has seen. He gets the names right. You don't sleep very well that night."),
      does("Ask him to put in a good word", [hurt(5), relicOf("Tarkir")], "There's a flash. When you can see again, he's beaming. \"They LIKE you,\" he says, and hands you something that's still glowing."),
      does("Give him your blanket", [heal(6)], "He gives you his. It's fireproof. It has needed to be."),
    ]),
  // ---- the road ----
  event("salt_road_toll", "card", [1, 2], "Everything Has a Price on the Salt Road", "Salt Road Quartermasters",
    "The quartermaster weighs things: salt, silver, people's stories. \"Whatever you've got too much of,\" she says, \"somebody further on hasn't got.\" On her shelf is a parcel that weighs nothing at all.", [
      does("Buy the parcel", [pay(45), pack(BETTER, "elite", "Lighter than air")], "She has to hold it down while you count the money."),
      does("Sell what you have too much of", [sell(3, 13, "Choose up to 3 cards for the scales")], "Each of them makes the needle jump. She doesn't say why some jump further."),
      does("Carry salt for a day", [hurt(2), gold(35)], "It gets into everything you've ever scratched. But it's honest money, and your boots are preserved for ever."),
    ]),
  event("ghostfire_forge", "upgrade", [1, 2], "A Flame Without a Colour", "Ghostfire Blade",
    "The smith works by a fire you can only see because the air above it trembles. \"It burns away what a thing pretends to be,\" he says. \"Some people bring me their husbands.\"", [
      does("Hold a card in it", [better("Choose a card for the colourless fire")], "It curls, and hisses, and lies. Then it stops lying, and it's much better."),
      does("Hold your hand in it", [hurt(6), sturdy(4)], "It doesn't burn. It only hurts. When you take it out again it's still your hand, and more so than before."),
      does("Work the bellows", [heal(4), gold(15)], "There's nothing to see, so you make up songs about it. He pays extra for you to stop."),
    ]),
  event("clan_orphans", "sacrifice", [1, 2], "Five Colours of Mud", "Dutiful Attendant",
    "Twelve children are playing khans in a ditch. The clans are complete, all except for one: nobody wants to be the one who lost last time. Everybody looks at you.", [
      does("Be the one who lost last time", [hurt(3), pick("strong cards in your colours", "The spoils of the ditch", [6, 8])], "You die eleven times, in increasingly interesting ways. They hold a council and award you the good stick and whatever was under it."),
      does("Show them a card trick", [pay(30), copy("Choose the card for the trick")], "You show it to them three times, and by the third they've worked it out and made you two more, in mud and then not in mud."),
      does("Referee", [heal(6)], "You have never been contradicted so thoroughly. You laugh so much that something in your back clicks into place."),
    ]),
  event("unfinished_war", "removal", [2], "Here Lie Both Sides", "Ancestral Statue",
    "On this field two clans fought for a well. There are some hundred helmets in the grass, and the well has been dry for years. Someone sits beside it and polishes them, one a day.", [
      does("Polish one with him", [heal(5), drop(2, "Choose up to 2 cards to bury here")], "You do one from each side. He nods. It's the right way to do it, and it took him eight years to work that out."),
      does("Climb down the well", [hurt(4), gold(55)], "It's not quite dry. It's full of everything that both sides threw in so the other wouldn't get it."),
      does("Ask the field to take a curse", [uncurse, heal(4)], "The wind turns. Every helmet rings a little. When it's quiet again, something has stayed behind with them.", withCurse),
    ]),
  event("face_down", "risk", [1, 2], "Three Strangers in Identical Cloaks", "Hooded Assassin",
    "No faces, no badges, no footprints. \"We could be anybody,\" says the first. \"That's the service,\" says the second. The third holds out three cards, face down.", [
      wheel("Draw one", [pay(20)], [[pack(BOOSTER, "normal", "It was this one"), "You turn it over, and it isn't a card at all. It's a parcel, folded very small."], [heal(12), "You turn it over. It says: GO TO BED. It's the best advice you've had for weeks."], [gold(45), "You turn it over, and it's your own 20 gold and a good deal more, from somebody who guessed wrong."]]),
      does("Put on a cloak yourself", [gold(25)], "For one evening you're nobody. People tell you things, and pay you to forget them."),
      does("Ask to see who's underneath", [hurt(4), pick("creatures in your colours", "Turned face up", [6, 9], isCreature)], "\"Nobody ever asks,\" says the third one, and for a moment nobody is more surprised than they are."),
    ]),
  event("kite_festival", "healing", [1, 2], "The Day Nobody Fights", "Jeskai Windscout",
    "Once a year all five clans stop, because the wind is right. The sky is full of kites. Every one of them has a small blade on it, but that's just how they make kites here.", [
      does("Fly one", [heal(8)], "It takes you off the ground for quite a while. Nobody fights you. Nobody even looks down."),
      does("Bet on the strings", [pay(20), gold(45)], "You bet on the old lady with the eye patch. Everybody else here was too frightened of her to do the same."),
      does("Write a wish on a kite", [copy("Choose a card to tie to the string"), hurt(3)], "You let go of the string. In the evening it comes down again right beside you, and it's brought two friends. You lose 3 life, as one of them lands on you."),
    ]),
  ...cursedEvents("tarkir", (id) => TARKIR_CURSED_RELICS.find((x) => x.id === id)!.name, [
    ["rakshasa_parlour", "The Parlour of the Smiling Cat", "Rakshasa Vizier",
      "He has a tiger's head, perfect manners, and his hands on backwards. There are three boxes on the table between you. \"You've already agreed,\" he says warmly. \"We're only discussing to what.\"",
      [["rakshasa_bargain", "Open the box with the quill", "You sign. Much later you remember that you hadn't read it, and that the quill hadn't needed any ink."],
        ["unburied_khan", "Open the box that rattles", "The skull looks at you, sighs, and says that it supposes you'll do."],
        ["oath_of_conquest", "Open the box with the red cloth", "It's only a strip of cloth. You tie it round your arm and can no longer remember the word for \"back\"."]],
      "Finish your tea and leave", "He sees you to the door. \"Until next time,\" he says. But the tea was excellent, and it seems to have been only tea."],
    ["lost_sledge", "The Sledge with No Dogs", "Frontier Bivouac",
      "It stands in the middle of the snow, loaded and roped up. No tracks lead to it, and none lead away. Three things lie on top, as if someone had just decided they were too heavy.",
      [["frozen_heart_of_the_tundra", "Take the thing in the furs", "It's ice, it's the size of a fist, and it beats once an hour. You fall into step with it."],
        ["storm_caught_kite", "Take the kite", "It pulls upward at once. So does everything you own. Nothing you own is very well fastened."],
        ["dragon_egg_in_a_sack", "Take the warm sack", "It's nice to carry, in this cold. Whatever is inside kicks when you walk too slowly."]],
      "Take the blankets and sleep", "You leave the three things outside. In the morning they've moved a little closer to the tent, but you've slept like a stone."],
  ]),
];
