// 街景：程序生成的台灣騎樓街道。每 640 單位一段，畫在離屏畫布上快取。
import { mix } from './rig.js';
import { FONT } from './fx.js';
const CW = 640, H = 540, CURB = 378;
const DARK = '#1c1620';

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// 時段：黃昏 → 夜 → 清晨 → 白天
const TOD = [
  { top: '#31507a', hor: '#f29a62', tint: '#4a2348', a: 0.2, n: 0.72, far: '#5b5478' },
  { top: '#0c1330', hor: '#34416f', tint: '#0b1236', a: 0.5, n: 1, far: '#1d2547' },
  { top: '#54759c', hor: '#f8cfa6', tint: '#6a4a72', a: 0.14, n: 0.55, far: '#7f7c98' },
  { top: '#4fa6c9', hor: '#e2f1e6', tint: '#2a5a70', a: 0.02, n: 0.3, far: '#86a9b5' },
];
const SHOPS = [
  ['阿嬤麵線', '#c8322b', '#fff3cf', 'food'], ['勇伯滷肉飯', '#f0b429', '#8c1d18', 'food'], ['好運彩券行', '#d7372e', '#ffe15a', 'open'], ['順發機車行', '#1f6fae', '#ffffff', 'garage'],
  ['手搖珍奶', '#1f8f78', '#fff3cf', 'open'], ['夾娃娃機', '#e65a8a', '#ffffff', 'claw'], ['國術館', '#5a3422', '#ffe15a', 'open'], ['大家樂撞球', '#2c7a4b', '#ffe15a', 'shutter'],
  ['金福水電行', '#f5efe0', '#1f5fa0', 'shutter'], ['美美髮廊', '#8a4a9e', '#ffffff', 'open'], ['炭烤雞排', '#e8662a', '#fff3cf', 'food'], ['福德宮', '#a3231d', '#ffd23e', 'temple'],
  ['老王當舖', '#e9e2cf', '#a3231d', 'shutter'], ['冰果室', '#35a0b5', '#ffffff', 'food'],
];
const SIDE = ['麵', '茶', '藥', '餅', '酒', '冰', '跌打', '牙科', '卡拉OK', '停車', '宵夜', '理髮'];
const WALL = ['#9b8b7d', '#7f8f8a', '#b39579', '#7a8799', '#a37f72', '#8f9276', '#b8a58c'];

export class Stage {
  constructor() { this.cache = new Map(); this.scale = 1; this.far = null; this.pos = 0; }
  setScale(s) { s = Math.min(2, s); if (Math.abs(s - this.scale) > 0.01) { this.scale = s; this.cache.clear(); } }

  tod(wave) {
    const t = wave / 3; this.pos += (t - this.pos) * 0.01; if (t < this.pos - 0.5) this.pos = t;
    const i = Math.floor(this.pos) % 4, a = TOD[i], b = TOD[(i + 1) % 4], k = Math.round((this.pos % 1) * 40) / 40;
    return { top: mix(a.top, b.top, k), hor: mix(a.hor, b.hor, k), tint: mix(a.tint, b.tint, k), far: mix(a.far, b.far, k), a: a.a + (b.a - a.a) * k, n: a.n + (b.n - a.n) * k };
  }

  draw(g, cam, vw, wave, tick) {
    const T = this.tod(wave);
    const sky = g.createLinearGradient(0, 0, 0, 330); sky.addColorStop(0, T.top); sky.addColorStop(1, T.hor);
    g.fillStyle = sky; g.fillRect(-60, -80, vw + 120, 440);
    // 遠方大樓
    for (const [par, h0, k] of [[0.12, 90, 0.45], [0.28, 150, 0]]) {
      g.fillStyle = mix(T.far, T.hor, k); const off = cam * par, w = 74, i0 = Math.floor((off - 60) / w);
      for (let i = i0; i * w - off < vw + 60; i++) { const r = rng(i * 7 + h0), h = 90 + r() * 150, x = i * w - off; g.fillRect(x, h0 + 150 - h, w * (0.7 + r() * 0.4), h + 160); if (r() < 0.4) g.fillRect(x + 18, h0 + 128 - h, 4, 26); if (r() < 0.35) { g.fillRect(x + 30, h0 + 138 - h, 20, 14); } }
    }
    const i0 = Math.floor((cam - 60) / CW), i1 = Math.floor((cam + vw + 60) / CW);
    const vis = []; for (let i = i0; i <= i1; i++) vis.push([i, this.chunk(i)]);
    for (const [i, c] of vis) g.drawImage(c.base, i * CW - cam, 0, CW + 0.6, H);
    g.fillStyle = T.tint; g.globalAlpha = T.a; g.fillRect(-60, -80, vw + 120, H + 160); g.globalAlpha = 1;
    g.save(); g.globalAlpha = T.n; for (const [i, c] of vis) g.drawImage(c.glow, i * CW - cam, 0, CW + 0.6, H);
    g.restore();
    // 蒸氣
    for (const [i, c] of vis) for (const s of c.steam) for (let q = 0; q < 3; q++) {
      const k = ((tick * 0.008 + q / 3 + s.o) % 1); g.globalAlpha = 0.2 * Math.sin(k * Math.PI); g.fillStyle = '#fff';
      g.beginPath(); g.arc(i * CW - cam + s.x + Math.sin(k * 5 + q) * 8, s.y - k * 90, 9 + k * 17, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    for (const id of this.cache.keys()) if (id < i0 - 1 || id > i1 + 1) this.cache.delete(id);
  }
  // 前景：燈籠串
  drawFront(g, cam, vw, tick) {
    const off = cam * 1.18, w = 520, i0 = Math.floor((off - 80) / w);
    for (let i = i0; i * w - off < vw + 80; i++) {
      const x = i * w - off;
      g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, -30); g.quadraticCurveTo(x + w / 2, 62, x + w, -30); g.stroke();
      for (let k = 1; k < 7; k++) {
        const u = k / 7, y = -30 + 4 * u * (1 - u) * 46, sw = Math.sin(tick * 0.02 + k + i) * 0.08;
        g.save(); g.translate(x + u * w, y); g.rotate(sw);
        g.fillStyle = DARK; g.fillRect(-1, 0, 2, 8); g.beginPath(); g.ellipse(0, 20, 14.5, 13, 0, 0, 7); g.fill();
        g.fillStyle = k % 2 ? '#e2382e' : '#f0b429'; g.beginPath(); g.ellipse(0, 20, 12.5, 11, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,240,190,.5)'; g.beginPath(); g.ellipse(-2, 18, 5, 8, 0, 0, 7); g.fill();
        g.fillStyle = '#f0b429'; g.fillRect(-1.5, 33, 3, 9); g.restore();
      }
    }
  }

  chunk(i) {
    let c = this.cache.get(i); if (c) return c;
    const mk = () => { const v = document.createElement('canvas'); v.width = Math.ceil(CW * this.scale); v.height = Math.ceil(H * this.scale); const x = v.getContext('2d'); x.scale(this.scale, this.scale); return [v, x]; };
    const [base, g] = mk(), [glow, e] = mk();
    c = { base, glow, steam: [] }; this.cache.set(i, c);
    const r = rng(i * 31 + 977), R = (a, b) => a + r() * (b - a), P = (a) => a[Math.floor(r() * a.length)];
    this.road(g, e, i, r);
    const order = Math.abs(i * 5) % SHOPS.length;
    let x = 0, n = 0;
    const gap = r() < 0.45 ? Math.floor(R(0, 3)) : -1;
    while (x < CW - 1) {
      if (n === gap) { this.alley(g, e, x, 74, r); x += 74; n++; continue; }
      let w = R(180, 250); if (CW - x - w < 130) w = CW - x;
      this.building(g, e, c, x, w, SHOPS[(order + n + SHOPS.length) % SHOPS.length], r, R, P); x += w; n++;
    }
    // 電線桿與機車
    const px = R(40, 560);
    e.clearRect(px - 7, -10, 14, 366); e.clearRect(px - 9, 214, 18, 42); // 擋住後方燈光
    g.fillStyle = DARK; g.fillRect(px - 7, -10, 14, 366); g.fillStyle = '#8d8a86'; g.fillRect(px - 5, -10, 10, 364); g.fillStyle = '#a9a5a0'; g.fillRect(px - 5, -10, 3, 364);
    for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#22202a' : '#f0c02a'; g.fillRect(px - 5, 290 + k * 11, 10, 11); }
    g.fillStyle = '#f7f1df'; g.fillRect(px - 9, 214, 18, 42); g.fillStyle = '#c8322b'; g.font = `900 11px ${FONT}`; g.textAlign = 'center'; [...'抓漏'].forEach((ch, q) => g.fillText(ch, px, 230 + q * 16));
    g.strokeStyle = DARK; g.lineWidth = 1.6; for (const y of [14, 26, 40]) { g.beginPath(); g.moveTo(0, y - 6); g.quadraticCurveTo(px / 2, y + 16, px, y); g.quadraticCurveTo((px + CW) / 2, y + 18, CW, y - 6); g.stroke(); }
    const bikes = Math.floor(R(1, 5)); let bx = R(20, 330); for (let k = 0; k < bikes; k++) { this.scooter(g, bx, 366, P(['#d7372e', '#e9e4d8', '#2a8f96', '#4a4c5c', '#f0b429'])); e.save(); e.globalCompositeOperation = 'destination-out'; this.scooter(e, bx, 366, DARK); e.restore(); bx += R(56, 78); if (bx > CW - 60) break; }
    return c;
  }

  road(g, e, i, r) {
    g.fillStyle = '#a89f96'; g.fillRect(0, 340, CW, 40);
    g.strokeStyle = '#8b827b'; g.lineWidth = 1.4; g.beginPath(); for (let x = 0; x <= CW; x += 32) { g.moveTo(x, 344); g.lineTo(x - 10, 372); } g.moveTo(0, 357); g.lineTo(CW, 357); g.stroke();
    g.fillStyle = '#c9c1b6'; g.fillRect(0, 371, CW, 6); for (let x = 0; x < CW; x += 64) { g.fillStyle = '#d7372e'; g.fillRect(x, 377, 32, 8); g.fillStyle = '#efe9dc'; g.fillRect(x + 32, 377, 32, 8); }
    const a = g.createLinearGradient(0, CURB, 0, H); a.addColorStop(0, '#5c5660'); a.addColorStop(1, '#6e6770'); g.fillStyle = a; g.fillRect(0, 385, CW, H - 385);
    g.fillStyle = '#4b4550'; g.fillRect(0, 385, CW, 5);
    for (let k = 0; k < 70; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.12)'; g.fillRect(r() * CW, 392 + r() * 146, 3 + r() * 10, 2); }
    if (r() < 0.6) { const x = 60 + r() * 420, y = 410 + r() * 60; g.fillStyle = '#544e59'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 110, y - 4); g.lineTo(x + 124, y + 34); g.lineTo(x - 14, y + 36); g.fill(); }
    if (r() < 0.5) { const x = 80 + r() * 460, y = 440 + r() * 50; g.fillStyle = '#3b3641'; g.beginPath(); g.ellipse(x, y, 34, 11, 0, 0, 7); g.fill(); g.strokeStyle = '#857d88'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.ellipse(x, y, 20, 6, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#e8dfc8'; g.globalAlpha = 0.75; for (let x = 20; x < CW; x += 160) { g.beginPath(); g.moveTo(x + 6, 520); g.lineTo(x + 86, 520); g.lineTo(x + 80, 529); g.lineTo(x, 529); g.fill(); } g.globalAlpha = 1;
    if (i % 4 === 2) { g.fillStyle = '#e8dfc8'; g.globalAlpha = 0.8; for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(230 + k * 30, 392); g.lineTo(246 + k * 30, 392); g.lineTo(226 + k * 33, 540); g.lineTo(205 + k * 33, 540); g.fill(); } g.globalAlpha = 1; }
  }

  alley(g, e, x, w) {
    g.fillStyle = 'rgba(28,22,32,.55)'; g.fillRect(x, 190, w, 154); g.fillStyle = '#5d5560'; g.fillRect(x, 250, w, 92); g.fillStyle = '#4a434e'; for (let y = 256; y < 340; y += 12) g.fillRect(x, y, w, 2);
    g.fillStyle = DARK; g.fillRect(x + 12, 296, 40, 48); g.fillStyle = '#3f7a55'; g.fillRect(x + 14, 302, 36, 40); g.fillStyle = '#2f5f42'; g.fillRect(x + 10, 296, 44, 8);
    g.fillStyle = 'rgba(28,22,32,.5)'; g.fillRect(x, 190, 8, 154); g.fillRect(x + w - 8, 190, 8, 154);
  }

  building(g, e, c, x, w, [name, bg, fg, kind], r, R, P) {
    const wall = P(WALL), top = P([-20, -20, 18, 62]), wd = mix(wall, '#2a1d30', 0.35);
    // 樓上
    g.fillStyle = DARK; g.fillRect(x, top - 3, w, 348 - top); g.fillStyle = wall; g.fillRect(x + 1.5, top, w - 3, 344 - top);
    g.fillStyle = wd; g.fillRect(x + 1.5, top, 9, 344 - top); g.fillRect(x + 1.5, top, w - 3, 6);
    if (P([0, 1])) { g.strokeStyle = 'rgba(30,20,35,.13)'; g.lineWidth = 1; g.beginPath(); for (let y = top + 12; y < 130; y += 8) { g.moveTo(x + 10, y); g.lineTo(x + w - 2, y); } g.stroke(); }
    if (top > 0) { // 水塔
      const tx = x + R(24, w - 60); g.fillStyle = DARK; g.fillRect(tx - 2, top - 44, 40, 42); g.fillStyle = '#b9bfc6'; g.fillRect(tx, top - 42, 36, 36); g.fillStyle = '#8f97a1'; g.fillRect(tx + 24, top - 42, 12, 36); g.fillStyle = DARK; g.fillRect(tx + 2, top - 6, 4, 6); g.fillRect(tx + 30, top - 6, 4, 6);
    }
    const cols = Math.floor((w - 24) / 66);
    for (let fy = 78; fy > top + 4; fy -= 84) for (let k = 0; k < cols; k++) {
      const wx = x + 16 + k * ((w - 24) / cols), wy = fy - 40, on = r() < 0.55;
      if (wy < top + 4) continue;
      g.fillStyle = DARK; g.fillRect(wx - 2, wy - 2, 52, 66); g.fillStyle = '#4d5a70'; g.fillRect(wx, wy, 48, 62); g.fillStyle = '#6c7d95'; g.fillRect(wx + 2, wy + 2, 21, 58);
      if (on) { e.fillStyle = P(['#ffd88a', '#ffe9b8', '#ffc56e']); e.fillRect(wx, wy, 48, 62); e.fillStyle = 'rgba(120,60,40,.35)'; e.fillRect(wx + 23, wy, 3, 62); if (r() < 0.5) { e.fillStyle = 'rgba(80,40,60,.55)'; e.fillRect(wx + 5, wy, 15, 62); } }
      for (const q of [g, e]) if (q === g || on) { q.strokeStyle = q === g ? '#c9cdd2' : 'rgba(40,30,50,.8)'; q.lineWidth = 1.5; q.beginPath(); for (let b = 0; b < 7; b++) { q.moveTo(wx + b * 8, wy + 24); q.lineTo(wx + b * 8, wy + 62); } q.moveTo(wx - 2, wy + 24); q.lineTo(wx + 50, wy + 24); q.moveTo(wx - 2, wy + 44); q.lineTo(wx + 50, wy + 44); q.stroke(); }
      if (r() < 0.4) { g.fillStyle = DARK; g.fillRect(wx + 8, wy + 47, 32, 21); g.fillStyle = '#dcdad2'; g.fillRect(wx + 10, wy + 49, 28, 17); g.fillStyle = '#8f8d88'; g.beginPath(); g.arc(wx + 20, wy + 57.5, 6, 0, 7); g.fill(); e.clearRect(wx + 8, wy + 47, 32, 21); }
      else if (r() < 0.4) { g.fillStyle = '#3f8f5b'; for (let b = 0; b < 5; b++) { g.beginPath(); g.arc(wx + 6 + b * 9, wy + 60 - (b % 2) * 5, 7, 0, 7); g.fill(); } }
    }
    // 一樓店面
    const sx = x + 14, sw = w - 28, sy = 172, sh = 172;
    g.fillStyle = DARK; g.fillRect(sx - 3, sy, sw + 6, sh);
    this[kind](g, e, c, sx, sy, sw, sh, r, bg, fg);
    // 騎樓柱
    for (const cx of [x + 1, x + w - 15]) { g.fillStyle = DARK; g.fillRect(cx - 1, 160, 16, 186); g.fillStyle = mix(wall, '#ffffff', 0.12); g.fillRect(cx + 1, 160, 12, 184); g.fillStyle = wd; g.fillRect(cx + 9, 160, 4, 184); g.fillStyle = mix(bg, '#2a1d30', 0.3); g.fillRect(cx + 1, 312, 12, 32); }
    // 招牌
    const sign = (q, lit) => {
      q.fillStyle = DARK; q.fillRect(x + 5, 120, w - 10, 52); q.fillStyle = lit ? mix(bg, '#ffffff', 0.12) : bg; q.fillRect(x + 8, 123, w - 16, 46);
      q.strokeStyle = fg; q.lineWidth = 2; q.strokeRect(x + 12, 127, w - 24, 38);
      q.fillStyle = fg; q.textAlign = 'center'; q.textBaseline = 'middle'; const fs = Math.min(32, (w - 40) / name.length * 0.96); q.font = `900 ${fs}px ${FONT}`; q.save(); q.translate(x + w / 2, 147.5); q.scale(1.08, 1); q.fillText(name, 0, 0); q.restore(); q.textBaseline = 'alphabetic';
    };
    sign(g, false); sign(e, true);
    if (r() < 0.75 && kind !== 'temple') { // 直式招牌
      const t = P(SIDE), vx = x + (r() < 0.5 ? 8 : w - 44), vh = 26 * t.length + 14, vy = Math.max(2, 112 - vh), vb = P(['#f5efe0', '#d7372e', '#1f8f78', '#f0b429', '#1f6fae']), vf = vb === '#f5efe0' || vb === '#f0b429' ? '#a3231d' : '#ffffff';
      for (const q of [g, e]) { q.fillStyle = DARK; q.fillRect(vx - 2, vy - 2, 40, vh + 4); q.fillStyle = vb; q.fillRect(vx, vy, 36, vh); q.fillStyle = vf; q.font = `900 23px ${FONT}`; q.textAlign = 'center'; [...t].forEach((ch, k) => q.fillText(ch, vx + 18, vy + 27 + k * 26)); }
    }
  }

  lightUp(e, x, y, w, h, c) { const l = e.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, c); l.addColorStop(1, mix(c, '#7a4a30', 0.55)); e.fillStyle = l; e.fillRect(x, y, w, h); const s = e.createLinearGradient(0, 344, 0, 430); s.addColorStop(0, 'rgba(255,205,130,.38)'); s.addColorStop(1, 'rgba(255,205,130,0)'); e.fillStyle = s; e.beginPath(); e.moveTo(x, 344); e.lineTo(x + w, 344); e.lineTo(x + w + 40, 430); e.lineTo(x - 40, 430); e.fill(); }
  open(g, e, c, x, y, w, h, r) {
    g.fillStyle = '#7a6452'; g.fillRect(x, y, w, h); this.lightUp(e, x, y, w, h, '#ffdf9e');
    const pal = ['#c8322b', '#1f8f78', '#f0b429', '#f5efe0', '#1f6fae', '#e65a8a'];
    for (const q of [g, e]) {
      for (let s = 0; s < 3; s++) { const sy = y + 34 + s * 30; q.fillStyle = '#5a3a28'; q.fillRect(x + 8, sy + 20, w * 0.56, 4); }
      const cw = w * 0.32; q.fillStyle = DARK; q.fillRect(x + w - cw - 10, y + 100, cw + 4, 74); q.fillStyle = '#b4532e'; q.fillRect(x + w - cw - 8, y + 103, cw, 69); q.fillStyle = '#e9d9b8'; q.fillRect(x + w - cw - 12, y + 96, cw + 8, 7);
    }
    for (let s = 0; s < 3; s++) for (let k = 0; k < (w * 0.56) / 13 - 1; k++) { if (r() < 0.2) continue; const hh = 9 + r() * 11, col = pal[Math.floor(r() * 6)]; for (const q of [g, e]) { q.fillStyle = col; q.fillRect(x + 10 + k * 13, y + 54 + s * 30 - hh, 10, hh); } }
  }
  food(g, e, c, x, y, w, h, r, bg) {
    g.fillStyle = '#6d5648'; g.fillRect(x, y, w, h); this.lightUp(e, x, y, w, h, '#ffd488');
    for (const q of [g, e]) {
      for (let k = 0; k < 5; k++) { const mx = x + 8 + (k * (w - 16)) / 5; q.fillStyle = '#f7f1df'; q.fillRect(mx, y + 30, (w - 16) / 5 - 6, 34); q.fillStyle = '#c8322b'; for (let l = 0; l < 3; l++) q.fillRect(mx + 4, y + 36 + l * 9, (w - 16) / 5 - 16 - ((k + l) % 3) * 4, 4); }
      const n = Math.floor(w / 18); for (let k = 0; k < n; k++) { q.fillStyle = k % 2 ? '#f5efe0' : bg; q.beginPath(); q.moveTo(x + (k * w) / n, y); q.lineTo(x + ((k + 1) * w) / n, y); q.lineTo(x + ((k + 1) * w) / n, y + 18); q.arc(x + ((k + 0.5) * w) / n, y + 18, w / n / 2, 0, Math.PI); q.fill(); }
      q.fillStyle = DARK; q.fillRect(x + 10, y + 104, w - 46, 70); q.fillStyle = '#b9bfc6'; q.fillRect(x + 12, y + 106, w - 50, 66); q.fillStyle = '#8f97a1'; q.fillRect(x + 12, y + 130, w - 50, 4); q.fillStyle = '#e6ebee'; q.fillRect(x + 12, y + 106, w - 50, 5);
      for (let k = 0; k < 2; k++) { q.fillStyle = DARK; q.beginPath(); q.roundRect(x + 24 + k * 52, y + 84, 40, 24, 4); q.fill(); q.fillStyle = '#d6dade'; q.beginPath(); q.roundRect(x + 26 + k * 52, y + 86, 36, 20, 3); q.fill(); }
    }
    c.steam.push({ x: x + 44, y: y + 84, o: r() }, { x: x + 96, y: y + 84, o: r() });
  }
  shutter(g, e, c, x, y, w, h, r) {
    g.fillStyle = '#9aa0a3'; g.fillRect(x, y, w, h); g.fillStyle = '#7f868b'; for (let k = 0; k < h; k += 9) g.fillRect(x, y + k, w, 3);
    g.save(); g.translate(x + w / 2, y + 96); g.rotate(-0.09); g.font = `900 ${Math.min(46, w / 4)}px ${FONT}`; g.textAlign = 'center'; const t = ['巴下去', '別吵', '加油', '不租', '招租', '有夠熱', '禁停'][Math.floor(r() * 7)]; g.lineWidth = 9; g.strokeStyle = '#f5efe0'; g.lineJoin = 'round'; g.strokeText(t, 0, 0); g.fillStyle = ['#c8322b', '#1f6fae', '#2c7a4b'][Math.floor(r() * 3)]; g.fillText(t, 0, 0); g.restore();
    g.fillStyle = '#5b6166'; g.fillRect(x, y + h - 8, w, 8);
  }
  garage(g, e, c, x, y, w, h) {
    g.fillStyle = '#5d6470'; g.fillRect(x, y, w, h); this.lightUp(e, x, y, w, h, '#dcecff');
    for (const q of [g, e]) { q.strokeStyle = '#22202a'; q.lineWidth = 8; for (let k = 0; k < Math.floor(w / 40); k++) { q.beginPath(); q.arc(x + 24 + k * 38, y + 50, 13, 0, 7); q.stroke(); } q.fillStyle = '#d7372e'; q.fillRect(x + 12, y + 112, 58, 60); q.fillStyle = '#8f1f1a'; for (let k = 0; k < 4; k++) q.fillRect(x + 16, y + 118 + k * 13, 50, 3); }
    this.scooter(g, x + w - 62, 344, '#2a8f96'); this.scooter(e, x + w - 62, 344, '#2a8f96');
  }
  claw(g, e, c, x, y, w, h, r) {
    g.fillStyle = '#4c3a5e'; g.fillRect(x, y, w, h); this.lightUp(e, x, y, w, h, '#ffc2dc');
    const n = Math.floor(w / 58), pal = ['#ffd23e', '#7fd0ff', '#ff8f9c', '#a8f0a0', '#fff'];
    for (let k = 0; k < n; k++) { const mx = x + 5 + (k * (w - 6)) / n, mw = (w - 6) / n - 8, col = ['#e65a8a', '#f0b429', '#35a0b5'][k % 3]; const dots = [...Array(14)].map(() => [r(), r(), Math.floor(r() * 5)]); for (const q of [g, e]) { q.fillStyle = DARK; q.fillRect(mx - 2, y + 26, mw + 4, 148); q.fillStyle = col; q.fillRect(mx, y + 28, mw, 144); q.fillStyle = '#eaf6ff'; q.fillRect(mx + 4, y + 46, mw - 8, 64); for (const [a, b, p] of dots) { q.fillStyle = pal[p]; q.beginPath(); q.arc(mx + 9 + a * (mw - 18), y + 90 + b * 15, 6, 0, 7); q.fill(); } q.strokeStyle = DARK; q.lineWidth = 2; q.beginPath(); q.moveTo(mx + mw / 2, y + 46); q.lineTo(mx + mw / 2, y + 62); q.moveTo(mx + mw / 2 - 6, y + 72); q.lineTo(mx + mw / 2, y + 62); q.lineTo(mx + mw / 2 + 6, y + 72); q.stroke(); q.fillStyle = DARK; q.fillRect(mx + 8, y + 138, mw - 16, 22); } }
  }
  temple(g, e, c, x, y, w, h) {
    g.fillStyle = '#7c1f1a'; g.fillRect(x, y, w, h); this.lightUp(e, x, y, w, h, '#ff9a4a');
    for (const q of [g, e]) { for (const k of [0.12, 0.88]) { q.fillStyle = '#c8322b'; q.fillRect(x + w * k - 9, y, 18, h); q.fillStyle = '#f0b429'; for (let s = 0; s < 6; s++) q.fillRect(x + w * k - 9, y + 12 + s * 28, 18, 4); } q.fillStyle = '#5a1612'; q.fillRect(x + w * 0.3, y + 30, w * 0.4, h - 30); q.fillStyle = '#ffd23e'; q.beginPath(); q.arc(x + w / 2, y + 74, 20, 0, 7); q.fill(); q.fillStyle = '#c8322b'; q.beginPath(); q.arc(x + w / 2, y + 74, 13, 0, 7); q.fill(); q.fillStyle = '#8a6a2a'; q.fillRect(x + w / 2 - 24, y + 122, 48, 28); q.fillRect(x + w / 2 - 18, y + 150, 7, 22); q.fillRect(x + w / 2 + 11, y + 150, 7, 22); }
    c.steam.push({ x: x + w / 2, y: y + 122, o: 0 });
  }
  scooter(g, x, y, c) {
    const wheel = (wx) => { g.fillStyle = DARK; g.beginPath(); g.arc(wx, y - 9, 10.5, 0, 7); g.fill(); g.fillStyle = '#a7adb3'; g.beginPath(); g.arc(wx, y - 9, 4.6, 0, 7); g.fill(); };
    const body = () => { g.beginPath(); g.moveTo(x - 4, y - 12); g.lineTo(x + 2, y - 31); g.lineTo(x + 25, y - 32); g.lineTo(x + 29, y - 15); g.lineTo(x + 41, y - 14); g.lineTo(x + 45, y - 46); g.lineTo(x + 51, y - 46); g.lineTo(x + 57, y - 18); g.lineTo(x + 47, y - 8); g.lineTo(x + 8, y - 8); g.closePath(); };
    wheel(x + 6); wheel(x + 54); body(); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = DARK; g.stroke(); g.fillStyle = c; g.fill();
    g.fillStyle = '#2b2430'; g.beginPath(); g.roundRect(x - 2, y - 38, 30, 8, 4); g.fill(); g.strokeStyle = DARK; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 47, y - 46); g.lineTo(x + 39, y - 52); g.moveTo(x + 48, y - 48); g.lineTo(x + 50, y - 60); g.stroke(); g.fillStyle = '#fff3b0'; g.fillRect(x + 50, y - 41, 4, 7);
  }
}
