// 很小的图片压缩：8×8 余弦变换 + 自适应算术编码，没有文件头。一张照片一千六七百字节，装得进二维码
import { clamp } from './util.js?v=67e3d1cc15';

// 1、2 是以前寄出去的卡片，仍然要打得开；现在寄的是 3
const SIZES = { 1: { w: 96, h: 128 }, 2: { w: 144, h: 192 }, 3: { w: 192, h: 256 } };
const NOW = 3;
export const SIZE = SIZES[NOW];
export const sizeFor = (bytes) => SIZES[bytes[0]];
const quality = (v, b) => (v === 3 ? b / 4 : b); // 新版的清晰度分得更细，把能用的字节用满
const ZIG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const QY = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const QC = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99];
// 新版的底色（每块的平均值）存得更准，不然压得狠了会一块一块的
const table = (b, c, v) => { const q = quality(v, b); const s = q < 50 ? 50 / q : (100 - q) / 50; return Array.from({ length: 64 }, (_, i) => Math.max(1, (c ? QC[i] ?? 99 : QY[i]) * s * (v > 1 ? (i === 0 ? (c ? 0.45 : 0.6) : c && (i === 1 || i === 8) ? 0.7 : 1) : 1))); };
const COS = Array.from({ length: 64 }, (_, i) => Math.cos((((i >> 3) * 2 + 1) * (i & 7) * Math.PI) / 16) * ((i & 7) ? 0.5 : Math.SQRT1_2 / 2));

function dct(b, back) {
  const t = new Float64Array(64); const o = new Float64Array(64);
  for (const [from, to] of [[b, t], [t, o]]) for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
    let s = 0;
    for (let n = 0; n < 8; n++) s += from[r * 8 + n] * (back ? COS[k * 8 + n] : COS[n * 8 + k]);
    to[k * 8 + r] = s;
  }
  return o;
}

// 二进制算术编码；每个判断都有自己的概率，边写边学
class Writer {
  constructor() { this.low = 0; this.range = 0xffffffff; this.cache = 0; this.size = 1; this.out = []; }
  bit(p, i, b) { const m = (this.range >>> 12) * p[i]; if (b) { this.low += m; this.range -= m; p[i] -= p[i] >> 4; } else { this.range = m; p[i] += (4096 - p[i]) >> 4; } while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.shift(); } return b; }
  shift() {
    if (this.low < 0xff000000 || this.low > 0xffffffff) { const c = this.low > 0xffffffff ? 1 : 0; do { this.out.push((this.cache + c) & 255); this.cache = 0xff; } while (--this.size); this.cache = Math.floor(this.low / 0x1000000) & 255; }
    this.size++; this.low = (this.low % 0x1000000) * 256;
  }
  end() { for (let i = 0; i < 5; i++) this.shift(); const o = this.out.slice(1); while (o.length && !o[o.length - 1]) o.pop(); return o; }
}
class Reader {
  constructor(b) { this.b = b; this.i = 0; this.range = 0xffffffff; this.code = 0; for (let k = 0; k < 4; k++) this.code = ((this.code << 8) | this.next()) >>> 0; }
  next() { return this.b[this.i++] ?? 0; }
  bit(p, i) { const m = (this.range >>> 12) * p[i]; let b = 0; if (this.code >= m) { b = 1; this.code -= m; this.range -= m; p[i] -= p[i] >> 4; } else { this.range = m; p[i] += (4096 - p[i]) >> 4; } while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.code = ((this.code << 8) | this.next()) >>> 0; } return b; }
}

const probs = (n) => new Uint16Array(n).fill(2048);
function number(io, p, at, v) { // 绝对值：先一格格数，超过 14 再用指数码
  let n = 0;
  while (n < 14 && io.bit(p, at + Math.min(n, 9), v === undefined ? 0 : +(v > n))) n++;
  if (n < 14) return n;
  let k = 0; const x = v === undefined ? 0 : v - 14 + 1;
  while (k < 12 && io.bit(p, at + 10, v === undefined ? 0 : +(x >> (k + 1) > 0))) k++;
  let r = 1; for (let i = k - 1; i >= 0; i--) r = (r << 1) | io.bit(p, at + 11, v === undefined ? 0 : (x >> i) & 1);
  return r - 1 + 14;
}
// 编码和解码走同一段：coef 有值就写，没有就读
function walk(io, planes) {
  const half = probs(1);
  for (const [n, pl] of planes.entries()) {
    const write = pl.full;
    const P = (pl.p = n === 2 ? planes[1].p : { dc: probs(36), end: probs(64), zero: probs(64 * 3), mag: probs(12 * 8) });
    const sign = (v) => { half[0] = 2048; return io.bit(half, 0, v < 0 ? 1 : 0) ? -1 : 1; };
    for (let y = 0; y < pl.h; y++) for (let x = 0; x < pl.w; x++) {
      const at = (y * pl.w + x) * 64; const q = pl.q;
      const L = x ? q[at - 64] : null; const U = y ? q[at - pl.w * 64] : null;
      const guess = L === null ? U ?? 0 : U === null ? L : Math.round((L + U) / 2);
      const busy = Math.min(2, (x ? pl.last[y * pl.w + x - 1] > 5 : 0) + (y ? pl.last[(y - 1) * pl.w + x] > 5 : 0));
      const d = write ? q[at] - guess : undefined;
      const m = number(io, P.dc, busy * 12, write ? Math.abs(d) : undefined);
      if (!write) q[at] = guess; if (m) { const s = sign(d); if (!write) q[at] += s * m; }
      let last = 0; if (write) for (let k = 63; k; k--) if (q[at + k]) { last = k; break; }
      let k = 1; let near = 0;
      while (k < 64 && io.bit(P.end, k, write ? +(k <= last) : 0)) {
        while (k < 63 && !io.bit(P.zero, k * 3 + Math.min(2, near), write ? +(q[at + k] !== 0) : 0)) { k++; near = Math.max(0, near - 1); }
        const v = q[at + k]; const a = 1 + number(io, P.mag, (k < 3 ? 0 : k < 8 ? 1 : k < 20 ? 2 : 3) * 24 + (near ? 12 : 0), write ? Math.abs(v) - 1 : undefined);
        const s = sign(v); if (!write) q[at + k] = s * a;
        near = a > 1 ? 2 : 1; last = Math.max(last, k); k++;
      }
      pl.last[y * pl.w + x] = k - 1;
    }
  }
}
const frame = (full, { w: W, h: H }) => [[W / 8, H / 8], [W / 16, H / 16], [W / 16, H / 16]].map(([w, h]) => ({ w, h, full, q: new Int32Array(w * h * 64), last: new Uint8Array(w * h) }));

export function squeeze(im, limit) {
  const { w, h } = SIZE; const d = im.data;
  const Y = new Float64Array(w * h); const B = new Float64Array(w * h / 4); const R = new Float64Array(w * h / 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; const j = (y >> 1) * (w / 2) + (x >> 1);
    Y[y * w + x] = l - 128; B[j] += (d[i + 2] - l) * 0.564 / 4; R[j] += (d[i] - l) * 0.713 / 4;
  }
  const coef = [Y, B, R].map((src, n) => { const W = n ? w / 2 : w; const f = frame(true, SIZE)[n]; const o = new Float64Array(f.q.length); for (let by = 0; by < f.h; by++) for (let bx = 0; bx < f.w; bx++) { const b = new Float64Array(64); for (let i = 0; i < 64; i++) b[i] = src[(by * 8 + (i >> 3)) * W + bx * 8 + (i & 7)]; o.set(dct(b), (by * f.w + bx) * 64); } return o; });
  const at = (q) => {
    const ps = frame(true, SIZE);
    ps.forEach((p, n) => { const t = table(q, n > 0, NOW); for (let i = 0; i < p.q.length; i++) { const k = i & 63; const v = coef[n][(i & ~63) + ZIG[k]] / t[ZIG[k]]; const a = Math.floor(Math.abs(v) + (!k ? 0.5 : k < 6 ? 0.38 : 0.3)); p.q[i] = v < 0 ? -a : a; } });
    const io = new Writer(); walk(io, ps); return [NOW, q, ...io.end()];
  };
  let lo = 8; let hi = 255; let best = at(lo);
  while (lo < hi) { const q = (lo + hi + 1) >> 1; const o = at(q); if (o.length <= limit) { best = o; lo = q; } else hi = q - 1; }
  return Uint8Array.from(best);
}
// 相邻两块差得不多，就是压缩留下的接缝，抹平；差得多才是真的边缘，不动
function seams(o, W, H, most) {
  const fix = (i, s) => { const d = o[i] - o[i - s]; if (Math.abs(d) > most || Math.abs(o[i - s] - o[i - 2 * s]) > most / 2 || Math.abs(o[i + s] - o[i]) > most / 2) return; o[i - s] += d * 0.36; o[i] -= d * 0.36; o[i - 2 * s] += d * 0.16; o[i + s] -= d * 0.16; };
  for (let y = 0; y < H; y++) for (let x = 8; x < W; x += 8) fix(y * W + x, 1);
  for (let y = 8; y < H; y += 8) for (let x = 0; x < W; x++) fix(y * W + x, W);
}
export function expand(bytes) {
  const v = bytes[0]; if (!SIZES[v] || bytes[1] < (v === 3 ? 8 : 2) || (v !== 3 && bytes[1] > 92)) return null;
  const { w, h } = SIZES[v]; const ps = frame(false, { w, h }); walk(new Reader(bytes.subarray(2)), ps);
  const px = ps.map((p, n) => {
    const W = n ? w / 2 : w; const o = new Float64Array(p.w * p.h * 64); const t = table(bytes[1], n > 0, v);
    for (let by = 0; by < p.h; by++) for (let bx = 0; bx < p.w; bx++) { const b = new Float64Array(64); for (let k = 0; k < 64; k++) b[ZIG[k]] = clamp(p.q[(by * p.w + bx) * 64 + k], -4096, 4096) * t[ZIG[k]]; dct(b, true).forEach((v, i) => { o[(by * 8 + (i >> 3)) * W + bx * 8 + (i & 7)] = v; }); }
    if (v > 1) seams(o, W, p.h * 8, Math.min(34, t[0] / 5 + 4));
    return o;
  });
  const im = new ImageData(w, h); const cw = w / 2; const ch = h / 2;
  const soft = (c, x, y) => { const X = clamp(x / 2 - 0.25, 0, cw - 1); const Y = clamp(y / 2 - 0.25, 0, ch - 1); const a = X | 0; const b = Y | 0; const u = X - a; const v = Y - b; const g = (i, j) => c[Math.min(ch - 1, j) * cw + Math.min(cw - 1, i)]; return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const l = px[0][y * w + x] + 128; const B = soft(px[1], x, y) / 0.564; const R = soft(px[2], x, y) / 0.713; im.data.set([l + R, l - (0.114 * B + 0.299 * R) / 0.587, l + B, 255], i); }
  return im;
}
