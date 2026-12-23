// 松果：照片撕碎，碎片一片片拼成它；对方把它种进雪里，自己发芽
import { rng, clamp, lerp, smooth, canvas, TAU, D } from './util.js';
import { lch, rgb } from './temper.js';

const PX = 3;
const CX = 238;
export const FLOOR = 668;
const H = 54; const R0 = 21; const ROWS = 10; // 松果的高、最宽处半径（像素）、鳞片层数
const PHOTO = { x: 97, y: 74, w: 282, h: 367.6 };
const COLS = 28; const LINES = 36; const TOTAL = COLS * LINES;
// 一片鳞片从暗到亮六个颜色：色相和浓淡取自照片上对应的那一块，明暗由形状决定
const TONES = [0.25, 0.37, 0.49, 0.61, 0.73, 0.85];
function dye(im, tm, u, v) {
  const x0 = clamp(u - 0.09, 0, 0.82) * im.width; const y0 = clamp(v - 0.06, 0, 0.88) * im.height;
  let sum = 0; const c = [0, 0, 0]; let light = 0; let n = 0;
  for (let y = y0 | 0; y < y0 + im.height * 0.12; y += 2) for (let x = x0 | 0; x < x0 + im.width * 0.18; x += 2) {
    const i = ((y | 0) * im.width + (x | 0)) * 4; const q = [im.data[i], im.data[i + 1], im.data[i + 2]];
    const w = 4 + Math.max(...q) - Math.min(...q); sum += w; n++; light += (q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11) / 255;
    for (let k = 0; k < 3; k++) c[k] += q[k] * w;
  }
  const [, C, h] = lch(c.map((k) => k / sum)); light /= n;
  const own = C > 0.03; const C2 = own ? clamp(lerp(C, tm.C, 0.3), 0.02, 0.17) : Math.max(C, tm.C * 0.35);
  return TONES.map((L, k) => rgb(clamp(L + (light - 0.5) * 0.24 + (own ? 0 : 0.07), 0.17, 0.94), C2 * [0.75, 0.95, 1, 1, 0.85, 0.6][k], own ? h : tm.h1));
}
const grain = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
const SMALL = 0.25; // 种进地里时的大小：比树根还小一点
const AIR = 392; // 收到时悬在眼前的高度
const SNOW = 648; // 雪面
const BUILD = 372; export const DESK = 590; // 碎片在照片中间拼成松果

// 雪地：bump 是种下松果的小雪堆
export function ground(dot, bump, tint, wide = 11) {
  for (let x = -76; x <= 76; x++) {
    const e = Math.sqrt(Math.max(0, 1 - (x / 76) ** 2));
    const hill = bump * Math.exp(-((x / wide) ** 2));
    const top = 5.4 * e + Math.sin(x * 0.7) * 0.6 + Math.sin(x * 0.23 + 1) * 0.9 + hill;
    for (let y = -3 * e; y < top; y++) {
      const k = y > top - 1.6 ? 1.02 : y > top - 4 - hill * 0.3 ? 0.975 : y > 1 ? 0.93 : 0.885;
      dot(CX + 2 + x * PX, FLOOR + 8 - Math.round(y) * PX, tint.map((v) => Math.min(255, v * k)));
    }
  }
}

const PAD = 84; // 松果先画在这张小图上，再按远近缩放
const profile = (v) => R0 * Math.sin(Math.PI * (0.012 + 0.8 * v ** 0.98)) ** 0.8;

export class Cone {
  // front 是整张卡片的画布；没有就是收信人手里那颗封好的松果
  constructor(im, theme, seed, front) {
    this.r = rng(seed + 9);
    this.tm = theme.temper;
    this.t = 0;
    this.wob = 0; this.wv = 0;
    this.y = BUILD; this.x = CX; this.zoom = 1;
    this.open = front ? 0.45 : 0;
    // 鳞片：从底往上、从两边往中间，一片片长出来
    this.plates = [];
    for (let i = 0; i < ROWS; i++) for (const j of i ? [-3, 3, -2, 2, -1, 1, 0] : [0]) { const a = (j + (i % 2 ? 0.5 : 0)) * 0.64; if (Math.abs(a) <= 1.4) this.plates.push({ i, j, a, at: front ? 1e9 : -9 }); }
    [...this.plates].sort((p, q) => q.i - p.i || Math.abs(q.a) - Math.abs(p.a)).forEach((p, n) => { p.rank = n; });
    for (const p of this.plates) { p.got = front ? 0 : 1; p.need = 0; p.dye = dye(im, theme.temper, 0.5 + p.a * 0.3, (p.i + 0.5) / ROWS); }
    this.dark = rgb(0.2, Math.min(0.05, theme.temper.C * 0.6), theme.temper.h1);
    this.order = [...this.plates].sort((p, q) => p.rank - q.rank); this.built = front ? 0 : this.plates.length; this.sent = 0;
    this.heat = 0; this.bump = 0;
    this.stage = front ? 'break' : 'gift';
    this.seeds = []; this.bits = [];
    const d = im.data;
    const pick = () => { const i = ((this.r() * im.width * im.height) | 0) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    this.pick = pick;
    if (front) {
      this.card = canvas(front.width, front.height);
      this.cg = this.card.getContext('2d'); this.cg.drawImage(front, 0, 0);
      const s = canvas(COLS, LINES); const q = s.getContext('2d', { willReadFrequently: true });
      q.drawImage(front, 0, 0, COLS, LINES);
      const c = q.getImageData(0, 0, COLS, LINES).data;
      this.pieces = Array.from({ length: TOTAL }, (_, i) => ({ i, x: PHOTO.x + ((i % COLS) + 0.5) * PHOTO.w / COLS, y: PHOTO.y + (((i / COLS) | 0) + 0.5) * PHOTO.h / LINES, c: [c[i * 4], c[i * 4 + 1], c[i * 4 + 2]], on: true }));
      this.left = TOTAL; this.home = 0;
    } else { this.y = AIR; this.bump = 4; }
  }
  size(w, h, s, ox, oy) {
    this.view = { s, ox, oy };
    const cw = Math.ceil(w / (PX * s)) + 1; const ch = Math.ceil(h / (PX * s)) + 1;
    if (this.buf?.width === cw && this.buf.height === ch) return;
    this.buf = canvas(cw, ch); this.bg = this.buf.getContext('2d');
    this.im = this.bg.createImageData(cw, ch); this.p = new Uint32Array(this.im.data.buffer);
  }
  cell(X, Y, c) {
    const w = this.pad ? PAD : this.buf.width; const h = this.pad ? PAD : this.buf.height; const to = this.pad ?? this.p;
    if (X < 0 || Y < 0 || X >= w || Y >= h) return;
    to[Y * w + X] = (255 << 24) | (Math.min(255, c[2]) << 16) | (Math.min(255, c[1]) << 8) | Math.min(255, c[0]);
  }
  grid(x, y) { const { s, ox, oy } = this.view; return [Math.round(x / PX + ox / (PX * s)), Math.round(y / PX + oy / (PX * s))]; }
  dot(x, y, c) { const [X, Y] = this.grid(x, y); this.cell(X, Y, c); }

  // ---- 撕
  tear(x0, y0, x1, y1) {
    if (this.stage !== 'break' || this.wait > 0) return 0;
    let n = 0;
    const dx = x1 - x0; const dy = y1 - y0; const len = Math.hypot(dx, dy);
    for (const p of this.pieces) {
      if (!p.on) continue;
      const k = clamp(((p.x - x0) * dx + (p.y - y0) * dy) / (len * len || 1), 0, 1);
      const d = Math.hypot(p.x - x0 - dx * k, p.y - y0 - dy * k);
      if (d < 21 + this.r() * 15) { this.snap(p, dx * 5, dy * 5); n++; }
    }
    if (n) this.touched = true;
    return n;
  }
  snap(p, vx, vy) {
    p.on = false; this.left--;
    const w = this.card.width / COLS; const h = this.card.height / LINES;
    this.cg.clearRect(Math.floor((p.i % COLS) * w), Math.floor(((p.i / COLS) | 0) * h), Math.ceil(w) + 1, Math.ceil(h) + 1);
    const r = this.r;
    this.seeds.push({ x: p.x, y: p.y, c: p.c, vx: clamp(vx, -260, 260) * (0.3 + r() * 0.6) + (r() - 0.5) * 120, vy: clamp(vy, -260, 260) * 0.4 - 60 - r() * 90, t: 0, free: 0.16 + r() * 0.42, ph: r() * TAU });
  }
  // ---- 种
  hold(x, y) { this.grab = this.stage === 'gift' && Math.abs(x - this.x) < 100 && y > this.y - H * PX * this.zoom - 40 && y < this.y + 50 ? { dy: this.y - y, dx: this.x - x } : null; return !!this.grab; }
  // 越往下，离得越远，看起来越小
  far(y) { return lerp(1, SMALL, smooth(AIR + 10, FLOOR - 30, y)); }
  drag(x, y) {
    if (!this.grab) return;
    const nx = clamp(x + this.grab.dx, 110, 366); this.wv += (nx - this.x) * 0.05; this.x = nx;
    this.y = clamp(y + this.grab.dy, 230, FLOOR - 26); this.zoom = this.far(this.y);
    if (this.y >= FLOOR - 40) this.plant();
  }
  drop() { if (this.grab && this.y > 470) this.plant(); this.grab = null; }
  plant() { if (this.stage !== 'gift') return; this.stage = 'sink'; this.grab = null; this.s0 = { x: this.x, y: this.y, z: this.zoom }; this.k = 0; }
  poke(v) { this.wv += v; }

  update(dt) {
    this.t += dt;
    this.wv += (-70 * this.wob) * dt; this.wv *= 1 - 3.2 * dt; this.wob += this.wv * dt;
    if (this.stage === 'break' && !(this.wait > 0)) {
      if (this.left < TOTAL * 0.52 && this.left > 0) { // 撕开一半，剩下的自己散
        const live = this.pieces.filter((p) => p.on);
        for (let i = 0; i < Math.ceil(TOTAL * dt * 0.62) && live.length; i++) { const [p] = live.splice((this.r() * live.length) | 0, 1); this.snap(p, 0, 0); this.crumble = true; }
      }
      if (!this.left && !this.seeds.length) { this.stage = 'close'; this.k = 0; this.onclose?.(); }
    }
    for (const s of this.seeds) {
      s.t += dt;
      const early = !s.to && this.left > TOTAL * 0.45; // 照片还没撕开一半，碎片先在空中飘着
      if (s.t < s.free || early) { if (s.t < s.free) s.vy += 210 * dt; else s.vy *= 1 - 5 * dt; s.vx *= 1 - 1.6 * dt; s.x += (s.vx + Math.sin(s.t * 8 + s.ph) * 26) * dt; s.y += s.vy * dt; } else {
        if (!s.to) { // 轮到哪片鳞片，就飞到哪里
          const pl = this.order[Math.min(this.order.length - 1, ((this.sent++ / TOTAL) * this.order.length) | 0)];
          const [px, py] = this.seat(pl); s.pl = pl; pl.need++; const w = Math.max(3, profile((pl.i + 0.35) / ROWS) * 0.6 * Math.cos(pl.a)); s.to = [this.x + (px + (this.r() - 0.5) * w) * PX, this.y + (py + (this.r() - 0.5) * 8) * PX]; s.tone = 2 + ((this.r() * 3) | 0); s.from = [s.x, s.y]; s.dur = 0.42 + this.r() * 0.4; s.arc = (this.r() - 0.5) * 110;
        }
        s.k = clamp((s.t - s.free) / s.dur, 0, 1); const e = s.k * s.k * (3 - 2 * s.k);
        s.x = lerp(s.from[0], s.to[0], e) + Math.sin(s.k * Math.PI) * s.arc; s.y = lerp(s.from[1], s.to[1], e) - Math.sin(s.k * Math.PI) * 26;
        if (s.k >= 1) { s.done = true; this.home++; s.pl.land = (s.pl.land ?? 0) + 1; if (s.pl.at > this.t) { s.pl.at = this.t; this.onseed?.(); } }
      }
    }
    if (this.seeds.length) this.seeds = this.seeds.filter((s) => !s.done);
    if (this.stage === 'close') {
      this.k += dt / 1.3; this.open = 0.45 * (1 - smooth(0.1, 0.9, this.k));
      if (this.k >= 1) { this.stage = 'fall'; this.vy = 0; }
    }
    if (this.stage === 'fall') { // 拼好了，落到桌面上轻轻弹一下
      this.vy += 1500 * dt; this.y += this.vy * dt;
      if (this.y >= DESK) { this.y = DESK; if (this.vy > 170) { this.vy *= -0.3; this.wv += 2; this.onbump?.(); } else { this.stage = 'shut'; this.onshut?.(); } }
    }
    if (this.stage === 'gift' && !this.grab) {
      this.zoom = lerp(this.zoom, 1, 1 - Math.exp(-6 * dt)); this.x = lerp(this.x, CX, 1 - Math.exp(-6 * dt)); this.y = lerp(this.y, AIR + Math.sin(this.t * 1.7) * 7, 1 - Math.exp(-6 * dt)); }
    if (this.stage === 'sink') { // 先飞远、落到雪面，再陷进去，雪盖上来
      this.k = Math.min(1, this.k + dt / 1.5);
      const a = clamp(this.k / 0.46, 0, 1); const e = a * a * (3 - 2 * a); const b = smooth(0.5, 0.86, this.k);
      this.x = lerp(this.s0.x, CX + 3, e);
      this.zoom = lerp(this.s0.z, SMALL, 1 - (1 - a) ** 2);
      this.y = lerp(this.s0.y, SNOW, e) - Math.sin(a * Math.PI) * 34 * clamp((this.s0.z - SMALL) * 1.6, 0.25, 1) + b * 32;
      this.bump = lerp(4, 9, smooth(0.6, 1, this.k));
      if (a >= 1 && !this.puffed) { this.puffed = true; for (let i = 0; i < 26; i++) this.bits.push({ x: CX + (this.r() - 0.5) * 36, y: SNOW - 2, vx: (this.r() - 0.5) * 130, vy: -40 - this.r() * 95, g: 330, life: 0.9, c: this.tm.snow }); this.onland?.(); }
      if (this.k >= 1) { this.stage = 'grow'; }
    }
    if (this.stage === 'grow') { // 种下以后自己发芽：雪堆化开，冒出小芽
      this.heat = Math.min(1, this.heat + dt / 1.5);
      this.bump = lerp(9, 1.5, smooth(0.1, 0.9, this.heat));
      if (this.r() < dt * 16) this.bits.push({ x: CX + (this.r() - 0.5) * 60, y: FLOOR - 20 - this.r() * 12, vx: (this.r() - 0.5) * 16, vy: -22 - this.r() * 26, g: -6, life: 1.2, c: this.r() < 0.5 ? this.pick() : [250, 251, 252] });
      if (this.heat >= 1) { this.stage = 'born'; this.onborn?.(); }
    }
    for (const b of this.bits) { b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < FLOOR + 6);
  }

  seat({ i, a }) { // 鳞片相对松果底部中心的位置（像素）
    const v = (i + 0.35) / ROWS; const rad = profile(v); const tall = H * (1 + 0.1 * this.open);
    return [rad * Math.sin(a) * (0.93 + 0.27 * this.open), -(1 - v) * tall + 2 - Math.abs(Math.sin(a)) * 1.4 - this.open * 1.4];
  }
  sprite() { // 单独一颗松果，贴在卡片上用
    const c = canvas(PAD, PAD); const q = c.getContext('2d'); const im = q.createImageData(PAD, PAD);
    const wob = this.wob; this.wob = 0; new Uint32Array(im.data.buffer).set(this.bake()); this.wob = wob;
    q.putImageData(im, 0, 0); return c;
  }
  scales(cx, base) { this.stamp(this.bake(), PAD >> 1, PAD - 6, cx, base, this.zoom); }
  bake() {
    const o = this.open; const tall = H * (1 + 0.1 * o); const X0 = PAD >> 1; const Y0 = PAD - 6;
    this.pad = this.padBuf ??= new Uint32Array(PAD * PAD); this.pad.fill(0);
    const lean = (y) => Math.round(this.wob * (Y0 - y) * 0.09);
    const per = TOTAL / this.plates.length; // 一片鳞片由十几片碎片拼满
    const ready = this.plates.filter((p) => p.at <= this.t);
    for (const p of ready) if (p.need) p.got = p.land >= p.need && this.sent >= TOTAL ? 1 : Math.min(1, p.land / per);
    const top = Math.min(ROWS, ...ready.filter((p) => p.got > 0.85).map((p) => p.i)); // 芯子只长到已经拼好的那一层
    for (let y = 0; y < Math.min(tall - 4, (1 - (top + 0.6) / ROWS) * tall); y++) { const w = profile(1 - y / tall) * 0.82; for (let x = -w; x <= w; x++) this.cell(X0 + Math.round(x) + lean(Y0 - y), Y0 - y, this.dark); }
    for (const pl of ready) { // 从尖到底，下面的鳞片压住上面的
      const { i, j, a } = pl; const rad = profile((i + 0.35) / ROWS); const [dx, dy] = this.seat(pl); const sx = X0 + dx; const sy = Y0 + dy;
      const hw = i ? rad * (0.34 + 0.03 * o) * Math.cos(a) + 1.4 : 3; const hh = 5.4 + 0.2 * o;
      const shade = (n) => pl.dye[clamp(Math.round(n - Math.sin(a) * 0.8 - 0.25), 0, 5)];
      for (let q = Math.floor(-hh - 2); q <= hh * 0.7; q++) for (let p = Math.floor(-hw - 1); p <= hw + 1; p++) {
        const X = Math.round(sx + p); const Y = Math.round(sy + q); const L = lean(Y);
        if (pl.got < 1 && grain(p + i * 9, q + j * 17) > pl.got) continue; // 碎片落到哪，鳞片就长到哪
        const P = Math.abs(p / hw) ** 1.45; const d = P + Math.abs(q / hh) ** 1.8;
        if (d <= 1) {
          const rim = P + Math.abs((q - 1.2) / hh) ** 1.8 > 1 && q < 1;
          this.cell(X + L, Y, shade(rim ? 4.6 : q > 0.5 ? 1.6 : Math.abs(p) < 1.2 && q > -hh * 0.5 && q < -hh * 0.05 ? 4 : 2.9));
        } else if (Math.abs(p / (hw + 1)) ** 1.45 + Math.abs((q + 0.3) / (hh + 1)) ** 1.8 <= 1 && q < 3) this.cell(X + L, Y, this.dark);
      }
    }
    const src = this.pad; this.pad = null;
    return src;
  }
  // 按远近缩放：一格取原图里一小块的平均色，像素大小不变
  stamp(src, X0, Y0, cx, base, z) {
    const [CXp, CYp] = this.grid(cx, base);
    const n = Math.ceil(PAD * z);
    const has = (X, Y) => { const x = X0 + (X + 0.5) / z; const y = Y0 + (Y + 0.5) / z; return x >= 0 && y >= 0 && x < PAD && y < PAD && src[(y | 0) * PAD + (x | 0)] !== 0; };
    for (let Y = -n; Y <= Math.ceil(6 * z); Y++) for (let X = -n; X <= n; X++) {
      if (z > 0.97) { const x = X0 + X; const y = Y0 + Y; if (x < 0 || y < 0 || x >= PAD || y >= PAD) continue; const v = src[y * PAD + x]; if (v) this.cell(CXp + X, CYp + Y, [v & 255, (v >> 8) & 255, (v >> 16) & 255]); continue; }
      let a = 0; let R = 0; let G = 0; let B = 0; let all = 0;
      for (let y = Math.floor(Y0 + Y / z); y < Y0 + (Y + 1) / z; y++) for (let x = Math.floor(X0 + X / z); x < X0 + (X + 1) / z; x++) {
        all++; if (x < 0 || y < 0 || x >= PAD || y >= PAD) continue;
        const v = src[y * PAD + x]; if (!v) continue; a++; R += v & 255; G += (v >> 8) & 255; B += (v >> 16) & 255;
      }
      if (a < all * 0.5) continue;
      const edge = !has(X - 1, Y) || !has(X + 1, Y) || !has(X, Y - 1);
      const m = z < 0.6 ? (edge ? 0.6 : ((X + Y * 2) & 3) === 0 ? 0.74 : 1.2) : edge ? 0.7 : 1.06; // 变小以后，用明暗点出鳞片
      this.cell(CXp + X, CYp + Y, [R / a * m, G / a * m, B / a * m]);
    }
  }
  sprout() { // 雪化开，冒出一点小芽
    const k = smooth(0.25, 1, this.heat); if (!k) return;
    const [X, Y] = this.grid(CX + 3, this.y - H * PX * this.zoom + 3); const n = Math.round(2 + 9 * k);
    const [, , a, b, c] = this.tm.ramp;
    for (let i = 0; i < n; i++) this.cell(X, Y - i, a);
    for (const d of [-1, 1]) for (let i = 1; i <= 1 + 4 * k; i++) { this.cell(X + d * i, Y - n - Math.round(i * 0.7) + 1, d < 0 ? c : b); this.cell(X + d * i, Y - n - Math.round(i * 0.7) + 2, b); if (k > 0.6 && i < 4) this.cell(X + d * i, Y - n + 5 - i, c); }
  }
  draw(g, W, HH) {
    const { s, ox, oy } = this.view;
    const design = (dpr) => g.transform(s, 0, 0, s, ox, oy);
    if (this.card && this.left && !(this.wait > 0)) {
      g.save(); design();
      const whole = this.left / TOTAL;
      g.save(); g.shadowColor = `rgba(30,32,38,${0.2 * whole})`; g.shadowBlur = 24; g.shadowOffsetY = 10; g.drawImage(this.card, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h); g.restore();
      g.restore();
    }
    this.p.fill(0);
    const snowy = ['gift', 'sink', 'grow', 'born'].includes(this.stage);
    const under = this.stage === 'grow' || this.stage === 'born' || (this.stage === 'sink' && this.k > 0.46); // 落到雪面以后，雪在前面
    if (!snowy && this.built !== undefined) { // 影子：离桌面越近越实
      const near = this.stage === 'break' || this.stage === 'close' ? 0 : clamp((this.y - BUILD) / (DESK - BUILD), 0, 1);
      g.save(); design(); g.translate(CX, DESK + 2); g.scale(1, 0.09); const q = g.createRadialGradient(0, 0, 0, 0, 0, 84); q.addColorStop(0, 'rgba(30,32,38,.36)'); q.addColorStop(1, 'rgba(30,32,38,0)'); g.fillStyle = q; g.globalAlpha = near; g.fillRect(-90, -90, 180, 180); g.restore();
    }
    const snow = () => { if (this.stage !== 'born') ground((x, y, c) => this.dot(x, y, c), this.bump, this.tm.snow); };
    if (snowy && !under) {
      snow(); // 落点的影子：松果越近雪面，影子越小越深
      const w = lerp(15, 5, smooth(1, SMALL, this.zoom)); const dark = lerp(0.95, 0.78, smooth(1, SMALL, this.zoom)); const bw = this.buf.width;
      for (let i = Math.ceil(-w); i <= w; i++) { const [X, Y] = this.grid(this.x + i * PX, SNOW + 4); const t = 1.6 * Math.sqrt(Math.max(0, 1 - (i / w) ** 2)); for (let j = Math.round(-t); j <= t; j++) { const n = (Y + j) * bw + X; const v = this.p[n]; if (v && X >= 0 && X < bw) this.p[n] = (255 << 24) | (((v >> 16) & 255) * dark << 16) | (((v >> 8) & 255) * dark << 8) | ((v & 255) * dark); } }
    }
    this.scales(this.x, this.y);
    if (under) { const [, Y] = this.grid(0, FLOOR + 8); this.p.fill(0, Math.max(0, Y) * this.buf.width); snow(); }
    if (this.stage === 'grow') this.sprout();
    for (const l of this.seeds) { // 碎片：飞近时变小，颜色融进它要变成的那片鳞片
      const [X, Y] = this.grid(l.x, l.y); const n = (l.k ?? 0) > 0.55 ? 2 : 3; const e = smooth(0.45, 1, l.k ?? 0);
      const c = l.pl ? l.c.map((v, i) => lerp(v, l.pl.dye[l.tone][i], e)) : l.c;
      for (let i = 0; i < n * n; i++) this.cell(X + (i % n) - 1, Y + ((i / n) | 0) - 1, c);
    }
    for (const b of this.bits) this.dot(b.x, b.y, b.c);
    this.bg.putImageData(this.im, 0, 0);
    const u = PX * s;
    g.save(); g.imageSmoothingEnabled = false; g.drawImage(this.buf, 0, 0, this.buf.width * u, this.buf.height * u); g.restore();
  }
}
