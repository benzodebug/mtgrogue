// The interface's icons and fonts, fetched once and kept in the project: node scripts/fetch-ui.mjs
//   icons: game-icons.net (CC BY 3.0, credited in the game's Credits), written as paths into src/data/icons.json
//   fonts: Google Fonts (SIL Open Font License), Latin subset, into public/fonts
import { mkdir, writeFile } from "node:fs/promises";

const ICONS = {
  fight: "crossed-swords", elite: "horned-skull", boss: "crowned-skull", rest: "campfire", train: "anvil", shop: "shop", treasure: "open-treasure-chest",
  mystery: "uncertainty", event: "scroll-unfurled", heart: "hearts", gold: "two-coins", deck: "card-pick", map: "treasure-map", gear: "cog", lock: "padlock",
  sound: "sound-on", mute: "sound-off", roads: "crossroad", next: "portal", laurel: "laurel-crown", check: "check-mark", remove: "scissors", sell: "scales",
  book: "spell-book", daily: "sun", level: "mountain-climbing", friend: "barbute", back: "return-arrow", reroll: "rolling-dices", bossReward: "crown", bag: "knapsack", potion: "health-potion", flag: "flying-flag",
};
const FONTS = "https://fonts.googleapis.com/css2?family=Almendra:wght@400;700&family=Grenze+Gotisch:wght@400..800&family=Alegreya:ital,wght@1,400..700&family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,400&display=swap";
const head = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36" };
const get = async (url) => { const r = await fetch(url, { headers: head }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };

// all icons in one request
const icons = {}, set = await (await get(`https://api.iconify.design/game-icons.json?icons=${[...new Set(Object.values(ICONS))].join(",")}`)).json();
for (const [key, name] of Object.entries(ICONS)) {
  const body = set.icons[name]?.body ?? "", paths = [...body.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  if ((set.width ?? 512) !== 512 || !paths.length) throw new Error(`unexpected icon: ${name}`);
  icons[key] = paths.join(" ");
}
await writeFile("src/data/icons.json", JSON.stringify(icons, null, 1) + "\n");

await mkdir("public/fonts", { recursive: true });
const css = await (await get(FONTS)).text(), out = [];
for (const [, block] of css.matchAll(/\/\* latin \*\/\s*@font-face \{([^}]*)\}/g)) {
  const of = (k) => block.match(new RegExp(`${k}:\\s*([^;]+);`))[1].trim(), family = of("font-family").replace(/'/g, ""), url = block.match(/url\(([^)]+)\)/)[1];
  const file = `${family}-${of("font-weight").replace(/ /g, "_")}${of("font-style") === "italic" ? "i" : ""}.woff2`.toLowerCase().replace(/ /g, "-");
  await writeFile(`public/fonts/${file}`, Buffer.from(await (await get(url)).arrayBuffer()));
  // letters from Almendra, figures from Grenze Gotisch: Almendra's 1 looks like a capital i
  const as = family === "Alegreya Sans" ? 'font-family: "Alegreya Sans"; size-adjust: 109%;' : family === "Almendra" ? 'font-family: "Rogue"; size-adjust: 104%;' : family === "Grenze Gotisch" ? 'font-family: "Rogue"; unicode-range: U+30-39, U+2B, U+2D, U+2F, U+D7;' : `font-family: "${family}";`;
  for (const weight of family === "Grenze Gotisch" ? ["400", "700"] : [of("font-weight")]) out.push(`@font-face { ${as} font-style: ${of("font-style")}; font-weight: ${weight}; font-display: block; src: url("/fonts/${file}") format("woff2"); }`);
}
await writeFile("src/fonts.css", `/* written by scripts/fetch-ui.mjs; all under the SIL Open Font License */\n${out.join("\n")}\n`);
console.log(`${Object.keys(icons).length} icons, ${out.length} fonts`);
