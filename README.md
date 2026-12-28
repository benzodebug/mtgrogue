# Roguewalker

A free, fan-made roguelike that plays real Magic: The Gathering duels in your browser.

**Play it: https://benzodebug.github.io/mtgrogue/**

Pick one of five planeswalkers, open your starting packs, build a deck and cross the multiverse. Two planes are open so
far: Innistrad and Zendikar. Each has its own enemies, events, shop, relics and boss.

- Best in a current desktop Chrome, Edge or Firefox.
- The first visit downloads the rules engine, which takes a while on a slow connection.
- Your run is saved in your browser, on your computer only.

## Run it on your own computer

You need [Node.js](https://nodejs.org) 24 or newer. On Windows, double-click `Roguewalker.bat`. Anywhere else:

```
cd app
npm install
npm run build
node launcher/serve.mjs
```

More for developers is in [app/README.md](app/README.md).

## Credits and licence

- Rules engine: [Forge](https://github.com/Card-Forge/forge), as WebAssembly through
  [`@manabrew/forge-wasm`](https://www.npmjs.com/package/@manabrew/forge-wasm).
- Card data and pictures: [Scryfall](https://scryfall.com).
- Sounds: CC0 recordings, listed in [sound-src/SOURCES.md](sound-src/SOURCES.md).
- The code is licensed under [AGPL-3.0-or-later](LICENSE). That covers the code only, not Magic's cards, names or art.

Roguewalker is an unofficial fan project. Not approved/endorsed by Wizards. Portions of the materials used are property
of Wizards of the Coast. ©Wizards of the Coast LLC.
