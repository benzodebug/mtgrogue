// The playtest buttons ("Win duel", "Heal to full"), for testing while the game is in development. An option turns them
// on or off; until it's touched they're on when the game runs on this computer and off for visitors of the website.
const KEY = "rw.playtest";
const local = () => typeof location !== "undefined" && ["localhost", "127.0.0.1"].includes(location.hostname);
let on = typeof localStorage === "undefined" ? false : localStorage.getItem(KEY) ? localStorage.getItem(KEY) === "1" : local();
apply();

export const playtest = () => on;
export function setPlaytest(v: boolean) { on = v; localStorage.setItem(KEY, v ? "1" : "0"); apply(); }
function apply() { if (typeof document !== "undefined") document.documentElement.dataset.playtest = on ? "on" : "off"; }
