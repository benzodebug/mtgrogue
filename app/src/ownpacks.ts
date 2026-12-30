// Each character's own cards, from all of Magic's history (user, 2026-12-28: "up the quality on the starter cards. They
// don't have to be all from Alpha, they should follow the characters' theme"). Pure data: scripts/fetch-cards.mjs reads
// it too, to fetch the cards that aren't in the game's sets (npm run fetch:cards -- --extras after a change here).
//  - signature: in the deck of every run;
//  - lands: the two-colour characters' dual lands, also in the deck of every run;
//  - pack: what their own starting boosters are made of (startpacks.ts): only cards of the character's colours, and
//    colourless ones for the two-colour characters.
export interface OwnCards { signature: [string, number][]; lands?: [string, number][]; pack: string[] }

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

  // ---- two colours (PLAN.md 7c, user 2026-12-29): each one built around a single mechanic ----
  // time: creatures blink out and back in, and do their thing again
  teferi: {
    signature: [["Wall of Omens", 2], ["Reflector Mage", 2], ["Ephemerate", 2], ["Cloudblazer", 1], ["Restoration Angel", 1]],
    lands: [["Tundra", 2]],
    pack: [
      "Wall of Omens", "Reflector Mage", "Attended Knight", "Kor Skyfisher", "Aether Adept", "Man-o'-War", "Mist Raven", "Sea Gate Oracle",
      "Mulldrifter", "Cloudkin Seer", "Lone Missionary", "Inspiring Overseer", "Kor Hookmaster", "Faerie Seer", "Cathedral Sanctifier",
      "Pestermite", "Archaeomancer", "Watcher for Tomorrow", "Flickerwisp", "Soulherder", "Stormfront Riders", "Blade Splicer", "Charming Prince",
      "Venser, Shaper Savant", "Karmic Guide", "Brago, King Eternal", "Sower of Temptation", "Cloudshift", "Momentary Blink", "Essence Flux",
      "Journey to Nowhere", "Oblivion Ring", "Azorius Charm", "Preordain", "Supreme Verdict",
    ],
  },
  // ninjas: slip through unblocked, then swap for something worse
  yuriko: {
    signature: [["Changeling Outcast", 2], ["Ninja of the Deep Hours", 2], ["Baleful Strix", 2], ["Ink-Eyes, Servant of Oni", 1], ["Yuriko, the Tiger's Shadow", 1]],
    lands: [["Underground Sea", 2]],
    pack: [
      "Changeling Outcast", "Ninja of the Deep Hours", "Moon-Circuit Hacker", "Faerie Seer", "Vaporkin", "Tormented Soul", "Slither Blade",
      "Triton Shorestalker", "Gudul Lurker", "Looter il-Kor", "Azra Smokeshaper", "Okiba-Gang Shinobi", "Mistblade Shinobi", "Skullsnatcher",
      "Phyrexian Rager", "Chittering Rats", "Dimir Infiltrator", "Throat Slitter", "Ingenious Infiltrator", "Silver-Fur Master",
      "Dokuchi Silencer", "Baleful Strix", "Fallen Shinobi", "Sakashima's Student", "Mist-Syndicate Naga", "Doom Blade", "Disfigure",
      "Agony Warp", "Into the Roil", "Preordain", "Mana Leak", "Go for the Throat",
    ],
  },
  // the show: everything on stage is there to be sacrificed
  rakdos: {
    signature: [["Mogg War Marshal", 2], ["Village Rites", 2], ["Mayhem Devil", 2], ["Claim the Firstborn", 1], ["Rakdos, Lord of Riots", 1]],
    lands: [["Badlands", 2]],
    pack: [
      "Mogg War Marshal", "Carrion Feeder", "Viscera Seer", "Mogg Fanatic", "Goblin Arsonist", "Bloodthrone Vampire", "Festering Goblin",
      "Pitchburn Devils", "Footlight Fiend", "Butcher Ghoul", "Phyrexian Rager", "Goblin Instigator", "Blood Artist", "Zulaport Cutthroat",
      "Mayhem Devil", "Rakdos Cackler", "Murderous Redcap", "Judith, the Scourge Diva", "Priest of Forgotten Gods", "Mortician Beetle",
      "Siege-Gang Commander", "Goblin Bombardment", "Village Rites", "Bone Splinters", "Flametongue Kavu", "Claim the Firstborn", "Dragon Fodder",
      "Terminate", "Doom Blade", "Lightning Strike", "Arc Lightning", "Dreadbore",
    ],
  },
  // the pack: werewolves that turn when a turn passes without spells
  // (Arlinn: only for runs begun before Wrenn and Six took their place)
  arlinn: {
    signature: [["Duskwatch Recruiter", 2], ["Village Messenger", 2], ["Immerwolf", 2], ["Kruin Outlaw", 1], ["Huntmaster of the Fells", 1]],
    lands: [["Taiga", 2]],
    pack: [
      "Duskwatch Recruiter", "Village Messenger", "Immerwolf", "Breakneck Rider", "Kessig Forgemaster", "Gatstaf Arsonists", "Convicted Killer",
      "Hinterland Logger", "Villagers of Estwald", "Village Ironsmith", "Darkthicket Wolf", "Scorned Villager", "Young Wolf",
      "Somberwald Vigilante", "Reckless Waif", "Briarpack Alpha", "Wolfir Avenger", "Strangleroot Geist", "Daybreak Ranger", "Instigator Gang",
      "Geier Reach Bandit", "Wolfir Silverheart", "Kruin Outlaw", "Wolfbitten Captive", "Lightning Bolt", "Brimstone Volley", "Geistflame",
      "Prey Upon", "Colossal Might", "Ranger's Guile", "Rancor", "Moonlight Hunt", "Full Moon's Rise",
    ],
  },
  // the dryad and her tree: landfall, and everything that puts more lands onto the battlefield
  wrenn: {
    signature: [["Plated Geopede", 2], ["Brushfire Elemental", 2], ["Harrow", 2], ["Mina and Denn, Wildborn", 1], ["Omnath, Locus of Rage", 1]],
    lands: [["Taiga", 2], ["Wooded Foothills", 2]],
    pack: [
      "Plated Geopede", "Akoum Hellhound", "Snapping Gnarlid", "Makindi Sliderunner", "Valakut Predator", "Grazing Gladehart", "Territorial Scythecat",
      "Scythe Leopard", "Springbloom Druid", "Farhaven Elf", "Wood Elves", "Sakura-Tribe Elder", "Canopy Baloth", "Territorial Baloth",
      "Brushfire Elemental", "Grove Rumbler", "Tunneling Geopede", "Skyclave Geopede", "Baloth Woodcrasher", "Vinelasher Kudzu",
      "Tireless Tracker", "Courser of Kruphix", "Oracle of Mul Daya", "Ramunap Excavator", "Wayward Swordtooth", "Geode Rager",
      "Phylath, World Sculptor", "Radha, Heart of Keld", "Lightning Bolt", "Burst Lightning", "Searing Blaze", "Harrow", "Explore", "Cultivate",
      "Adventuring Gear", "Zendikar's Roil",
    ],
  },
  // the conclave: tokens, and spells that make another of the best one
  trostani: {
    signature: [["Call of the Conclave", 2], ["Eyes in the Skies", 2], ["Selesnya Charm", 2], ["Armada Wurm", 1], ["Trostani, Selesnya's Voice", 1]],
    lands: [["Savannah", 2]],
    pack: [
      "Attended Knight", "Selesnya Evangel", "Centaur's Herald", "Doomed Traveler", "Thallid", "Nest Invader", "Kozilek's Predator",
      "Penumbra Spider", "Ivy Lane Denizen", "Centaur Courser", "Siege Wurm", "Qasali Pridemage", "Selesnya Guildmage", "Vitu-Ghazi Guildmage",
      "Seraph of the Masses", "Master Splicer", "Watchwolf", "Imperious Perfect", "Blade Splicer", "Wayfaring Temple", "Geist-Honored Monk",
      "Captain of the Watch", "Emmara, Soul of the Accord", "Loxodon Hierarch", "Raise the Alarm", "Gather the Townsfolk", "Eyes in the Skies",
      "Rootborn Defenses", "Journey to Nowhere", "Pacifism", "Selesnya Charm", "Midnight Haunting", "Intangible Virtue", "Growing Ranks",
      "Overrun",
    ],
  },
  // the bloodline: vampires that drink the rival dry
  sorin: {
    signature: [["Tithe Drinker", 2], ["Vampire Nighthawk", 2], ["Cruel Celebrant", 2], ["Vito, Thorn of the Dusk Rose", 1], ["Elenda, the Dusk Rose", 1]],
    lands: [["Scrubland", 2]],
    pack: [
      "Tithe Drinker", "Child of Night", "Kingpin's Pet", "Basilica Screecher", "Vampire Interloper", "Bloodrite Invoker", "Vampire Neonate",
      "Dusk Legion Zealot", "Skymarch Bloodletter", "Epicure of Blood", "Marauding Blight-Priest", "Lone Missionary", "Healer's Hawk",
      "Pulse Tracker", "Vampire of the Dire Moon", "Syndic of Tithes", "Legion Lieutenant", "Blood Artist", "Cruel Celebrant",
      "Vampire Nighthawk", "Sanctum Seeker", "Champion of Dusk", "Captivating Vampire", "Sorin's Thirst", "Tendrils of Corruption", "Doom Blade",
      "Journey to Nowhere", "Go for the Throat", "Mortify", "Zealous Persecution", "Corrupt", "Vindicate", "Sanguine Bond",
    ],
  },
  // the firemind: every card drawn is a spark
  niv_mizzet: {
    signature: [["Opt", 2], ["Electrolyze", 2], ["Improbable Alliance", 2], ["The Locust God", 1], ["Niv-Mizzet, the Firemind", 1]],
    lands: [["Volcanic Island", 2]],
    pack: [
      "Merfolk Looter", "Looter il-Kor", "Cloudkin Seer", "Mulldrifter", "Sea Gate Oracle", "Prodigal Sorcerer", "Prodigal Pyromancer",
      "Goblin Electromancer", "Kiln Fiend", "Nivix Cyclops", "Wee Dragonauts", "Fathom Seer", "Crackling Drake", "Enigma Drake",
      "Stormchaser Mage", "Young Pyromancer", "Gelectrode", "Faerie Vandal", "Murmuring Mystic", "Jhessian Thief", "Niblis of Frost",
      "Chasm Skulker", "Jori En, Ruin Diver", "Ledger Shredder", "Lightning Bolt", "Burst Lightning", "Searing Spear", "Preordain", "Ponder",
      "Think Twice", "Compulsive Research", "Electrolyze", "Izzet Charm", "Prophetic Bolt",
    ],
  },
  // the cycle: fill the graveyard, then call it back
  meren: {
    signature: [["Satyr Wayfinder", 2], ["Sakura-Tribe Elder", 2], ["Gravedigger", 2], ["Eternal Witness", 1], ["Meren of Clan Nel Toth", 1]],
    lands: [["Bayou", 2]],
    pack: [
      "Strangleroot Geist", "Sakura-Tribe Elder", "Gravedigger", "Phyrexian Rager", "Chittering Rats", "Tragic Slip", "Wood Elves",
      "Disfigure", "Ambush Viper", "Young Wolf", "Golgari Rotwurm", "Gurmag Angler", "Deadbridge Shaman", "Penumbra Spider",
      "Boneyard Wurm", "Golgari Findbroker", "Korozda Guildmage", "Nekrataal", "Shriekmaw", "Ravenous Chupacabra", "Fleshbag Marauder", "Acidic Slime",
      "Skullwinder", "Reassembling Skeleton", "Lotleth Troll", "Deathrite Shaman", "Den Protector", "Doom Blade", "Animate Dead", "Obstinate Baloth",
      "Dread Return", "Zombify", "Putrefy", "Victimize",
    ],
  },
  // the forge: small fighters, great weapons
  nahiri: {
    signature: [["Kor Duelist", 2], ["Bonesplitter", 2], ["Lightning Helix", 2], ["Stoneforge Mystic", 1], ["Loxodon Warhammer", 1]],
    lands: [["Plateau", 2]],
    pack: [
      "Kor Outfitter", "Kor Skyfisher", "Squadron Hawk", "Attended Knight", "Fencing Ace", "Adorned Pouncer", "Flametongue Kavu",
      "Sunspear Shikari", "Serra Angel", "Porcelain Legionnaire", "Knight of Meadowgrain", "Skyknight Legionnaire", "Leonin Skyhunter", "Kor Duelist",
      "Razor Hippogriff", "Sunhome Guildmage", "Boros Swiftblade", "Kor Blademaster", "Stone Haven Outfitter", "Puresteel Paladin",
      "Armament Master", "Leonin Shikari", "Bonesplitter", "Vulshok Morningstar", "Sylvok Lifestaff", "Skyhunter Skirmisher", "Swords to Plowshares",
      "Fireshrieker", "Sunforger", "Mortarpod", "Journey to Nowhere", "Lightning Strike", "Lightning Helix", "Boros Charm",
    ],
  },
  // evolution: counters on everything, and every arrival makes the rest grow
  zegana: {
    signature: [["Experiment One", 2], ["Cloudfin Raptor", 2], ["Renegade Krasis", 1], ["Bred for the Hunt", 1], ["Master Biomancer", 1], ["Prime Speaker Zegana", 1]],
    lands: [["Tropical Island", 2]],
    pack: [
      "Experiment One", "Cloudfin Raptor", "Shambleshark", "Crocanura", "Adaptive Snapjaw", "Battering Krasis", "Garruk's Companion",
      "Strangleroot Geist", "Leatherback Baloth", "Centaur Courser", "Coiling Oracle", "Kujar Seedsculptor", "Man-o'-War", "Llanowar Elves",
      "Elusive Krasis", "Simic Fluxmage", "Obstinate Baloth", "Plaxcaster Frogling", "Zameck Guildmage", "Fathom Mage", "Renegade Krasis",
      "Gyre Sage", "Cytoplast Root-Kin", "Growth Spiral", "Mana Leak", "Into the Roil", "Rancor", "Prey Upon", "Rapid Hybridization",
      "Bred for the Hunt", "Simic Charm", "Nature's Way", "Kalonian Tusker",
    ],
  },
};
