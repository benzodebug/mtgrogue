// Each character's own cards, from all of Magic's history (user, 2026-12-28: "up the quality on the starter cards. They
// don't have to be all from Alpha, they should follow the characters' theme"). Pure data: scripts/fetch-cards.mjs reads
// it too, to fetch the cards that aren't in the game's sets (npm run fetch:cards -- --extras after a change here).
//  - signature: in the deck of every run;
//  - pack: what their own two starting boosters are made of (startpacks.ts), one-colour cards only.
export interface OwnCards { signature: [string, number][]; pack: string[] }

export const OWN_CARDS: Record<string, OwnCards> = {
  // the pride: cats, knights, life and the strength of a small army
  ajani: {
    signature: [["Ajani's Pridemate", 2], ["Leonin Skyhunter", 2], ["Swords to Plowshares", 2], ["Serra Angel", 1], ["Brimaz, King of Oreskos", 1]],
    pack: [
      "Attended Knight", "Ajani's Sunstriker", "Oreskos Swiftclaw", "Kor Skyfisher", "Squadron Hawk", "Lone Missionary", "Healer's Hawk",
      "Porcelain Legionnaire", "Leonin Relic-Warder", "Skyhunter Skirmisher", "Knight of Meadowgrain", "White Knight", "Leonin Vanguard",
      "Knight of the White Orchid", "Fencing Ace", "Pegasus Courser", "Guardian Lions", "Ajani's Pridemate", "Leonin Skyhunter",
      "Journey to Nowhere", "Pacifism", "Raise the Alarm", "Oblivion Ring", "Ajani's Welcome", "Mighty Leap", "Inspired Charge",
      "Knight Exemplar", "Kinsbaile Cavalier", "Regal Caracal", "Ranger of Eos", "Resolute Archangel", "Wrath of God", "Adorned Pouncer",
    ],
  },
  // the mind: illusions, wizards, tempo, counterspells and cards
  jace: {
    signature: [["Counterspell", 2], ["Phantasmal Bear", 2], ["Man-o'-War", 2], ["Phantasmal Dragon", 1], ["Meloku the Clouded Mirror", 1]],
    pack: [
      "Cloudfin Raptor", "Welkin Tern", "Merfolk Looter", "Looter il-Kor", "Krovikan Mist", "Vaporkin", "Pestermite", "Aether Adept",
      "Fathom Seer", "Phantasmal Bear", "Man-o'-War", "Mulldrifter", "Jace's Phantasm", "Illusory Angel", "Phantasmal Dragon", "Air Elemental",
      "Phantom Warrior", "Prodigal Sorcerer", "Essence Scatter", "Mana Leak", "Into the Roil", "Preordain",
      "Compulsive Research", "Jace's Ingenuity", "Concentrate", "Control Magic", "Lord of the Unreal", "Phantasmal Image",
      "Kira, Great Glass-Spinner", "Sphinx of Jwar Isle", "Sower of Temptation", "Cryptic Command", "Jace's Mindseeker",
    ],
  },
  // the price of power: the dead, what the living throw away, and killing spells
  liliana: {
    signature: [["Liliana's Specter", 2], ["Gravedigger", 2], ["Go for the Throat", 2], ["Hypnotic Specter", 1], ["Liliana's Reaver", 1]],
    pack: [
      "Child of Night", "Phyrexian Rager", "Chittering Rats", "Dregscape Zombie", "Pulse Tracker", "Vampire Lacerator", "Carrion Feeder",
      "Festering Goblin", "Warpath Ghoul", "Severed Legion", "Gravedigger", "Liliana's Specter", "Vampire Nighthawk", "Nekrataal", "Bone Shredder",
      "Undead Warchief", "Abyssal Specter", "Liliana's Elite", "Doom Blade", "Disfigure", "Sign in Blood", "Tendrils of Corruption",
      "Zombify", "Rise from the Grave", "Go for the Throat", "Corrupt", "Cemetery Reaper", "Lord of the Undead", "Skeletal Vampire",
      "Phyrexian Arena", "Hero's Downfall", "Nantuko Shade",
    ],
  },
  // fire: burn everywhere, creatures that burn, and haste
  chandra: {
    signature: [["Lightning Bolt", 3], ["Chandra's Spitfire", 2], ["Fireball", 1], ["Young Pyromancer", 1], ["Chandra's Phoenix", 1]],
    pack: [
      "Keldon Marauders", "Mogg Fanatic", "Goblin Arsonist", "Jackal Familiar", "Mogg War Marshal", "Prodigal Pyromancer", "Chandra's Magmutt",
      "Kiln Fiend", "Borderland Marauder", "Lightning Elemental", "Ember Hauler", "Flametongue Kavu", "Guttersnipe", "Young Pyromancer",
      "Fire Servant", "Chandra's Spitfire", "Searing Spear", "Shock", "Burst Lightning", "Arc Lightning", "Chandra's Outrage", "Incinerate",
      "Lightning Strike", "Arc Trail", "Chandra's Fury", "Flame Javelin", "Browbeat", "Ball Lightning", "Goblin Guide", "Siege-Gang Commander", "Char",
      "Chandra's Incinerator", "Thunderbreak Regent",
    ],
  },
  // the wilds: elves that make mana and the beasts it pays for
  nissa: {
    signature: [["Llanowar Elves", 2], ["Nissa's Chosen", 2], ["Leatherback Baloth", 2], ["Overrun", 1], ["Rampaging Baloths", 1]],
    pack: [
      "Elvish Visionary", "Elvish Mystic", "Garruk's Companion", "Centaur Courser", "Sylvan Ranger", "Wood Elves", "Nissa's Chosen", "Llanowar Elves",
      "Penumbra Spider", "Territorial Baloth", "Grazing Gladehart", "Vastwood Gorger", "Kalonian Tusker", "Joraga Treespeaker",
      "Imperious Perfect", "Baloth Woodcrasher", "Leatherback Baloth", "Eternal Witness", "Harrow", "Rampant Growth", "Rancor", "Explore",
      "Nissa's Pilgrimage", "Giant Growth", "Overrun", "Elvish Archdruid", "Obstinate Baloth", "Kalonian Behemoth", "Terra Stomper",
      "Chameleon Colossus", "Ohran Viper", "Cloudthresher",
    ],
  },
};
