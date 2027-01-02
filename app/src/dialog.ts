// The game's own question window (instead of the browser's), the tooltips, and the arrow keys.

const box = document.querySelector<HTMLElement>("#dialog")!;
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
let answer: ((yes: boolean) => void) | null = null, before: HTMLElement | null = null;

export interface Question { title: string; text: string; yes: string; no?: string; /** Something is lost by it. */ danger?: boolean }
/** Asks; Escape and a click beside the window mean no. */
export function ask(q: Question): Promise<boolean> {
  answer?.(false);
  before = document.activeElement as HTMLElement | null;
  box.innerHTML = `<div class="frame dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlgTitle"><h2 id="dlgTitle">${esc(q.title)}</h2><p>${esc(q.text)}</p>
    <div class="sel-buttons"><button class="btn big" data-answer="no">${esc(q.no ?? "Cancel")}</button><button class="btn big ${q.danger ? "danger" : "primary"}" data-answer="yes">${esc(q.yes)}</button></div></div>`;
  box.hidden = false;
  box.querySelector<HTMLElement>('[data-answer="no"]')!.focus({ focusVisible: false } as FocusOptions);
  return new Promise((done) => {
    answer = (yes) => { answer = null; box.hidden = true; box.innerHTML = ""; before?.isConnected && before.focus({ focusVisible: false } as FocusOptions); done(yes); };
  });
}
export const asking = () => !!answer;
box.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-answer]");
  if (b) answer?.(b.dataset.answer === "yes"); else if (e.target === box) answer?.(false);
});

// ---- tooltips: every title attribute is shown in the game's own style -------------------------------------------
const tip = document.querySelector<HTMLElement>("#tip")!;
let over: HTMLElement | null = null, timer: number | undefined;
function hideTip() { clearTimeout(timer); over = null; tip.hidden = true; }
function showTip() {
  const el = over;
  if (!el?.isConnected) return hideTip();
  const text = el.dataset.tip!, at = text.indexOf(": ");
  // "Name: what it does" gets its name as a heading
  tip.innerHTML = at > 0 && at < 48 && el.matches(".rchip, .relic, .co-relic, .lvl, .spot, .pnode, .run-level") ? `<b>${esc(text.slice(0, at))}</b><p>${esc(text.slice(at + 2))}</p>` : `<p>${esc(text)}</p>`;
  tip.hidden = false;
  const a = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = a.bottom + 10 + h < innerHeight;
  tip.style.left = `${Math.max(8, Math.min(a.left + a.width / 2 - w / 2, innerWidth - w - 8))}px`;
  tip.style.top = `${below ? a.bottom + 10 : Math.max(8, a.top - h - 10)}px`;
}
function point(e: Event) {
  const el = (e.target as HTMLElement).closest?.<HTMLElement>("[title], [data-tip]") ?? null;
  if (el === over) return;
  hideTip();
  if (!el || el.closest("[data-card]")) return; // cards on the table have the large picture
  if (el.hasAttribute("title")) { const t = el.getAttribute("title")!; el.removeAttribute("title"); if (!t) return; el.dataset.tip = t; if (!el.textContent?.trim() && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", t); }
  if (!el.dataset.tip) return;
  over = el;
  timer = window.setTimeout(showTip, 180);
}
document.addEventListener("mouseover", point);
document.addEventListener("focusin", (e) => { if ((e.target as HTMLElement).matches?.(":focus-visible")) point(e); });
document.addEventListener("pointerdown", hideTip, true);
document.addEventListener("scroll", hideTip, { capture: true, passive: true });
document.documentElement.addEventListener("mouseleave", hideTip);

// ---- arrow keys: the next button in that direction ---------------------------------------------------------------
const STOPS = "button:not(:disabled):not([aria-disabled='true']), input, select, a[href]";
/** Moves the focus inside the uppermost open window or screen. Returns false when there is nowhere to go. */
export function moveFocus(key: string, root: HTMLElement): boolean {
  const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[key];
  if (!dir) return false;
  const all = [...root.querySelectorAll<HTMLElement>(STOPS)].filter((e) => e.offsetParent !== null || e.getClientRects().length);
  const now = document.activeElement as HTMLElement | null, mid = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  let to: HTMLElement | undefined;
  if (!now || !root.contains(now) || now === root) to = all.find((e) => e.matches(".primary, .first")) ?? all[0];
  else {
    const [x, y] = mid(now);
    let best = Infinity;
    for (const e of all) {
      if (e === now) continue;
      const [ex, ey] = mid(e), along = (ex - x) * dir[0] + (ey - y) * dir[1], off = Math.abs((ex - x) * dir[1]) + Math.abs((ey - y) * dir[0]);
      if (along < 4) continue;
      const d = along + off * 2.5;
      if (d < best) { best = d; to = e; }
    }
  }
  to?.focus({ focusVisible: true } as FocusOptions);
  to?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return !!to;
}
/** Tab stays inside an open window. */
export function trapTab(e: KeyboardEvent, root: HTMLElement) {
  const all = [...root.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.getClientRects().length), i = all.indexOf(document.activeElement as HTMLElement);
  if (!all.length) return;
  if (i < 0 || (e.shiftKey ? i === 0 : i === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
}
