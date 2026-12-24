// 照片的气质：不照搬颜色，只取它的色相、冷暖、浓淡，调出一棵树的配色
import { clamp, lerp } from './util.js?v=67e3d1cc17';

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1);
export function lch([r, g, b]) {
  [r, g, b] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
export function rgb(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180); const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam);
}
const gap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const NAMES = [[20, '玫瑰色'], [45, '枫红色'], [68, '琥珀色'], [112, '暖金色'], [168, '松绿色'], [215, '湖青色'], [282, '银蓝色'], [326, '雾紫色'], [361, '樱粉色']];

export function temper(im) {
  const bins = new Float64Array(36); const chroma = new Float64Array(36); const count = new Float64Array(36);
  let n = 0; let light = 0; let sum = 0;
  for (let i = 0; i < im.data.length; i += 12) {
    const [L, C, h] = lch([im.data[i], im.data[i + 1], im.data[i + 2]]);
    n++; light += L; sum += C;
    if (C < 0.018 || L < 0.16) continue;
    const k = Math.floor(h / 10) % 36;
    bins[k] += C ** 1.3; chroma[k] += C; count[k]++;
  }
  light /= n; sum /= n;
  const soft = Array.from(bins, (v, k) => v + 0.7 * (bins[(k + 1) % 36] + bins[(k + 35) % 36]));
  const top = soft.indexOf(Math.max(...soft));
  const h1 = top * 10 + 5;
  const others = soft.map((v, k) => (gap(k * 10 + 5, h1) >= 45 ? v : 0));
  const k2 = others.indexOf(Math.max(...others));
  const rich = others[k2] > soft[top] * 0.16;
  const h2 = rich ? k2 * 10 + 5 : (h1 + (h1 < 110 || h1 > 320 ? 26 : -26) + 360) % 360;
  const own = chroma[top] / Math.max(1, count[top]);
  const grey = sum < 0.022;
  const earthy = h1 > 25 && h1 < 112; // 棕色压暗会像枯树，提成金和琥珀
  const red = !grey && own > 0.13 && (h1 <= 45 || h1 >= 350); // 正红不往粉里偏
  const C = red ? 0.165 : grey ? clamp(sum, 0.012, 0.024) : clamp(own * 1.05, earthy ? 0.1 : 0.05, 0.135);
  const lift = (light - 0.55) * 0.22 + (earthy ? 0.05 : 0) + (grey ? 0.08 : 0) - (red ? 0.07 : 0);
  const turn = red ? 16 : (((h2 - h1 + 540) % 360) - 180); // 暗处是主色，亮处往第二个颜色偏一点
  const ramp = [0.27, 0.38, 0.49, 0.6, 0.72, 0.83].map((L, i) => rgb(clamp(L + lift, 0.2, 0.92), C * [0.7, 0.9, 1, 1, 0.9, 0.66][i], h1 + clamp(turn, rich ? -30 : -9, rich ? 30 : 9) * 0.8 * (i / 5)));
  const cool = grey || (h1 > 165 && h1 < 300);
  const pink = !cool && (h1 >= 300 || h1 < 25);
  return {
    ramp, h1, h2, C, cool,
    snow: rgb(0.97, 0.01, h1),
    glow: cool ? [168, 206, 255] : pink ? [255, 204, 176] : [255, 210, 116],
    star: cool ? rgb(0.79, 0.085, 245) : pink ? rgb(0.83, 0.135, 76) : rgb(0.85, 0.145, 84),
    accent: rgb(0.68, 0.13, h2),
    name: grey ? '银白色' : NAMES.find(([a]) => h1 < a)[1],
  };
}
