import { canvas, chars, clamp, smooth, D, CARD } from './util.js?v=67e3d1cc16';
import { ART, SCENES, PHOTO, paint, paintPaper, themeOf, toCanvas, css } from './art.js?v=67e3d1cc16';
import { open, pack, unpack } from './photo.js?v=67e3d1cc16';
import { encode, decode, LIMITS, valid, size } from './link.js?v=67e3d1cc16';
import { Cone, DESK } from './cone.js?v=67e3d1cc16';
import { temper } from './temper.js?v=67e3d1cc16';
import { wrap } from './gift.js?v=67e3d1cc16';
import { LANGS, LABELS, words } from './words.js?v=67e3d1cc16';
import { Tree } from './tree.js?v=67e3d1cc16';
import * as sound from './sound.js?v=67e3d1cc16';

const $ = (id) => document.getElementById(id);
const HOST = (() => { try { return parent !== window && parent.__letter; } catch { return null; } })(); // 房间把这封信装在里面
const PREVIEW = true;
const home = () => { if (!PREVIEW) history.replaceState(null, '', location.pathname); };
const stage = $('stage');
const g = stage.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const F = { to: $('to'), body: $('body'), from: $('from') };
const EGG = $('egg');
const ICON = {
  flip: '<svg viewBox="0 0 24 24"><path d="M12 4H6.5A2.5 2.5 0 0 0 4 6.500v11A2.500 2.500 0 0 0 6.500 20H12z"/><path d="M12 4h5.500A2.500 2.500 0 0 1 20 6.500v11a2.500 2.500 0 0 1-2.500 2.500H12" stroke-dasharray="3 2.600"/></svg>',
  again: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.200-5.100L19 9M19 4.500V9h-4.500"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/></svg>',
  letter: '<svg viewBox="0 0 24 24"><path d="M3.5 6h17v12.500h-17zM3.500 6.500 12 13l8.500-6.500"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>',
};

let W = 0; let H = 0; let S = 1; let OX = 0; let OY = 0; let DPR = 1; let backdrop = null;
let mode = 'write';
let side = 'front';
let turns = 0;
let scene = 4;
let im = null; // 当前这张画
let theme = null;
let mine = null; // 自己的照片 { bytes, im }
let seed = (Math.random() * 65536) | 0;
let cone = null;
let trial = false; // 寄信人先种一颗看看
let tree = null;
let cache = [];
// 语言：自己选过的优先；没选过就跟着收到的那封信；都没有就是英文
let lang = 0; let t = words(0);
const kept = () => { try { return LANGS.indexOf(localStorage.getItem('lang')); } catch { return -1; } };
function speak(n) {
  lang = n; t = words(n);
  document.documentElement.lang = LANGS[n];
  const [a, b] = $('hello').children; a.innerText = t.hello; b.textContent = t.sub;
  F.to.placeholder = t.dear; F.body.placeholder = t.body; F.from.placeholder = t.name;
  $('rto').lastElementChild.textContent = t.comma; $('rfrom').firstElementChild.textContent = t.dash;
  $('leave').setAttribute('aria-label', t.leave); hear();
  [...$('langs').children].forEach((c, i) => c.setAttribute('aria-pressed', i === n));
  if (mode === 'home') { note(''); starters(); }
  fitNames();
}

function layout() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(2, devicePixelRatio || 1);
  S = Math.min(W / D.w, H / D.h);
  OX = (W - D.w * S) / 2; OY = (H - D.h * S) / 2;
  stage.width = W * DPR; stage.height = H * DPR;
  $('world').style.transform = `translate(${OX}px,${OY}px) scale(${S})`;
  backdrop = canvas(W / 2, H / 2);
  const b = backdrop.getContext('2d');
  const q = b.createRadialGradient(W / 4, H * 0.27, 0, W / 4, H * 0.27, Math.hypot(W, H) * 0.34);
  q.addColorStop(0, '#eceef0'); q.addColorStop(0.55, '#e3e5e6'); q.addColorStop(1, '#dcdee0');
  b.fillStyle = q; b.fillRect(0, 0, W / 2, H / 2);
  const t = b.createLinearGradient(0, 0, 0, H * 0.24);
  t.addColorStop(0, 'rgba(196,197,199,.85)'); t.addColorStop(1, 'rgba(214,216,218,0)');
  b.fillStyle = t; b.fillRect(0, 0, W / 2, H / 2);
  tree?.size(W, H, S, OX, OY); cone?.size(W, H, S, OX, OY);
}

const note = (s) => { $('note').textContent = s; };
function setMode(m) { mode = m; $('gift').hidden = m !== 'gifted'; document.body.dataset.mode = m; delete document.body.dataset.busy; $('link').classList.remove('show'); }
function buttons(list) {
  $('buttons').replaceChildren(...list.map(([label, fn, kind, icon]) => {
    const b = document.createElement('button');
    if (icon) { b.innerHTML = ICON[icon]; b.className = `icon ${kind ?? ''}`; b.setAttribute('aria-label', label); } else { b.textContent = label; b.className = kind ?? ''; }
    b.onclick = () => { sound.wake(); fn(); };
    return b;
  }));
}

const ruler = canvas(1, 1).getContext('2d');
function fitNames() {
  ruler.font = `18px ${getComputedStyle(F.to).fontFamily}`;
  for (const k of ['to', 'from']) F[k].style.width = `${Math.min(k === 'to' ? 280 : 186, Math.ceil(ruler.measureText(F[k].value || F[k].placeholder).width) + 1)}px`;
}

function drawFront(c) {
  const k = c.width / CARD.w;
  const q = c.getContext('2d');
  q.fillStyle = '#fbfaf8'; q.fillRect(0, 0, c.width, c.height);
  q.imageSmoothingEnabled = false;
  q.drawImage(toCanvas(im), CARD.border * k, CARD.border * k, c.width - CARD.border * 2 * k, c.height - CARD.border * 2 * k);
  return c;
}
function dress() {
  theme = { ...themeOf(scene, im), temper: temper(im) };
  drawFront($('front'));
  $('paper').getContext('2d').putImageData(paintPaper(theme), 0, 0);
  $('back').style.setProperty('--pen', css(theme.ink));
}
function choose(n) {
  scene = n;
  im = n === PHOTO ? mine.im : (cache[n] ??= paint(n));
  dress();
  [...$('picks').children].forEach((b, i) => b.setAttribute('aria-pressed', i === n));
}

function face(to) {
  if (side !== to) { turns += 180; side = to; sound.flip(); }
  document.body.dataset.side = side;
  $('turn').style.setProperty('--ry', `${turns}deg`);
  const back = side === 'back';
  $('back').inert = !back;
}

// 开场：先看见一棵长好的树，知道这是送给朋友的，再选合照
function welcome() {
  choose(0);
  $('card').hidden = true;
  tree = new Tree(im, theme, seed, null, drawFront(canvas(412, 537)));
  tree.size(W, H, S, OX, OY);
  tree.skip();
  setMode('home');
  note('');
  starters();
}
function starters() {
  buttons([[t.photo, () => $('file').click(), 'main'], [t.drawing, () => write(true)]]);
}
function write(keep) {
  setMode('write');
  cone = tree = null; trial = false;
  if (!keep) { home(); F.to.value = F.body.value = F.from.value = ''; seed = (Math.random() * 65536) | 0; }
  for (const k in F) F[k].readOnly = false;
  $('card').hidden = false; $('card').classList.remove('small');
  note(''); fitNames();
  buttons([[t.flip, () => face(side === 'front' ? 'back' : 'front'), '', 'flip'], [t.tear, tearUp, 'main']]);
}

const letter = () => ({ to: F.to.value.trim(), body: F.body.value.trimEnd(), from: F.from.value.trim() });
function tearUp() {
  if (!valid(letter())) { face('back'); note(t.first); F.body.focus({ preventScroll: true }); return; }
  document.activeElement?.blur();
  face('front');
  setMode('break');
  buttons([]); note('');
  $('card').classList.add('small');
  cone = new Cone(im, theme, seed, drawFront(canvas(824, 1074)));
  cone.size(W, H, S, OX, OY);
  cone.wait = calm ? 0.05 : 0.86;
  cone.onseed = sound.tick;
  cone.onclose = () => sound.creak();
  cone.onbump = sound.tok;
  cone.onshut = sealed;
}
function handoff() {
  $('card').hidden = true;
  if (!cone.touched) note(t.swipe);
}
function sealed() {
  sound.tok();
  setMode('cone');
  note('');
  const list = [[t.send, send, 'main']];
  if (!PREVIEW) list.push([t.trial, () => { trial = true; gift(); }]);
  buttons([...list, [t.another, () => { face('front'); write(); }, '', 'again']]);
}
function resting() { // 封好的松果，放在桌上
  cone = new Cone(im, theme, seed, null);
  cone.stage = 'shut'; cone.y = DESK;
  cone.size(W, H, S, OX, OY);
  tree = null; trial = false;
  $('card').hidden = true; $('card').classList.remove('small');
  side = 'front'; face('front');
  for (const k in F) F[k].readOnly = false;
  sealed();
}

// 收信人：种下，看它长成树
function gift() {
  $('card').hidden = true; $('card').classList.remove('small');
  side = 'front'; turns = 0; face('front');
  for (const k in F) F[k].readOnly = true;
  tree = null;
  cone = new Cone(im, theme, seed, null);
  cone.size(W, H, S, OX, OY);
  cone.onland = () => { sound.thud(); note(''); buttons([]); };
  cone.onborn = plant;
  setMode('gift');
  buttons([[t.plant, () => cone?.plant(), 'sr']]); // 看不见，留给读屏和键盘
  note(t.drag);
}
function plant() {
  const pieces = Array.from({ length: 420 }, () => ({ x: 238 + (Math.random() + Math.random() - 1) * 110, y: 644 + Math.random() * 18, c: cone.pick() }));
  tree = new Tree(im, theme, seed, pieces, drawFront(canvas(412, 537)));
  tree.size(W, H, S, OX, OY);
  tree.t = -1.5; // 先冒芽，再一路长高
  tree.onring = sound.bell;
  tree.ongrown = grown;
  tree.onhang = sound.hang; tree.onbox = sound.box;
  if (!calm) sound.grow();
  cone = null;
  setMode('tree');
  note(''); buttons([]);
  if (calm) { tree.skip(); grown(); }
}
function grown() {
  if (tree.gathering != null) return;
  sound.shine();
  buttons([[t.open, gather, 'glow', 'letter']]);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 微信里有时不给用，换老办法 */ }
  const t = document.createElement('textarea');
  t.value = text; t.readOnly = true; t.className = 'sr';
  document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 交给手动复制 */ }
  t.remove();
  return ok;
}
async function send() {
  const code = encode({ to: F.to.value.trim(), body: F.body.value.trimEnd(), from: F.from.value.trim(), scene, seed, lang, photo: scene === PHOTO ? mine.bytes : null });
  buttons([]); note('');
  HOST?.sent(code, EGG.value.trim());
  return;
  const url = `${location.origin}${location.pathname}#${encode({ to: F.to.value.trim(), body: F.body.value.trimEnd(), from: F.from.value.trim(), scene, seed, lang, photo: scene === PHOTO ? mine.bytes : null })}`;
  history.replaceState(null, '', url); // 从微信右上角转发时，带出去的也是这封信
  const l = letter();
  await Promise.race([document.fonts.load('96px "Fusion Pixel"', `Merry Christmas${t.cardTo}${t.cardFrom}${l.to}${l.from}`), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  const c = cone && wrap({ head: url.slice(0, -code.length), code, to: l.to, from: l.from, theme, seed, t, cone: cone.sprite() });
  if (!c) { share(url); return; }
  $('gift').src = c.toDataURL('image/png'); // 用图片，微信里长按才能转发、识别
  cone = null; setMode('gifted'); sound.wrapup(); setTimeout(sound.chime, 900);
  const touch = matchMedia('(pointer: coarse)').matches;
  note(touch ? t.hold : t.give);
  const save = () => { const a = document.createElement('a'); a.href = $('gift').src; a.download = 'merry-christmas.png'; a.click(); };
  buttons([...(touch ? [] : [[t.save, save, 'main']]), [t.link, () => share(url), '', 'link'], [t.another, () => { face('front'); write(); }, '', 'again']]);
}
async function share(url) {
  if (await copy(url)) note(t.copied);
  else {
    $('link').value = url; $('link').classList.add('show'); $('link').select();
    note(t.manual);
  }
}

async function receive(hash) {
  const o = decode(hash);
  const pic = o?.photo ? await unpack(o.photo) : null;
  if (!o || (o.photo && !pic)) {
    if (HOST) { HOST.none(); return; }
    home();
    write(); note(t.lost);
    return;
  }
  if (kept() < 0) speak(o.lang);
  for (const k in F) F[k].value = o[k];
  fitNames();
  if (o.photo) mine = { bytes: o.photo, im: pic };
  seed = o.seed;
  choose(o.scene);
  if (HOST?.mode === 'read') reread(); else gift();
}
function gather() {
  if (tree.gathering != null) return;
  note(''); buttons([]); cone = null;
  sound.wind(1);
  tree.gather();
  tree.ongather = () => {
    sound.chime(); sound.tune(0.8);
    if (side !== 'front') face('front');
    $('card').hidden = false;
    setMode('read');
    setTimeout(() => {
      face('back');
      buttons([[t.flip, () => face(side === 'front' ? 'back' : 'front'), '', 'flip']]);
      if (HOST?.egg) later();
    }, calm ? 50 : 1100);
  };
}

// 再读一遍：卡片直接浮在房间上面
function reread() {
  document.body.classList.add('over');
  for (const k in F) F[k].readOnly = true;
  side = 'front'; turns = 0; $('card').hidden = false;
  setMode('read'); note('');
  setTimeout(() => face('back'), calm ? 50 : 650);
  buttons([[t.flip, () => face(side === 'front' ? 'back' : 'front'), '', 'flip']]);
}
// 彩蛋：等人把信读完，再一笔一笔多写出一行
let still = false;
function later() {
  const all = chars(HOST.egg); let n = 0; let gone = 0; let was = performance.now();
  EGG.readOnly = true; EGG.value = '';
  const wait = HOST.fast ? 900 : clamp(size(F.body.value) * 170, 5000, 16000);
  const tick = () => {
    const now = performance.now(); if (side === 'back' && !document.hidden) gone += Math.min(200, now - was); was = now; // 翻到照片那面时不算
    if (gone < wait) { setTimeout(tick, 100); return; }
    if (n < all.length) { EGG.value = all.slice(0, ++n).join(''); if (n % 2) sound.pen(); setTimeout(tick, 150 + Math.random() * 130); return; }
    document.body.classList.add('egg');
  };
  tick();
}
// 每个字在屏幕上的位置，交给房间去拆成像素
function glyphs() {
  const list = []; const add = (el) => {
    const r = document.createRange(); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const node = w.currentNode; let i = 0; for (const c of node.data) { r.setStart(node, i); r.setEnd(node, i += c.length); const b = r.getClientRects()[0]; if (b && c.trim()) list.push([c, b.left, b.top, b.width, b.height]); } }
  };
  const back = $('back'); const made = [];
  for (const el of [F.to, F.body, F.from, EGG]) {
    const q = document.createElement('div'); const b = el.getBoundingClientRect(); const o = back.getBoundingClientRect(); const cs = getComputedStyle(el);
    q.className = 'mirror'; q.textContent = el.value;
    Object.assign(q.style, { left: `${(b.left - o.left) / S}px`, top: `${(b.top - o.top) / S}px`, width: `${b.width / S + (el === F.body ? 0 : 4)}px`, font: cs.font, lineHeight: '27px', textAlign: cs.textAlign, whiteSpace: el === F.body ? 'pre-wrap' : 'pre' });
    back.append(q); made.push(q); add(q);
  }
  made.forEach((q) => q.remove());
  return list;
}
function hatch() {
  if (still || !document.body.classList.contains('egg')) return;
  still = true; buttons([]); sound.wake(); sound.shine();
  $('turn').style.transition = 'none'; $('turn').style.setProperty('--ry', `${turns}deg`); $('turn').style.setProperty('--rx', '0deg');
  const p = $('paper').getBoundingClientRect(); const cs = getComputedStyle(F.body);
  const q = $('paper').getContext('2d').getImageData(20, 90, 1, 1).data;
  HOST.hatch({ list: glyphs(), size: 18 * S, family: cs.fontFamily, ink: cs.color, card: [p.left, p.top, p.width, p.height], paper: [...q].slice(0, 3), hide: () => document.body.classList.add('blank'), hush: () => sound.tune(0) });
}
$('eggs').onclick = hatch;

// 手势
let last = null;
const at = (e) => [(e.clientX - OX) / S, (e.clientY - OY) / S];
stage.addEventListener('pointerdown', (e) => {
  sound.wake();
  const [x, y] = at(e);
  try { stage.setPointerCapture(e.pointerId); } catch { /* 合成事件没有指针可抓 */ }
  if (mode === 'gift' && cone?.hold(x, y)) { note(''); sound.tick(); }
  else if (mode === 'gift' && cone?.stage === 'gift' && y > 610 && y < 720) cone.plant(); // 直接点雪地也行
  if (mode === 'cone' && cone && Math.abs(x - 238) < 90 && y > DESK - 180 && y < DESK + 20) { cone.poke(x < 238 ? 3 : -3); sound.tok(); }
  if (mode === 'tree' && tree?.grown && tree.gathering == null && Math.hypot(x - 238, y - 246) < 46) { gather(); return; }
  last = { x, y, t: e.timeStamp };
});
stage.addEventListener('pointermove', (e) => {
  const list = e.getCoalescedEvents?.() ?? [];
  for (const v of list.length ? list : [e]) {
    const [x, y] = at(v);
    if (mode === 'gift') cone?.drag(x, y);
    else if (last && mode === 'break' && cone) {
      const n = cone.tear(last.x, last.y, x, y);
      if (n) { note(''); document.body.dataset.busy = 1; sound.rip(clamp(n / 14, 0.2, 1)); }
    } else if (tree && last && mode === 'tree') {
      const dt = Math.max(4, v.timeStamp - last.t) / 1000;
      const n = tree.blow(x, y, (x - last.x) / dt, (y - last.y) / dt);
      if (n > 6 && performance.now() - puff > 260) { puff = performance.now(); sound.wind(clamp(n / 60, 0.1, 1)); }
    }
    last = last && { x, y, t: v.timeStamp };
  }
});
let puff = 0;
const up = () => { if (cone) { cone.drop(); if (mode === 'gift' && cone.stage === 'gift') note(t.drag); } last = null; };
stage.addEventListener('pointerup', up);
stage.addEventListener('pointercancel', up);
stage.addEventListener('pointerleave', () => { last = null; });

// 卡片随鼠标轻轻偏一点
addEventListener('pointermove', (e) => {
  if (calm || still || e.pointerType !== 'mouse' || $('card').hidden) return;
  const k = side === 'back' ? 0.35 : 1;
  $('turn').style.setProperty('--ry', `${turns + clamp((e.clientX - W / 2) / W, -0.5, 0.5) * 9 * k * (mode === 'break' ? 0 : 1)}deg`);
  $('turn').style.setProperty('--rx', `${-clamp((e.clientY - H / 2) / H, -0.5, 0.5) * 5 * k * (mode === 'break' ? 0 : 1) * (side === 'back' ? -1 : 1)}deg`);
});

let then = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
  const real = then ? (now - then) / 1000 : 0;
  then = now;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true;
  if (HOST?.mode === 'read') g.clearRect(0, 0, stage.width, stage.height); else g.drawImage(backdrop, 0, 0, stage.width, stage.height);
  const design = () => g.setTransform(S * DPR, 0, 0, S * DPR, OX * DPR, OY * DPR);
  if (cone) {
    if (cone.wait > 0) { cone.wait -= real; if (cone.wait <= 0) handoff(); }
    cone.update(dt * (calm && mode === 'break' ? 2 : 1));
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (cone) cone.draw(g, W, H);
    if (cone?.crumble && mode === 'break' && Math.random() < 0.3) sound.rip(0.15);
  }
  if (tree) {
    tree.update(dt, mode === 'tree');
    if (!(mode === 'read' && (tree.after = (tree.after ?? 0) + dt) > 0.5)) {
      design();
      if (tree.t > 1.2 && tree.gathering == null) {
        g.save(); g.translate(240, 672); g.scale(1, 0.07);
        const a = smooth(1.2, 4, tree.t) * 0.16;
        const q = g.createRadialGradient(0, 0, 0, 0, 0, 190); q.addColorStop(0, `rgba(30,32,38,${a})`); q.addColorStop(1, 'rgba(30,32,38,0)');
        g.fillStyle = q; g.fillRect(-190, -190, 380, 380); g.restore();
      }
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      tree.draw(g, W, H, 1);
    }
  }
}

// 限制字数和行数：写满就不再接着写
let before = '';
let composing = false;
const check = () => {
  if (composing) return;
  const b = F.body;
  const over = () => size(b.value) > LIMITS.body || b.scrollHeight > b.clientHeight + 2;
  if (over()) {
    const p = Math.max(0, b.selectionStart - (b.value.length - before.length));
    if (b.value.length > before.length && b.selectionStart < b.value.length) { b.value = before; b.setSelectionRange(p, p); } // 在中间插字：不动后面的
    else if (b.value.length > 700) b.value = b.value.slice(0, 700); // 在末尾粘贴太长：留下放得下的
    while (over()) b.value = chars(b.value).slice(0, -1).join('');
    before = b.value;
    note(t.full);
  } else { before = b.value; note(''); }
  for (const k of ['to', 'from']) while (size(F[k].value) > LIMITS.name) F[k].value = chars(F[k].value).slice(0, -1).join('');
  fitNames();
};
for (const k in F) {
  F[k].addEventListener('compositionstart', () => { composing = true; });
  F[k].addEventListener('compositionend', () => { composing = false; check(); });
  F[k].addEventListener('input', check);
}

function picks() {
  const list = SCENES.map((s, n) => {
    const b = document.createElement('button');
    b.append(toCanvas(cache[n] ??= paint(n)));
    b.setAttribute('aria-label', s.name);
    b.onclick = () => { sound.wake(); choose(n); };
    return b;
  });
  const add = document.createElement('button');
  add.setAttribute('aria-label', t.own);
  if (mine) add.append(toCanvas(mine.im)); else add.innerHTML = ICON.plus;
  add.onclick = () => (mine && scene !== PHOTO ? choose(PHOTO) : $('file').click());
  $('picks').replaceChildren(...list, add);
  [...$('picks').children].forEach((b, i) => b.setAttribute('aria-pressed', i === scene));
}
$('file').onchange = async () => {
  const f = $('file').files[0];
  $('file').value = '';
  if (!f) return;
  try { mine = await pack(await open(f)); scene = PHOTO; picks(); choose(PHOTO); note('');
    if (mode === 'home') { write(true); setTimeout(() => { if (mode === 'write' && side === 'front') face('back'); }, 1500); } // 先看一眼照片，再翻到背面写信
  } catch { note(t.bad); }
};
// 右上角的小喇叭
function hear() { const q = sound.quiet(); $('hush').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>${q ? '<path d="m16 9.500 5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9.500a3.500 3.500 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>'}</svg>`; $('hush').setAttribute('aria-label', q ? t.loud : t.hush); $('hush').setAttribute('aria-pressed', q); }
$('hush').onclick = () => { sound.wake(); sound.mute(!sound.quiet()); hear(); };
// 上一步：卡片 → 松果 → 照片；信 → 照片 → 开场。写过的字都留着
$('leave').onclick = () => {
  if (mode === 'gifted') resting();
  else if (mode !== 'write') write(true);
  else if (HOST && side === 'front') HOST.close();
  else if (side === 'back') { document.activeElement?.blur(); face('front'); note(''); } else welcome();
};
// 键盘弹出来会把窗口压矮，这时不重排，不然信纸会缩成一小块
const typing = () => Object.values(F).includes(document.activeElement);
addEventListener('resize', () => { if (!(typing() && innerWidth === W)) layout(); });
for (const k in F) F[k].addEventListener('blur', () => setTimeout(() => { if (typing()) return; scrollTo(0, 0); if (innerHeight !== H || innerWidth !== W) layout(); }, 120));
for (const k of ['contextmenu', 'selectstart']) document.addEventListener(k, (e) => { if (!e.target.closest?.('input,textarea,#gift')) e.preventDefault(); }); // 微信里长按不弹选中，只有卡片可以长按
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); }, { passive: false }); // 不让微信把整页拖下来
// 微信里调过字号的人，信纸也不会撑破
const steady = () => {
  const w = window.WeixinJSBridge;
  w.invoke('setFontSizeCallback', { fontSize: 0 });
  w.on('menu:setfont', () => w.invoke('setFontSizeCallback', { fontSize: 0 }));
};
if (window.WeixinJSBridge?.invoke) steady(); else document.addEventListener('WeixinJSBridgeReady', steady);
addEventListener('hashchange', () => !PREVIEW && location.hash.length > 1 && receive(location.hash));

$('langs').replaceChildren(...LABELS.map((s, n) => {
  const b = document.createElement('button');
  b.textContent = s; b.lang = LANGS[n];
  b.onclick = () => { sound.wake(); try { localStorage.setItem('lang', LANGS[n]); } catch { /* 记不住就算了 */ } speak(n); };
  return b;
}));
layout();
speak(Math.max(0, kept()));
picks();
choose(4);
face('front');
if (HOST && HOST.mode !== 'write') { // 先只露出雪地一样的底色，信到了再放松果
  $('card').hidden = true; setMode('wait');
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => HOST.ready?.()))); // 这一页真的画出来了，外面才撤掉遮挡
  Promise.resolve(HOST.code).then((c) => (c ? receive(typeof c === 'string' ? c : encode(c)) : HOST.none()));
} else write();
document.body.classList.toggle('own', !!HOST?.eggs);
stage.addEventListener('pointerup', () => { if (HOST && mode === 'read' && !HOST.egg) HOST.close(); }); // 点信纸外面就收起来
requestAnimationFrame(frame);
// 其余的字拆成了小块，写到哪些字才去取哪些
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'fonts/fonts.css' }));
document.fonts.addEventListener?.('loadingdone', fitNames); // 字体到了再量一次名字的宽度
