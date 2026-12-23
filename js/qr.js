// 二维码：前面网址按字节存，后面信的内容按“大写字母和数字”存，更省地方
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const EC = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28] };
const BLOCKS = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25], M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49] };
const raw = (v) => { let n = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; } return n; };
const room = (v, e) => (raw(v) >> 3) - EC[e][v - 1] * BLOCKS[e][v - 1];
const mul = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11d); r ^= ((b >>> i) & 1) * a; } return r; };
function parity(data, n) {
  const g = new Array(n).fill(0); g[n - 1] = 1; let root = 1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = mul(root, 2); }
  const r = new Array(n).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}

export function qr(head, tail) { // 返回 true/false 的方阵
  const bytes = [...new TextEncoder().encode(head)];
  const write = (v) => {
    const o = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) o.push((x >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    put(2, 4); put(tail.length, v < 10 ? 9 : v < 27 ? 11 : 13);
    for (let i = 0; i < tail.length; i += 2) { const a = ALNUM.indexOf(tail[i]); if (i + 1 < tail.length) put(a * 45 + ALNUM.indexOf(tail[i + 1]), 11); else put(a, 6); }
    return o;
  };
  let v = 1; let e = 'M';
  while (v <= 40 && write(v).length > room(v, 'M') * 8) v++;
  if (v > 16) { e = 'L'; v = 1; while (v <= 40 && write(v).length > room(v, 'L') * 8) v++; } // 内容多时少留一点纠错，格子才不会太小
  if (v > 40) return null;
  const bits = write(v); const cap = room(v, e) * 8;
  for (let i = 0; i < 4 && bits.length < cap; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0xec; data.length < cap / 8; p ^= 0xec ^ 0x11) data.push(p);
  // 分块、纠错、交错
  const nb = BLOCKS[e][v - 1]; const ne = EC[e][v - 1]; const all = raw(v) >> 3; const short = nb - (all % nb); const sl = Math.floor(all / nb);
  const blocks = []; for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + sl - ne + (i < short ? 0 : 1)); k += d.length; blocks.push({ d, p: parity(d, ne) }); }
  const code = []; for (let i = 0; i <= sl - ne; i++) for (const b of blocks) if (i < b.d.length) code.push(b.d[i]);
  for (let i = 0; i < ne; i++) for (const b of blocks) code.push(b.p[i]);
  // 摆格子
  const n = v * 4 + 17; const m = Array.from({ length: n }, () => new Array(n).fill(false)); const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, b) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = !!b; fixed[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const al = []; if (v > 1) { const k = Math.floor(v / 7) + 2; const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (k * 2 - 2)) * 2; for (let i = 0, p = n - 7; i < k - 1; i++, p -= step) al.unshift(p); al.unshift(6); }
  al.forEach((cx, i) => al.forEach((cy, j) => { const z = al.length - 1; if ((i === 0 && j === 0) || (i === 0 && j === z) || (i === z && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  const format = (mask) => {
    const d = ((e === 'L' ? 1 : 0) << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const f = ((d << 10) | r) ^ 0x5412; const b = (i) => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, b(i)); set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, b(i)); set(8, n - 8, 1);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const f = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3); const b = Math.floor(i / 3); set(a, b, (f >>> i) & 1); set(b, a, (f >>> i) & 1); } }
  let k = 0;
  for (let r = n - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let t = 0; t < n; t++) for (let j = 0; j < 2; j++) { const x = r - j; const y = ((r + 1) & 2) === 0 ? n - 1 - t : t; if (!fixed[y][x] && k < code.length * 8) { m[y][x] = ((code[k >> 3] >>> (7 - (k & 7))) & 1) === 1; k++; } } }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (q) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASK[q](x, y) === 0) m[y][x] = !m[y][x]; };
  const score = () => { // 越均匀越好认
    let s = 0; let dark = 0;
    for (let a = 0; a < n; a++) for (const get of [(b) => m[a][b], (b) => m[b][a]]) { let run = 0; let line = ''; for (let b = 0; b < n; b++) { const c = get(b); line += c ? 1 : 0; run = b && c === get(b - 1) ? run + 1 : 1; if (run === 5) s += 3; else if (run > 5) s++; } for (const f of ['10111010000', '00001011101']) for (let i = line.indexOf(f); i >= 0; i = line.indexOf(f, i + 1)) s += 40; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3; }
    return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  };
  let best = 0; let low = Infinity; for (let q = 0; q < 8; q++) { flip(q); format(q); const s = score(); if (s < low) { low = s; best = q; } flip(q); }
  flip(best); format(best);
  return m;
}
