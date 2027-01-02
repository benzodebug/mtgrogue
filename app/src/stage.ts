// The stage every screen but the duel plays on: a picture that fills the window, drifting with the mouse, with dust and
// embers in the air (Arena in atmosphere.ts). Screens come and go in front of it; the picture crossfades. Decoration only.
import { Arena } from "./atmosphere.ts";
import { motion } from "./motion.ts";

const el = document.querySelector<HTMLElement>("#stage")!, layers = [...el.querySelectorAll<HTMLElement>(".st-art")], curtain = document.querySelector<HTMLElement>("#curtain")!;
let shown = "", top = 0;
new Arena(el, () => document.body.dataset.screen !== "duel" && motion() === "full");

/** How much of the picture shows through: the title lets it shine, a scene with text and cards on it is darker. */
export type Mood = "title" | "hero" | "scene" | "dark";
export function setStage(url: string | null, mood: Mood) {
  document.body.dataset.mood = mood;
  if (!url || url === shown) return;
  shown = url;
  const img = new Image();
  img.onload = () => {
    if (shown !== url) return; // another one was asked for meanwhile
    layers[top].classList.remove("on");
    top = 1 - top;
    layers[top].style.backgroundImage = `url("${url}")`;
    layers[top].classList.add("on");
  };
  img.onerror = () => { if (shown === url) shown = ""; };
  img.src = url;
}

/** A new screen comes out of the dark. The screen itself has already changed: nothing waits for this. */
export function cut() {
  if (motion() === "off") return;
  curtain.animate([{ opacity: 1 }, { opacity: 0 }], { duration: motion() === "full" ? 480 : 160, easing: "ease-out" });
}
