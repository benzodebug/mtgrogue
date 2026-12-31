// Browser check of a crowded table, with made-up positions instead of a played duel: equal tokens lie on one heap, creatures stay big
// (two lines instead of tiny cards), a heap's attackers are chosen with one click or by number, combat damage can only be split the way
// the engine allows, several targets are all sent, nothing stays lit after a choice, and a broken engine is noticed.
// Screenshots: test/out/board-*.png.   Run: npx vite build; node test/board-check.mjs
import { twoPages } from "./two-pages.mjs";
process.env.RW_SLOT ??= "7";
const { page: openPage, bad, problems, sleep, shutdown, ready, url } = await twoPages("board");
const SETUP = `(() => {
  const W = window.__rw, d = W.duel; let n = 0; localStorage.setItem("rw.motion", "off"); d.speed = 0;
  const T = window.T = { sent: [] };
  T.card = (name, set, who, o = {}) => ({ visibility: "visible", id: "c" + ++n, identity: { name, setCode: set, isToken: !!o.token }, controllerId: who, ownerId: who, text: o.text ?? "", manaCost: "", color: o.color ?? "R", types: o.types ?? ["Creature"], supertypes: [], subtypes: [], keywords: o.kw ?? [], counters: o.counters ?? {}, attachmentIds: [], power: o.p === undefined ? "2" : o.p, toughness: o.t === undefined ? "2" : o.t, basePower: Number(o.p ?? 2), baseToughness: Number(o.t ?? 2), damage: 0, tapped: !!o.tapped, summoningSick: !!o.sick, isAttacking: !!o.att, attackTargetId: o.att ? "player-2" : null });
  T.many = (k, ...a) => Array.from({ length: k }, () => T.card(...a));
  T.lands = (k, name, set, who, tapped) => T.many(k, name, set, who, { types: ["Land"], tapped, p: null, t: null });
  T.view = (turn, step, active, field, duo = true) => ({ turn, step, activePlayerId: active, gameOver: false, winnerId: null, stack: [], combatAssignments: [],
    players: (duo ? [0, 1, 2, 3] : [0, 1]).map((i) => ({ id: "player-" + i, name: ["Niv-Mizzet", "Nissa", "Elenda", "Etali"][i], isHuman: i === 0, life: i < (duo ? 2 : 1) ? 24 : 46, counters: {}, manaPool: {}, status: "playing" })),
    zones: (duo ? [0, 1, 2, 3] : [0, 1]).flatMap((i) => { const id = "player-" + i, mine = field.filter((c) => c.controllerId === id); return [{ zone: "battlefield", ownerId: id, cards: mine, count: mine.length }, { zone: "hand", ownerId: id, cards: i ? [] : T.many(3, "Lightning Bolt", "LEA", id, { types: ["Instant"], p: null, t: null }), count: 3 }, { zone: "library", ownerId: id, cards: [], count: 20 }, { zone: "graveyard", ownerId: id, cards: [], count: 0 }]; }) });
  T.table = (duo = true) => { const art = { name: "Lightning Bolt", set: "LEA" }; W.ui.screen = "duel"; document.body.dataset.screen = "duel"; d.startCoop(["Niv-Mizzet", "Nissa", "Elenda", "Etali"].map((name, i) => ({ name, team: i < 2 ? 0 : 1, life: i < 2 ? 24 : 46, art }))); if (!duo) d.coop = null; d.engine = { respond: (id, a) => T.sent.push(a), dispose() {}, directive() {} }; };
  T.show = (view) => d.coopMessage({ kind: "state", state: { gameView: view } });
  T.ask = (input, src) => d.coopMessage({ kind: "prompt", prompt: { promptId: ++n, decidingPlayerId: "player-0", input, sourceCard: src } });
})()`;
const SIZES = `(() => { const out = {}; document.querySelectorAll(".field .half").forEach((h, k) => { const row = h.querySelector(".creatures"), c = [...row.querySelectorAll(".perm:not(.under) > .card")], b = h.getBoundingClientRect(); if (!c.length) return;
  const r = c.map((x) => x.getBoundingClientRect()), land = h.querySelector(".lands .card")?.getBoundingClientRect(), top = Math.min(...r.map((x) => x.top)), bottom = Math.max(...r.map((x) => x.bottom));
  let covered = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const w = Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left), hh = Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top); if (w > 3 && hh > 3) covered = Math.max(covered, w * hh / (r[i].width * r[i].height)); }
  out[k] = { w: Math.round(Math.min(...r.map((x) => Math.min(x.width, x.height)))), heaps: h.querySelectorAll(".heap").length, shown: c.length, all: row.querySelectorAll(".perm").length, lines: row.querySelectorAll(".line").length || 1, out: Math.round(Math.max(0, b.left - Math.min(...r.map((x) => x.left)), Math.max(...r.map((x) => x.right)) - b.right)), overLands: land ? Math.round(Math.max(0, h.classList.contains("them") ? land.bottom - top : bottom - land.top)) : 0, covered: +covered.toFixed(2) }; }); return out; })()`;
let exit = 1;
try {
  await ready();
  const p = await openPage("table", url, 1920, 960);
  await p.until("!!window.__rw", "no page");
  await p.ev('localStorage.setItem("rw.motion", "off"); localStorage.setItem("rw.speed", "0"); location.reload()'); await sleep(1500); await p.until("!!window.__rw", "no page");
  await p.ev(SETUP);
  const crowd = `(() => { const a = "player-0", b = "player-1", c = "player-2", e = "player-3"; return [...T.lands(7, "Island", "LEA", a, true), ...T.lands(6, "Forest", "LEA", b), ...T.lands(9, "Swamp", "LEA", c, true), ...T.lands(11, "Forest", "LEA", e),
    T.card("Improbable Alliance", "ELD", a, { types: ["Enchantment"], p: null, t: null }),
    ...["Ledger Shredder", "Young Pyromancer", "Guttersnipe", "Stormchaser Drake", "Crackling Drake", "Niv-Mizzet, the Firemind"].map((x, i) => T.card(x, "", a, { p: String(i + 2), t: "4", kw: ["Flying"] })), ...T.many(5, "Faerie Token", "TELD", a, { token: true, p: "3", t: "3", kw: ["Flying"], color: "U" }), ...T.many(2, "Elemental Token", "TM15", a, { token: true, p: "1", t: "1" }),
    ...["Wayward Swordtooth", "Terra Stomper", "Craw Wurm"].map((x) => T.card(x, "", b, { p: "6", t: "5" })),
    ...["Vampire Nighthawk", "Mavren Fein, Dusk Apostle", "Legion Lieutenant", "Adanto Vanguard", "Bloodcrazed Paladin", "Bishop of Rebirth", "Anointed Deacon"].map((x) => T.card(x, "", c, { p: "3", t: "3" })), ...T.many(4, "Vampire Token", "TXLN", c, { token: true, p: "2", t: "2", kw: ["Lifelink"], color: "W" }),
    ...["Charging Monstrosaur", "Raging Swordtooth", "Raging Regisaur", "Territorial Hammerskull", "Frilled Deathspitter", "Ravenous Daggertooth", "Tilonalli's Knight"].map((x) => T.card(x, "", e, { p: "5", t: "4" }))]; })()`;
  await p.ev(`T.table(); T.field = ${crowd}; T.show(T.view(13, "main1", "player-0", T.field))`);
  const fits = async (what, least) => { const s = await p.ev(SIZES); console.log(what, JSON.stringify(s)); for (const [k, x] of Object.entries(s)) { if (x.w < least) bad(`${what}, half ${k}: cards only ${x.w}px wide`); if (x.out > 6) bad(`${what}, half ${k}: a card sticks out by ${x.out}px`); if (x.overLands > 14) bad(`${what}, half ${k}: creatures cover the lands by ${x.overLands}px`); if (x.covered > .12) bad(`${what}, half ${k}: cards cover each other (${x.covered})`); } return s; };
  await sleep(4000); await p.ev("dispatchEvent(new Event('resize'))"); await sleep(400);
  const s = await fits("crowded, 1920x960", 62); await p.shot("1-crowd");
  if (s[2]?.heaps !== 2 || s[2].all !== 13) bad("your seven tokens aren't on two heaps: " + JSON.stringify(s[2]));
  await p.ev(`for (const c of T.field) if (c.types[0] === "Creature" && /player-[01]/.test(c.controllerId)) { c.tapped = c.isAttacking = true; c.attackTargetId = "player-2"; } T.show(T.view(13, "combatDeclareAttackers", "player-0", structuredClone(T.field)))`); await sleep(400);
  await fits("all attacking", 58); await p.shot("2-attack");
  for (const [w, h, least] of [[1500, 950, 52], [1280, 720, 34]]) { await p.size(w, h); await p.ev("dispatchEvent(new Event('resize'))"); await sleep(500); await fits(`${w}x${h}`, least); await p.shot(`3-${w}`); }
  await p.size(1920, 960);

  // the ordinary table, one against one: more and more different creatures, resting and attacking; the lands never move
  const NAMES = ["Craw Wurm", "Grizzly Bears", "Hill Giant", "Scryb Sprites", "Gray Ogre", "Ironclaw Orcs", "Mons's Goblin Raiders", "Pearled Unicorn", "Savannah Lions", "Serra Angel", "Shivan Dragon", "Air Elemental", "Phantom Monster", "Water Elemental", "Wall of Ice", "War Mammoth"];
  for (const [w, h, least] of [[1920, 960, 66], [1500, 855, 52], [1280, 720, 34]]) {
    await p.size(w, h); const lands = new Set(), sizes = [];
    for (const n of [4, 8, 12, 16]) for (const att of [false, true]) {
      await p.ev(`T.table(false); T.show(T.view(7, "${att ? "combatDeclareAttackers" : "main1"}", "player-0", ["player-0", "player-1"].flatMap((who) => [...T.lands(8, "Forest", "LEA", who), ...${JSON.stringify(NAMES.slice(0, n))}.map((x) => T.card(x, "LEA", who, { tapped: ${att} && who === "player-0", att: ${att} && who === "player-0" }))]), false))`);
      await sleep(350); const x = await p.ev(SIZES); if (Object.keys(x).length !== 2) bad("solo table: " + JSON.stringify(x));
      for (const [k, y] of Object.entries(x)) { sizes.push(`${n}${att ? "a" : ""}:${y.w}/${y.lines}`); if (y.w < (n > 12 ? Math.min(least, 44) : least) || y.out > 6 || y.overLands > 14 || y.covered > .12) bad(`solo ${w}x${h}, ${n} creatures${att ? " attacking" : ""}, half ${k}: ${JSON.stringify(y)}`); }
      lands.add(await p.ev(`[...document.querySelectorAll(".row.lands .card")].map((e) => Math.round(e.getBoundingClientRect().top)).filter((t, i, a) => a.indexOf(t) === i).join()`));
    }
    console.log(`solo ${w}x${h} (creatures:width/lines)`, sizes.join(" ")); if (lands.size !== 1) bad("the lands moved: " + [...lands].join(" | ")); await p.shot("3-solo-" + w);
  }
  await p.size(1920, 960);

  // choosing attackers from a heap
  await p.ev(`T.table(); T.f2 = [...T.lands(5, "Mountain", "LEA", "player-0"), ...T.many(5, "Goblin Token", "TM15", "player-0", { token: true, p: "1", t: "1" }), T.card("Craw Wurm", "", "player-0", { p: "6", t: "4" }), T.card("Grizzly Bears", "", "player-2"), T.card("Grizzly Bears", "", "player-2")]; T.show(T.view(5, "combatDeclareAttackers", "player-0", T.f2));
    T.ask({ type: "chooseAttackers", attackers: T.f2.filter((c) => c.controllerId === "player-0" && c.types[0] === "Creature").map((c) => ({ attackerId: c.id, validTargetIds: ["player-2", "player-3"] })), attackTargets: ["player-2", "player-3"].map((id) => ({ kind: "player", id })) })`);
  await sleep(600);
  const n = () => p.ev("window.__rw.ui.attackers.size"), top = `.heap .perm:not(.under)`;
  await p.click(top); if (await n() !== 5) bad("a click on the heap chose " + await n());
  await p.shot("4-heap-all");
  await p.click('[data-do="heapLess"]'); await p.click('[data-do="heapLess"]'); if (await n() !== 3) bad("two fewer: " + await n());
  await p.shot("4-heap-some"); console.log("heap says:", await p.text(".heap-ctl"));
  await p.click('[data-do="attack"]'); const att = await p.ev("T.sent.at(-1).output.assignments.length"); if (att !== 3) bad("sent " + att + " attackers");

  // two targets: both reach the engine, one after the other, and nothing stays lit
  await p.ev(`T.src = T.card("Electrolyze", "GPT", "player-0", { types: ["Instant"] }); T.bears = T.f2.filter((c) => c.identity.name === "Grizzly Bears"); T.targets = (chosen) => ({ type: "chooseBoardTargets", presentation: { title: "Damage" }, candidates: T.bears.slice(chosen).map((c) => ({ kind: "card", id: c.id })), hostile: true, intent: "damage", minTargets: 1, maxTargets: 2, chosenTargets: chosen, cancellable: true }); T.sent.length = 0; T.show(T.view(5, "main2", "player-0", T.f2)); T.ask(T.targets(0), T.src)`);
  await sleep(300);
  for (const k of [0, 1]) await p.ev(`document.querySelector('.field [data-card="' + T.bears[${k}].id + '"]').click()`);
  await p.shot("5-two-targets"); await sleep(500); await p.click('[data-do="targets"]');
  await p.ev("T.ask(T.targets(1), T.src)"); await sleep(200);
  const said = await p.ev("JSON.stringify(T.sent.map((a) => a.output.chosen.map((t) => T.bears.findIndex((c) => c.id === t.id))))"); if (said !== "[[0],[1]]") bad("targets sent: " + said);
  await p.ev(`T.ask({ type: "chooseAction", actions: [] })`); await sleep(300);
  if (await p.ev(`document.querySelectorAll("[data-aim]").length`)) bad("a card is still lit after the choice");

  // splitting combat damage
  const split = async (mark) => { await p.ev(`window.__rw.duel.prompt = null; T.w = T.f2.find((c) => c.identity.name === "Craw Wurm"); ${mark} T.sent.length = 0; T.show(T.view(5, "combatDamage", "player-0", structuredClone(T.f2))); T.ask({ type: "chooseCombatDamageAssignment", attackerId: T.w.id, blockerIds: T.bears.map((c) => c.id), defenderId: "player-2", totalDamage: 6, attackerHasDeathtouch: false })`); await sleep(700); };
  const look = () => p.ev(`({ give: [...document.querySelectorAll(".assign b")].map((e) => Number(e.textContent)).join(), off: document.querySelector('[data-do="assign"]').disabled, why: document.querySelector(".promptbar .warn")?.textContent ?? "" })`);
  await split(""); let l = await look(); await p.shot("6-split"); if (l.give !== "2,2,2" || l.off) bad("suggested split " + JSON.stringify(l));
  await p.click('[data-v="0:-1"]'); l = await look(); console.log("one less on the first:", JSON.stringify(l)); if (!l.off || !l.why) bad("an illegal split can be confirmed"); await p.shot("6-split-bad");
  await p.click('[data-do="assign"]'); if (await p.ev("T.sent.length")) bad("an illegal split was sent");
  await p.click('[data-v="0:1"]'); await p.click('[data-v="1:1"]'); l = await look(); if (l.give !== "2,3,1" || l.off) bad("own split " + JSON.stringify(l));
  await p.click('[data-do="assign"]'); const own = await p.ev("JSON.stringify(T.sent.at(-1)?.output.assignments.map((x) => x.damage))"); if (own !== "[2,3,1]") bad("own split sent as " + own);
  await split(""); await p.click('[data-do="assign"]'); if (await p.ev("T.sent.at(-1)?.output.assignments.length") !== 0) bad("the suggested split isn't left to the engine");
  await split(`T.bears[0].keywords = ["Indestructible"];`); l = await look(); if (l.give !== "6,0,0" || l.off) bad("past an indestructible blocker: " + JSON.stringify(l));

  // the engine gives up: noticed, unless the game is really over
  await p.ev(`window.__stopped = 0; window.__rw.duel.events.onStopped = () => window.__stopped++; T.ask({ type: "gameOver" })`); await sleep(1700);
  if (await p.ev("window.__stopped") !== 1) bad("a broken engine isn't noticed");
  await p.ev(`T.show({ ...T.view(6, "main1", "player-2", T.f2), gameOver: true, winnerId: "player-0" }); T.ask({ type: "gameOver" })`); await sleep(1700);
  if (await p.ev("window.__stopped") !== 1) bad("a finished duel counts as a broken engine");
  const errors = p.errors.filter((e) => !/rules engine stopped/i.test(e)); if (errors.length) bad("page errors: " + [...new Set(errors)].slice(0, 5).join("\n"));
  exit = problems.length ? 2 : 0; console.log(problems.length ? `${problems.length} PROBLEMS` : "board OK");
} catch (e) { console.error(e); } finally { shutdown(); process.exit(exit); }
