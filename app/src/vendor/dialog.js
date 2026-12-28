// Copied from Babam/mtg-site/shared/dialog.js on 2026-12-27 (the user's own MTG Workshop site). Keep changes small and noted.
// The site's own pop-ups, in the middle of the screen, instead of the browser's confirm /
// alert / prompt. Loaded by shared/nav.js (every page), so pages use window.siteDialog:
//   await siteDialog.confirm(message, { title, ok, cancel, danger })  -> true | false
//   await siteDialog.alert(message, { title, ok })                    -> (closed)
//   await siteDialog.prompt(message, defaultValue, { title, ok })     -> text | null (cancelled)
// Enter confirms, Esc or a click outside cancels. Pop-ups wait their turn if several are asked
// at once. A confirm whose message talks about deleting, discarding or undoing something gets a
// red button (or pass danger: true / false).

const STYLE = `
  :host { all: initial; }
  .scrim {
    position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; padding: 16px;
    background: rgba(0, 0, 0, .55); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
    font: 14px/1.5 Inter, system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
    animation: fade .15s ease-out;
  }
  .box {
    --bg: #161b26; --fg: #e9e6df; --muted: #9aa3b2; --line: rgba(255, 255, 255, .16); --field: rgba(0, 0, 0, .3); --btn: rgba(255, 255, 255, .07);
    width: min(440px, 100%); max-height: calc(100vh - 32px); overflow: auto; padding: 20px 22px 18px; border-radius: 16px;
    background: var(--bg); color: var(--fg); border: 1px solid var(--line); box-shadow: 0 24px 70px rgba(0, 0, 0, .6);
    animation: pop .18s cubic-bezier(.2, .8, .2, 1.2);
  }
  .box.light { --bg: #ffffff; --fg: #1b1f2a; --muted: #5b6577; --line: rgba(0, 0, 0, .18); --field: #f3f4f7; --btn: rgba(0, 0, 0, .05); }
  h3 { margin: 0 0 8px; font: 700 16px/1.3 Cinzel, Georgia, serif; letter-spacing: .02em; }
  p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  input {
    box-sizing: border-box; width: 100%; margin-top: 12px; padding: 9px 12px; border-radius: 9px; font: inherit; color: inherit;
    background: var(--field); border: 1px solid var(--line); outline: none;
  }
  input:focus { border-color: var(--accent, #e8b649); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #e8b649) 22%, transparent); }
  .acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
  button {
    font: inherit; font-weight: 600; padding: 8px 18px; border-radius: 9px; cursor: pointer; color: inherit;
    background: var(--btn); border: 1px solid var(--line);
  }
  button:hover { border-color: var(--accent, #e8b649); }
  button.ok { background: var(--accent, #e8b649); color: var(--on-accent, #14100a); border-color: transparent; }
  button.ok:hover { filter: brightness(1.08); }
  button.ok.danger { background: #dc2626; color: #fff; }
  button:focus-visible { outline: 2px solid var(--accent, #e8b649); outline-offset: 2px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes pop { from { opacity: 0; transform: translateY(8px) scale(.97); } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
`;

const DANGER = /delete|discard|can'?t be undone|abandon|remove|forget|throw away|lose them|take .* off the site|clear/i;
const queue = [];
let busy = false;

function ask(kind, message, opts) {
  return new Promise(resolve => { queue.push({ kind, message: String(message ?? ""), opts, resolve }); next(); });
}

function next() {
  if (busy || !queue.length) return;
  busy = true;
  const { kind, message, opts, resolve } = queue.shift();
  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "open" });
  const light = document.documentElement.dataset.mode === "light";
  const danger = kind === "confirm" && (opts.danger ?? DANGER.test(message));
  const input = kind === "prompt" ? Object.assign(document.createElement("input"), { type: "text", value: opts.value ?? "", spellcheck: false, autocomplete: "off" }) : null;
  const ok = Object.assign(document.createElement("button"), { type: "button", className: "ok" + (danger ? " danger" : ""), textContent: opts.ok || "OK" });
  const cancel = kind === "alert" ? null : Object.assign(document.createElement("button"), { type: "button", textContent: opts.cancel || "Cancel" });
  const box = Object.assign(document.createElement("div"), { className: "box" + (light ? " light" : "") });
  box.setAttribute("role", kind === "alert" ? "alertdialog" : "dialog");
  box.setAttribute("aria-modal", "true");
  if (opts.title) box.append(Object.assign(document.createElement("h3"), { textContent: opts.title }));
  box.append(Object.assign(document.createElement("p"), { textContent: message }));
  if (input) box.append(input);
  const acts = Object.assign(document.createElement("div"), { className: "acts" });
  acts.append(...[cancel, ok].filter(Boolean));
  box.append(acts);
  const scrim = Object.assign(document.createElement("div"), { className: "scrim" });
  scrim.append(box);
  shadow.append(Object.assign(document.createElement("style"), { textContent: STYLE }), scrim);

  const before = document.activeElement;
  const done = value => {
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", quiet, true);
    host.remove();
    busy = false;
    try { before?.focus?.(); } catch {}
    resolve(value);
    next();
  };
  const yes = () => done(kind === "confirm" ? true : kind === "prompt" ? input.value : undefined);
  const no = () => done(kind === "confirm" ? false : kind === "prompt" ? null : undefined);
  const onKey = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); no(); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (shadow.activeElement === cancel) no(); else yes(); }
    else if (e.key === "Tab") {   // keep the focus inside the pop-up
      const items = [input, cancel, ok].filter(Boolean), i = items.indexOf(shadow.activeElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
    } else e.stopPropagation();   // typing here must not trigger the page's shortcuts (the text still goes in)
  };
  const quiet = e => e.stopPropagation();
  ok.addEventListener("click", yes);
  cancel?.addEventListener("click", no);
  scrim.addEventListener("pointerdown", e => { if (e.target === scrim) no(); });
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", quiet, true);
  document.body.append(host);
  (input || ok).focus();
  input?.select();
}

export const siteDialog = {
  confirm: (message, opts = {}) => ask("confirm", message, opts),
  alert: (message, opts = {}) => ask("alert", message, opts),
  prompt: (message, value = "", opts = {}) => ask("prompt", message, { ...opts, value })
};
window.siteDialog = siteDialog;
