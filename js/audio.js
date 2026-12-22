// 全部音效與音樂都用 WebAudio 即時合成，沒有任何音檔。
let ac, master, sfxBus, musBus, noise, muted = false;
export const isMuted = () => muted;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  ac = new C();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
  master.connect(comp); comp.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  musBus = ac.createGain(); musBus.gain.value = 0.26; musBus.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.02); }

function burst(t, dur, type, f0, f1, vol, q = 1, bus = sfxBus) {
  const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const v = ac.createGain(); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(v); v.connect(bus); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
}
function tone(t, dur, type, f0, f1, vol, bus = sfxBus, att = 0.002) {
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const v = ac.createGain(); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + att); v.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(v); v.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}
const rnd = (a, b) => a + Math.random() * (b - a);

const FX = {
  whoosh: (t) => burst(t, 0.13, 'bandpass', 500, 1900, 0.22, 1.4),
  punch: (t) => { tone(t, 0.13, 'sine', rnd(170, 210), 50, 0.9); burst(t, 0.07, 'lowpass', 2600, 500, 0.8); },
  kick: (t) => { tone(t, 0.17, 'sine', rnd(140, 160), 40, 1); burst(t, 0.09, 'lowpass', 1700, 260, 0.9); },
  slap: (t) => { const k = rnd(0.9, 1.15); burst(t, 0.028, 'highpass', 2400 * k, 1800, 1.3); burst(t + 0.006, 0.11, 'bandpass', 1500 * k, 850, 1.4, 1.6); tone(t, 0.05, 'triangle', 520 * k, 170, 0.45); },
  bigslap: (t) => { FX.slap(t); FX.slap(t + 0.012); tone(t, 0.3, 'sine', 210, 42, 1); burst(t + 0.05, 0.4, 'bandpass', 1300, 260, 0.45, 0.8); },
  heavy: (t) => { tone(t, 0.28, 'sine', 150, 32, 1.1); burst(t, 0.17, 'lowpass', 1500, 160, 1.1); },
  slam: (t) => { tone(t, 0.55, 'sine', 120, 26, 1.3); burst(t, 0.36, 'lowpass', 900, 90, 1.4); burst(t, 0.06, 'highpass', 1800, 900, 0.7); },
  grab: (t) => { burst(t, 0.06, 'bandpass', 900, 500, 0.8, 2); tone(t, 0.06, 'square', 150, 100, 0.13); },
  jump: (t) => tone(t, 0.15, 'triangle', 240, 520, 0.25),
  land: (t) => burst(t, 0.08, 'lowpass', 600, 120, 0.5),
  chi: (t) => { tone(t, 0.4, 'sawtooth', 190, 900, 0.2); burst(t, 0.42, 'bandpass', 600, 3000, 0.5, 2); },
  boom: (t) => { FX.slam(t); tone(t, 0.9, 'sine', 80, 22, 1.2); burst(t, 0.9, 'lowpass', 1400, 60, 1); },
  gong: (t) => { for (const [f, v] of [[98, 0.5], [147, 0.3], [233, 0.22], [311, 0.16], [466, 0.1]]) tone(t, 2.2, 'sine', f, f * 0.985, v, sfxBus, 0.006); burst(t, 0.3, 'bandpass', 900, 400, 0.3); },
  eat: (t) => { [660, 880, 1175].forEach((f, i) => tone(t + i * 0.07, 0.12, 'triangle', f, f, 0.3)); },
  crash: (t) => { burst(t, 0.22, 'bandpass', 2300, 600, 1, 0.8); tone(t, 0.09, 'square', 300, 90, 0.2); },
  ouch: (t) => { const f = rnd(230, 420); tone(t, 0.17, 'sawtooth', f, f * 0.55, 0.1); },
  ko: (t) => { const f = rnd(330, 520); tone(t, 0.5, 'sawtooth', f, f * 0.28, 0.13); },
  go: (t) => { [523, 523, 784].forEach((f, i) => tone(t + i * 0.1, 0.12, 'square', f, f, 0.12)); },
  ui: (t) => tone(t, 0.08, 'square', 420, 640, 0.12),
  warn: (t) => { for (let i = 0; i < 3; i++) tone(t + i * 0.22, 0.16, 'sawtooth', 300, 420, 0.16); },
};
const last = {};
export function sfx(name) {
  if (!ac || muted || ac.state !== 'running') return;
  const t = ac.currentTime;
  if (last[name] && t - last[name] < 0.03) return;
  last[name] = t; FX[name](t);
}

// ---------- 音樂：廟會放克 ----------
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const BASS = [38, 0, 38, 50, 0, 38, 41, 0, 43, 0, 43, 55, 0, 43, 45, 41, 36, 0, 36, 48, 0, 36, 40, 0, 33, 0, 45, 0, 33, 36, 37, 0];
const LEAD = [
  [74, 0, 0, 77, 0, 79, 0, 81, 0, 0, 79, 0, 77, 0, 74, 0, 72, 0, 0, 74, 0, 77, 0, 74, 0, 0, 69, 0, 72, 0, 69, 0],
  [81, 0, 84, 0, 81, 79, 0, 0, 79, 0, 81, 0, 79, 77, 0, 0, 77, 0, 79, 0, 77, 74, 0, 72, 74, 0, 0, 0, 0, 0, 0, 0],
];
let timer = null, step = 0, next = 0, hot = false;
export const setHot = (h) => { hot = h; };
export function startMusic() {
  if (!ac || timer) return;
  next = ac.currentTime + 0.06; step = 0;
  timer = setInterval(() => {
    if (ac.state !== 'running') return;
    if (next < ac.currentTime) next = ac.currentTime + 0.03;
    const len = 60 / (hot ? 136 : 118) / 4;
    while (next < ac.currentTime + 0.16) { note(step++, next, len); next += len; }
  }, 40);
}
export function stopMusic() { clearInterval(timer); timer = null; }
function note(n, t, len) {
  const i = n % 16, bar = Math.floor(n / 32), b = BASS[n % 32];
  if (i % 8 === 0 || i === 10) tone(t, 0.16, 'sine', 150, 42, 1.3, musBus);
  if (i % 8 === 4) { burst(t, 0.14, 'bandpass', 1900, 1200, 1.1, 0.7, musBus); tone(t, 0.08, 'triangle', 220, 140, 0.5, musBus); }
  burst(t, i % 4 === 2 ? 0.1 : 0.03, 'highpass', 7000, 6000, i % 2 ? 0.16 : 0.32, 1, musBus);
  if (i === 7 || i === 13 || i === 15) tone(t, 0.05, 'square', i === 13 ? 980 : 820, 760, 0.14, musBus); // 木魚
  if (b) { tone(t, len * 1.5, 'sawtooth', midi(b), midi(b), 0.42, musBus); tone(t, len * 1.6, 'sine', midi(b), midi(b), 0.7, musBus); }
  if (n % 128 === 0) tone(t, 1.8, 'sine', 196, 190, 0.35, musBus);
  if (bar % 4 >= 1) { // 嗩吶感主旋律
    const m = LEAD[bar % 4 === 3 ? 1 : 0][n % 32];
    if (m) { tone(t, len * 2.2, 'square', midi(m) * 0.985, midi(m), 0.17, musBus, 0.012); tone(t, len * 2, 'sawtooth', midi(m) * 1.004, midi(m), 0.13, musBus, 0.02); }
  }
  if (hot && i % 4 === 2) for (const m of [62, 65, 69]) tone(t, len * 0.9, 'sawtooth', midi(m), midi(m), 0.1, musBus);
}
