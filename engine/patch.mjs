// Our changes to the Forge rules engine (AGPL/GPL), applied to a checkout of witchesofthehill/manabrew:
// - a player in the start request may carry "team": players with the same number are allies;
// - "sharedTeamLife": true makes it Two-Headed Giant (rules 805 and 810): one life total per team, teammates win and lose
//   together, a team takes its turn together (one untap, one draw step where both draw, one combat with all their creatures),
//   both may block what attacks either, the team that starts skips its first draw, 15 poison counters lose the game.
//   People on one team are asked at the same time what they want to do: the prompt "teamAction" holds both prompts ("team"),
//   its answer says who acts ("teamPlayer"); a pass is the pass of both.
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
/** Changes a file by a function. */
function rewrite(file, change) {
  const f = path.join(root, file), old = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), s = change(old);
  if (s === old) throw new Error(file + ": nothing changed");
  fs.writeFileSync(f, s);
  console.log("rewrote", file);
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

// ---- Two-Headed Giant: a team's turn ----
const PH = game + "phase/PhaseHandler.java";
patch(PH,
  ["        return player.equals(playerTurn);\n", `        return player != null && (player.equals(playerTurn) || isSharedTurns() && playerTurn != null && player.sameTeam(playerTurn));
`],
  ["    public final Player getPlayerTurn() {", `    /** Two-Headed Giant (CR 805): teams take turns, not players. */
    private boolean isSharedTurns() {
        return game.getRules().isSharedTeamLife();
    }

    /** Everybody whose turn it is; the team's first player leads. */
    public final List<Player> getActiveTeam() {
        final List<Player> team = Lists.newArrayList();
        if (playerTurn == null) {
            return team;
        }
        team.add(playerTurn);
        if (isSharedTurns()) {
            for (final Player p : game.getPlayers()) {
                if (p != playerTurn && p.sameTeam(playerTurn)) {
                    team.add(p);
                }
            }
        }
        return team;
    }

    private Player firstOfTeam(final Player player) {
        if (player != null && isSharedTurns()) {
            for (final Player p : game.getPlayers()) {
                if (p.sameTeam(player)) {
                    return p;
                }
            }
        }
        return player;
    }

    /** The next player in turn order who isn't on the active team. */
    private Player getNextTeamsPlayer() {
        Player next = game.getNextPlayerAfter(playerTurn);
        while (isSharedTurns() && next != null && next != playerTurn && next.sameTeam(playerTurn)) {
            next = game.getNextPlayerAfter(next);
        }
        return firstOfTeam(next);
    }

    public final boolean isNextTurn(final Player player) {
        final Player next = getNextTurn();
        return next != null && player != null && (next.equals(player) || isSharedTurns() && next.sameTeam(player));
    }

    /** People on one team are asked together (CR 805.5): one of them stands for both in the order of priority. */
    private Player askedFor(final Player player) {
        if (player == null || !isSharedTurns() || !player.getController().asksTeamTogether()) {
            return player;
        }
        for (final Player p : game.getPlayers()) {
            if (p.sameTeam(player) && p.getController().asksTeamTogether()) {
                return p;
            }
        }
        return player;
    }

    public final Player getPlayerTurn() {`],
  ["        pFirstPriority = p;\n        pPlayerPriority = p;\n", "        pFirstPriority = askedFor(p);\n        pPlayerPriority = pFirstPriority;\n"],
  // a new turn
  [`                for (final Card c : playerTurn.getCardsIn(ZoneType.Battlefield, false)) {
                    if (playerTurn.getTurn() > 0 || !c.isStartsGameInPlay()) {
                        c.setSickness(false);
                    }
                }
                playerTurn.incrementTurn();

                final int lands = CardLists.count(playerTurn.getLandsInPlay(), CardPredicates.UNTAPPED);
                playerTurn.setNumPowerSurgeLands(lands);
`, `                for (final Player active : getActiveTeam()) {
                    for (final Card c : active.getCardsIn(ZoneType.Battlefield, false)) {
                        if (active.getTurn() > 0 || !c.isStartsGameInPlay()) {
                            c.setSickness(false);
                        }
                    }
                    active.incrementTurn();

                    final int lands = CardLists.count(active.getLandsInPlay(), CardPredicates.UNTAPPED);
                    active.setNumPowerSurgeLands(lands);
                }
`],
  [`            final Map<AbilityKey, Object> repRunParams = AbilityKey.mapFromAffected(playerTurn);
            repRunParams.put(AbilityKey.Phase, phase);
            ReplacementResult repres = game.getReplacementHandler().run(ReplacementType.BeginPhase, repRunParams);
`, `            // CR 805.8: what skips a teammate's step or phase skips the team's
            ReplacementResult repres = ReplacementResult.NotReplaced;
            for (final Player active : getActiveTeam()) {
                final Map<AbilityKey, Object> repRunParams = AbilityKey.mapFromAffected(active);
                repRunParams.put(AbilityKey.Phase, phase);
                repres = game.getReplacementHandler().run(ReplacementType.BeginPhase, repRunParams);
                if (repres != ReplacementResult.NotReplaced) {
                    break;
                }
            }
`],
  ["                return turn == 1 && game.getPlayers().size() == 2;\n", "                return turn == 1 && (game.getPlayers().size() == 2 || isSharedTurns()); // CR 103.8b\n"],
  // steps
  [`                    game.getUntap().executeUntil(playerTurn);
                    game.getUntap().executeAt();`, `                    for (final Player active : getActiveTeam()) {
                        game.getUntap().executeUntil(active);
                    }
                    game.getUntap().executeAt();`],
  [`                    game.getUpkeep().executeUntil(playerTurn);
                    game.getUpkeep().executeAt();`, `                    for (final Player active : getActiveTeam()) {
                        game.getUpkeep().executeUntil(active);
                    }
                    game.getUpkeep().executeAt();`],
  ["                    playerTurn.drawCard();\n", `                    for (final Player active : getActiveTeam()) {
                        active.drawCard();
                    }
`],
  [`                    for (Card c : playerTurn.getCardsIn(ZoneType.Battlefield)) {
                        if (c.isSaga() && c.hasChapter()) {
                            c.addCounter(CounterEnumType.LORE, 1, playerTurn, table);
                        }
                    }
`, `                    for (final Player active : getActiveTeam()) {
                        for (Card c : active.getCardsIn(ZoneType.Battlefield)) {
                            if (c.isSaga() && c.hasChapter()) {
                                c.addCounter(CounterEnumType.LORE, 1, active, table);
                            }
                        }
                    }
`],
  ["                    game.getBeginOfCombat().executeUntil(playerTurn);\n", `                    for (final Player active : getActiveTeam()) {
                        game.getBeginOfCombat().executeUntil(active);
                    }
`],
  ["                        c.onEndOfCombat(playerTurn);\n", `                        for (final Player active : getActiveTeam()) {
                            c.onEndOfCombat(active);
                        }
`],
  [`                    game.getEndOfTurn().executeUntil(playerTurn);
                    playerTurn.getController().resetAtEndOfTurn();
`, `                    for (final Player active : getActiveTeam()) {
                        game.getEndOfTurn().executeUntil(active);
                        active.getController().resetAtEndOfTurn();
                    }
`],
  ["                    // CR 514.1\n", "                    // CR 514.1\n                    for (final Player active : getActiveTeam()) {\n"],
  ["\n                    // CR 514.2\n", "                    }\n\n                    // CR 514.2\n"],
  [`                    game.getEndOfTurn().executeUntilEndOfPhase(playerTurn);
                    game.getEndOfTurn().registerUntilEndCommand(playerTurn);
                    game.getEndOfCombat().registerUntilEndCommand(playerTurn);
`, `                    for (final Player active : getActiveTeam()) {
                        game.getEndOfTurn().executeUntilEndOfPhase(active);
                        game.getEndOfTurn().registerUntilEndCommand(active);
                        game.getEndOfCombat().registerUntilEndCommand(active);
                    }
`],
  [`            final Map<AbilityKey, Object> runParams = AbilityKey.mapFromPlayer(playerTurn);
            //runParams.put(AbilityKey.Phase, phase.nameForScripts);
            game.getTriggerHandler().runTrigger(TriggerType.Phase, runParams, false);
`, `            // CR 805.4d: TriggerPhase sorts out which abilities look at each player of the team
            for (final Player active : getActiveTeam()) {
                final Map<AbilityKey, Object> runParams = AbilityKey.mapFromPlayer(active);
                //runParams.put(AbilityKey.Phase, phase.nameForScripts);
                game.getTriggerHandler().runTrigger(TriggerType.Phase, runParams, false);
            }
`],
  // ends of steps
  [`                    c.getDamageHistory().setNotAttackedSinceLastUpkeepOf(playerTurn);
                    c.getDamageHistory().setNotBlockedSinceLastUpkeepOf(playerTurn);
                    c.getDamageHistory().setNotBeenBlockedSinceLastUpkeepOf(playerTurn);
                    if (playerTurn.equals(c.getController())`, `                    for (final Player active : getActiveTeam()) {
                        c.getDamageHistory().setNotAttackedSinceLastUpkeepOf(active);
                        c.getDamageHistory().setNotBlockedSinceLastUpkeepOf(active);
                        c.getDamageHistory().setNotBeenBlockedSinceLastUpkeepOf(active);
                    }
                    if (isPlayerTurn(c.getController())`],
  [`                game.getUpkeep().executeUntilEndOfPhase(playerTurn);
                game.getUpkeep().registerUntilEndCommand(playerTurn);
`, `                for (final Player active : getActiveTeam()) {
                    game.getUpkeep().executeUntilEndOfPhase(active);
                    game.getUpkeep().registerUntilEndCommand(active);
                }
`],
  ["                game.getUntap().executeUntilEndOfPhase(playerTurn);\n", `                for (final Player active : getActiveTeam()) {
                    game.getUntap().executeUntilEndOfPhase(active);
                }
`],
  ["                    game.getCleanup().executeUntil(playerTurn);\n", `                    for (final Player active : getActiveTeam()) {
                        game.getCleanup().executeUntil(active);
                    }
`],
  [`                    final Map<AbilityKey, Object> runParams = AbilityKey.mapFromPlayer(playerTurn);
                    game.getTriggerHandler().runTrigger(TriggerType.TurnBegin, runParams, false);
`, `                    for (final Player active : getActiveTeam()) {
                        final Map<AbilityKey, Object> runParams = AbilityKey.mapFromPlayer(active);
                        game.getTriggerHandler().runTrigger(TriggerType.TurnBegin, runParams, false);
                    }
`],
  ["        game.getEndOfCombat().executeUntilEndOfPhase(playerTurn);\n        if (inCombat()) {", `        for (final Player active : getActiveTeam()) {
            game.getEndOfCombat().executeUntilEndOfPhase(active);
        }
        if (inCombat()) {`],
  // one combat: each player of the team chooses for their own creatures
  [`        final Player whoDeclares = Objects.requireNonNullElse(playerTurn.getDeclaresAttackers(), playerTurn);

        if (CombatUtil.canAttack(playerTurn)) {`, `        for (final Player attacking : getActiveTeam()) {
            if (isSharedTurns()) {
                combat.setDeclaringPlayer(attacking);
                combat.initConstraints();
            }
            declareAttackersOf(attacking);
            if (game.isGameOver() || combat == null) {
                return;
            }
        }
        if (isSharedTurns()) {
            combat.setDeclaringPlayer(null);
            combat.initConstraints();
        }
        announceAttackers();
    }

    private void declareAttackersOf(final Player attacking) {
        final Player whoDeclares = Objects.requireNonNullElse(attacking.getDeclaresAttackers(), attacking);

        if (CombatUtil.canAttack(attacking)) {`],
  ["                whoDeclares.getController().declareAttackers(playerTurn, combat);\n", "                whoDeclares.getController().declareAttackers(attacking, combat);\n"],
  [`                whoDeclares.getGame().getTriggerHandler().runTrigger(TriggerType.TapAll, runParams, false);
            }
        }

`, `                whoDeclares.getGame().getTriggerHandler().runTrigger(TriggerType.TapAll, runParams, false);
            }
        }
    }

    private void announceAttackers() {
`],
  [`        if (!combat.getAttackers().isEmpty()) {
            List<GameEntity> attackedTarget = new ArrayList<>();
            for (GameEntity ge : combat.getDefenders()) {
                if (!combat.getAttackersOf(ge).isEmpty()) {
                    final Map<AbilityKey, Object> runParams = AbilityKey.newMap();
                    runParams.put(AbilityKey.Attackers, combat.getAttackersOf(ge));
                    runParams.put(AbilityKey.AttackingPlayer, combat.getAttackingPlayer());
`, `        for (final Player attacking : getActiveTeam()) {
            // each attacking player with their own creatures
            final CardCollection attackersNow = isSharedTurns() ? new CardCollection(CardLists.filterControlledBy(combat.getAttackers(), attacking)) : combat.getAttackers();
            if (attackersNow.isEmpty()) {
                continue;
            }
            List<GameEntity> attackedTarget = new ArrayList<>();
            for (GameEntity ge : combat.getDefenders()) {
                final CardCollection attackersOfThis = isSharedTurns() ? new CardCollection(CardLists.filterControlledBy(combat.getAttackersOf(ge), attacking)) : combat.getAttackersOf(ge);
                if (!attackersOfThis.isEmpty()) {
                    final Map<AbilityKey, Object> runParams = AbilityKey.newMap();
                    runParams.put(AbilityKey.Attackers, attackersOfThis);
                    runParams.put(AbilityKey.AttackingPlayer, attacking);
`],
  [`            runParams.put(AbilityKey.Attackers, combat.getAttackers());
            runParams.put(AbilityKey.AttackingPlayer, combat.getAttackingPlayer());
            runParams.put(AbilityKey.AttackedTarget, attackedTarget);`, `            runParams.put(AbilityKey.Attackers, attackersNow);
            runParams.put(AbilityKey.AttackingPlayer, attacking);
            runParams.put(AbilityKey.AttackedTarget, attackedTarget);`],
  ["            if (combat.isPlayerAttacked(p)) {\n", "            if (combat.isTeamAttacked(p)) {\n"],
  // whose turn is next
  ["        game.getTriggerHandler().handlePlayerDefinedDelTriggers(next);\n", `        for (final Player p : game.getPlayers()) {
            if (p == next || isSharedTurns() && p.sameTeam(next)) {
                game.getTriggerHandler().handlePlayerDefinedDelTriggers(p);
            }
        }
`],
  ["        Player nextPlayer = extraTurn != null ? extraTurn.getPlayer() : game.getNextPlayerAfter(playerTurn);\n", "        Player nextPlayer = extraTurn != null ? firstOfTeam(extraTurn.getPlayer()) : getNextTeamsPlayer();\n"],
  ["        return phase == phase0 && playerTurn.equals(player0);\n", "        return phase == phase0 && isPlayerTurn(player0);\n"],
  [`        if (extraTurns.isEmpty()) {
            return game.getNextPlayerAfter(playerTurn);
        }`, `        if (extraTurns.isEmpty()) {
            return getNextTeamsPlayer();
        }`],
  ["            extraTurns.push(new ExtraTurn(game.getNextPlayerAfter(playerTurn)));\n", "            extraTurns.push(new ExtraTurn(getNextTeamsPlayer()));\n"],
  ["        setPlayerTurn(goesFirst);\n", "        setPlayerTurn(firstOfTeam(goesFirst));\n"],
  // priority: people of one team are asked together
  ["                if (DEBUG_PHASES) {\n                    System.out.print(\"... \" + pPlayerPriority + \" plays \" + chosenSa);\n                }\n", `                if (isSharedTurns() && !chosenSa.isEmpty()) {
                    final Player acting = chosenSa.get(0).getActivatingPlayer();
                    if (acting != null && askedFor(acting) == askedFor(pPlayerPriority)) {
                        pPlayerPriority = acting;
                    }
                }
`],
  ["                        pFirstPriority = pPlayerPriority; // all opponents", "                        pFirstPriority = askedFor(pPlayerPriority); // all opponents"],
  ["                loopCount++;\n", "                loopCount++;\n                pPlayerPriority = askedFor(pPlayerPriority);\n"],
  ["        Player nextPlayer = game.getNextPlayerAfter(getPriorityPlayer());\n", `        Player nextPlayer = game.getNextPlayerAfter(getPriorityPlayer());
        while (nextPlayer != null && nextPlayer != getPriorityPlayer() && askedFor(nextPlayer) == askedFor(getPriorityPlayer())) {
            nextPlayer = game.getNextPlayerAfter(nextPlayer); // passed together
        }
        nextPlayer = askedFor(nextPlayer);
`],
  ["        if (pFirstPriority == nextPlayer) {\n", "        if (askedFor(pFirstPriority) == nextPlayer) {\n"]);
rewrite(PH, (s) => {
  // the discard down to seven cards, for each player of the team
  const a = s.indexOf("                    // CR 514.1\n"), b = s.indexOf("                    // CR 514.2\n");
  s = s.slice(0, a) + s.slice(a, b).replace(/\bplayerTurn\b/g, "active") + s.slice(b);
  // a player's declaration only touches their own attackers
  const c = s.indexOf("    private void declareAttackersOf("), d = s.indexOf("    private void announceAttackers(");
  return s.slice(0, c) + s.slice(c, d).replace(/combat\.getAttackers\(\)/g, "combat.getDeclaredAttackers()") + s.slice(d);
});

patch(game + "player/PlayerController.java",
  ["    public int getPriorityLoopLimit() {", `    public int getPriorityLimitUnused() {
        return 0;
    }

    /** Whether this controller asks everybody on its team at once what they want to do (Two-Headed Giant). */
    public boolean asksTeamTogether() {
        return false;
    }

    public int getPriorityLoopLimit() {`]);
rewrite(game + "player/PlayerController.java", (s) => s.replace("    public int getPriorityLimitUnused() {\n        return 0;\n    }\n\n", ""));

patch(game + "trigger/TriggerPhase.java",
  [`            return false;
        }
        return true;
    }
`, `            return false;
        }
        // CR 805.4d: a team's step is one step. An ability that already looks at the team's first player triggers again for a
        // teammate only if it speaks of "that player".
        final forge.game.Game game = getHostCard().getGame();
        final Player first = game.getPhaseHandler().getPlayerTurn();
        if (game.getRules().isSharedTeamLife() && first != null && !first.equals(runParams.get(AbilityKey.Player))
                && matchesValidParam("ValidPlayer", first)) {
            final String text = getParamOrDefault("TriggerDescription", "").toLowerCase(java.util.Locale.ROOT);
            return text.contains("that player") || text.contains("that opponent");
        }
        return true;
    }
`]);
rewrite(game + "trigger/TriggerPhase.java", (s) => s.includes("import forge.game.player.Player;") ? s : s.replace(/(\nimport forge\.game\.card\.Card;\n)/, "$1import forge.game.player.Player;\n"));

patch(game + "phase/Untap.java",
  ["        doPhasing(game.getPhaseHandler().getPlayerTurn());\n", `        for (final Player active : game.getPhaseHandler().getActiveTeam()) {
            doPhasing(active);
        }
`],
  ["        doUntap();\n    }\n", `        for (final Player active : game.getPhaseHandler().getActiveTeam()) {
            doUntap(active);
        }
    }
`],
  ["    private void doUntap() {\n        final Player active = game.getPhaseHandler().getPlayerTurn();\n", "    private void doUntap(final Player active) {\n"],
  ["casted.stream().noneMatch(CardPredicates.isController(previous))", "casted.stream().noneMatch(c -> c.getController().equals(previous) || game.getRules().isSharedTeamLife() && c.getController().sameTeam(previous))"]);

patch(game + "zone/MagicStack.java",
  ["        active.resetSpellCastSinceBegOfYourLastTurn();\n", `        for (final Player p : game.getPhaseHandler().getActiveTeam()) {
            p.resetSpellCastSinceBegOfYourLastTurn();
        }
`],
  ["        final Player active = game.getPhaseHandler().getPlayerTurn();\n        game.getStackZone().resetCardsAddedThisTurn();\n", "        game.getStackZone().resetCardsAddedThisTurn();\n"]);
patch(game + "staticability/StaticAbility.java", ["            if (!players.contains(ph.getPlayerTurn())) {", "            if (players.stream().noneMatch(ph::isPlayerTurn)) {"]);
patch(game + "replacement/ReplacementEffect.java", ["                if (!players.contains(game.getPhaseHandler().getPlayerTurn())) {", "                if (players.stream().noneMatch(game.getPhaseHandler()::isPlayerTurn)) {"]);
patch(game + "ability/AbilityUtils.java", ["                players.remove(game.getPhaseHandler().getPlayerTurn());", "                players.removeAll(game.getPhaseHandler().getActiveTeam());"]);

// ---- one combat for the team ----
patch(game + "combat/Combat.java",
  ["    public final Player getAttackingPlayer() {", `    /** Two-Headed Giant (CR 805.10): the team attacks together, and the other team defends together. */
    private boolean isTeamCombat() {
        return playerWhoAttacks.getGame().getRules().isSharedTeamLife();
    }
    /** Whose creatures are being declared right now; null means the whole team's. */
    private Player declaringPlayer = null;
    public final void setDeclaringPlayer(final Player player) {
        declaringPlayer = player;
    }
    public final CardCollection getPossibleAttackers() {
        final Player player = declaringPlayer == null ? playerWhoAttacks : declaringPlayer;
        final CardCollection result = new CardCollection(player.getCreaturesInPlay());
        if (declaringPlayer == null && isTeamCombat()) {
            for (final Player mate : playerWhoAttacks.getTeamMates(false)) {
                result.addAll(mate.getCreaturesInPlay());
            }
        }
        return result;
    }
    /** The attackers of the player who is declaring. */
    public final CardCollection getDeclaredAttackers() {
        final CardCollection all = getAttackers();
        return declaringPlayer == null ? all : new CardCollection(CardLists.filterControlledBy(all, declaringPlayer));
    }
    public final Map<Card, GameEntity> getDeclaredAttackersAndDefenders() {
        return Maps.asMap(getDeclaredAttackers().asSet(), this::getDefenderByAttacker);
    }
    public final boolean isAttackingPlayer(final Player player) {
        return player != null && (player.equals(playerWhoAttacks) || isTeamCombat() && player.sameTeam(playerWhoAttacks));
    }
    /** Everything that attacks this player or, with a shared turn, their team. */
    public final CardCollection getAttackersOfTeam(final Player defender) {
        final CardCollection result = new CardCollection(getAttackersOf(defender));
        if (isTeamCombat()) {
            for (final Player mate : defender.getTeamMates(false)) {
                result.addAll(getAttackersOf(mate));
            }
        }
        return result;
    }
    public final boolean isTeamAttacked(final Player who) {
        if (isPlayerAttacked(who)) {
            return true;
        }
        if (isTeamCombat()) {
            for (final Player mate : who.getTeamMates(false)) {
                if (isPlayerAttacked(mate)) {
                    return true;
                }
            }
        }
        return false;
    }
    /** Who decides about this attacker's damage. */
    private Player attackingPlayerOf(final Card attacker) {
        return isTeamCombat() && attacker.getController().sameTeam(playerWhoAttacks) ? attacker.getController() : playerWhoAttacks;
    }

    public final Player getAttackingPlayer() {`],
  ["        for (final Card attacker : getAttackers()) {\n            removeFromCombat(attacker);\n", "        for (final Card attacker : getDeclaredAttackers()) {\n            removeFromCombat(attacker);\n"],
  ["        playerWhoAttacks.clearAttackedPlayersMyCombat();\n", `        playerWhoAttacks.clearAttackedPlayersMyCombat();
        if (isTeamCombat()) {
            for (final Player mate : playerWhoAttacks.getTeamMates(false)) {
                mate.clearAttackedPlayersMyCombat();
            }
        }
`],
  ["        if (atk == playerWhoAttacks) {", "        if (isAttackingPlayer(atk)) {"],
  ["playerWhoAttacks.getController().orderBlockers(attacker, blockers)", "attackingPlayerOf(attacker).getController().orderBlockers(attacker, blockers)"],
  ["playerWhoAttacks.getController().orderBlocker(attacker, blocker, oldBlockers)", "attackingPlayerOf(attacker).getController().orderBlocker(attacker, blocker, oldBlockers)"],
  ["                Player attackingPlayer = getAttackingPlayer();\n", "                Player attackingPlayer = attackingPlayerOf(attackers.get(0));\n"],
  ["            Player assigningPlayer = getAttackingPlayer();\n", "            Player assigningPlayer = attackingPlayerOf(attacker);\n"],
  ["divideCombatDamageAsChoose || getAttackingPlayer() != assigningPlayer", "divideCombatDamageAsChoose || attackingPlayerOf(attacker) != assigningPlayer"]);
patch(game + "combat/AttackConstraints.java", ["        possibleAttackers = combat.getAttackingPlayer().getCreaturesInPlay();\n", "        possibleAttackers = combat.getPossibleAttackers();\n"]);
patch(game + "combat/CombatUtil.java",
  ["        final int myViolations = constraints.countViolations(combat.getAttackersAndDefenders());\n", "        final int myViolations = constraints.countViolations(combat.getDeclaredAttackersAndDefenders());\n"],
  ["            if (attacked != null && attacked != defendingPlayer) {\n", "            if (attacked != null && attacked != defendingPlayer\n                    && !(defendingPlayer.getGame().getRules().isSharedTeamLife() && attacked.sameTeam(defendingPlayer))) { // CR 805.10d\n"]);
patch(game + "player/PlayerProperty.java", ["!player.equals(game.getCombat().getAttackingPlayer())", "!game.getCombat().isAttackingPlayer(player)"]);

// ---- life and poison of the team (CR 810.9g, 810.9h, 810.10) ----
patch(game + "player/Player.java",
  ["        return isInGame() && !StaticAbilityCantGainLosePayLife.anyCantGainLife(this);\n", `        if (game.getRules().isSharedTeamLife()) {
            for (final Player mate : getTeamMates(false)) {
                if (StaticAbilityCantGainLosePayLife.anyCantGainLife(mate)) {
                    return false;
                }
            }
        }
        return isInGame() && !StaticAbilityCantGainLosePayLife.anyCantGainLife(this);
`],
  ["        return isInGame() && !StaticAbilityCantGainLosePayLife.anyCantLoseLife(this);\n", `        if (game.getRules().isSharedTeamLife()) {
            for (final Player mate : getTeamMates(false)) {
                if (StaticAbilityCantGainLosePayLife.anyCantLoseLife(mate)) {
                    return false;
                }
            }
        }
        return isInGame() && !StaticAbilityCantGainLosePayLife.anyCantLoseLife(this);
`],
  ["        return getCounters(CounterEnumType.POISON);\n", `        int poison = getCounters(CounterEnumType.POISON);
        if (game.getRules().isSharedTeamLife()) {
            for (final Player mate : getTeamMates(false)) {
                poison += mate.getCounters(CounterEnumType.POISON);
            }
        }
        return poison;
`],
  ["        if (getCounters(CounterEnumType.POISON) >= 10 &&", "        if (getPoisonCounters() >= (game.getRules().isSharedTeamLife() ? 15 : 10) &&"]);

// ---- the AI ----
// "is it X's turn" and "does X attack" are now questions about the team, wherever they were asked by comparing players
const who = "(\\w+(?:\\.\\w+\\(\\))*)", chain = "((?:\\w+(?:\\(\\))?\\.)+)";
let asked = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const f = dir + "/" + e.name;
    if (e.isDirectory()) { walk(f); continue; }
    if (!f.endsWith(".java") || /\/(PhaseHandler|Combat|GameView)\.java$/.test(f)) continue;
    const old = fs.readFileSync(path.join(root, f), "utf8");
    let s = old;
    for (const [get, is] of [["getPlayerTurn", "isPlayerTurn"], ["getNextTurn", "isNextTurn"], ["getAttackingPlayer", "isAttackingPlayer"]]) {
      s = s.replace(new RegExp(`\\.${get}\\(\\)\\.equals\\(${who}\\)`, "g"), `.${is}($1)`)
        .replace(new RegExp(`\\.${get}\\(\\) == (?!null)${who}`, "g"), `.${is}($1)`)
        .replace(new RegExp(`${chain}${get}\\(\\) != (?!null)${who}`, "g"), `!$1${is}($2)`);
    }
    if (f.includes("/forge-ai/")) s = s.replace(/\.getAttackersOf\(ai\)/g, ".getAttackersOfTeam(ai)");
    if (s !== old) { fs.writeFileSync(path.join(root, f), s); asked++; }
  }
};
walk("forge/forge-game/src/main/java");
walk("forge/forge-ai/src/main/java");
console.log("team questions in", asked, "files");
if (asked < 40) throw new Error("too few: did the source change?");

const ai = "forge/forge-ai/src/main/java/forge/ai/";
patch(ai + "AiAttackController.java", ["        List<Card> defenders = defender.getCreaturesInPlay();\n", `        List<Card> defenders = new CardCollection(defender.getCreaturesInPlay());
        if (defender.getGame().getRules().isSharedTeamLife()) {
            for (final Player mate : defender.getTeamMates(false)) {
                defenders.addAll(mate.getCreaturesInPlay()); // they may block too
            }
        }
`]);
patch(ai + "AiBlockController.java", [`            } else if (defender instanceof Player && defender.equals(ai)) {
                firstAttacker = combat.getAttackersOf(defender);
`, `            } else if (ai.getGame().getRules().isSharedTeamLife() && defender instanceof Player && ((Player) defender).sameTeam(ai)) {
                for (final Card a : combat.getAttackersOf(defender)) {
                    // what the partner blocks already is taken care of
                    if (!combat.getBlockers(a).anyMatch(b -> !b.getController().equals(ai))) {
                        firstAttacker.add(a);
                    }
                }
                CardLists.sortByPowerDesc(firstAttacker);
            } else if (defender instanceof Player && defender.equals(ai)) {
                firstAttacker = combat.getAttackersOf(defender);
`]);

// ---- asking both people of a team at once ----
patch(host + "ManaBrewInteractiveController.java",
  ["    @Override\n    public List<SpellAbility> chooseSpellAbilityToPlay() {\n", `    @Override
    public boolean asksTeamTogether() {
        return true;
    }

    private ManaBrewInteractiveController teamMate() {
        if (game.getRules().isSharedTeamLife()) {
            for (final Player mate : player.getTeamMates(false)) {
                if (mate.getController() instanceof ManaBrewInteractiveController) {
                    return (ManaBrewInteractiveController) mate.getController();
                }
            }
        }
        return null;
    }

    private List<SpellAbility> possibleActions() {
        probingPayability = true;
        try {
            return ChoiceSpace.sortNative(
                    new ArrayList<>(ActionSpace.getPossibleActions(player, true, true)),
                    ParityOrder.actionComparator());
        } finally {
            probingPayability = false;
        }
    }

    private List<SpellAbility> chooseWithTeam(final ManaBrewInteractiveController mate) {
        while (true) {
            final List<SpellAbility> mine = possibleActions();
            final List<SpellAbility> theirs = mate.possibleActions();
            final ManaBrewInteractiveSession.TeamChoice answer = session.awaitTeamPriorityAction(
                    me(), mine, undoableManaSources(), mate.me(), theirs, mate.undoableManaSources());
            final ManaBrewInteractiveController actor = answer.byMate ? mate : this;
            final ManaBrewInteractiveSession.PriorityChoice choice = answer.choice;
            if (choice.kind() == ManaBrewInteractiveSession.PriorityActionKind.UNDO) {
                actor.undoManaSource(choice.untapCard());
                continue;
            }
            final SpellAbility selected = choice.action();
            if (selected == null) {
                return null;
            }
            if (selected.isManaAbility() && selected.getManaPart() != null) {
                if (choice.color() == null) {
                    selected.getManaPart().clearExpressChoice();
                } else {
                    selected.getManaPart().setExpressChoice(shortColorName(choice.color()));
                }
            }
            selected.setActivatingPlayer(actor.player);
            return Lists.newArrayList(selected);
        }
    }

    @Override
    public List<SpellAbility> chooseSpellAbilityToPlay() {
        final ManaBrewInteractiveController partner = teamMate();
        if (partner != null) {
            return chooseWithTeam(partner);
        }
`],
  ["new ArrayList<Card>(combat.getAttackersOf(defender))", "new ArrayList<Card>(game.getRules().isSharedTeamLife() ? combat.getAttackersOfTeam(defender) : combat.getAttackersOf(defender))"]);

patch(host + "ManaBrewInteractiveSession.java",
  ["        final JsonObject decoded = ManabrewProtocolAdapter.decodeAction(canonical);\n", `        final JsonObject decoded = ManabrewProtocolAdapter.decodeAction(canonical);
        if (canonical.has("teamPlayer") && !decoded.has("teamPlayer")) {
            decoded.add("teamPlayer", canonical.get("teamPlayer"));
        }
`],
  ["    PriorityChoice awaitPriorityAction(\n", `    static final class TeamChoice {
        final boolean byMate;
        final PriorityChoice choice;

        private TeamChoice(final boolean byMate, final PriorityChoice choice) {
            this.byMate = byMate;
            this.choice = choice;
        }
    }

    /** Asks two players of one team at once: the first who acts is heard, and only a pass of both comes back as a pass. */
    TeamChoice awaitTeamPriorityAction(
            final int playerId, final List<SpellAbility> actionsForPrompt, final List<Card> untappableCards,
            final int mateId, final List<SpellAbility> mateActions, final List<Card> mateUntappable
    ) {
        requireAttached();
        boolean ask = true;
        while (!closed && !game.isGameOver()) {
            if (ask) {
                publishPriorityPrompt(playerId, actionsForPrompt, untappableCards);
                final JsonObject team = new JsonObject();
                final com.google.gson.JsonArray prompts = new com.google.gson.JsonArray();
                prompts.add(JsonParser.parseString(latestPromptJson));
                publishPriorityPrompt(mateId, mateActions, mateUntappable);
                prompts.add(JsonParser.parseString(latestPromptJson));
                final JsonObject input = new JsonObject();
                input.addProperty("type", "teamAction");
                team.addProperty("promptId", ++promptSeq);
                team.addProperty("decidingPlayerId", "player-" + playerId);
                team.add("input", input);
                team.add("team", prompts);
                promptedPlayerIndex = playerId;
                latestPromptJson = team.toString();
                ask = false;
            }
            final JsonObject action = takeActionOrNull();
            if (action == null) {
                break;
            }
            final boolean byMate = action.has("teamPlayer") && action.get("teamPlayer").getAsInt() == mateId;
            try {
                return new TeamChoice(byMate, interpretPriorityAction(
                        action, byMate ? mateActions : actionsForPrompt, byMate ? mateUntappable : untappableCards));
            } catch (IllegalArgumentException | UnsupportedOperationException | NullPointerException invalid) {
                System.err.println("[mana-brew] ignoring invalid team answer: " + invalid + " | action=" + action);
                ask = true;
            }
        }
        return new TeamChoice(false, new PriorityChoice(PriorityActionKind.PASS, null, null, null));
    }

    PriorityChoice awaitPriorityAction(
`],
  ["        player.concede();\n", `        player.concede();
        if (game.getRules().isSharedTeamLife()) {
            for (final Player mate : player.getTeamMates(false)) { // CR 810.8b
                mate.concede();
            }
        }
`]);
