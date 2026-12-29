// Our changes to the Forge rules engine (AGPL/GPL), applied to a checkout of witchesofthehill/manabrew:
// - a player in the start request may carry "team": players with the same number are allies;
// - "sharedTeamLife": true gives each team one life total, and teammates lose together (as in Two-Headed Giant).
// Games that use neither play exactly as before.
// Run: node engine/patch.mjs <manabrew checkout>
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Which checkout?");
function patch(file, ...edits) {
  const f = path.join(root, file);
  let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of edits) {
    if (s.split(from).length !== 2) throw new Error(`${file}: expected exactly once: ${from.slice(0, 80)}`);
    s = s.replace(from, () => to);
  }
  fs.writeFileSync(f, s);
  console.log("patched", file);
}
const game = "forge/forge-game/src/main/java/forge/game/", host = "forge-harness/src/main/java/forge/harness/host/";

patch(game + "GameRules.java",
  ["    private boolean manaBurn;\n", "    private boolean manaBurn;\n    private boolean sharedTeamLife;\n"],
  ["    public boolean hasManaBurn() {", `    /** Teammates have one life total and lose together. */
    public boolean isSharedTeamLife() {
        return sharedTeamLife;
    }
    public void setSharedTeamLife(final boolean shared) {
        this.sharedTeamLife = shared;
    }

    public boolean hasManaBurn() {`]);

patch(game + "player/Player.java",
  ["    public final int getStartingLife() {", `    /** After this player's life changed: teammates who share it have the same total. */
    private void shareLifeWithTeam() {
        if (!game.getRules().isSharedTeamLife()) {
            return;
        }
        for (final Player mate : getTeamMates(false)) {
            mate.life = life;
            mate.view.updateLife(mate);
        }
    }

    public final int getStartingLife() {`],
  ["        life += lifeGain;\n        view.updateLife(this);\n", "        life += lifeGain;\n        view.updateLife(this);\n        shareLifeWithTeam();\n"],
  ["        life -= toLose;\n        view.updateLife(this);\n", "        life -= toLose;\n        view.updateLife(this);\n        shareLifeWithTeam();\n"]);

patch(game + "GameAction.java",
  ["        if (losers != null) {\n            for (Player p : losers) {\n                game.onPlayerLost(p);", `        if (reason == null && losers != null && game.getRules().isSharedTeamLife()) {
            for (Player p : Lists.newArrayList(losers)) {
                for (Player mate : p.getTeamMates(false)) {
                    if (!losers.contains(mate) && mate.loseConditionMet(GameLossReason.LifeReachedZero, null)) {
                        losers.add(mate);
                    }
                }
            }
        }

        if (losers != null) {
            for (Player p : losers) {
                game.onPlayerLost(p);`]);

patch(host + "ManaBrewEngineAdapter.java",
  ["        rules.setSimTimeout(120);\n", "        rules.setSimTimeout(120);\n        rules.setSharedTeamLife(request.isSharedTeamLife());\n"],
  ["            registeredPlayers.add(registeredPlayer);\n", "            if (playerConfig.getTeam() >= 0) {\n                registeredPlayer.setTeamNumber(playerConfig.getTeam());\n            }\n            registeredPlayers.add(registeredPlayer);\n"],
  ["            players.add(new PlayerConfig(name, deck, commanderNames, ai));\n", `            PlayerConfig config = new PlayerConfig(name, deck, commanderNames, ai);
            if (playerObject.has("team") && !playerObject.get("team").isJsonNull()) {
                config.team = playerObject.get("team").getAsInt();
            }
            players.add(config);
`],
  ["        return new StartGameRequest(gameId, variant, startingLife, seed, players);\n", `        StartGameRequest request = new StartGameRequest(gameId, variant, startingLife, seed, players);
        request.sharedTeamLife = root.has("sharedTeamLife") && root.get("sharedTeamLife").getAsBoolean();
        return request;
`],
  ["        private final List<PlayerConfig> players;\n", "        private final List<PlayerConfig> players;\n        private boolean sharedTeamLife;\n"],
  ["        public String getGameId() {", "        public boolean isSharedTeamLife() {\n            return sharedTeamLife;\n        }\n\n        public String getGameId() {"],
  ["        private final boolean ai;\n", "        private final boolean ai;\n        private int team = -1;\n"],
  ["        public boolean isAi() {", "        public int getTeam() {\n            return team;\n        }\n\n        public boolean isAi() {"]);

patch(host + "InteractiveSnapshotExtractor.java",
  ['        out.put("life", player.getLife());\n', '        out.put("life", player.getLife());\n        out.put("teamNumber", player.getTeam());\n']);
