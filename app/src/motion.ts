// How much the game animates: "full", "reduced" (short fades, no flying cards or screen effects) or "off" (nothing
// moves; the game plays exactly the same). Defaults to "reduced" when the system asks for reduced motion.
// Animations never decide anything: they only show what the engine already did.
export type Motion = "full" | "reduced" | "off";
const KEY = "rw.motion";

function initial(): Motion {
  const v = localStorage.getItem(KEY);
  if (v === "full" || v === "reduced" || v === "off") return v;
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full";
}
let mode: Motion = initial();
apply();

export const motion = () => mode;
export const reducedMotion = () => mode !== "full";
export function setMotion(m: Motion) { mode = m; localStorage.setItem(KEY, m); apply(); }
function apply() { if (typeof document !== "undefined") document.documentElement.dataset.motion = mode; }
