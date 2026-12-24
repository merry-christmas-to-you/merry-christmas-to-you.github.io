// 圣诞树：每一帧直接往一张很小的图上写像素，再放大，所以边缘永远是干净的方块
import { rng, clamp, lerp, smooth, canvas, TAU, D, CARD } from './util.js?v=67e3d1cc14';
import { lum } from './art.js?v=67e3d1cc14';
import { decorate } from './xmas.js?v=67e3d1cc14';
import { ground } from './cone.js?v=67e3d1cc14';

export const PX = 3; // 一个像素等于 3 个设计单位
const GROUND = 668;
const COUNT = 1950;
const LITTER = 46;

// 一小簇松针：1 本色 2 暗一点 3 亮一点
const SPRAY = ['..3..', '1.1.1', '.111.', '12121', '..2..'];
const SMALL = ['11', '12'];
const TINY = ['1'];
const cells = (rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' ? [] : [[x - (row.length >> 1), y - (rows.length >> 1), +c]])));
const DOT = cells(['1']);
const BULB = cells(['3', '1']);
const BALLS = [['31', '12'], ['.11.', '1431', '1112', '.22.'], ['..1..', '.131.', '14311', '11112', '.122.']].map(cells);
const STAR = cells(['.....3.....', '.....3.....', '....331....', '....331....', '33333311111', '.333311112.', '..3331112..', '...33112...', '..3311122..', '..311.222..', '.33.....22.']);
// 礼物盒：p 包装纸 q 暗面 h 亮边 t 丝带 u 丝带暗面，脚底对齐
const BOXES = [
  ['...tt.tt...', '..t..t..t..', '...ttttt...', 'hhhhhthhhhh', 'ppppptpppqq', '.ppppupppq.', '.ppppupppq.', '.ttttutttu.', '.ppppupppq.', '.ppppupppq.', '.ppppuqqqq.'],
  ['....tt.tt....', '.....ttt.....', 'hhhhhhthhhhhh', 'pppppptpppqqq', '.pppppupppqq.', '.pppppupppqq.', '.pppppuqqqqq.'],
].map((rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' ? [] : [[x - (row.length >> 1), y - rows.length + 1, c]]))));
function turns(rows) {
  const a = cells(rows);
  const rot = (l) => l.map(([x, y, c]) => [-y, x, c]);
  const b = rot(a); const c = rot(b); const d = rot(c);
  // 转过去以后，暗面还是要朝下
  return [a, b, c, d].map((l) => l.map(([x, y, k]) => [x, y, k === 1 ? 1 : x + y > 1 ? 2 : x + y < -1 ? 3 : 1]));
}

// 五层松枝：[上沿, 下沿, 半宽]
const CX = 238;
const TIERS = [[258, 338, 56], [304, 406, 92], [362, 472, 124], [424, 540, 154], [488, 610, 184]];
// 某一层上、绕树一圈 a、从里到外 q 的位置。枝梢有长有短，正面的略低
function spot(n, a, q, ph) {
  const [y0, y1, w] = TIERS[n];
  const tip = 0.86 + 0.14 * Math.cos(a * (5 + n) + ph + n);
  const half = w * (0.1 + 0.9 * Math.pow(q, 0.9)) * tip;
  return [CX + Math.sin(a) * half, lerp(y0, y1, q) + Math.cos(a) * 9 * q - Math.abs(Math.sin(a)) * 7 * q + (tip - 0.86) * 34 * q];
}

// 树的高度：先是小芽，再不停地往上长。树干、枝条、松针都只看这个高度，所以永远接得上
const FULL = 410;
const TOP = 672 - FULL;
const tall = (t) => 42 * smooth(-1.4, -0.3, t) + (FULL - 42) * smooth(-0.9, 4.5, t);
const NODE = TIERS.map(([a, b]) => lerp(a, b, 0.5) - 4); // 每层枝条从树干哪里长出来

export class Tree {
  constructor(im, theme, seed, pieces, front) {
    this.r = rng(seed + 1);
    this.t = 0;
    this.theme = theme;
    this.shape = turns(SPRAY);
    this.small = [cells(SMALL)];
    this.tiny = [cells(TINY)];
    this.grown = false;
    this.wind = 0;
    this.tm = theme.temper;
    this.front = front;
    this.build(im, pieces);
  }
  build(im, pieces) {
    const r = this.r;
    const colors = [];
    for (let i = 0; i < im.data.length; i += 4 * 3) colors.push([im.data[i], im.data[i + 1], im.data[i + 2]]);
    colors.sort((a, b) => lum(a) - lum(b));
    const ph = this.ph = r() * TAU;
    const area = TIERS.map(([a, b, w]) => (b - a) * w);
    const sum = area.reduce((a, b) => a + b);
    this.leaves = [];
    for (let i = 0; i < COUNT; i++) {
      let k = r() * sum; let n = 0;
      while (k > area[n]) k -= area[n++];
      const q = Math.sqrt(r()); const a = (r() * 2 - 1) * Math.PI; const deep = 0.72 + 0.28 * Math.sqrt(r());
      const [x0, y] = spot(n, a, q, ph);
      const x = CX + (x0 - CX) * deep;
      const front = Math.cos(a);
      // 每层下沿亮、上沿被上一层遮住；左边迎光
      const light = 0.1 + 0.72 * q * q - 0.2 * Math.sin(a) * q + (front < 0 ? -0.22 : 0.05) + (r() - 0.5) * 0.3;
      this.leaves.push({ hx: x, hy: y, z: front < -0.2 ? -1 : (4 - n) + q * 0.5, q, front, light, tier: n, ph: ph + (x + y) * 0.012, rot: (r() * 4) | 0, state: 'pile', k: 0 });
    }
    // 松针用照片的气质调出来的颜色；亮处积一点雪
    [...this.leaves].sort((a, b) => a.light - b.light).forEach((l, i) => {
      const u = clamp(i / COUNT + (r() - 0.5) * 0.12, 0, 0.999);
      const R = this.tm.ramp; const f = u * (R.length - 1); const n = f | 0;
      l.c = l.q > 0.84 && l.front > -0.2 && r() < 0.3 ? this.tm.snow : R[n].map((v, k) => lerp(v, R[n + 1][k], f - n));
    });
    this.leaves.sort((a, b) => a.z - b.z);
    const from = pieces?.length ? pieces : null;
    this.leaves.forEach((l) => {
      if (!from) { l.state = 'on'; l.x = l.hx; l.y = l.hy; l.now = l.c; return; }
      l.state = 'grow'; l.n = l.tier; l.u = r(); l.fresh = this.tm.ramp[clamp(2 + (l.light * 3 | 0), 2, 4)]; l.turn = 3.4 + r() * 1.5; l.now = l.fresh; l.k = 0;
    });
    this.litter = Array.from({ length: LITTER }, (_, i) => {
      const gx = r() < 0.15 ? 34 + r() * 408 : 250 + (r() + r() + r() - 1.5) * 260;
      const p = from?.[(i * 7) % from.length];
      const c = colors[(r() * colors.length) | 0];
      return { sx: p?.x ?? gx, sy: p?.y ?? GROUND, sc: p?.c ?? c, c, x: gx, y: GROUND + (r() + r() - 0.8) * 9, rot: (r() * 4) | 0, t0: 2.5 + r() * 2.3 };
    });
    this.wood = [];
    const push = (n, pts, w0, w1) => this.wood.push({ n, pts, w0, w1 });
    TIERS.forEach((_, n) => {
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6 - 0.5) * 2.9 + (r() - 0.5) * 0.2;
        const [x, y] = spot(n, a, 0.9, ph);
        const y0 = NODE[n];
        push(n, [[CX, y0], [lerp(CX, x, 0.55), lerp(y0, y, 0.45) + 3], [x, y]], 4 + n * 1.3, 3);
      }
    });
    Object.assign(this, decorate(im, r, (n, a, q) => spot(n, a, q, ph), this.tm));
  }
  skip() { this.t = 9; for (const l of this.leaves) { l.k = 1; if (l.state !== 'on') { l.state = 'on'; l.x = l.hx; l.y = l.hy; l.now = l.c; } } this.grown = true; }

  size(w, h, s, ox, oy) {
    this.view = { s, ox, oy };
    const cw = Math.ceil(w / (PX * s)) + 1;
    const ch = Math.ceil(h / (PX * s)) + 1;
    if (this.buf?.width === cw && this.buf.height === ch) return;
    this.buf = canvas(cw, ch);
    this.bg = this.buf.getContext('2d');
    this.im = this.bg.createImageData(cw, ch);
    this.p = new Uint32Array(this.im.data.buffer);
  }

  blow(x, y, vx, vy) {
    const sp = Math.hypot(vx, vy);
    if (sp < 90 || !this.grown || this.gathering) return 0;
    let n = 0;
    for (const l of this.leaves) {
      if (l.state !== 'on') continue;
      const d = Math.hypot(l.x - x, l.y - y);
      if (d > 56 || Math.random() > (1 - d / 56) * 0.68) continue;
      this.loose(l, clamp(vx, -900, 900) * (0.25 + Math.random() * 0.4), clamp(vy, -900, 900) * (0.2 + Math.random() * 0.3) - 40);
      n++;
    }
    for (const b of this.balls) { const d = Math.hypot(b.x - x, b.y - y); if (d < 34) { b.v += clamp(vx, -700, 700) * 0.012 * (1 - d / 50); if (this.t - b.hit > 0.35) { b.hit = this.t; this.onring?.(b.note); } } }
    this.wind = clamp(this.wind + vx * 0.0006, -2.2, 2.2);
    this.quiet = 0;
    return n;
  }
  loose(l, vx, vy) { l.state = 'fall'; l.vx = vx; l.vy = vy; l.ph2 = Math.random() * TAU; l.floor = GROUND + (Math.random() - 0.35) * 12; }
  bare() { return this.leaves.reduce((n, l) => n + (l.state !== 'on'), 0) / COUNT; }

  // 所有叶子飞回去，拼成原来那张照片
  gather() {
    this.gathering = 0;
    const cols = 44;
    const rows = Math.ceil(COUNT / cols);
    const c = canvas(cols, rows);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(this.front, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const order = [...this.leaves].sort((a, b) => a.y - b.y);
    for (let y = 0; y < rows; y++) order.slice(y * cols, (y + 1) * cols).sort((a, b) => a.x - b.x).forEach((l, x) => {
      const i = (y * cols + x) * 4;
      Object.assign(l, { state: 'gather', sx: l.x, sy: l.y, sc: l.now, gc: [d[i], d[i + 1], d[i + 2]], gx: CARD.x + ((x + 0.5) / cols) * CARD.w, gy: CARD.y + ((y + 0.5) / rows) * CARD.h, t0: Math.random() * 0.9, curl: (Math.random() - 0.5) * 240, dur: 1.5 + Math.random() * 0.5 });
    });
  }

  // 第 n 层现在长开了多少。最上面一层就是树梢，跟着树尖一起往上走；下面几层等树尖过去了才往外伸
  reach(n) {
    const h = tall(this.t);
    if (!n) return clamp((h - 26) * 0.0062, 0, 1);
    const from = 672 - NODE[n] + 6;
    return clamp((h - from) / (FULL - from), 0, 1) ** 0.72;
  }
  // 长成后在 (x, y) 的一点，现在该在哪里。嫩枝先往上翘，长长了才慢慢压下来
  now(n, x, y, e) {
    const dx = (x - CX) * e;
    if (!n) return [CX + dx, 672 - tall(this.t) + (y - TOP) * Math.min(1, e * 1.7)]; // 树苗瘦长一点
    return [CX + dx, NODE[n] + (y - NODE[n]) * e - Math.abs(dx) * 0.5 * (1 - e)];
  }

  update(dt, regrow) {
    const was = this.t; this.t += dt;
    if (!this.grown) { for (const b of this.balls) if (was < b.t0 && b.t0 <= this.t) this.onhang?.(b.note); for (const f of this.gifts) if (was < f.t0 + 0.5 && f.t0 + 0.5 <= this.t) this.onbox?.(); }
    this.wind *= 1 - 1.1 * dt;
    if (!this.grown && this.t > 7.2) { this.grown = true; for (const l of this.leaves) if (l.state === 'grow') { l.state = 'on'; l.now = l.c; } this.ongrown?.(); }
    if (this.gathering != null) { this.gathering += dt; if (this.gathering > 2.9 && !this.gone) { this.gone = true; this.ongather?.(); } }
    this.quiet = (this.quiet ?? 0) + dt;
    if (this.grown && this.gathering == null && Math.random() < dt * 0.7) { const l = this.leaves[(Math.random() * COUNT) | 0]; if (l.state === 'on') { this.loose(l, 12, 0); l.solo = true; } }
    for (const b of this.balls) { b.v += (-26 * b.a + this.wind * 3) * dt; b.v *= 1 - 1.6 * dt; b.a += b.v * dt; }
    const E = this.grown ? null : TIERS.map((_, n) => this.reach(n));
    for (const l of this.leaves) {
      if (l.state === 'grow') {
        const e = E ? E[l.n] : 1; const h = (GROUND - l.hy) / 420;
        const [x, y] = this.now(l.n, l.hx, l.hy, e);
        l.x = x + (Math.sin(this.t * 1.15 + l.ph) * 1.9 + this.wind * 9) * h * e; l.y = y + Math.sin(this.t * 1.6 + l.ph * 1.7) * 1.1 * h * e;
        const want = e > 0.015 && l.u < 0.08 + 0.92 * e ** 1.4 ? 1 : 0; if (l.k < want) l.k = Math.min(1, l.k + dt * 1.8);
        const c = smooth(0, 0.9, this.t - l.turn); l.now = c >= 1 ? l.c : l.fresh.map((v, i) => lerp(v, l.c[i], c));
        if (e >= 1 && l.k >= 1 && c >= 1 && tall(this.t) >= FULL) { l.state = 'on'; l.now = l.c; }
      } else if (l.state === 'on') {
        const h = (GROUND - l.hy) / 420;
        l.x = l.hx + (Math.sin(this.t * 1.15 + l.ph) * 1.9 + this.wind * 9) * h;
        l.y = l.hy + Math.sin(this.t * 1.6 + l.ph * 1.7) * 1.1 * h;
        if (l.k < 1) l.k = Math.min(1, l.k + dt * 1.6);
      } else if (l.state === 'fall') {
        l.vy += 120 * dt; l.vx *= 1 - 0.9 * dt; l.vy *= 1 - 1.7 * dt;
        l.x += (l.vx + Math.sin(this.t * 3 + l.ph2) * 34) * dt;
        l.y += l.vy * dt;
        if (Math.random() < dt * 5) l.rot = (l.rot + 1) & 3;
        if (l.y > l.floor) { l.y = l.floor; l.state = 'ground'; l.rest = 0; }
      } else if (l.state === 'ground') {
        l.rest += dt;
        if ((regrow || l.solo) && l.rest > 2.5 && this.quiet > 2.5 && Math.random() < dt * 0.9) { l.state = 'on'; l.k = 0; l.solo = false; }
      } else if (l.state === 'gather') {
        const k = clamp((this.gathering - l.t0) / l.dur, 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        l.x = lerp(l.sx, l.gx, e) + Math.sin(k * Math.PI) * l.curl;
        l.y = lerp(l.sy, l.gy, e) - Math.sin(k * Math.PI) * 60;
        l.now = l.sc.map((v, i) => lerp(v, l.gc[i], e));
      }
    }
  }

  put(shape, x, y, c) {
    const { width: w, height: h } = this.buf;
    const { s, ox, oy } = this.view;
    const X = Math.round(x / PX + ox / (PX * s));
    const Y = Math.round(y / PX + oy / (PX * s));
    const pack = (k) => (255 << 24) | (Math.min(255, c[2] * k) << 16) | (Math.min(255, c[1] * k) << 8) | Math.min(255, c[0] * k);
    const tone = [0, pack(1), pack(0.8), pack(1.12), 0xffffffff];
    for (const [i, j, k] of shape) {
      const px = X + i; const py = Y + j;
      if (px >= 0 && py >= 0 && px < w && py < h) this.p[py * w + px] = tone[k];
    }
  }
  // 从一根小芽一直长成树干：同一根茎，越长越高、越来越粗，从下往上变成木头
  stem() {
    const t = this.t; const full = FULL; const h = tall(t);
    if (h < 3) return;
    const g = h / full; const { s, ox, oy } = this.view; const { width: bw, height: bh } = this.buf;
    const base = lerp(676 - (5.4 + this.bump) * 3 + 3, 672, smooth(0.12, 0.5, g));
    const R = this.tm.ramp; const W = this.theme.wood; const rows = Math.round(h / PX);
    const at = (i) => { const y = base - i * PX; return [(CX + 1 - g + this.wind * 4 * clamp((GROUND - y) / 420, 0, 1) ** 2) / PX + ox / (PX * s), Math.round(y / PX + oy / (PX * s))]; };
    const dot = (x, y, c, m = 1) => { if (x >= 0 && y >= 0 && x < bw && y < bh) this.p[y * bw + x] = (255 << 24) | (Math.min(255, c[2] * m) << 16) | (Math.min(255, c[1] * m) << 8) | Math.min(255, c[0] * m); };
    for (let i = 0; i <= rows; i++) {
      const U = (i * PX) / full; const [cx, Y] = at(i);
      const wd = (lerp(27, 4, Math.min(1, U) ** 0.7) + 13 * Math.max(0, 1 - i / 8) ** 2) * g ** 1.25 * Math.min(1, (1 - i / rows) * 6 + 0.3);
      const half = Math.max(0.5, wd / PX / 2); const old = smooth(0.1, 0.42, g - U * 0.55); const c = R[2].map((v, k) => lerp(v, W[k], old));
      for (let q = Math.round(cx - half); q < Math.round(cx + half) || q === Math.round(cx - half); q++) {
        const side = (q + 0.5 - cx) / half; const grain = ((q * 7 + (Y >> 2) * 13) % 5) === 0 ? 0.12 * old : 0;
        dot(q, Y, c, half < 0.8 ? 1.1 : (side < -0.35 ? 1.45 : side < 0.3 ? 1.12 : 0.76) + grain);
      }
    }
    const keep = 1 - smooth(46, 84, h); // 芽尖上的两片嫩叶，被长出来的松针慢慢盖住
    for (let k = 0; k < 5 && keep > 0; k++) {
      const row = rows - k * 9 - 1; if (k && row < 9) break;
      const len = Math.round((k ? 6 * smooth(9, 26, row) * (1 - k * 0.08) : 1 + 4 * smooth(-1.1, -0.3, t) + 2 * smooth(0.2, 1, t)) * keep); const [cx, Y] = at(row); const X = Math.round(cx - 0.5);
      for (const d of [-1, 1]) for (let i = 1; i <= len; i++) { const y = Y - Math.round(i * 0.7); dot(X + d * i, y, R[d < 0 ? 4 : 3]); dot(X + d * i, y + 1, R[3]); if (len > 3 && i > 1 && i < len) dot(X + d * i, y - 1, R[d < 0 ? 5 : 4]); }
    }
  }
  limb(b, fade) {
    const e = this.grown ? 1 : this.reach(b.n);
    if (e < 0.04 || fade >= 1) return;
    const k = 1; const P = this.grown ? b.pts : b.pts.map(([x, y]) => this.now(b.n, x, y, e));
    const { width: w, height: h } = this.buf;
    const { s, ox, oy } = this.view;
    const total = P.length - 1;
    const steps = Math.ceil(P.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0) / 1.6);
    const W = this.theme.wood.map((v, q) => lerp(this.tm.ramp[2][q], v, smooth(0.15, 0.6, e))); // 新枝也是先嫩后老
    for (let i = 0; i <= steps * k; i++) {
      const u = (i / steps) * total;
      const n = Math.min(total - 1, u | 0);
      const f = u - n;
      // 过三点取平滑的曲线
      const [p0, p1, p2, p3] = [P[Math.max(0, n - 1)], P[n], P[n + 1], P[Math.min(total, n + 2)]];
      const cr = (a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * f + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * f * f + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * f * f * f);
      const y = cr(1);
      const x = cr(0) + this.wind * 4 * clamp((GROUND - y) / 420, 0, 1) ** 2;
      const wd = lerp(b.w0, b.w1, Math.pow(i / steps, 0.7)) * (0.35 + 0.65 * e) * (i > steps - 14 ? 0.6 : 1);
      const half = Math.max(0.5, wd / PX / 2);
      const cx = x / PX + ox / (PX * s);
      const Y = Math.round(y / PX + oy / (PX * s));
      for (let q = Math.round(cx - half); q < Math.round(cx + half) || q === Math.round(cx - half); q++) {
        if (q < 0 || Y < 0 || q >= w || Y >= h) continue;
        const side = (q + 0.5 - cx) / half;
        const grain = ((q * 7 + (Y >> 2) * 13) % 5) === 0 ? 0.12 : 0;
        const m = (side < -0.35 ? 1.45 : side < 0.3 ? 1.12 : 0.76) + grain;
        this.p[Y * w + q] = (255 << 24) | (Math.min(255, W[2] * m) << 16) | (Math.min(255, W[1] * m) << 8) | Math.min(255, W[0] * m);
      }
    }
  }
  draw(g, W, H, alpha = 1) {
    this.p.fill(0);
    const gone = this.gathering != null ? smooth(0.2, 1.4, this.gathering) : 0;
    const still = (l) => l.state === 'on' || (l.state === 'grow' && l.k > 0);
    const leaf = (l) => this.put(still(l) && l.k < 0.35 ? this.tiny[0] : still(l) && l.k < 0.7 ? this.small[0] : this.shape[l.rot], l.x, l.y, l.now);
    for (const l of this.leaves) if (still(l) && l.z < 0) leaf(l);
    this.ground(gone);
    if (gone < 1) this.stem();
    if (gone < 0.5) for (const b of this.wood) this.limb(b, gone);
    for (const l of this.litter) {
      if (gone > 0.6) break;
      if (this.t < l.t0) continue;
      const k = smooth(0, 1.2, this.t - l.t0);
      this.put(this.shape[l.rot], lerp(l.sx, l.x, k), lerp(l.sy, l.y, k), k > 0.5 ? l.c : l.sc);
    }
    for (const l of this.leaves) if (still(l) && l.z >= 0) leaf(l);
    this.trim(gone);
    this.presents(gone);
    for (const l of this.leaves) if (l.state !== 'on' && l.state !== 'grow') leaf(l);
    this.bg.putImageData(this.im, 0, 0);
    const u = PX * this.view.s;
    g.save();
    g.globalAlpha = alpha;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.buf, 0, 0, this.buf.width * u, this.buf.height * u);
    this.shine(g, gone);
    g.restore();
  }
  // 树下的雪和礼物
  ground(gone) { if (gone < 0.6) ground((x, y, c) => this.put(DOT, x, y, c), this.bump = 9 * (1 - smooth(-1.4, 0.9, this.t)), this.tm.snow); }
  presents(gone) {
    if (gone > 0.6) return;
    for (const f of this.gifts) {
      const k = this.t - f.t0; if (k < 0) continue;
      const y = f.y - Math.abs(Math.sin(Math.min(1, k * 1.8) * Math.PI)) * 16;
      const tint = { p: f.paper, q: f.paper.map((v) => v * 0.78), h: f.paper.map((v) => lerp(v, 255, 0.25)), t: f.tie, u: f.tie.map((v) => v * 0.8) };
      for (const [i, j, c] of BOXES[f.kind]) this.put(DOT, f.x + i * PX, y + j * PX, tint[c]);
    }
  }
  // 灯串、彩球、星星：最后才挂上去；叶子被扫掉也还挂在枝上
  trim(gone) {
    const drop = this.gathering ?? 0;
    const fall = (y, k) => y + 900 * Math.max(0, drop - k) ** 2;
    if (drop > 1.3) return;
    const sway = (y) => this.wind * 6 * (GROUND - y) / 420;
    for (const l of this.lights) {
      const k = this.t - l.t0; if (k < 0) continue;
      const y = fall(l.y, l.k * 0.3); if (y > GROUND) continue;
      if (!l.bulb) this.put(DOT, l.x + sway(l.y), y, this.tm.ramp[0].map((v) => v * 0.8));
      else this.put(BULB, l.x + sway(l.y), y + 2, this.lit(l) > 0.5 ? this.tm.glow.map((v) => v * 0.3 + 178) : this.tm.glow.map((v) => v * 0.84));
    }
    for (const b of this.balls) {
      const k = this.t - b.t0; if (k < 0) continue;
      b.x = b.hx + sway(b.hy) + Math.sin(b.a) * 13; b.y = b.hy + 6 - (1 - Math.cos(b.a)) * 8;
      const y = fall(b.y, b.k * 0.3); if (y > GROUND) continue;
      this.put(k < 0.12 ? DOT : k < 0.24 ? BALLS[0] : BALLS[b.big ? 2 : 1], b.x, y, b.c);
    }
    const k = this.t - this.starAt;
    if (k > 0) { const y = fall(246, 0.1); if (y < GROUND) this.put(k < 0.14 ? BALLS[1] : STAR, CX + sway(246), y, this.tm.star); }
  }
  lit(l) { return 0.5 + 0.5 * Math.sin(this.t * 2.1 + l.k * 40); }
  shine(g, gone) {
    const { s, ox, oy } = this.view;
    const glow = (x, y, rad, a) => {
      if (a <= 0.01) return;
      const X = ox + x * s; const Y = oy + y * s; const R = rad * s;
      const q = g.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, `rgba(${this.tm.glow},${a})`); q.addColorStop(1, `rgba(${this.tm.glow},0)`);
      g.fillStyle = q; g.fillRect(X - R, Y - R, R * 2, R * 2);
    };
    const base = g.globalAlpha; g.globalAlpha = base * (1 - gone);
    for (const l of this.lights) if (l.bulb && this.t > l.t0) glow(l.x, l.y + 2, 15, 0.2 + 0.4 * this.lit(l));
    const k = this.t - this.starAt;
    if (k > 0) glow(CX, 246, 62 + 40 * Math.max(0, 1 - k * 1.6), 0.5 + 0.12 * Math.sin(this.t * 1.7) + 0.4 * Math.max(0, 1 - k * 1.6));
    g.globalAlpha = base;
  }
}
