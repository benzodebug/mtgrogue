# The rules engine

Roguewalker plays on [Forge](https://github.com/Card-Forge/forge), compiled to WebAssembly by
[Manabrew](https://github.com/witchesofthehill/manabrew) (`@manabrew/forge-wasm` 0.2.0, commit `fdfd147e`).

For playing with a friend we need real Two-Headed Giant (rules 805 and 810), which that build doesn't have: teams with one
life total, one turn, one combat and shared priority. In a game with `sharedTeamLife` both people of a team are asked at once:
the prompt `teamAction` holds both prompts (`team`), the answer says who acts (`teamPlayer`).
`patch.mjs` holds all our changes to the engine's source. `.github/workflows/engine.yml` checks out Manabrew at that
commit, applies the patch and builds the engine. Together they are the source of the engine files we ship, under the
same licences as the originals (AGPL-3.0-or-later; Forge GPL-3.0).

The built files are in `app/public/engine`; `worker.js` there is made from the package's worker by
`app/scripts/build-coop-worker.mjs`. Only duels with a friend use them, everything else plays on the package's own build.
