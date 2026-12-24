// 圣诞树上的东西：松针的绿、彩球、灯串
import { clamp, lerp } from './util.js?v=67e3d1cc16';
import { lum } from './art.js?v=67e3d1cc16';
import { lch } from './temper.js?v=67e3d1cc16';

// 彩球就是照片里的松子：挑几个鲜艳的、和这棵树拉得开的颜色
function paints(im, tm) {
  const m = new Map(); const d = im.data;
  for (let i = 0; i < d.length; i += 8) { const id = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4); const e = m.get(id) ?? { c: [d[i], d[i + 1], d[i + 2]], n: 0 }; e.n++; m.set(id, e); }
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const clear = (v) => tm.ramp.slice(1, 5).every((t) => far(t, v) > 74) && far(tm.snow, v) > 84;
  const sat = (c) => lch(c)[1];
  const out = [];
  const add = (v) => { if (out.length < 5 && clear(v) && out.every((o) => far(o, v) > 58)) out.push(v); };
  for (const { c } of [...m.values()].filter((e) => e.n > 10 && sat(e.c) > 0.05).sort((a, b) => sat(b.c) * b.n ** 0.3 - sat(a.c) * a.n ** 0.3)) {
    const l = lum(c); const want = clamp(l, 110, 205);
    if (out.length < 3) add(c.map((x) => clamp(want + (x - l) * 1.3 * (want / Math.max(l, 40)) ** 0.4, 0, 255)));
  }
  [tm.star, tm.accent, [207, 58, 52], [95, 159, 201], [38, 74, 96]].forEach(add);
  while (out.length < 3) out.push(tm.star);
  return out;
}

export function decorate(im, r, spot, tm) {
  const c = paints(im, tm);
  const balls = [];
  [2, 3, 4, 5, 6].forEach((n, tier) => {
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.25, 1.25, (i + 0.5) / n) + (r() - 0.5) * 0.16;
      const [x, y] = spot(tier, a, 0.86 + r() * 0.1);
      balls.push({ hx: x, hy: y, x, y, a: 0, v: 0, hit: -9, k: r(), big: tier > 0 && r() < 0.72, c: c[(i * 3 + tier * 2) % c.length], note: (4 - tier) * 2 + (i % 3), t0: 5.0 + (4 - tier) * 0.28 + r() * 0.3 });
    }
  });
  // 灯串：每层中间斜斜地绕一道
  const lights = [];
  for (let tier = 1; tier < 5; tier++) {
    const steps = 26 + tier * 16; const every = 7;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; const a = lerp(-1.42, 1.42, tier % 2 ? u : 1 - u);
      const [x, y] = spot(tier, a, 0.5 + 0.2 * u);
      lights.push({ x, y: y + 5 * Math.abs(Math.sin(u * Math.PI * (tier + 1))), bulb: i % every === 3, k: r(), t0: 4.7 + (4 - tier) * 0.32 + u * 0.4 });
    }
  }
  // 树下的礼物：包装纸也用同一套颜色
  const gifts = [[150, 0, c[0], c[1]], [186, 1, c[2], tm.snow], [318, 0, c[1], c[0]]].map(([x, kind, paper, tie], i) => ({ x: x + (r() - 0.5) * 10, y: 664 + i % 2 * 3, kind, paper, tie, t0: 5.9 + i * 0.22 }));
  return { balls, lights, gifts, starAt: 6.55 };
}
