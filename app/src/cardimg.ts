// Card pictures, shared by every screen. Where they are comes with the game (data/images.json, scripts/fetch-images.mjs).
// Anything not in there is looked up: that goes through vendor/images.js (copied from Babam/mtg-site), which
// batches Scryfall requests and caches the URLs; the pictures themselves come through our same-origin /scryimg proxy
// because the page is cross-origin isolated (see vite.config.ts).
import "./vendor/images.js"; // sets window.CardImages
import KNOWN_IDS from "./data/images.json";
import { frontOf, setOf } from "./cards.ts";
import { RELIC_ART } from "./relicart.ts";

declare global {
  interface Window {
    CardImages: {
      peek(name: string, set?: string, num?: string): string | null | undefined;
      back(name: string, set?: string, num?: string): string | null;
      request(cards: { name: string; set?: string; num?: string }[]): Promise<unknown>;
      onUpdate(cb: (keys: string[]) => void): () => void;
    };
  }
}

/** Our same-origin way to the pictures: the launcher's or dev server's proxy, or the service worker on a web host. */
const IMAGES = `${import.meta.env.BASE_URL}scryimg/`;
/** A picture whose place is known: its URL, or undefined. */
function known(name: string, set?: string | null, num?: string, back = false): string | undefined {
  const id = (KNOWN_IDS as Record<string, string>)[`${name}|${(set ?? "").toUpperCase()}${num ? `|#${num}` : ""}`];
  if (!id || (back && !id.endsWith("+"))) return undefined;
  return `${IMAGES}normal/${back ? "back" : "front"}/${id[0]}/${id[1]}/${id.slice(0, 36)}.jpg`;
}
const requested = new Set<string>();

/** The picture's URL, or null while it is being looked up (onImagesUpdate fires when it arrives). */
export function imageByName(name: string, setCode?: string, num?: string): string | null {
  // a transformed double-faced card: look up its front card and take the back picture
  const front = frontOf(name);
  if (front) {
    const place = known(front.name, front.set, undefined, true);
    if (place) return place;
    if (!imageByName(front.name, front.set)) return null;
    const back = window.CardImages.back(front.name, front.set);
    return back ? back.replace("https://cards.scryfall.io/", IMAGES) : null;
  }
  // without a set, use the printing the game plays (Alpha for old cards, the Innistrad sets for those)
  const set = setCode || setOf(name);
  const place = known(name, set, num);
  if (place) return place;
  const url = window.CardImages.peek(name, set, num);
  if (url === undefined) {
    const key = `${name}|${set ?? ""}|${num ?? ""}`;
    if (!requested.has(key)) {
      requested.add(key);
      window.CardImages.request([{ name, set, num }]);
    }
    return null;
  }
  return url ? url.replace("https://cards.scryfall.io/", IMAGES) : null;
}

export const artCrop = (name: string, set: string) => imageByName(name, set)?.replace("/normal/", "/art_crop/") ?? null;

/** A relic's picture, to be laid over its symbol (which shows until the picture is there). */
export function relicPic(id: string | undefined): string {
  const a = id ? RELIC_ART[id] : undefined, url = a && artCrop(a.name, a.set);
  return url ? `<img src="${url.replace(/"/g, "&quot;")}" alt="" onerror="this.remove()">` : "";
}

export const onImagesUpdate = (cb: () => void) => window.CardImages.onUpdate(cb);

/** Look up many cards in one go and start downloading their pictures. */
export async function preloadCards(cards: { name: string; set?: string; num?: string }[]) {
  const ask = cards.filter((c) => !known(c.name, c.set, c.num));
  for (const c of ask) requested.add(`${c.name}|${c.set ?? ""}|${c.num ?? ""}`);
  if (ask.length) await window.CardImages.request(ask);
  for (const c of cards) { const url = imageByName(c.name, c.set, c.num); if (url) new Image().src = url; }
}
