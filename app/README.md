# Roguewalker: the app

The rules engine is
[`@manabrew/forge-wasm`](https://www.npmjs.com/package/@manabrew/forge-wasm), Forge compiled to WebAssembly, and it runs
in a Web Worker in the browser.

## Run it

The easy way: double-click **`mtg-rogue\Roguewalker.bat`**.
- On first use it installs the packages, and it rebuilds the game whenever a source file changed.
- It then serves `dist/` through `launcher/serve.mjs` and opens http://localhost:8140 in your browser.
- Keep its window open while you play; closing the window quits the game.

For development:

```
npm install
npm run dev        # http://localhost:8130
```

How to play:
- Cards you can play glow green. Click one to play it.
- Space passes priority. "To my turn" passes until your next turn, but stops if the AI casts something.
- "Smart stops" passes for you when you have nothing to do.
- Hover over a card to see it large, along with its rules text.

## Scripts

| Script | What it does |
|---|---|
| `npm run check` | Type-checks everything. |
| `npm run build` | Type-checks, then makes a production build in `dist/`. |
| `npm run test:engine` | Node: a scripted bot plays Forge's AI until someone wins. |
| `npm run test:browser` | Opens headless Chrome and plays a whole duel by clicking the real UI. It also starts a new duel afterwards. Screenshots go to `test/out/`. |

## Notes

- The page must be cross-origin isolated (COOP/COEP headers) because Forge needs `SharedArrayBuffer`. The
  launcher and the dev server send them. On a plain web host (GitHub Pages) the service worker `public/sw.js` adds them,
  registered by `src/boot.ts`. `test/pages-check.mjs` tests that, locally or on the live site.
- Card images come from Scryfall through a same-origin `scryimg/` path (proxy or service worker), because COEP blocks cross-origin images.
- Licence: AGPL-3.0-or-later, following forge-wasm.
