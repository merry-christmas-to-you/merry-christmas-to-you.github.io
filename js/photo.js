// 自己的照片：裁成 3:4，压到两千多字节放进链接，再变成像素画；不上传
import { canvas, clamp } from './util.js?v=67e3d1cc14';
import { ART } from './art.js?v=67e3d1cc14';

import { SIZE, sizeFor, squeeze, expand } from './codec.js?v=67e3d1cc14';

export const MAX_BYTES = 2600; // 收信时最多接受这么大
const TARGET = 1700; // 寄信时压到这么小，装得进二维码
// 旧一点的手机没有 createImageBitmap，退回用 <img> 解码
async function decode(blob, opt) {
  try { return await createImageBitmap(blob, opt); } catch { /* 往下走 */ }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}
export const open = (file) => decode(file, { imageOrientation: 'from-image' });

// 头一天发出去的信里照片是省掉哈夫曼表的 JPEG，收到时补回
const TABLES = Uint8Array.from(atob('AAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fo='), (x) => x.charCodeAt(0));
const parts = (b) => { // 把文件头拆成一段一段
  const list = [];
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda) { const n = 2 + ((b[i + 2] << 8) | b[i + 3]); list.push({ kind: b[i + 1], data: b.subarray(i, i + n) }); i += n; }
  return { list, rest: b.subarray(i) };
};
const join = (list) => { const o = new Uint8Array(list.reduce((s, v) => s + v.length, 0)); let i = 0; for (const v of list) { o.set(v, i); i += v.length; } return o; };
function whole(b) {
  const { list, rest } = parts(b);
  if (list.some((s) => s.kind === 0xc4)) return b;
  const n = TABLES.length + 2;
  return join([b.subarray(0, 2), ...list.map((s) => s.data), Uint8Array.of(0xff, 0xc4, n >> 8, n & 255), TABLES, rest]);
}

function crop(src, w, h) {
  let [from, fw, fh] = [src, src.width, src.height];
  while (fw > w * 4 && fh > h * 4) {
    const t = canvas(fw / 2, fh / 2);
    t.getContext('2d').drawImage(from, 0, 0, t.width, t.height);
    [from, fw, fh] = [t, t.width, t.height];
  }
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const s = Math.max(w / fw, h / fh);
  g.imageSmoothingQuality = 'high';
  // 人脸多半在中间偏上
  g.drawImage(from, (w - fw * s) / 2, (h - fh * s) * 0.35, fw * s, fh * s);
  return c;
}

export async function pack(src) {
  const c = crop(src, SIZE.w, SIZE.h);
  const bytes = squeeze(c.getContext('2d').getImageData(0, 0, SIZE.w, SIZE.h), TARGET);
  return { bytes, im: await unpack(bytes) };
}

// 来自链接的照片：先看文件头里的尺寸，再交给浏览器解码
function sizeOf(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc2) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
function finish(src, { w, h } = ART, colors = 40) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return pixelate(g.getImageData(0, 0, w, h), colors);
}
export async function unpack(bytes) {
  if (bytes[0] !== 0xff) {
    const im = expand(bytes);
    if (!im) return null;
    const c = canvas(im.width, im.height); c.getContext('2d').putImageData(im, 0, 0);
    return finish(c, bytes[0] === 1 ? ART : sizeFor(bytes), bytes[0] === 3 ? 128 : 40); // 新照片一格对一格，颜色也多留一些，只剩一点像素感
  }
  const size = sizeOf(bytes);
  if (!size || size[0] < 8 || size[1] < 8 || size[0] > ART.w || size[1] > ART.h) return null;
  try {
    return finish(await decode(new Blob([whole(bytes)], { type: 'image/jpeg' })));
  } catch {
    return null;
  }
}

// 收成几十个颜色，稍微提一点对比和饱和，压缩的脏点也就看不见了
function pixelate(im, colors) {
  const d = im.data;
  const pts = [];
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    pts.push([0, 1, 2].map((k) => clamp((l + (d[i + k] - l) * 1.22 - 128) * 1.08 + 130, 0, 255)));
  }
  let boxes = [pts.map((_, i) => i)];
  const spread = (b) => {
    let best = [0, 0];
    for (let k = 0; k < 3; k++) {
      let lo = 255; let hi = 0;
      for (const i of b) { const v = pts[i][k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi - lo > best[0]) best = [hi - lo, k];
    }
    return best;
  };
  while (boxes.length < colors) {
    const s = boxes.map((b) => spread(b)[0] * Math.sqrt(b.length));
    const i = s.indexOf(Math.max(...s));
    if (!s[i]) break;
    const k = spread(boxes[i])[1];
    const b = boxes[i].sort((p, q) => pts[p][k] - pts[q][k]);
    boxes.splice(i, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
  }
  for (const b of boxes) {
    const m = [0, 1, 2].map((k) => b.reduce((s, i) => s + pts[i][k], 0) / b.length);
    for (const i of b) { d[i * 4] = m[0]; d[i * 4 + 1] = m[1]; d[i * 4 + 2] = m[2]; d[i * 4 + 3] = 255; }
  }
  return im;
}
