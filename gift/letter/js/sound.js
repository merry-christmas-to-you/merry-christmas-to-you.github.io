// 声音都是真实录音（出处见 snd/CREDITS.txt）：撕纸、翻页、松果、踩雪、树枝、铃铛，背景是一台老八音盒
const NAMES = ['page', 'rip', 'cone', 'wrap', 'snow', 'twig', 'leaves', 'bell', 'jingle', 'music'];
const MUSIC = 0.24; // 背景音乐很轻，盖不过手上的声音
const raw = {}; const buf = {};
let ac = null; let out = null; let song = null; let mood = 1; let hush = false;
try { hush = localStorage.getItem('hush') === '1'; } catch { /* 记不住就算了 */ }

// 程序到了就取音效；音乐最大，等音效都到了再取，不跟它们抢
const take = (n) => fetch(`snd/${n}.m4a`).then((q) => (q.ok ? q.arrayBuffer() : null)).catch(() => null);
for (const n of NAMES) if (n !== 'music') raw[n] = take(n);
raw.music = Promise.all(Object.values(raw)).then(() => take('music'));
async function load(n) {
  const b = await raw[n]; if (!b) return;
  const a = await new Promise((ok, no) => { ac.decodeAudioData(b, ok, no); }).catch(() => null); if (!a) return;
  const d = a.getChannelData(0); let i = 0; while (i < 6000 && Math.abs(d[i]) < 0.004) i++;
  buf[n] = { a, from: n === 'music' ? 0 : i / a.sampleRate }; // 压缩会在开头垫一点空白，跳过去
  if (n === 'music') play();
}
export function wake() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    const soft = ac.createDynamicsCompressor(); soft.threshold.value = -14; soft.ratio.value = 6;
    out = ac.createGain(); out.gain.value = hush ? 0 : 1;
    out.connect(soft).connect(ac.destination);
    NAMES.forEach(load);
  }
  if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
}
for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, wake, { capture: true, passive: true }); // 手机上要抬手那一下才准出声
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); });

// 背景音乐：慢慢响起，一遍放完停一会儿再来
function play() {
  song ??= ac.createGain(); song.gain.value = 0; song.connect(out); level(2.2);
  const again = () => { const s = ac.createBufferSource(); s.buffer = buf.music.a; s.connect(song); s.onended = () => { s.disconnect(); again(); }; s.start(ac.currentTime + 0.8); };
  again();
}
function level(sec) { if (song) song.gain.setTargetAtTime(MUSIC * mood, ac.currentTime, sec / 3); }
export function tune(m, sec = 2) { mood = m; level(sec); }
export const quiet = () => hush;
export function mute(v) { hush = v; try { localStorage.setItem('hush', v ? '1' : '0'); } catch { /* 同上 */ } out?.gain.setTargetAtTime(v ? 0 : 1, ac.currentTime, 0.05); }

// 从录音里取一小段来放
function hit(n, vol, { at = 0, len = 9, rate = 1, wait = 0, low = 0 } = {}) {
  const b = buf[n]; if (!b || ac.state !== 'running') return;
  const s = ac.createBufferSource(); const g = ac.createGain(); const t = ac.currentTime + wait;
  s.buffer = b.a; s.playbackRate.value = rate;
  const off = b.from + at; const d = Math.min(len, (b.a.duration - off) / rate); if (d <= 0.02) return;
  const f = Math.min(0.06, d * 0.4);
  g.gain.setValueAtTime(at ? 0 : vol, t); if (at) g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.setValueAtTime(vol, t + d - f); g.gain.linearRampToValueAtTime(0, t + d);
  let end = s; if (low) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = low; s.connect(q); end = q; }
  end.connect(g).connect(out); s.start(t, off, d * rate + 0.02); s.onended = () => g.disconnect();
}
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[(Math.random() * l.length) | 0];
const gate = {}; const every = (k, ms) => { const n = performance.now(); if (n - (gate[k] ?? -1e9) < ms) return false; gate[k] = n; return true; };

export const flip = () => hit('page', 0.6, { rate: rnd(0.92, 1.08) });
// 划得越快，撕得越响、越利落
export function rip(k) { if (every('rip', 70)) hit('rip', 0.25 + k * 0.6, { at: rnd(0.02, 1.1), len: 0.12 + k * 0.12, rate: rnd(0.85, 1) + k * 0.25 }); }
const CLICKS = [0.31, 0.44, 1.07, 1.23, 1.45, 1.69, 1.84, 2.08, 2.24];
export function tick() { if (every('tick', 55)) hit('cone', rnd(0.2, 0.42), { at: pick(CLICKS), len: 0.09, rate: rnd(1.1, 1.5) }); } // 一片片鳞片扣上
export const tok = () => hit('cone', 0.75, { at: pick([1.07, 2.08]), len: 0.2, rate: rnd(0.8, 0.95) });
export const creak = () => hit('cone', 0.75, { at: 1.05, rate: 0.95 });
export function thud() { hit('snow', 0.95, { rate: 0.86 }); tune(0.35, 0.6); }
export function wrapup() { hit('wrap', 0.5); }
// 长高：细枝轻轻响，松针沙沙，音乐慢慢回来
export function grow() {
  hit('leaves', 0.4, { len: 5.6 });
  for (const [w, at] of [[0.5, 0.38], [1.4, 0], [2.3, 0.38], [3.3, 0.84], [4.1, 1.2]]) hit('twig', rnd(0.16, 0.3), { wait: w, at, len: 0.4, rate: rnd(0.85, 1.15) });
  tune(1, 5);
}
export function wind(k) { hit('leaves', 0.3 + k * 0.6, { at: rnd(0.6, 3.4), len: 0.5 + k * 0.5, rate: rnd(0.95, 1.25) }); if (k > 0.4) hit('twig', 0.2, { at: pick([0, 0.38, 0.84]), len: 0.25 }); }
// 铃铛：碰哪颗彩球，高低不一样
const NOTES = [0.75, 0.84, 0.94, 1, 1.12, 1.26, 1.33, 1.5, 1.68, 1.89, 2];
export const bell = (n = 0, vol = 0.6) => hit('bell', vol, { rate: NOTES[n % NOTES.length] });
export const hang = (n) => every('hang', 60) && bell(n, 0.16); // 彩球一颗颗挂上去
export const box = () => hit('wrap', 0.3, { at: rnd(0.4, 1.6), len: 0.3, rate: 1.1 }); // 礼物落到树下
export function chime() { hit('jingle', 0.7); }
export function shine() { hit('jingle', 0.85); [3, 5, 7, 10].forEach((n, i) => hit('bell', 0.3, { rate: NOTES[n], wait: 0.12 + i * 0.13 })); tune(1.5, 1.5); }

export const pen = () => hit('page', 0.10, { at: rnd(0.05, 0.3), len: 0.07, rate: rnd(1.5, 1.9) }); // 笔尖擦过纸
