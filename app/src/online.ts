// The Link between two computers. They find each other through a meeting point (api/room.js on Vercel) and then talk directly
// (WebRTC). Where a network doesn't allow that, everything goes through the meeting point instead: slower, but it plays.
// Whatever happens to the line, no message is lost or doubled: they are numbered, and sent again until the other side has them.
// The friend knocks, the host answers. When the line drops, the friend knocks again and the game goes on; a friend who reloads
// the page is a new page of the same person: the numbering starts over and coop.ts puts them back at the table. The same goes for
// a host who reloads: the friend keeps knocking until the new page answers.
import type { Link, Msg } from "./coop.ts";

export type LineState = "waiting" | "direct" | "relay" | "away";

const LIVE = "https://mtgrogue.vercel.app/";
/** Tests use a meeting point of their own (rw.rooms) and can forbid the direct line (rw.line = "relay"). */
const setting = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const roomUrl = () => setting("rw.rooms") ?? `${location.hostname.endsWith("vercel.app") ? location.origin + "/" : LIVE}api/room`;
/** Where an invited friend goes: this site, or the live one when this is a copy on somebody's own computer. */
export const inviteBase = () => (/^(localhost|127\.|\[?::1)/.test(location.hostname) && !setting("rw.rooms") && setting("rw.link") !== "window" ? LIVE : location.origin + location.pathname);

const ICE: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] };
const CHUNK = 16000, DIRECT_TRY = 12000, SILENCE = { direct: 10000, relay: 20000 }, KNOCK = 4000, OPEN_FOR = 2 * 3600_000;

type Letter =
  | { k: "knock"; f: string; person: string; n: number; relay: boolean }
  | { k: "offer" | "answer"; f: string; to: string; n: number; sdp: string }
  | { k: "relay" | "full"; f: string; to: string; n: number }
  | { k: "data"; f: string; to: string; b: string }
  /** soon: the page closed, and may well come back (a reload). */
  | { k: "bye"; f: string; why?: string; soon?: boolean };
/** a: the last message received; q: messages with their numbers. */
interface Packet { a: number; q: [number, Msg][] }

const through = async (data: Uint8Array, by: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(by as ReadableWritablePair)).arrayBuffer());
const pack = (p: Packet) => through(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream("deflate-raw"));
const unpack = async (b: Uint8Array): Promise<Packet> => JSON.parse(new TextDecoder().decode(await through(b, new DecompressionStream("deflate-raw"))));
const toText = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const fromText = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class OnlineLink implements Link {
  readonly resumes = true;
  onMessage: (m: Msg) => void = () => {};
  /** Friend: the host's page is a new one, which knows nothing of what was said before. */
  onNewHost: () => void = () => {};
  state: LineState = "waiting";
  /** What to tell the player when nothing happens. */
  trouble: string | null = null;

  private id = crypto.randomUUID();
  private person = (() => { try { const p = sessionStorage.getItem("rw.person") ?? crypto.randomUUID(); sessionStorage.setItem("rw.person", p); return p; } catch { return crypto.randomUUID(); } })();
  private peer: string | null = null;
  private peerPerson: string | null = null;
  private out: [number, Msg][] = [];
  private next = 1;
  private sentTo = 0;
  private got = 0;
  private owesAck = false;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private offer: Letter | null = null;
  private n = 0;
  private forceRelay = setting("rw.line") === "relay";
  private heard = 0;
  private said = 0;
  private resentAt = 0;
  private knockedAt = 0;
  private triedSince = 0;
  private polledAt = 0;
  private failures = 0;
  private busy = false;
  private polling = false;
  private closed = false;
  private reading: Promise<void> = Promise.resolve();
  private parts: Uint8Array[] = [];
  private born = Date.now();
  private clock: Worker;

  constructor(private role: "host" | "guest", private code: string, private changed: () => void) {
    // a page in the background gets its timers once a second or less, a worker keeps its pace
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 200)"], { type: "text/javascript" }));
    this.clock = new Worker(url);
    this.clock.onmessage = () => this.tick();
    if (role === "guest") this.knock(true);
  }

  send(m: Msg) { this.out.push([this.next++, m]); void this.flush(); }
  close(soon = false) {
    if (this.closed) return;
    this.goodbye(soon);
    this.end();
  }
  /** The page is going away: said in one breath, both ways, as nothing can be waited for. */
  goodbye(soon = false) {
    const letter: Letter = { k: "bye", f: this.id, soon };
    try { if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(letter)); } catch { /* the line is gone */ }
    if (this.role === "host" && !this.peer) return;
    navigator.sendBeacon(roomUrl(), JSON.stringify({ op: "send", code: this.code, to: this.box(this.role === "host" ? this.peer : null), data: [JSON.stringify(letter)] }));
  }
  /** Cut the direct line, as a network would (for the tests). */
  cut() { this.pc?.close(); this.hangUp(); }

  /** A mailbox: the host's, or the one of a guest's page (a stranger with the link mustn't take the friend's letters). */
  private box(id: string | null) { return id ? "guest-" + id.slice(0, 8) : "host"; }
  private get linked() { return this.state === "direct" || this.state === "relay"; }
  private end() { this.closed = true; this.clock.terminate(); const pc = this.pc; this.pc = null; setTimeout(() => pc?.close(), 300); }
  private set(state: LineState, trouble: string | null = null) {
    if (this.state === state && this.trouble === trouble) return;
    this.state = state;
    this.trouble = trouble;
    this.changed();
  }

  // ---- once every 200 ms ----
  private tick() {
    if (this.closed) return;
    const now = Date.now();
    if (this.linked && now - this.heard > SILENCE[this.state as "direct" | "relay"]) this.hangUp();
    if (this.linked) {
      // not confirmed for a while: again from the first missing one
      if (this.state === "relay" && this.out.length && this.sentTo >= this.out[0][0] && now - this.resentAt > 6000) { this.sentTo = this.out[0][0] - 1; this.resentAt = now; }
      if (this.owesAck || now - this.said > (this.state === "direct" ? 2000 : 5000)) void this.flush(true);
      else if (this.out.length && this.sentTo < this.out[this.out.length - 1][0]) void this.flush();
    } else if (this.role === "guest") {
      if (this.offer && !this.forceRelay && now - this.triedSince > DIRECT_TRY) { this.forceRelay = true; this.knock(true); }
      else if (now - this.knockedAt > KNOCK) this.knock(false);
      if (this.state === "waiting" && !this.trouble && now - this.born > 20000) this.set("waiting", "No answer yet. Ask your friend to keep their table open.");
    }
    if (!this.linked && this.state === "waiting" && this.role === "host" && now - this.born > OPEN_FOR) { this.end(); return this.set("waiting", "This invitation has run out. Leave and open a new table."); }
    const pace = this.state === "direct" ? (this.role === "host" ? 10000 : Infinity) : this.state === "relay" ? 400 : this.role === "guest" || this.pc || this.state === "away" ? 800 : now - this.born < 300_000 ? 1500 : 4000;
    if (now - this.polledAt >= pace) void this.poll();
  }

  // ---- the meeting point ----
  private async ask(body: object) {
    try {
      const r = await fetch(roomUrl(), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ code: this.code, ...body }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const answer = await r.json();
      if (this.failures >= 3 && !this.closed) this.set(this.state);
      this.failures = 0;
      return answer;
    } catch (e) {
      if (++this.failures === 3 && !this.closed) { console.warn("meeting point", e); this.set(this.state, "The meeting point doesn't answer. Trying again…"); }
      return null;
    }
  }
  private mail(letter: Letter) { return this.ask({ op: "send", to: this.box(this.role === "host" && "to" in letter ? letter.to : null), data: [JSON.stringify(letter)] }); }
  private async poll() {
    if (this.polling) return;
    this.polling = true;
    const a = await this.ask({ op: "take", as: this.box(this.role === "host" ? null : this.id) });
    this.polledAt = Date.now() + Math.min(this.failures, 10) * 1000;
    this.polling = false;
    for (const s of a?.data ?? []) { if (this.closed) return; try { await this.open(JSON.parse(s)); } catch (e) { console.warn("letter", e); } }
  }

  private knock(anew: boolean) {
    if (anew) { this.n++; this.triedSince = Date.now(); this.offer = null; this.drop(); }
    this.knockedAt = Date.now();
    void this.mail({ k: "knock", f: this.id, person: this.person, n: this.n, relay: this.forceRelay });
  }

  private async open(l: Letter) {
    if (l.k === "bye") {
      if (l.f !== this.peer) return;
      if (!l.soon) return this.parted(l.why);
      this.hangUp();
      return this.onMessage({ t: "gone" });
    }
    if (l.k === "knock") {
      if (this.role !== "host") return;
      if (l.f !== this.peer) {
        const taken = this.linked && this.peerPerson !== l.person;
        if (taken) return void this.mail({ k: "full", f: this.id, to: l.f, n: l.n });
        // somebody new, or the same friend on a fresh page: numbering starts over
        this.peer = l.f; this.peerPerson = l.person; this.n = 0;
        this.out = []; this.next = 1; this.sentTo = this.got = 0;
      }
      if (l.n < this.n) return; // an old letter
      if (l.relay) { this.n = l.n; await this.mail({ k: "relay", f: this.id, to: l.f, n: l.n }); return this.up("relay"); }
      if (l.n === this.n) { if (this.offer && !this.linked) void this.mail(this.offer); return; }
      this.n = l.n;
      return this.makeOffer(l.f, l.n);
    }
    if (l.to !== this.id) return;
    if (l.k === "data") {
      if (l.f === this.peer) this.arrived(fromText(l.b));
      return;
    }
    if (l.n !== this.n) return;
    if (l.k === "full") { this.end(); return this.set("waiting", "This table is already taken by somebody else."); }
    if (this.role === "guest" && this.peer !== l.f) {
      const again = !!this.peer;
      this.peer = l.f;
      if (again) { this.out = []; this.next = 1; this.sentTo = this.got = 0; this.onNewHost(); }
    }
    if (l.k === "relay") return this.up("relay");
    if (l.k === "answer" && this.pc?.signalingState === "have-local-offer") return this.pc.setRemoteDescription({ type: "answer", sdp: l.sdp });
    if (l.k === "offer" && !this.offer) {
      this.offer = l;
      this.triedSince = Date.now();
      const pc = this.newLine();
      pc.ondatachannel = (e) => this.channel(e.channel);
      await pc.setRemoteDescription({ type: "offer", sdp: l.sdp });
      await pc.setLocalDescription();
      await gathered(pc);
      if (pc === this.pc) await this.mail({ k: "answer", f: this.id, to: l.f, n: l.n, sdp: pc.localDescription!.sdp });
    }
  }

  // ---- the direct line ----
  private newLine() {
    this.drop();
    if (this.linked) this.set("away"); // the friend knocked anew before this side noticed
    const pc = (this.pc = new RTCPeerConnection(ICE));
    pc.onconnectionstatechange = () => { if (pc === this.pc && (pc.connectionState === "failed" || pc.connectionState === "closed") && this.state === "direct") this.hangUp(); };
    return pc;
  }
  private async makeOffer(to: string, n: number) {
    this.offer = null;
    const pc = this.newLine();
    this.channel(pc.createDataChannel("duel"));
    await pc.setLocalDescription();
    await gathered(pc);
    if (pc !== this.pc) return;
    this.offer = { k: "offer", f: this.id, to, n, sdp: pc.localDescription!.sdp };
    await this.mail(this.offer);
  }
  private channel(dc: RTCDataChannel) {
    this.dc = dc;
    dc.binaryType = "arraybuffer";
    dc.onopen = () => { if (dc === this.dc) this.up("direct"); };
    dc.onclose = () => { if (dc === this.dc && this.state === "direct") this.hangUp(); };
    dc.onmessage = (e) => {
      if (dc !== this.dc) return;
      this.heard = Date.now();
      if (typeof e.data === "string") return void this.open(JSON.parse(e.data));
      // the first byte says whether more of this packet follows
      const b = new Uint8Array(e.data);
      this.parts.push(b.subarray(1));
      if (b[0]) return;
      const whole = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of this.parts) { whole.set(p, at); at += p.length; }
      this.parts = [];
      this.arrived(whole);
    };
  }
  private drop() { const pc = this.pc; this.pc = this.dc = null; this.parts = []; pc?.close(); }
  /** The line stands: whatever the other side hasn't confirmed goes out (again). */
  private up(state: "direct" | "relay") {
    if (state === "relay") this.drop();
    this.heard = this.resentAt = Date.now();
    this.sentTo = this.out.length ? this.out[0][0] - 1 : this.next - 1;
    this.set(state);
    void this.flush(true);
  }
  /** The line is gone, the friend perhaps not. */
  private hangUp() {
    if (this.closed || !this.linked) return;
    this.drop();
    this.offer = null;
    this.set("away");
    if (this.role === "guest") { this.forceRelay = setting("rw.line") === "relay"; this.knock(true); }
  }
  private parted(why?: string) {
    this.drop();
    this.offer = null;
    this.out = [];
    if (this.role === "guest") this.end(); else { this.peer = this.peerPerson = null; this.born = Date.now(); }
    this.state = "waiting";
    this.onMessage({ t: "bye", why });
  }

  // ---- numbered messages ----
  private async flush(evenEmpty = false) {
    if (this.busy || !this.linked || this.closed) return;
    this.busy = true;
    try {
      for (let first = true; this.linked && !this.closed; first = false) {
        const q = this.out.filter(([s]) => s > this.sentTo).slice(0, this.state === "relay" ? 40 : 8);
        if (!q.length && !(first && evenEmpty)) break;
        const state = this.state, dc = this.dc, peer = this.peer;
        const b = await pack({ a: this.got, q });
        if (this.state !== state || this.dc !== dc || this.peer !== peer) continue;
        this.owesAck = false;
        this.said = Date.now();
        if (q.length) this.sentTo = Math.max(this.sentTo, q[q.length - 1][0]);
        if (state === "relay") {
          this.resentAt = Date.now();
          await this.mail({ k: "data", f: this.id, to: peer!, b: toText(b) });
        } else {
          for (let i = 0; i < b.length; i += CHUNK) {
            const part = new Uint8Array(1 + Math.min(CHUNK, b.length - i));
            part[0] = i + CHUNK < b.length ? 1 : 0;
            part.set(b.subarray(i, i + CHUNK), 1);
            dc!.send(part);
          }
          while (dc!.bufferedAmount > 1_000_000 && dc!.readyState === "open") await new Promise((r) => setTimeout(r, 20));
        }
      }
    } catch (e) { console.warn("line", e); if (this.state === "direct") this.hangUp(); }
    finally { this.busy = false; }
  }
  private arrived(b: Uint8Array) {
    const from = this.peer;
    this.reading = this.reading.then(async () => {
      const p = await unpack(b);
      if (from !== this.peer || this.closed) return;
      this.heard = Date.now();
      while (this.out.length && this.out[0][0] <= p.a) { this.out.shift(); this.resentAt = Date.now(); }
      for (const [s, m] of p.q) {
        this.owesAck = true; // also for one we have already: its confirmation got lost
        if (s !== this.got + 1) continue;
        this.got = s;
        try { this.onMessage(m); } catch (e) { console.error(e); }
      }
    }).catch((e) => console.warn("packet", e));
  }
}

/** All the ways to reach this computer are known (or enough of them: a slow answer isn't waited for). */
const gathered = (pc: RTCPeerConnection) => pc.iceGatheringState === "complete" ? Promise.resolve() : new Promise<void>((r) => {
  const t = setTimeout(r, 2500);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); r(); } });
});
