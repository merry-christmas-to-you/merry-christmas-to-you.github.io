// 信 ⇄ 链接。内容放在 # 后面，不随请求发给服务器；这是编码，不是加密。
import { chars } from './util.js?v=968ca41326';
import { PHOTO } from './art.js?v=968ca41326';
import { MAX_BYTES } from './photo.js?v=968ca41326';

export const LIMITS = { body: 150, name: 10 };
// 英文字母窄一半，两个算一个字
export const size = (s) => chars(s).reduce((n, c) => n + (c.length === 1 && c < '\u0100' ? 0.5 : 1), 0);
const PREFIX = 'l1.';

function checksum(s) {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193);
  return (x >>> 0).toString(36);
}
export const valid = ({ to, body, from }) => !!body.trim() && size(body) <= LIMITS.body && body.length <= 1200
  && [to, from].every((s) => size(s) <= LIMITS.name && s.length <= 90 && !s.includes('\n'));

// 二维码里用的写法：每两个字节写成三个字符，只用大写字母、数字和几个符号
const B41 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.*$:';
const SHORT = 'M1';
const pad = (s) => checksum(s).toUpperCase().padStart(7, '0');
const to41 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 2) { let v = i + 1 < b.length ? b[i] * 256 + b[i + 1] : b[i]; for (let k = 0; k < (i + 1 < b.length ? 3 : 2); k++) { s += B41[v % 41]; v = Math.floor(v / 41); } } return s; };
const from41 = (s) => { const o = []; for (let i = 0; i < s.length; i += 3) { const p = [...s.slice(i, i + 3)].map((c) => B41.indexOf(c)); if (p.length < 2 || p.includes(-1)) return null; const v = p.reduceRight((a, d) => a * 41 + d, 0); if (p.length === 3) { if (v > 65535) return null; o.push(v >> 8, v & 255); } else { if (v > 255) return null; o.push(v); } } return Uint8Array.from(o); };

function pack(o) {
  const text = JSON.stringify([o.to, o.body, o.from, o.scene, o.seed, ...(o.lang ? [o.lang] : [])]);
  const u8 = new TextEncoder().encode(text);
  const wide = text.length * 2 < u8.length;
  const bytes = wide ? Uint8Array.from({ length: text.length * 2 }, (_, i) => (i & 1 ? text.charCodeAt(i >> 1) & 255 : text.charCodeAt(i >> 1) >> 8)) : u8;
  return Uint8Array.of(+wide, bytes.length >> 8, bytes.length & 255, ...bytes, ...(o.photo ?? []));
}

export function encode(o) { const data = to41(pack(o)); return SHORT + pad(data) + data; }

// 链接来自别人，逐项校验，不对就返回 null
function fresh(code) {
  let s = code; try { s = decodeURIComponent(code); } catch { /* 原样 */ }
  if (!s.startsWith(SHORT) || pad(s.slice(9)) !== s.slice(2, 9)) return null;
  return from41(s.slice(9));
}
function old(code) { // 最早发出去的链接
  const [data, sum, ...rest] = code.slice(PREFIX.length).split('.');
  if (rest.length || checksum(data) !== sum) return null;
  return Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
export function decode(hash) {
  try {
    const code = hash.replace(/^#/, '');
    if (code.length > 9000) return null;
    const all = code.startsWith(PREFIX) ? old(code) : fresh(code);
    if (!all) return null;
    const end = 3 + ((all[1] << 8) | all[2]);
    if (end > all.length || all[0] > 1) return null;
    const bytes = all.subarray(3, end);
    let text = '';
    if (all[0]) for (let i = 0; i + 1 < bytes.length; i += 2) text += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    else text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const v = JSON.parse(text);
    if (!Array.isArray(v) || v.length < 5 || v.length > 6) return null;
    const [to, body, from, scene, seed, lang = 0] = v;
    if (![to, body, from].every((s) => typeof s === 'string') || ![scene, seed, lang].every(Number.isInteger) || lang < 0 || lang > 2) return null;
    const o = { to, body, from, scene, seed, lang };
    const photo = all.slice(end);
    if (scene < 0 || scene > PHOTO || seed < 0 || seed > 65535 || !valid(o) || (scene === PHOTO) !== photo.length > 0 || photo.length > MAX_BYTES) return null;
    if (photo.length) o.photo = photo;
    return o;
  } catch {
    return null;
  }
}
