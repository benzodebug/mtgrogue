// The page's entry. Forge needs a cross-origin isolated page. The launcher and the dev server send the headers for that;
// on a plain web host the service worker (public/sw.js) adds them, and takes effect after one reload.
const TRIES = "rw.isolateTries";

async function isolate() {
  const tries = Number(sessionStorage.getItem(TRIES) ?? 0);
  if (!("serviceWorker" in navigator)) throw new Error("This browser can't run the rules engine here (no service workers: a private window?).");
  if (tries >= 3) throw new Error("The rules engine couldn't be set up in this browser. Try a current Chrome, Edge or Firefox, not in a private window.");
  sessionStorage.setItem(TRIES, String(tries + 1));
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  await navigator.serviceWorker.ready;
  location.reload();
}

if (window.crossOriginIsolated) {
  sessionStorage.removeItem(TRIES);
  void import("./main.ts");
} else {
  isolate().catch((e: Error) => {
    sessionStorage.removeItem(TRIES);
    const box = document.createElement("p");
    box.className = "boot-error";
    box.textContent = e.message;
    document.querySelector("#select")!.replaceChildren(box);
  });
}
