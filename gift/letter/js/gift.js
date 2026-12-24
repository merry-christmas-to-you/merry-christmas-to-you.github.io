// 寄出去的那张卡：圣诞包装纸、缎带、松果，中间是能打开信的二维码
import { rng, canvas, clamp, lerp } from './util.js?v=67e3d1cc14';
import { css } from './art.js?v=67e3d1cc14';
import { qr } from './qr.js?v=67e3d1cc14';

const U = 6; const W = 180; const H = 286; // 一格 6 像素，成图 1080 × 1716
const RED = ['#7d1420', '#a81e28', '#cc2f33', '#e4574d', '#f38b78'];
const GOLD = '#f2c35a'; const CREAM = '#fffaf0';

export function wrap({ head, code, to, from, theme, cone, seed, t }) {
  const m = qr(head, code); if (!m) return null;
  const c = canvas(W * U, H * U); const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(Math.round(x) * U, Math.round(y) * U, Math.round(w) * U, Math.round(h) * U); };
  const r = rng(seed + 3); const { h1, cool } = theme.temper; const R = !cool && h1 > 25 && h1 < 112 ? [[22, 58, 44], [33, 82, 60], [0, 0, 0], [104, 150, 104]] : theme.temper.ramp; /* 棕黄色做包装纸显脏，换成圣诞绿 */ const base = css(R[1]); const deep = css(R[0]); const light = css(R[3]);
  // 包装纸：小树、雪花、圆点错开排
  box(0, 0, W, H, base);
  const tree = (x, y) => { [[0, 1], [-1, 3], [-2, 5], [-1, 3], [-2, 5], [-3, 7]].forEach(([a, w], i) => box(x + a, y + i, w, 1, light)); box(x, y + 6, 1, 2, deep); box(x, y - 1, 1, 1, GOLD); };
  const flake = (x, y) => { const f = css(theme.temper.snow, 0.92); box(x - 3, y, 7, 1, f); box(x, y - 3, 1, 7, f); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(x + a, y + b, 1, 1, f); };
  for (let j = 0; j < 18; j++) for (let i = 0; i < 11; i++) { const x = i * 18 + (j % 2) * 9 + 1; const y = j * 16 + 5; if ((i + j * 2) % 3 === 0) tree(x, y); else if ((i + j * 2) % 3 === 1) flake(x, y + 2); else { box(x - 1, y + 1, 3, 3, GOLD); } }
  // 四周一圈拐杖糖条纹
  const stripe = (x, y) => { const k = (((x + y) % 12) + 12) % 12; return k < 6 ? (k === 0 ? RED[1] : RED[2]) : k === 6 ? '#e9ded4' : '#fffdf8'; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.min(x, y, W - 1 - x, H - 1 - y) < 5) box(x, y, 1, 1, stripe(x, y));
  for (const [x, y, w, h] of [[5, 5, W - 10, 1], [5, H - 6, W - 10, 1], [5, 5, 1, H - 10], [W - 6, 5, 1, H - 10]]) box(x, y, w, h, deep);
  // 缎带
  for (let x = 0; x < 16; x++) box(W / 2 - 8 + x, 6, 1, H - 12, x < 1 || x > 14 ? GOLD : RED[x < 4 ? 1 : x < 10 ? 2 : 3]);
  // 卡纸
  const px = 17; const py = 100; const pw = W - 34; const ph = 171;
  g.fillStyle = 'rgba(20,10,12,.28)'; g.fillRect((px + 2) * U, (py + 3) * U, pw * U, ph * U);
  box(px, py, pw, ph, CREAM); box(px + 1, py, pw - 2, 1, '#ffffff'); box(px, py + ph - 1, pw, 1, '#dccfbd');
  for (let x = px + 3; x < px + pw - 3; x += 4) { box(x, py + 3, 2, 1, RED[2]); box(x, py + ph - 4, 2, 1, RED[2]); }
  for (let y = py + 3; y < py + ph - 4; y += 4) { box(px + 3, y, 1, 2, RED[2]); box(px + pw - 4, y, 1, 2, RED[2]); }
  // 二维码：每一格都是整数像素，缩小也不糊
  const n = m.length; const side = 132 * U; const cell = Math.floor(side / n); const qx = Math.round((W * U - cell * n) / 2); const qy = Math.round((py + 7) * U + (side - cell * n) / 2);
  g.fillStyle = '#2a1416'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) g.fillRect(qx + x * cell, qy + y * cell, cell, cell);
  // 名字
  g.textBaseline = 'middle'; g.textAlign = 'center';
  const font = '"Fusion Pixel","PingFang SC","Microsoft YaHei",sans-serif';
  const say = (s, x, y, size, f) => { g.font = `${size}px ${font}`; while (size > 36 && g.measureText(s).width > (pw - 14) * U) { size -= 12; g.font = `${size}px ${font}`; } g.fillStyle = f; g.fillText(s, x * U, y * U); };
  say(to ? t.cardTo.replace('*', () => to.replace(/^(dear|to)\s+/i, '')) : t.cardNo, W / 2, py + 146.5, 60, '#3a1d1f');
  say(from ? t.cardFrom.replace('*', () => from) : t.cardOpen, W / 2, py + 158.5, 36, '#9a6a60');
  // 标题
  g.font = `96px ${font}`; g.fillStyle = deep; g.fillRect(24 * U, 11 * U, (W - 48) * U, 20 * U); box(24, 11, W - 48, 1, GOLD); box(24, 30, W - 48, 1, GOLD); box(24, 11, 1, 20, GOLD); box(W - 25, 11, 1, 20, GOLD);
  say('Merry Christmas', W / 2, 21.6, 96, '#fff6e2');
  // 蝴蝶结、松枝、松果
  const mid = W / 2; const by = 93;
  const loop = (d) => { for (let i = 0; i < 30; i++) { const t = i / 29; const h = 3 + Math.sin(t * Math.PI * 0.86) * 13; const y0 = by - h * 0.62 - t * 3; for (let j = 0; j < h; j++) { const k = j / h; const hole = t > 0.3 && t < 0.78 && k > 0.34 && k < 0.62; box(mid + d * (12 + i) - (d < 0 ? 1 : 0), y0 + j, 1, 1, hole ? RED[0] : k < 0.16 ? RED[4] : k < 0.4 ? RED[3] : k < 0.8 ? RED[2] : RED[1]); } } };
  const tail = (d) => { for (let i = 0; i < 19; i++) { const x = mid + d * (22 + i * 1.7); for (let k = 0; k < 9; k++) if (!(i > 14 && Math.abs(k - 4) < (i - 14))) box(x + (d < 0 ? -k : k) * 1, by - 4 + i * 0.55, 1, 1, k < 2 ? RED[3] : k < 7 ? RED[2] : RED[1]); } };
  tail(-1); tail(1);
  const green = ['#1f4a35', '#2f6b48', '#4b8f5d', '#7bb37a'];
  for (const [a, len] of [[-2.75, 40], [-0.39, 40], [-2.5, 30], [-0.64, 30], [-3.05, 34], [-0.09, 34]]) for (let i = 0; i < len; i++) {
    const x = mid + Math.cos(a) * i; const y = by - 9 + Math.sin(a) * i * 0.8; box(x, y, 1, 1, '#4a3022');
    if (i > 6) for (const s of [-1, 1]) for (let k = 1; k < 5 * (1 - i / len * 0.5) + r(); k++) box(x + Math.cos(a + s * 0.9) * k, y + Math.sin(a + s * 0.9) * k, 1, 1, green[clamp((r() * 2 | 0) + (s < 0 ? 1 : 0) + (k > 3 ? 1 : 0), 0, 3)]);
  }
  loop(-1); loop(1);
  g.drawImage(cone, (mid - cone.width / 2) * U, (by + 10 - cone.height) * U, cone.width * U, cone.height * U);
  for (const i of [0, 1, 4, 5]) { const x = mid + lerp(-34, 34, i / 5); const y = by - 1 + (i % 2) * 4; box(x - 1, y - 2, 3, 5, '#c9252d'); box(x - 2, y - 1, 5, 3, '#c9252d'); box(x - 1, y - 1, 1, 1, '#ffb3a3'); }
  return c;
}
