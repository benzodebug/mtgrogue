// Sound check in a real browser (headless Chrome, the built game through the launcher): every sound file loads and
// decodes, a real click starts the ambience, sound really leaves the page, mute silences it, and a duel played by
// the bot triggers the effects. It can't judge how anything sounds; only ears can.
// Run: npx vite build; node test/sound-check.mjs [seconds of duel = 35]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const duelSecs = Number(process.argv[2] ?? 35);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome/Edge found");
const PORT = 8142, DBG = 9336;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = fs.readFileSync("test/browser-duel.mjs", "utf8").match(/const STEP = `([\s\S]*?)`;\r?\n/)[1];
const takes = JSON.parse(fs.readFileSync("src/data/sounds.json", "utf8"));
const wanted = Object.entries(takes).flatMap(([n, c]) => Array.from({ length: c }, (_, i) => `${n}-${i}`));

// Runs in the page before the game: remembers which file each decoded buffer came from, logs what is played, and
// listens to what reaches the speakers.
const SPY = `(() => {
  const s = window.__snd = { decoded: [], played: [], bad: [], an: null };
  const names = new WeakMap(), bufs = new WeakMap();
  const f = window.fetch;
  window.fetch = async (...a) => { const r = await f(...a); const m = /sounds\\/(.+)\\.mp3/.exec(String(a[0]?.url ?? a[0])); if (m) { const ab = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await ab(); names.set(b, m[1]); return b; }; } return r; };
  const dec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (b) { const n = names.get(b); try { const r = await dec.call(this, b); bufs.set(r, n); s.decoded.push(n); return r; } catch (e) { s.bad.push(n + ": " + e.message); throw e; } };
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { s.played.push(bufs.get(this.buffer)); return st.apply(this, a); };
  const con = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (t, ...a) { if (t === this.context.destination) { s.an = this.context.createAnalyser(); s.an.fftSize = 32768; con.call(this, s.an); } return con.call(this, t, ...a); };
  s.level = () => { if (!s.an) return -1; const d = new Float32Array(32768); s.an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((x, v) => x + v * v, 0) / d.length); };
})()`;

const profile = path.resolve("test/out/profile-sound");
const server = spawn(process.execPath, ["launcher/serve.mjs", String(PORT)], { stdio: "ignore", env: { ...process.env, RW_NO_OPEN: "1" } });
const chrome = spawn(CHROME, ["--headless=new", "--mute-audio", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--window-size=1500,950", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", what); };
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map(), errors = [];
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { pending.get(d.id)?.(d); pending.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails?.exception?.description);
    if (d.method === "Runtime.consoleAPICalled" && /sound/.test(JSON.stringify(d.params.args)) && d.params.type === "warning") errors.push(JSON.stringify(d.params.args.map((a) => a.value ?? a.description)));
  });
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
  const waitFor = async (e, secs) => { for (let i = 0; i < secs * 5; i++) { if (await js(e)) return true; await sleep(200); } return false; };
  const press = async (sel) => { // a real mouse click: browsers only allow sound after one
    const p = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...p, button: "left", clickCount: 1 });
  };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SPY });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
  await send("Page.navigate", { url: `http://localhost:${PORT}/?straight` });
  await sleep(800);
  await js(`["rw.run2", "rw.sound"].forEach((k) => localStorage.removeItem(k)); location.reload()`);
  await sleep(1000);
  check(await waitFor(`(() => { const b = document.querySelector('[data-do="begin"]'); return !!b && !/loading/i.test(b.textContent); })()`, 45), "the game is ready");
  await sleep(1000);
  await press('[data-do="begin"]'); await press('[data-do="startPlane"]');
  await waitFor(`window.__snd.decoded.length >= ${wanted.length + 1}`, 10);
  const snd = await js(`({ decoded: window.__snd.decoded, bad: window.__snd.bad })`);
  const missing = wanted.filter((w) => !snd.decoded.includes(w));
  check(!missing.length && !snd.bad.length, `all ${wanted.length} effect files load and decode ${missing.join(" ")} ${snd.bad.join(" ")}`);
  check(await js(`window.__snd.played.includes("ambient-innistrad")`), "the ambience starts on the run screen");
  await sleep(4000);
  const wind = await js("window.__snd.level()");
  check(wind > 0.0005, `the wind can be heard (level ${wind.toFixed(4)})`);
  await press("#pauseBtn"); await press('#pause .pm-menu [data-pause="options"]'); await press("#muteBtn"); await sleep(1500);
  const muted = await js("window.__snd.level()");
  check(muted < 0.0001, `mute silences everything (level ${muted.toFixed(5)})`);
  await press("#muteBtn"); await js(`document.querySelector('#pause [data-pause="back"]').click(); document.querySelector('#pause [data-pause="resume"]').click()`); await sleep(300);
  await js("for (let i = 0; i < 12; i++) for (const a of [\"openPack\", \"skipPack\", \"ackPack\", \"ackDeck\"]) document.querySelector(`[data-run=\"${a}\"]`)?.click();"); await sleep(300); // the starting packs, and the suggested deck
  await js(`document.querySelector('[data-run="ack"]')?.click()`); await sleep(500);
  await js(`document.querySelector(".spot.now")?.click()`); await sleep(500); // the first spot on the map is a fight
  const n0 = await js(`window.__snd.played.filter((x) => /^ambient/.test(x)).length`);
  await js(`document.querySelector('[data-run="fight"]').click()`);
  check(await waitFor(`!!window.__rw.duel.prompt`, 40), "a duel starts");
  check(await js(`window.__snd.played.filter((x) => /^ambient/.test(x)).length`) === n0, "the ambience plays on unbroken into the duel");
  let loudest = 0;
  for (const end = Date.now() + duelSecs * 1000; Date.now() < end;) { const r = await js(STEP); if (r.state === "over") break; loudest = Math.max(loudest, await js("window.__snd.level()")); await sleep(150); }
  const played = (await js("window.__snd.played")).filter((x) => x && !/^ambient/.test(x));
  const count = {}; for (const p of played) { const k = p.replace(/-\d+$/, ""); count[k] = (count[k] ?? 0) + 1; }
  console.log("played in the duel:", JSON.stringify(count), `| loudest ${loudest.toFixed(3)}, wind alone ${wind.toFixed(3)}`);
  check(["draw", "land"].every((k) => count[k]) && Object.keys(count).some((k) => k.startsWith("cast")), "drawing, lands and spells make their sounds");
  check(!played.some((p, i) => i && p === played[i - 1] && takes[p.replace(/-\d+$/, "")] > 1), "no take plays twice in a row");
  check(!errors.length, `no errors ${[...new Set(errors)].join(" | ")}`);
  console.log(failed ? `\n${failed} FAILED` : "\nsound OK");
  ws.close();
} catch (e) { failed++; console.error(e); } finally {
  chrome.kill(); server.kill();
  process.exit(failed ? 1 : 0);
}
