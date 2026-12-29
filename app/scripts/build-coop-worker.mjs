// Makes public/engine/worker.js, the worker of our own engine build (engine/patch.mjs): the package's worker, except that
// each seat of a table says whether a person or the AI plays it and which team it's on, and teams can share one life total.
// Run after updating @manabrew/forge-wasm: node scripts/build-coop-worker.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(app, "node_modules/@manabrew/forge-wasm/forge-engine.worker.js"), "utf8").replace(/\r\n/g, "\n");
const at = src.indexOf("async function startMultiplayerGame");
if (at < 0) throw new Error("the package's worker changed");
let tail = src.slice(at);
const put = (from, to) => { if (tail.split(from).length !== 2) throw new Error("the package's worker changed: " + from); tail = tail.replace(from, () => to); };
put("      ai: false,", "      ai: !!(args.seats && args.seats[index] && args.seats[index].ai),\n      team: args.seats ? args.seats[index].team : null,");
put("    players: decks.map(", "    sharedTeamLife: !!args.sharedTeamLife,\n    players: decks.map(");
fs.mkdirSync(path.join(app, "public/engine"), { recursive: true });
fs.writeFileSync(path.join(app, "public/engine/worker.js"), "// Made by scripts/build-coop-worker.mjs from @manabrew/forge-wasm (AGPL-3.0-or-later): don't edit.\n" + src.slice(0, at) + tail);
console.log("public/engine/worker.js written");
