// The meeting point for playing with a friend (src/online.ts), a small server function on Vercel. Each table has mailboxes in
// the Redis database, "host" and one per guest's page ("guest-1a2b3c4d"); a letter waits there until the other side takes it, an hour at most. The letters say how
// the two browsers can reach each other, and carry the duel itself only when a network doesn't allow a direct connection.
//   POST { op: "send", code, to, data: [strings] }  ->  { ok: true }
//   POST { op: "take", code, as }                   ->  { data: [strings] }
// The database's address comes from the environment (Vercel sets it once the database is connected to the project).
import net from "node:net";
import tls from "node:tls";

const HOUR = 3600, MOST_LETTERS = 200, MOST_CHARS = 1_000_000;

/** Commands (arrays of strings) -> their answers, through whichever door the database has. */
export function openStore(env = process.env) {
  const find = (re) => Object.keys(env).filter((k) => re.test(k) && env[k]).sort((a, b) => a.length - b.length).map((k) => env[k])[0];
  const url = find(/(KV|REDIS)_REST_API_URL$|REDIS_REST_URL$/), token = find(/(KV|REDIS)_REST_API_TOKEN$|REDIS_REST_TOKEN$/);
  if (url && token) return async (commands) => {
    const r = await fetch(url.replace(/\/$/, "") + "/pipeline", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(commands) });
    if (!r.ok) throw new Error("database: HTTP " + r.status);
    return (await r.json()).map((x) => { if (x.error) throw new Error("database: " + x.error); return x.result; });
  };
  const direct = find(/REDIS_URL$|KV_URL$/);
  return direct ? (commands) => overSocket(direct, commands) : null;
}

/** The plain Redis protocol, for databases without a web address. */
function overSocket(address, commands) {
  const u = new URL(address), auth = u.password ? [["AUTH", ...(u.username ? [decodeURIComponent(u.username)] : []), decodeURIComponent(u.password)]] : [];
  const all = [...auth, ...commands], port = Number(u.port || 6379);
  return new Promise((resolve, reject) => {
    const s = u.protocol === "rediss:" ? tls.connect({ host: u.hostname, port, servername: u.hostname }) : net.connect({ host: u.hostname, port });
    let buf = Buffer.alloc(0);
    const end = (f, x) => { s.destroy(); f(x); };
    s.setTimeout(8000, () => end(reject, new Error("database: no answer")));
    s.on("error", (e) => end(reject, new Error("database: " + (e.code ?? "error"))));
    s.write(Buffer.concat(all.flatMap((c) => [Buffer.from(`*${c.length}\r\n`), ...c.map((a) => { const b = Buffer.from(String(a)); return Buffer.concat([Buffer.from(`$${b.length}\r\n`), b, Buffer.from("\r\n")]); })])));
    s.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      const got = [];
      let at = 0;
      const read = () => {
        const eol = buf.indexOf("\r\n", at);
        if (eol < 0) throw 0; // not all here yet
        const kind = String.fromCharCode(buf[at]), line = buf.toString("utf8", at + 1, eol);
        at = eol + 2;
        if (kind === "+") return line;
        if (kind === ":") return Number(line);
        if (kind === "-") return new Error(line);
        const n = Number(line);
        if (n < 0) return null;
        if (kind === "*") return Array.from({ length: n }, read);
        if (buf.length < at + n + 2) throw 0;
        at += n + 2;
        return buf.toString("utf8", at - n - 2, at - 2);
      };
      try { while (got.length < all.length) got.push(read()); } catch (e) { if (e === 0) return; return end(reject, e); }
      const wrong = got.find((x) => x instanceof Error);
      if (wrong) end(reject, new Error("database: " + wrong.message)); else end(resolve, got.slice(auth.length));
    });
  });
}

const box = (code, who) => `rw:${code}:${who}`;
const side = (x) => typeof x === "string" && /^(host|guest-[0-9a-f]{8})$/.test(x);

/** One request, whatever the server around it: [status, answer]. */
export async function handle(body, store) {
  let q;
  try { q = typeof body === "string" ? JSON.parse(body) : body; } catch { return [400, { error: "not JSON" }]; }
  if (!q || typeof q.code !== "string" || !/^[A-Z0-9]{6}$/.test(q.code)) return [400, { error: "no such table" }];
  if (!store) return [503, { error: "no database" }];
  if (q.op === "take" && side(q.as)) {
    const [letters] = await store([["LPOP", box(q.code, q.as), "40"]]);
    return [200, { data: letters ?? [] }];
  }
  if (q.op === "send" && side(q.to) && Array.isArray(q.data) && q.data.length && q.data.length <= 20 && q.data.every((x) => typeof x === "string") && q.data.reduce((n, x) => n + x.length, 0) <= MOST_CHARS) {
    const key = box(q.code, q.to), [waiting] = await store([["RPUSH", key, ...q.data], ["EXPIRE", key, String(HOUR)]]);
    if (waiting > MOST_LETTERS) await store([["LTRIM", key, String(-MOST_LETTERS), "-1"]]);
    return [200, { ok: true }];
  }
  return [400, { error: "what?" }];
}

export default async function room(req, res) {
  // the game's other addresses (GitHub Pages, a copy on somebody's computer) use this one too; there's nothing private to protect by origin
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const [status, answer] = await handle(req.body, openStore());
    res.status(status).json(answer);
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: "the database didn't answer" });
  }
}
