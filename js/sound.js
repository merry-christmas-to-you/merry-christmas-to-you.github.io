// 声音全部现场合成：撕纸、松子落进松果、风、几声轻铃
let ac = null;
let out = null;
let hiss = null;

export function wake() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function noise(freq, q, gain, len, type = 'bandpass') {
  const s = ac.createBufferSource();
  const f = ac.createBiquadFilter();
  const g = ac.createGain();
  s.buffer = hiss; s.loop = true;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, ac.currentTime);
  g.gain.linearRampToValueAtTime(gain, ac.currentTime + Math.min(0.12, len * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + len);
  s.connect(f).connect(g).connect(out);
  s.start(0, Math.random() * 0.8);
  s.stop(ac.currentTime + len);
}
export const rip = (k) => ac && noise(1800 + Math.random() * 3200, 0.8, 0.05 + k * 0.1, 0.07 + k * 0.05);
function knock(f, v, len) {
  const t = ac.currentTime; const o = ac.createOscillator(); const g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
let ticked = 0;
export function tick() { if (ac && ac.currentTime - ticked > 0.045) { ticked = ac.currentTime; knock(620 + Math.random() * 520, 0.05, 0.05); } } // 松子落进松果
export const tok = () => ac && knock(260, 0.16, 0.12);
export function creak() { if (ac) for (let i = 0; i < 9; i++) setTimeout(() => knock(340 - i * 14 + Math.random() * 60, 0.05, 0.05), i * 110 + Math.random() * 40); }
export function thud() { if (ac) { knock(110, 0.3, 0.22); noise(900, 0.4, 0.14, 0.35); } }
export const wind = (k) => ac && noise(500 + k * 500, 0.5, 0.05 + k * 0.1, 0.7);
export const flip = () => ac && noise(1500, 0.6, 0.12, 0.22);
export function chime() {
  if (!ac) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t = ac.currentTime + i * 0.13; const o = ac.createOscillator(); const g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(out); o.start(t); o.stop(t + 1.2);
  });
}
// 碰到彩球：一声小铃
const SCALE = [659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32, 2637.02];
export function bell(n = 0) {
  if (!ac) return;
  const t = ac.currentTime;
  [[1, 0.05, 0.9], [2.76, 0.018, 0.4]].forEach(([k, v, len]) => {
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = 'sine'; o.frequency.value = SCALE[n % SCALE.length] * k;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
  });
}
