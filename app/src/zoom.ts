// The large picture of the card under the mouse, everywhere outside a duel: packs, card rewards, the shop, the signature
// cards and the deck screen (user, 2026-12-30). Option "Card zoom": on hover, or only while Ctrl is held.
// It never catches the mouse, so buttons and cards under it still work. In a duel, main.ts's preview does this.
import { imageByName } from "./cardimg.ts";
import { cardInfo, isBasic, powerOf, RARITY_NAMES } from "./cards.ts";
import { esc, manaHtml } from "./deckbuilder.ts";

export type ZoomMode = "auto" | "ctrl";
export const zoomMode = (): ZoomMode => (localStorage.getItem("rw.zoom") === "ctrl" ? "ctrl" : "auto");
export function setZoomMode(m: ZoomMode) { localStorage.setItem("rw.zoom", m); update(); }

const CARDS = "#runscreen .rw-face[data-name], #select .sig-card[data-name], #deckscreen [data-name]";
/** A short wait before the first picture, so that crossing the screen doesn't flash cards. */
const WAIT_MS = 120, WIDEST = 480, GAP = 16, EDGE = 10, CAPTION = 34;

const box = document.createElement("div");
box.className = "cardzoom";
box.hidden = true;
let over: HTMLElement | null = null, ctrl = false, timer: number | undefined;

function hide() { clearTimeout(timer); timer = undefined; box.hidden = true; }

function update() {
  if (over && !over.isConnected) over = null;
  if (!over || document.body.dataset.screen === "duel" || (zoomMode() === "ctrl" && !ctrl)) return hide();
  if (!box.hidden || zoomMode() === "ctrl") return show();
  timer ??= window.setTimeout(() => { timer = undefined; if (over?.isConnected) show(); }, WAIT_MS);
}

function show() {
  const name = over!.dataset.name!, c = cardInfo(name), faces = c?.back ? 2 : 1;
  const at = over!.getBoundingClientRect();
  const fits = Math.min(WIDEST, (innerHeight - 2 * EDGE - CAPTION) * (488 / 680), (innerWidth - 2 * EDGE - (faces - 1) * 8) / faces);
  const all = fits * faces + (faces - 1) * 8, tall = fits * (680 / 488) + CAPTION;
  // beside the card, on its outer side if there's room there: that hides fewer of its neighbours
  const left = at.left - GAP - EDGE >= all, right = innerWidth - at.right - GAP - EDGE >= all, outerLeft = at.left + at.width / 2 < innerWidth / 2;
  const toLeft = left && (outerLeft || !right) || (!left && !right && at.left > innerWidth - at.right);
  const x = toLeft ? at.left - GAP - all : at.right + GAP, y = at.top + at.height / 2 - tall / 2;
  const face = (nm: string, cost = "", type = "", text = "", pt = "") => {
    const url = imageByName(nm);
    return `<div class="cz-face">${url ? `<img src="${esc(url)}" alt="${esc(nm)}">` : `<div class="cz-text"><b>${esc(nm)}</b> ${manaHtml(cost)}<br><small>${esc(type)}</small><p>${manaHtml(text)}</p>${esc(pt)}</div>`}</div>`;
  };
  const html = `<div class="cz-faces">${face(name, c?.cost, c?.type, c?.text)}${c?.back ? face(c.back, "", c.backType, c.backText, c.backPT ?? "") : ""}</div><div class="cz-cap">${esc([name + (c?.back ? ` ⟲ ${c.back}` : ""), RARITY_NAMES[c?.rarity ?? ""], c?.set, isBasic(name) ? "" : `strength ${powerOf(name)}/10`].filter(Boolean).join(" · "))}</div>`;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  box.style.setProperty("--w", `${Math.floor(fits)}px`);
  box.style.left = `${Math.max(EDGE, Math.min(x, innerWidth - all - EDGE))}px`;
  box.style.top = `${Math.max(EDGE, Math.min(y, innerHeight - tall - EDGE))}px`;
  box.hidden = false;
}

export function startZoom() {
  document.body.append(box);
  document.addEventListener("mousemove", (e) => {
    ctrl = e.ctrlKey;
    const el = (e.target as HTMLElement).closest?.<HTMLElement>(CARDS) ?? null;
    if (el !== over) { over = el; clearTimeout(timer); timer = undefined; }
    update();
  }, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Control" && !ctrl) { ctrl = true; update(); } });
  document.addEventListener("keyup", (e) => { if (e.key === "Control") { ctrl = false; update(); } });
  // a click can redraw the screen under the mouse; the next movement shows the picture again
  document.addEventListener("click", () => setTimeout(() => { if (!over?.isConnected) { over = null; hide(); } }), true);
  document.addEventListener("scroll", () => { over = null; hide(); }, { capture: true, passive: true });
  addEventListener("blur", () => { ctrl = false; over = null; hide(); });
  document.documentElement.addEventListener("mouseleave", () => { over = null; hide(); });
}
