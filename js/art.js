// 像素画：六张自带的画、信纸花边，全部用代码画
import { rng, clamp, lerp, canvas, TAU } from './util.js?v=968ca41326';

export const ART = { w: 120, h: 160 };
export const PAPER = { w: 137, h: 179 };
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const ramp = (s) => s.split(' ').map(hex);
export const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

// ramp 从暗到亮
export const SCENES = [
  { name: 'Green door', leaf: 'leaf', wood: '#33302f', ramp: ramp('#13211f #1d3330 #2b4c3f #3f6a4a #5b8a57 #7fa868 #a7c886 #cfe0c4 #eef4ea') },
  { name: 'Ferris wheel', leaf: 'blossom', wood: '#4a3230', ramp: ramp('#33111f #501d33 #74294a #a23a60 #cf4c78 #e27799 #efa6bf #f7d0de #fdf1f5') },
  { name: 'Cat by the window', leaf: 'fan', wood: '#4b3524', ramp: ramp('#3b2410 #5f3c14 #87581a #b27a1e #d59c2c #e9b944 #f3d06b #f9e4a0 #fef7dc') },
  { name: 'Red postbox', leaf: 'maple', wood: '#3a2422', ramp: ramp('#2c0c10 #4d1114 #7a1b1a #a82a1f #cf4527 #e36a34 #ee9350 #f5bd80 #fce6c4') },
  { name: 'Snowy pines', leaf: 'needle', wood: '#3a3330', ramp: ramp('#14211f #20332f #324a45 #4d6661 #73898a #9fb0b4 #c3d0d4 #e0e8ea #fbfdfd') },
  { name: 'Evening sea', leaf: 'leaf', wood: '#3b3238', ramp: ramp('#14203f #1f3560 #2f4f86 #4b6fa6 #7d8dbb #c08fae #ee9f94 #f8c79c #fef0cf') },
];
export const PHOTO = SCENES.length;

function pad(w, h) {
  const im = new ImageData(w, h);
  const d = im.data;
  const px = (x, y, c, k = 1) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    d[i] = c[0] * k; d[i + 1] = c[1] * k; d[i + 2] = c[2] * k; d[i + 3] = 255;
  };
  const dab = (x, y, r, c, a = 0, lobes = 5) => {
    for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) {
      if (Math.hypot(i, j) <= r * (0.78 + 0.26 * Math.cos(Math.atan2(j, i) * lobes + a))) px(x + i, y + j, c);
    }
  };
  const line = (x, y, x2, y2, wd, c) => {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y)) | 0;
    for (let i = 0; i <= n; i++) for (let k = 0; k < wd; k++) px(lerp(x, x2, i / (n || 1)) + k, lerp(y, y2, i / (n || 1)), c);
  };
  return { im, px, dab, line, w, h };
}

function twig(p, r, x, y, a, len, wd, c, tip) {
  for (let s = 0; s < 4; s++) {
    const nx = x + Math.cos(a) * (len / 4);
    const ny = y + Math.sin(a) * (len / 4);
    p.line(x, y, nx, ny, wd, c);
    [x, y] = [nx, ny];
    a += (r() - 0.5) * 0.9;
    if (s && r() < 0.7 && len > 9) twig(p, r, x, y, a + (r() < 0.5 ? -0.8 : 0.8), len * 0.45, 1, c, tip);
  }
  tip?.(x, y);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dith = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;

function pine(p, r, x, base, h, tones, snow) {
  for (let j = 0; j < h; j++) {
    const t = j / h;
    const tier = (t * 7) % 1;
    const w = h * 0.24 * t * (0.62 + tier * 0.55) + 0.6;
    for (let i = -Math.ceil(w); i <= w; i++) {
      if (Math.abs(i) > w - r() * 1.8) continue;
      const lit = i < -w * 0.15 && tier < 0.42;
      p.px(x + i, base - h + j, snow && tier < 0.34 && r() < 0.86 ? (lit ? snow[1] : snow[0]) : tones[lit ? 1 : 0]);
    }
  }
}
function snowPines(p, sc, r) {
  const R = sc.ramp;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.px(x, y, R[clamp(Math.round(5.6 + (y / p.h) * 3 + dith(x, y) * 0.8), 5, 8)]);
  p.dab(86, 30, 9, R[8], 0, 0);
  for (let i = 0; i < 15; i++) pine(p, r, i * 9 + r() * 6 - 4, 98 + r() * 6, 30 + r() * 22, [R[5], R[6]]);
  for (let i = 0; i < 9; i++) pine(p, r, i * 15 + r() * 9 - 4, 116 + r() * 8, 46 + r() * 24, [R[3], R[4]], [R[6], R[7]]);
  for (let x = 0; x < p.w; x++) { const g = 116 + Math.sin(x * 0.045 + 1) * 6; for (let y = g; y < p.h; y++) p.px(x, y, R[y - g < 3 ? 8 : clamp(Math.round(7.7 - (y - g) * 0.018 + dith(x, y | 0) * 0.9), 6, 8)]); }
  pine(p, r, 24, 146, 104, [R[0], R[1]], [R[6], R[8]]);
  pine(p, r, 60, 137, 62, [R[1], R[2]], [R[6], R[8]]);
  pine(p, r, 103, 152, 84, [R[0], R[2]], [R[6], R[8]]);
  for (let i = 0; i < 90; i++) p.px(r() * p.w, r() * p.h, R[8]);
}
function sea(p, sc, r) {
  const R = sc.ramp;
  const hz = 74;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (y < hz) p.px(x, y, R[clamp(Math.round(3.2 + (y / hz) * 4.6 + Math.sin(x * 0.05 + y * 0.12) * 0.35 + dith(x, y) * 0.9), 3, 8)]);
    else {
      const t = (y - hz) / (p.h - hz);
      const glow = Math.max(0, 1 - Math.abs(x - 70) / (7 + t * 34));
      const wave = Math.sin(x * 0.16 / (0.4 + t) + Math.sin(y * 0.7) * 3) * Math.sin(y * (1.5 - t));
      p.px(x, y, R[clamp(Math.round(3.4 - t * 3 + wave * 0.9 + (wave > 0.1 ? glow * 4.4 : 0) + dith(x, y) * 0.6), 0, 8)]);
    }
  }
  for (let y = -10; y <= 0; y++) for (let x = -10; x <= 10; x++) if (Math.hypot(x, y) <= 10) p.px(70 + x, hz - 1 + y, R[8]);
  for (let i = 0; i < 7; i++) { const x = r() * 100; const y = 12 + r() * 40; const w = 10 + r() * 24; p.line(x, y, x + w, y, 1, R[6]); p.line(x + 3, y + 1, x + w * 0.7, y + 1, 1, R[5]); }
}

const C = (s) => hex(s);
const rect = (p, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.px(x + i, y + j, c); };
const disc = (p, x, y, rx, ry, c) => { for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) p.px(x + i, y + j, c); };
const shade = (p, x, y, w, h, tones, wob = 0.9) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.px(x + i, y + j, tones[clamp(Math.round((j / h) * (tones.length - 1) + dith(x + i, y + j) * wob), 0, tones.length - 1)]);
};
const drift = (p, y0, amp, tones) => {
  for (let x = 0; x < p.w; x++) { const g = Math.round(y0 + Math.sin(x * 0.06 + 1) * amp + Math.sin(x * 0.17) * amp * 0.4); for (let y = g; y < p.h; y++) p.px(x, y, tones[clamp(Math.round((y - g) * 0.09 + dith(x, y) * 0.8), 0, tones.length - 1)]); }
};
const flakes = (p, r, n, c, skip) => { for (let i = 0; i < n; i++) { const x = r() * p.w; const y = r() * p.h; if (skip?.(x, y)) continue; p.px(x, y, c); if (r() < 0.25) { p.px(x + 1, y, c); p.px(x, y + 1, c); p.px(x + 1, y + 1, c); } } };

// 挂着花环的绿门
function door(p, sc, r) {
  const G = sc.ramp;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const row = Math.floor(y / 6); const gap = y % 6 === 5 || (x + (row % 2) * 6) % 12 === 11;
    p.px(x, y, gap ? C('#c9bda9') : ((row * 7 + Math.floor((x + (row % 2) * 6) / 12) * 5) % 9 < 2 ? C('#dfd3bf') : C('#e9dfcd')));
  }
  rect(p, 24, 14, 72, 134, C('#fbf7ee')); rect(p, 27, 17, 66, 131, C('#d5cbb9'));
  rect(p, 20, 9, 80, 6, C('#fffdf8')); rect(p, 22, 15, 76, 2, C('#b8ab96'));
  rect(p, 29, 19, 62, 129, G[3]);
  rect(p, 29, 19, 62, 1, G[1]); rect(p, 29, 19, 2, 129, G[4]); rect(p, 89, 19, 2, 129, G[1]);
  const panel = (x, y, w, h) => { rect(p, x, y, w, h, G[2]); rect(p, x + 1, y + 1, w - 1, h - 1, G[4]); rect(p, x + 2, y + 2, w - 4, h - 4, G[3]); };
  rect(p, 36, 24, 48, 13, G[1]);
  for (let k = 0; k < 4; k++) { shade(p, 37 + k * 12, 25, 10, 11, [C('#ffe9a8'), C('#ffd57a'), C('#f3b655')]); }
  panel(36, 42, 22, 52); panel(62, 42, 22, 52); panel(36, 100, 22, 36); panel(62, 100, 22, 36);
  rect(p, 29, 140, 62, 7, C('#d9ab4a')); rect(p, 29, 140, 62, 1, C('#f6d98a'));
  disc(p, 85, 97, 2.6, 2.6, C('#a87722')); disc(p, 84, 96, 1.6, 1.6, C('#ffe39a'));
  for (let i = 0; i < 520; i++) { // 花环
    const a = r() * TAU; const q = 18 + (r() + r() - 1) * 6.5;
    const v = (Math.sin(a) * -1 + (18 - q) * 0.04 + r() * 0.8);
    p.dab(60 + Math.cos(a) * q, 66 + Math.sin(a) * q, 1 + r() * 1.7, G[v > 0.9 ? 6 : v > 0.2 ? 5 : v > -0.4 ? 2 : 0], r() * 6);
  }
  for (let k = 0; k < 11; k++) { const a = k * 0.571 + 0.3; const x = 60 + Math.cos(a) * (17 + (k % 3) * 2); const y = 66 + Math.sin(a) * (17 + (k % 3) * 2); disc(p, x, y, 2, 2, k % 3 ? C('#c9302c') : C('#e6b23f')); p.px(x - 1, y - 1, k % 3 ? C('#ff9c8a') : C('#fff2b8')); }
  const red = C('#c62a2a'); const dark = C('#871a20'); // 蝴蝶结
  for (let i = 0; i < 9; i++) { rect(p, 60 - i - 1, 84 - Math.round(i * 0.55), 1, 2 + Math.round(i * 1.1), i > 6 ? dark : red); rect(p, 60 + i, 84 - Math.round(i * 0.55), 1, 2 + Math.round(i * 1.1), i > 6 ? dark : red); }
  for (let i = 0; i < 13; i++) { rect(p, 57 - Math.round(i * 0.4), 87 + i, 3, 1, red); rect(p, 60 + Math.round(i * 0.4), 87 + i, 3, 1, i % 4 ? red : dark); }
  rect(p, 58, 83, 4, 5, dark); rect(p, 58, 83, 3, 3, C('#ea5a4c'));
  for (const x of [11, 109]) { // 壁灯
    disc(p, x, 52, 9, 11, C('#f5e3b4')); rect(p, x - 1, 38, 2, 5, C('#33302f')); rect(p, x - 5, 43, 10, 2, C('#33302f')); rect(p, x - 4, 45, 8, 12, C('#ffcf66')); rect(p, x - 2, 47, 4, 9, C('#fff3c4')); rect(p, x - 5, 57, 10, 2, C('#33302f')); rect(p, x - 5, 45, 1, 12, C('#33302f')); rect(p, x + 4, 45, 1, 12, C('#33302f'));
    pine(p, r, x, 140, 52, [G[1], G[4]], [C('#dfe9ea'), C('#ffffff')]);
    rect(p, x - 7, 138, 14, 13, C('#a5512f')); rect(p, x - 8, 137, 16, 3, C('#c96d42')); rect(p, x + 4, 141, 3, 10, C('#7d3a22'));
  }
  for (let x = 19; x < 101; x++) rect(p, x, 6 - Math.round(Math.sin(x * 0.2) + 1), 1, 5 + Math.round(Math.sin(x * 0.2) + Math.sin(x * 0.53) + 1), C('#ffffff'));
  rect(p, 16, 147, 88, 5, C('#b9b4b0'));
  drift(p, 149, 2, [C('#ffffff'), C('#f1f5f8'), C('#dbe5ec')]);
  flakes(p, r, 46, C('#ffffff'));
}

// 粉色黄昏里的摩天轮
function wheel(p, sc, r) {
  const K = sc.ramp;
  shade(p, 0, 0, p.w, 132, [C('#a978b4'), C('#c98abb'), C('#e396b8'), C('#f2a9ba'), C('#fac3bd'), C('#ffdcc6')], 1);
  const cloud = (x, y, w) => { for (let k = 0; k < 6; k++) disc(p, x + (k / 5 - 0.5) * w, y - Math.sin((k / 5) * 3.1) * w * 0.12, w * 0.15, w * 0.085, C('#ffd3d6')); rect(p, x - w * 0.6, y + 1, w * 1.2, 2, C('#f7b7c6')); };
  cloud(18, 26, 34); cloud(104, 44, 30); cloud(12, 84, 26);
  const cx = 62; const cy = 68; const R = 43; const steel = C('#6d2c55'); const pale = C('#fff0ec');
  p.line(cx, cy, 38, 136, 3, steel); p.line(cx, cy, 84, 136, 3, steel); p.line(47, 112, 76, 112, 2, steel);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU + 0.13; p.line(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 1, C('#94426f')); }
  for (const [q, c] of [[R, steel], [R - 1, steel], [R - 6, C('#94426f')]]) for (let i = 0; i < 720; i++) { const a = (i / 720) * TAU; p.px(cx + Math.cos(a) * q, cy + Math.sin(a) * q, c); }
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; p.px(cx + Math.cos(a) * (R - 3.5), cy + Math.sin(a) * (R - 3.5), i % 2 ? pale : C('#ffd884')); }
  disc(p, cx, cy, 5, 5, steel); disc(p, cx, cy, 3, 3, C('#ffd884'));
  const cars = ['#cf3f6b', '#fff1e6', '#f2b24c', '#7a5bb0'].map(C);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + 0.13; const x = Math.round(cx + Math.cos(a) * R); const y = Math.round(cy + Math.sin(a) * R); const c = cars[k % 4];
    p.line(x, y, x, y + 3, 1, steel); rect(p, x - 3, y + 3, 7, 2, c); rect(p, x - 3, y + 5, 7, 3, C('#5a2447')); rect(p, x - 2, y + 5, 2, 3, C('#ffe2a0')); rect(p, x + 1, y + 5, 2, 3, C('#ffe2a0')); rect(p, x - 3, y + 8, 7, 3, c); rect(p, x - 2, y + 11, 5, 1, steel);
  }
  let x = -3; // 屋顶
  while (x < p.w) {
    const w = 13 + (r() * 9 | 0); const h = 14 + (r() * 14 | 0); const top = 146 - h; const c = [K[1], K[2], C('#5b2450')][r() * 3 | 0];
    rect(p, x, top, w, h + 20, c);
    for (let j = 0; j < 7; j++) rect(p, x + j - 1, top - j, Math.max(1, w - j * 2 + 2), 1, j > 4 ? C('#ffe9ee') : C('#f8ccd8'));
    for (let wy = top + 4; wy < 140; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 5) if (r() < 0.62) rect(p, wx, wy, 2, 3, C('#ffd079'));
    x += w;
  }
  drift(p, 143, 2, [C('#fff6f7'), C('#fbdfe6'), C('#efbfd0')]);
  for (let k = 0; k < 5; k++) { const lx = 10 + k * 25; rect(p, lx, 133, 1, 15, K[0]); disc(p, lx, 132, 2, 2, C('#fff3c9')); }
  flakes(p, r, 40, C('#fff4f6'));
}

// 亮着灯的窗，猫在等人
function cat(p, sc, r) {
  const Y = sc.ramp;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const g = x % 15 === 0 || x % 15 === 14; p.px(x, y, g ? C('#3a2412') : (Math.sin(x * 1.3 + Math.sin(y * 0.09 + x) * 2) > 0.75 ? C('#5f3d1f') : C('#6d4825'))); }
  rect(p, 13, 14, 94, 112, C('#33200f')); rect(p, 15, 16, 90, 108, C('#a86f33')); rect(p, 15, 16, 90, 2, C('#d39a55')); rect(p, 15, 16, 2, 108, C('#c98d48'));
  for (let y = 21; y < 119; y++) for (let x = 20; x < 100; x++) { const d = Math.hypot(x - 74, y - 46) / 74; p.px(x, y, [C('#fff6cf'), C('#ffe9a0'), C('#fdd672'), C('#f5bf50'), C('#e5a238'), C('#cc852a')][clamp(Math.round(d * 5 + dith(x, y) * 0.9), 0, 5)]); }
  rect(p, 73, 21, 2, 13, C('#6b4315')); for (let j = 0; j < 11; j++) rect(p, 70 - j, 33 + j, 8 + j * 2, 1, j < 9 ? C('#d9652f') : C('#a94620')); disc(p, 74, 46, 5, 3, C('#fffdf0')); // 吊灯
  rect(p, 26, 62, 30, 2, C('#a8681f')); [['#b5482c', 11, 4], ['#4d7a5a', 14, 3], ['#e8dcc0', 10, 4], ['#35597a', 13, 4], ['#b5482c', 12, 3], ['#8a5a2c', 10, 4]].reduce((x, [c, h, w]) => { rect(p, x, 62 - h, w, h, C(c)); rect(p, x, 60 - h + 4, w, 1, C('#f7dc98')); return x + w; }, 28); // 书架
  for (const [x0, dir] of [[20, 1], [99, -1]]) for (let y = 21; y < 119; y++) { const w = Math.round(17 - Math.sin(clamp((y - 21) / 72, 0, 1) * Math.PI) * 1 - (y < 88 ? (y - 21) * 0.13 : 8.7 - (y - 88) * 0.2)); for (let i = 0; i < w; i++) p.px(x0 + i * dir, y, i % 5 === 4 ? C('#e2c48c') : i % 5 === 0 ? C('#fffaf0') : C('#f7e6c2')); if (y > 85 && y < 90) for (let i = 0; i < w; i++) p.px(x0 + i * dir, y, C('#c2502e')); }
  rect(p, 58, 21, 3, 98, C('#a86f33')); rect(p, 58, 21, 1, 98, C('#d39a55')); rect(p, 20, 72, 80, 3, C('#a86f33')); rect(p, 20, 72, 80, 1, C('#d39a55'));
  const fur = C('#33241f'); const rim = C('#8a5320'); // 猫的背影
  disc(p, 63, 106, 15, 15, rim); disc(p, 62.4, 106.6, 14.4, 14.6, fur); disc(p, 62, 92, 10, 12, fur); disc(p, 62, 80, 10, 8.5, rim); disc(p, 61.6, 80.5, 9.6, 8.2, fur);
  for (let i = 0; i < 8; i++) { rect(p, 53 + Math.floor(i * 0.3), 68 + i, Math.max(1, Math.round(i * 0.8)), 1, fur); rect(p, 71 - Math.floor(i * 0.3) - Math.round(i * 0.8), 68 + i, Math.max(1, Math.round(i * 0.8)), 1, fur); }
  rect(p, 53, 88, 18, 3, C('#c43a2c')); disc(p, 62, 92, 1.6, 1.6, C('#ffd45c'));
  rect(p, 9, 119, 102, 6, C('#8b5a2b')); rect(p, 9, 119, 102, 1, C('#d39a55'));
  for (let i = 0; i < 30; i++) disc(p, 76 + Math.sin(i * 0.11) * 7, 114 + i * 0.95, 2.4, 2.4, fur); disc(p, 74, 143, 3, 2.6, fur);
  for (let x = 9; x < 111; x++) if (Math.abs(x - 77) > 6) rect(p, x, 116 - Math.round(Math.sin(x * 0.13) * 1.2 + 1), 1, 5 + Math.round(Math.sin(x * 0.31) + 1), C(Math.sin(x * 0.4) > 0.5 ? '#e4ebf2' : '#ffffff'));
  for (let x = 10; x < 110; x++) rect(p, x, 9 - Math.round(Math.sin(x * 0.1) + 1), 1, 6 + Math.round(Math.sin(x * 0.27) + 1), C('#ffffff'));
  const bulbs = ['#ff6a4d', '#ffe27a', '#7fd0a0', '#7ab8ea'].map(C);
  for (let x = 0; x < p.w; x++) { const y = 135 + Math.abs(Math.sin((x / 40) * Math.PI)) * 9; p.px(x, y, C('#24160b')); if (x % 10 === 5) { disc(p, x, y + 3, 1.9, 2.4, bulbs[(x / 10 | 0) % 4]); p.px(x - 1, y + 2, C('#fffbe6')); } }
  flakes(p, r, 60, C('#fffaf0'), (x, y) => x > 12 && x < 108 && y > 14 && y < 126);
}

// 雪地里的红邮筒
function postbox(p, sc, r) {
  const K = sc.ramp;
  shade(p, 0, 0, p.w, 122, [C('#8fb3c4'), C('#a4c3cf'), C('#bbd3da'), C('#d3e2e4'), C('#e9efec')], 1);
  for (let i = 0; i < 9; i++) pine(p, r, i * 15 + r() * 5, 118 + r() * 3, 24 + r() * 16, [C('#9dbac4'), C('#aac6ce')]);
  for (const [x, y, w] of [[2, 92, 26], [92, 88, 30]]) { rect(p, x, y, w, 30, C('#7d95a3')); for (let j = 0; j < 12; j++) rect(p, x - 3 + j, y - j, w + 6 - j * 2, 1, C(j > 8 ? '#ffffff' : '#f3f8fa')); rect(p, x + 5, y + 8, 5, 7, C('#ffd98a')); rect(p, x + w - 10, y + 8, 5, 7, C('#ffd98a')); }
  drift(p, 116, 3, [C('#ffffff'), C('#f3f8fa'), C('#dfeaef'), C('#cbdbe4')]);
  for (let i = -30; i <= 40; i++) for (let j = -4; j <= 4; j++) if ((i / 40) ** 2 + (j / 4.5) ** 2 < 1) p.px(68 + i, 147 + j, C('#b3c8d4'));
  const tube = [K[1], K[2], K[3], C('#c7302a'), C('#d93c31'), C('#ee6a55'), C('#d93c31'), C('#c7302a'), K[3], K[2], K[1]];
  const barrel = (x, y, w, h) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) p.px(x + i, y + j, tube[clamp(Math.round(((i + 0.5) / w) * 10 + dith(x + i, y + j) * 0.7 - 0.6), 0, 10)]); };
  barrel(34, 38, 52, 104); barrel(30, 136, 60, 12); rect(p, 30, 136, 60, 1, C('#f28a72'));
  for (let j = 0; j < 14; j++) { const w = Math.round(30 * Math.sqrt(1 - ((13 - j) / 14) ** 2)); barrel(60 - w, 22 + j, w * 2, 1); }
  barrel(29, 35, 62, 6); rect(p, 29, 41, 62, 1, K[0]);
  rect(p, 42, 50, 36, 8, K[0]); rect(p, 42, 50, 36, 1, C('#f28a72')); // 投信口
  for (let j = 0; j < 17; j++) rect(p, 47 + Math.floor(j * 0.18), 41 + j - 1, 25, 1, C('#fffaf0')); // 露出半截的信
  for (let i = 0; i < 12; i++) { p.px(48 + i, 41 + i * 0.75, C('#cdbfae')); p.px(71 - i, 41 + i * 0.75, C('#cdbfae')); }
  disc(p, 60, 50, 2.6, 2.6, C('#c7302a')); rect(p, 42, 57, 36, 2, K[1]);
  rect(p, 45, 68, 30, 36, K[1]); rect(p, 46, 69, 28, 34, C('#fff6e8')); rect(p, 49, 73, 22, 14, C('#c7302a')); for (let i = 0; i < 11; i++) { p.px(49 + i, 73 + i * 0.8, C('#fff6e8')); p.px(70 - i, 73 + i * 0.8, C('#fff6e8')); }
  for (let k = 0; k < 4; k++) rect(p, 50, 91 + k * 3, k === 3 ? 12 : 20, 1, C('#c9a795'));
  rect(p, 45, 112, 30, 20, K[2]); rect(p, 46, 113, 28, 18, C('#c7302a')); disc(p, 69, 122, 1.8, 1.8, C('#f3c25a'));
  for (let x = 28; x < 92; x++) { const d = (x - 60) / 32; const t = 34 - Math.round(17 * Math.sqrt(1 - d * d)); rect(p, x, t, 1, 8 + Math.round(6 * Math.sqrt(1 - d * d) + Math.sin(x * 0.42) * 1.6 + Math.sin(x * 0.19) * 1.6), C(d > 0.45 ? '#dbe7ee' : '#ffffff')); }
  disc(p, 47, 15, 4.6, 3.8, C('#9c5a34')); disc(p, 51, 11, 3, 2.8, C('#9c5a34')); disc(p, 48, 16, 3, 2.4, C('#f0a070')); p.px(52, 10, C('#20120c')); p.px(54, 11, C('#e6a63c')); p.px(55, 11, C('#e6a63c')); p.line(42, 14, 38, 12, 2, C('#6d3c22')); // 知更鸟
  drift(p, 149, 2, [C('#ffffff'), C('#f3f8fa'), C('#dfeaef')]);
  flakes(p, r, 80, C('#ffffff'));
}

export function paint(n) {
  const sc = SCENES[n];
  const p = pad(ART.w, ART.h);
  const r = rng(77 + n * 13);
  [door, wheel, cat, postbox, snowPines, sea][n](p, sc, r);
  return p.im;
}

// 从任意一张图里取出从暗到亮的九个颜色，照片的信纸和树都用它
export function rampOf(im) {
  const list = [];
  for (let i = 0; i < im.data.length; i += 28) list.push([im.data[i], im.data[i + 1], im.data[i + 2]]);
  list.sort((a, b) => lum(a) - lum(b));
  return Array.from({ length: 9 }, (_, k) => {
    const part = list.slice(Math.floor((k / 9) * list.length), Math.floor(((k + 1) / 9) * list.length));
    return [0, 1, 2].map((c) => part.reduce((s, v) => s + v[c], 0) / part.length);
  });
}
const vivid = (c) => { const m = Math.max(...c); const n = Math.min(...c); return m ? (m - n) / m * Math.sqrt(m / 255) : 0; };

export function themeOf(scene, im) {
  const R = scene < PHOTO ? SCENES[scene].ramp : rampOf(im);
  const main = R.slice(2, 7).reduce((a, b) => (vivid(b) > vivid(a) ? b : a));
  const L = lum(main);
  const key = L < 90 ? mix(main, [255, 255, 255], 0.3) : main;
  return {
    ramp: R, key,
    paper: mix(key, [255, 254, 251], 0.88), edge: mix(key, [255, 255, 255], 0.58), dots: mix(key, [255, 255, 255], 0.42),
    ink: mix(main, [24, 18, 22], 0.74), wood: scene < PHOTO ? hex(SCENES[scene].wood) : [66, 54, 50], leaf: scene < PHOTO ? SCENES[scene].leaf : 'leaf',
  };
}
export const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v)).join()},${a})`;

const GLYPH = { T: '11111 00100 00100 00100 00100 00100 00100', O: '01110 10001 10001 10001 10001 10001 01110', Y: '10001 10001 01010 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', ' ': '000 000 000 000 000 000 000' };
const BOX = [
  '......kkkkkkkkkk....',
  '....kkaaaaaaaaaakk..',
  '...kabbaaaaaaaaaack.',
  '..kabkkkkaaaaaaaaack',
  '..kakddddkaaaaarraac',
  '.kakdddddkaaaaarraac',
  '.kakdwwwdkaaaaaraaac',
  '.kakwwwwwkaaaaaraaac',
  '.kakwewwekaaaaaaaaac',
  '.kakwwewwkaaaaaaaacc',
  '.kakkkkkkkcccccccccc',
  '.kkkkkkkkkkkkkkkkkk.',
  '........kttk........',
  '........kttk........',
  '........kttk........',
  '........kttk........',
  '........kttk........',
];

// 信纸：浅底、花边、虚线，右下角一只小信箱
export function paintPaper(theme, seed = 5) {
  const p = pad(PAPER.w, PAPER.h);
  const r = rng(seed);
  const { ramp: R, paper, edge, dots, ink, wood, key } = theme;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.px(x, y, x < 7 || x >= p.w - 7 || y < 6 || y >= p.h - 6 ? edge : paper);
  for (let l = 0; l < 11; l++) for (let x = 20; x < (l === 10 ? 92 : 121); x += 3) { p.px(x, 34 + l * 9, dots); p.px(x + 1, 34 + l * 9, dots); }
  const tone = (k) => mix(R[k], key, 0.25);
  const bloom = (x, y, s) => {
    const a = r() * 6;
    p.dab(x + 1, y + 1, s, tone(3), a);
    p.dab(x, y, s, tone(r() < 0.5 ? 5 : 6), a);
    p.dab(x - 0.6, y - 0.8, s * 0.55, tone(7), a);
    p.px(x, y, tone(3)); p.px(x + 1, y, tone(4));
  };
  const corner = (x, y, a, n) => {
    twig(p, r, x, y, a, x > 60 ? 17 : 26, 2, wood, (tx, ty) => bloom(tx, ty, 2 + r() * 1.6));
    for (let i = 0; i < n; i++) { const d = r() * 17; const b = a + (r() - 0.5) * 2.1; bloom(x + Math.cos(b) * d, y + Math.sin(b) * d, 2.6 + r() * 3.6); }
  };
  corner(3, 4, 0.9, 7);
  corner(p.w - 4, 3, 2.75, 6);
  corner(3, p.h - 6, -0.9, 8);
  corner(p.w - 5, p.h - 4, -2.3, 5);
  for (let i = 0; i < 20; i++) { const side = r() < 0.5; const x = side ? 4 + r() * 10 : p.w - 14 + r() * 10; p.dab(x, 40 + r() * 96, 0.9 + r() * 1.2, tone(5 + (r() * 2 | 0)), r() * 6, 2); }
  let x = 51;
  for (const ch of 'TO YOU') {
    const g = GLYPH[ch].split(' ');
    g.forEach((row, j) => [...row].forEach((b, i) => b === '1' && p.px(x + i, 13 + j, tone(3))));
    x += g[0].length + 2;
  }
  p.line(51, 22, 86, 22, 1, tone(5));
  bloom(44, 16, 3.4); bloom(93, 16, 3.4);
  const pal = { k: mix(ink, [20, 16, 20], 0.4), a: tone(4), b: tone(6), c: tone(3), d: mix(ink, [0, 0, 0], 0.4), w: [255, 253, 246], e: tone(5), r: [214, 70, 52], t: wood };
  BOX.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && p.px(92 + i, 139 + j, pal[c])));
  return p.im;
}

export function toCanvas(im) {
  const c = canvas(im.width, im.height);
  c.getContext('2d').putImageData(im, 0, 0);
  return c;
}
