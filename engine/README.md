# The rules engine

Roguewalker plays on [Forge](https://github.com/Card-Forge/forge), compiled to WebAssembly by
[Manabrew](https://github.com/witchesofthehill/manabrew) (`@manabrew/forge-wasm` 0.2.0, commit `fdfd147e`).

For playing with a friend we need two things that build doesn't have: teams, and one life total per team.
`patch.mjs` holds all our changes to the engine's source. `.github/workflows/engine.yml` checks out Manabrew at that
commit, applies the patch and builds the engine. Together they are the source of the engine files we ship, under the
same licences as the originals (AGPL-3.0-or-later; Forge GPL-3.0).
