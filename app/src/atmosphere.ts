// The living parts of the duel screen that are not cards: particles for impacts (Particles, drawn over the board) and
// the arena behind it (Arena: the place's picture drifting with the mouse, and dust and embers in the air).
// Purely decorative; both rest when there is nothing to draw, and Motion Reduced/Off switches them off.

interface P { x: number; y: number; vx: number; vy: number; g: number; drag: number; life: number; age: number; size: number; color: string; add: boolean; streak: boolean }
export interface Emit {
  x: number; y: number; n: number; colors: string[];
  speed: number; size?: number; life?: number; gravity?: number; drag?: number;
  /** Direction (radians) and how far around it they spread; all around by default. */
  angle?: number; spread?: number;
  /** Start anywhere in this box around x, y instead of at the point. */
  w?: number; h?: number;
  /** Dust and ash: soft and not glowing. */
  dull?: boolean; delay?: number;
}

export class Particles {
  private cv = document.createElement("canvas");
  private c = this.cv.getContext("2d")!;
  private ps: P[] = [];
  private last = 0;
  constructor(layer: HTMLElement) { this.cv.className = "fx-canvas"; layer.append(this.cv); }
  clear() { this.ps = []; }

  emit(e: Emit) {
    if (e.delay) { const { delay, ...now } = e; setTimeout(() => this.emit(now), delay); return; }
    for (let i = 0; i < e.n && this.ps.length < 700; i++) {
      const a = (e.angle ?? 0) + (Math.random() - 0.5) * (e.spread ?? Math.PI * 2), v = e.speed * (0.35 + Math.random() * 0.9);
      this.ps.push({
        x: e.x + (Math.random() - 0.5) * (e.w ?? 0), y: e.y + (Math.random() - 0.5) * (e.h ?? 0),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: e.gravity ?? 500, drag: e.drag ?? 2.2,
        life: (e.life ?? 600) * (0.6 + Math.random() * 0.7), age: 0, size: (e.size ?? 3) * (0.6 + Math.random() * 0.8),
        color: e.colors[Math.floor(Math.random() * e.colors.length)], add: !e.dull, streak: !e.dull,
      });
    }
    if (!this.last) { this.last = performance.now(); requestAnimationFrame(this.frame); }
  }
  private frame = (t: number) => {
    const dt = Math.min(0.04, Math.max(0, (t - this.last) / 1000)), c = this.c;
    this.last = t;
    if (this.cv.width !== innerWidth || this.cv.height !== innerHeight) { this.cv.width = innerWidth; this.cv.height = innerHeight; }
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    this.ps = this.ps.filter((p) => (p.age += dt * 1000) < p.life);
    for (const p of this.ps) {
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const left = 1 - p.age / p.life;
      c.globalCompositeOperation = p.add ? "lighter" : "source-over";
      c.globalAlpha = p.add ? left : left * 0.55;
      if (p.streak) {
        c.strokeStyle = p.color; c.lineWidth = p.size * left + 0.4; c.lineCap = "round";
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
      } else {
        c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1.6 - left * 0.6), 0, 7); c.fill();
      }
    }
    if (this.ps.length) requestAnimationFrame(this.frame);
    else { this.last = 0; c.clearRect(0, 0, this.cv.width, this.cv.height); }
  };
}

interface Mote { x: number; y: number; z: number; s: number; ember: boolean }
export class Arena {
  private env: HTMLElement;
  private cv: HTMLCanvasElement;
  private motes: Mote[] = [];
  private mx = 0; private my = 0; private px = 0; private py = 0;
  private last = 0;
  constructor(private el: HTMLElement, private active: () => boolean) {
    this.env = el.querySelector(".env")!;
    this.cv = el.querySelector("canvas")!;
    addEventListener("pointermove", (e) => { this.mx = e.clientX / innerWidth - 0.5; this.my = e.clientY / innerHeight - 0.5; }, { passive: true });
    for (let i = 0; i < 46; i++) this.motes.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, s: Math.random() * 7, ember: i % 4 === 0 });
    this.loop();
  }
  private loop = () => {
    if (!this.active() || document.hidden) {
      if (this.last) { this.env.style.transform = ""; this.cv.getContext("2d")!.clearRect(0, 0, this.cv.width, this.cv.height); }
      this.last = 0;
      setTimeout(this.loop, 400);
      return;
    }
    const t = performance.now(), dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0;
    this.last = t;
    // the picture breathes slowly and leans away from the mouse: depth
    this.px += (this.mx - this.px) * Math.min(1, dt * 3); this.py += (this.my - this.py) * Math.min(1, dt * 3);
    this.env.style.transform = `translate(${(-this.px * 26 + Math.sin(t / 9000) * 8).toFixed(2)}px,${(-this.py * 18).toFixed(2)}px) scale(${(1.07 + Math.sin(t / 13000) * 0.02).toFixed(4)})`;
    const w = this.el.clientWidth, h = this.el.clientHeight, c = this.cv.getContext("2d")!;
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    c.clearRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    for (const m of this.motes) {
      m.y -= dt * 0.022 * m.z * (m.ember ? 2 : 1);
      m.x += dt * 0.012 * Math.sin(t / 2600 + m.s) + dt * 0.006 * m.z;
      if (m.y < -0.03) { m.y = 1.03; m.x = Math.random(); }
      if (m.x > 1.03) m.x = -0.03;
      const tw = 0.5 + 0.5 * Math.sin(t / (m.ember ? 500 : 1600) + m.s * 3);
      const x = (m.x - this.px * 0.03 * m.z) * w, y = m.y * h, r = (m.ember ? 1.5 : 1.9) * m.z;
      c.fillStyle = m.ember ? "#ffb060" : "#cfdcec";
      c.globalAlpha = (m.ember ? 0.65 : 0.3) * m.z * (0.35 + 0.65 * tw);
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.globalAlpha *= 0.22;
      c.beginPath(); c.arc(x, y, r * 3.4, 0, 7); c.fill();
    }
    requestAnimationFrame(this.loop);
  };
}
