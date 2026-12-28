// Stands in for the launcher (launcher/serve.mjs) on a plain web host such as GitHub Pages, which can't send headers of
// our choice: 1) every response of the game gets the headers that make the page cross-origin isolated (Forge needs
// SharedArrayBuffer); 2) <base>/scryimg/... is fetched from Scryfall's image host. src/boot.ts registers it, and only
// where the host doesn't isolate the page itself.
const SCOPE = new URL(self.registration.scope).pathname;
const ISOLATION = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp", "Cross-Origin-Resource-Policy": "same-origin" };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const isolated = (res) => {
  if (!res.status || res.type === "opaqueredirect") return res; // redirects and errors go through as they are
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(ISOLATION)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (req.cache === "only-if-cached" && req.mode !== "same-origin") return;
  const path = url.pathname.slice(SCOPE.length);
  e.respondWith(path.startsWith("scryimg/")
    ? fetch("https://cards.scryfall.io/" + path.slice(8) + url.search, { mode: "cors", credentials: "omit" }).then(isolated)
    : fetch(req).then(isolated));
});
