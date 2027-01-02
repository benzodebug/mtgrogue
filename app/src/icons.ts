// The interface's icons: game-icons.net (CC BY 3.0, credited in the game's Credits), fetched by scripts/fetch-ui.mjs.
import PATHS from "./data/icons.json";

export type Icon = keyof typeof PATHS;
/** An icon in the colour of the text around it. */
export const icon = (name: Icon, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 512 512" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
