// 把模擬狀態畫到畫布：角色、道具、招式軌跡、HUD
import { drawFighter, sample, solve, lerpPose, INK } from './rig.js';
import { POSE, walkPose } from './moves.js';
import { FLOOR } from './game.js';
import { FONT } from './fx.js';

const NUM = '"Dela Game","Noto Sans TC Game",sans-serif';
export const TINT = ['#ffd23e', '#8fe3ff']; // P1、P2
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches; // 減少動態效果
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function poseOf(f, tick) {
  const bob = (Math.sin(tick * 0.11 + f.id) + 1) / 2;
  switch (f.state) {
    case 'free':
      if (f.dash > 0) return walkPose(1.2, true);
      if (f.calm) return f.moving > 0.3 ? walkPose(f.walk, false, f.phone ? 'phone' : true) : f.phone ? POSE.phone : POSE.chill;
      if (f.moving > 0.55) return walkPose(f.walk, f.running && f.moving > 4);
      return lerpPose(POSE.idle, POSE.idle2, bob);
    case 'air': return lerpPose(POSE.up, POSE.down, clamp((5 - f.vy) / 11, 0, 1));
    case 'land': return POSE.crouch;
    case 'attack': return sample(f.mv.kf, f.t);
    case 'hold': return lerpPose(POSE.grip, POSE.idle2, bob * 0.12);
    case 'held': return f.jolt > 0 ? lerpPose(POSE.held, POSE.hurtHi, f.jolt / 8) : POSE.held;
    case 'thrown': return f.override || POSE.toss;
    case 'hurt': { const h = f.hurt === 'lo' ? POSE.hurtLo : POSE.hurtHi, k = f.t / f.hurtLen; return k < 0.45 ? h : lerpPose(h, POSE.idle, (k - 0.45) / 0.55); }
    case 'twirl': return lerpPose(POSE.dizzy, POSE.hurtHi, 0.3);
    case 'launch': { const p = lerpPose(POSE.fly, POSE.flyDown, clamp((5 - f.vy) / 12, 0, 1)); if (f.missile) p.rot -= f.t * 16; return p; }
    case 'down': return POSE.lie;
    case 'getup': return sample([[0, POSE.lie], [9, POSE.crouch], [20, POSE.idle]], f.t);
    case 'dizzy': { const p = { ...POSE.dizzy }, s = Math.sin(f.t * 0.1); p.t += s * 12; p.h += s * 16; p.a0 += s * 14; p.b0 -= s * 12; return p; }
  }
  return POSE.idle;
}
function faceOf(f) {
  if (f.state === 'dizzy' || f.state === 'twirl') return 'dizzy';
  if (f.dead && f.state === 'down') return 'dizzy';
  if (['hurt', 'launch', 'down', 'held', 'thrown'].includes(f.state)) return 'hurt';
  if (f.state === 'attack' || f.state === 'hold') return 'attack';
  return 'normal';
}
const TRAIL = { slap: '#ffd0d6', punch: '#fff6dc', kick: '#d9f1ff', special: '#ffd23e', heavy: '#ffd9a8' };

export class Renderer {
  constructor(canvas, stage) { this.c = canvas; this.g = canvas.getContext('2d'); this.stage = stage; this.vw = 960; this.k = 1; this.ox = 0; this.oy = 0; }
  resize(w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.vw = Math.round(clamp((540 * w) / h, 660, 1300));
    this.k = Math.min(this.c.width / this.vw, this.c.height / 540);
    this.ox = (this.c.width - this.vw * this.k) / 2; this.oy = (this.c.height - 540 * this.k) / 2;
    this.stage.setScale(this.k);
  }

  draw(G, tick, showHud) {
    const g = this.g, k = this.k, vw = this.vw;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#17131c'; g.fillRect(0, 0, this.c.width, this.c.height);
    g.save(); g.beginPath(); g.rect(this.ox, this.oy, vw * k, 540 * k); g.clip();
    g.translate(this.ox, this.oy); g.scale(k, k);
    g.save();
    // 鏡頭震動與縮放
    const s = CALM ? 0 : G.fx.shake; if (s) g.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    const z = G.zoom + s * 0.0012, fx = clamp(G.midX - G.cam, vw * 0.25, vw * 0.75), fy = 380;
    g.translate(fx, fy); g.scale(z, z); g.translate(-fx, -fy);
    this.stage.draw(g, G.cam, vw, G.wave, tick);
    if (G.cine) { g.fillStyle = `rgba(20,8,24,${Math.min(0.62, G.cine.t * 0.04)})`; g.fillRect(-90, -90, vw + 180, 720); }
    g.translate(-G.cam, 0);
    if (G.crater) this.crater(g, G.crater);

    const all = [...G.props, ...G.items.map((i) => ((i.item = true), i)), ...G.foes, ...G.ps].sort((a, b) => a.z - b.z || (a.hero ? 1 : -1));
    for (const o of all) this.shadow(g, o);
    G.fx.draw(g, false);
    for (const o of all) { if (o.prop) this.prop(g, o); else if (o.item) this.item(g, o, tick); else this.fighter(g, o, G, tick); }
    for (const b of G.bolts) this.bolt(g, b, tick);
    if (G.cine) this.palm(g, G);
    G.fx.draw(g, true);
    for (const f of G.foes) this.marks(g, f, tick);
    for (const p of G.ps) { this.marks(g, p, tick); if (G.duo) this.tag(g, G, p, tick); }
    g.translate(G.cam, 0);
    this.stage.drawFront(g, G.cam, vw, tick);
    g.restore();
    if (G.fx.flash > 0 && !CALM) { g.fillStyle = `rgba(255,250,235,${G.fx.flash})`; g.fillRect(0, 0, vw, 540); }
    if (showHud) this.hud(g, G, tick);
    g.restore();
  }

  shadow(g, o) {
    const w = o.prop ? 24 : o.item ? 14 : (o.state === 'down' ? 50 : 32) * o.scale, k = 1 - Math.min(0.6, Math.max(0, o.y) / 260);
    g.fillStyle = `rgba(16,8,20,${0.42 * k * (o.fade ?? 1)})`; g.beginPath(); g.ellipse(o.x, FLOOR + o.z + 1, w * k, w * 0.27 * k, 0, 0, 7); g.fill();
  }

  fighter(g, f, G, tick) {
    let pose = poseOf(f, tick);
    if (f.blend > 0 && f.blendFrom) pose = lerpPose(pose, f.blendFrom, f.blend / 6);
    f.last = pose;
    f.look.sway = Math.sin(tick * 0.12) * 2 + Math.min(10, Math.abs(f.vx) * 1.4);
    const L = f.phone ? (f.phoneLook ||= { ...f.look, item: 'phone' }) : f.look;
    let sx = 1; if (f.spin) { sx = Math.cos(f.spin * Math.PI * 2); if (Math.abs(sx) < 0.16) sx = 0.16 * (sx < 0 ? -1 : 1); }
    const jx = G.stop > 0 && f.flash > 2 ? (tick % 2 ? 3 : -3) : 0;
    g.save(); g.translate(f.x + jx, FLOOR + f.z - f.y); g.scale(f.face * sx, 1);
    if (f.fade < 1) g.globalAlpha = Math.max(0, f.fade); else if (f.hero && f.inv > 0 && !f.mv && !G.cine && tick % 6 < 3) g.globalAlpha = 0.45;
    if (f.mv && f.mv.glow) { g.save(); g.globalAlpha = 0.3; g.fillStyle = '#ffd23e'; g.beginPath(); g.ellipse(0, -76, 56, 92, 0, 0, 7); g.fill(); g.restore(); }
    this.trail(g, f);
    drawFighter(g, L, pose, { face: faceOf(f), prints: f.prints, flash: G.tick - (f.hitAt ?? -9) < 2 ? '#fff' : null, mirror: f.face * sx < 0 });
    g.restore();
  }
  trail(g, f) {
    const m = f.mv; if (!m || !m.limb || f.spin && !m.spin) return;
    const h = m.h && m.h.find((q) => f.t >= q.a - 2 && f.t <= q.b + 1) || (m.holdHit && f.t > m.holdHit.t - 3 && f.t < m.holdHit.t + 2 && m.holdHit);
    if (!h || m.air && m.limb === 'l') return;
    const S = f.scale; g.fillStyle = TRAIL[m.cat] || '#fff';
    if (m.spin) { g.globalAlpha = 0.5; g.beginPath(); g.ellipse(0, -66, 92, 20, 0, 0, 7); g.ellipse(0, -62, 66, 11, 0, 0, 7, true); g.fill('evenodd'); g.globalAlpha = 1; return; }
    const A = [], B = [];
    for (let i = 0; i < 9; i++) {
      const J = solve(sample(m.kf, Math.max(0, f.t - i * 0.55)))[m.limb], [o, , e] = J, w = 1 - i / 9, dx = e.x - o.x, dy = e.y - o.y;
      A.push([(e.x + dx * 0.24 * w) * S, (e.y + dy * 0.24 * w) * S]); B.push([(e.x - dx * 0.3 * w) * S, (e.y - dy * 0.3 * w) * S]);
    }
    g.save(); g.globalAlpha = 0.72; g.beginPath(); A.forEach((p) => g.lineTo(...p)); B.reverse().forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); g.restore();
  }
  marks(g, f, tick) {
    if (f.gone) return; const y = FLOOR + f.z - f.y - 166 * f.scale;
    if (f.state === 'dizzy' || (f.dead && f.state === 'down')) {
      const down = f.state === 'down', cx = f.x + (down ? -f.face * 58 : 0), cy = down ? FLOOR + f.z - 38 : y + 12; g.globalAlpha = clamp(f.fade, 0, 1);
      for (let i = 0; i < 4; i++) { const a = tick * 0.12 + (i * Math.PI) / 2; this.star(g, cx + Math.cos(a) * 24, cy + Math.sin(a) * 7, 7, i % 2 ? '#ffd23e' : '#fff'); } g.globalAlpha = 1;
    }
    if (f.mv && f.mv.tell && f.t < f.mv.tell) { const s = 1 + Math.sin(tick * 0.5) * 0.12; g.save(); g.translate(f.x, y - 8); g.scale(s, s); g.font = `900 40px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText('！', 0, 0); g.fillStyle = f.mv.cat === 'heavy' || f.mv.cat === 'special' ? '#ff5a4a' : '#ffd23e'; g.fillText('！', 0, 0); g.restore(); }
    if (f.say) {
      g.font = `700 16px ${FONT}`; const w = g.measureText(f.say.text).width + 24, by = y - 34, pop = Math.min(1, (f.say.max ||= f.say.t, f.say.max - f.say.t + 2) / 7);
      g.save(); g.translate(f.x, by + 20); g.scale(pop, pop); g.beginPath(); g.roundRect(-w / 2, -40, w, 31, 9); g.moveTo(-7, -10); g.lineTo(2, 2); g.lineTo(9, -10); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fffdf4'; g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.fillText(f.say.text, 0, -18.5); g.restore();
    }
  }
  // 雙人時頭上標 P1／P2；倒下的人顯示救援進度
  tag(g, G, p, tick) {
    const c = TINT[p.no - 1];
    if (p.dead) {
      if (p.state !== 'down' || G.versus) return; const y = FLOOR + p.z - 78;
      this.text(g, tick % 40 < 28 ? '救人' : '', p.x, y, 20, c, 'center'); this.bar(g, p.x - 34, y + 8, 64, 8, p.rescue / 90, c); return;
    }
    const y = FLOOR + p.z - p.y - 172 * p.scale; if (p.state === 'down' || p.say) return;
    this.text(g, `P${p.no}`, p.x, y, 17, c, 'center', NUM);
    g.beginPath(); g.moveTo(p.x - 7, y + 5); g.lineTo(p.x + 7, y + 5); g.lineTo(p.x, y + 13); g.closePath(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.fillStyle = c; g.fill();
  }
  star(g, x, y, r, c) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); g.fillStyle = c; g.fill(); }

  prop(g, o) {
    g.save(); g.translate(o.x, FLOOR + o.z); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 4;
    if (o.kind === 'stool') for (let i = 0; i < 3; i++) { const y = -i * 9; g.beginPath(); g.moveTo(-15, y - 34); g.lineTo(15, y - 34); g.lineTo(20, y); g.lineTo(12, y); g.lineTo(9, y - 21); g.lineTo(-9, y - 21); g.lineTo(-12, y); g.lineTo(-20, y); g.closePath(); g.stroke(); g.fillStyle = i % 2 ? '#c52a24' : '#e8413a'; g.fill(); g.fillStyle = '#ff7a6c'; g.fillRect(-14, y - 34, 28, 3.5); }
    else if (o.kind === 'crate') { g.beginPath(); g.rect(-26, -36, 52, 36); g.stroke(); g.fillStyle = '#c78a4a'; g.fill(); g.fillStyle = '#8e5a2c'; g.fillRect(-26, -25, 52, 3); g.fillRect(-26, -12, 52, 3); g.fillRect(-26, -36, 5, 36); g.fillRect(21, -36, 5, 36); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-19 + i * 9.6, -40 - (i % 2) * 5, 7.5, 0, 7); g.lineWidth = 3; g.stroke(); g.fillStyle = ['#7fb648', '#f0702a', '#e8413a'][i % 3]; g.fill(); } }
    else { g.beginPath(); g.moveTo(-20, 0); g.lineTo(-20, -5); g.lineTo(-13, -6); g.lineTo(-4, -48); g.lineTo(4, -48); g.lineTo(13, -6); g.lineTo(20, -5); g.lineTo(20, 0); g.closePath(); g.stroke(); g.fillStyle = '#f0702a'; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-10.5, -18); g.lineTo(-7.5, -32); g.lineTo(7.5, -32); g.lineTo(10.5, -18); g.fill(); }
    g.restore();
  }
  item(g, i, tick) {
    if (i.t > 720 && tick % 8 < 4) return;
    g.save(); g.translate(i.x, FLOOR + i.z - i.y - 4 - Math.abs(Math.sin(tick * 0.08)) * 5); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 4;
    if (i.kind === 'tea') { g.beginPath(); g.moveTo(-10, -30); g.lineTo(10, -30); g.lineTo(7, 0); g.lineTo(-7, 0); g.closePath(); g.stroke(); g.fillStyle = '#d9a066'; g.fill(); g.fillStyle = '#2b1a18'; for (const [x, y] of [[-3, -4], [3, -4], [0, -9], [-5, -10], [5, -10]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.fillRect(-11, -33, 22, 5); g.strokeStyle = '#e65a8a'; g.beginPath(); g.moveTo(2, -31); g.lineTo(6, -46); g.stroke(); }
    else if (i.kind === 'rice') { g.beginPath(); g.moveTo(-17, -15); g.lineTo(17, -15); g.quadraticCurveTo(14, 0, 7, 0); g.lineTo(-7, 0); g.quadraticCurveTo(-14, 0, -17, -15); g.stroke(); g.fillStyle = '#f5efe0'; g.fill(); g.fillStyle = '#c8322b'; g.fillRect(-14, -9, 28, 3); g.beginPath(); g.ellipse(0, -17, 16, 9, 0, Math.PI, 0); g.stroke(); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.ellipse(-1, -20, 11, 6, 0, 0, 7); g.fillStyle = '#7a4426'; g.fill(); }
    else { g.beginPath(); g.moveTo(-18, -8); g.quadraticCurveTo(-22, -30, 0, -31); g.quadraticCurveTo(23, -30, 18, -10); g.quadraticCurveTo(2, 4, -18, -8); g.stroke(); g.fillStyle = '#d98a35'; g.fill(); g.fillStyle = '#f2b45c'; for (const [x, y] of [[-8, -20], [4, -24], [9, -14], [-3, -11]]) { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); } }
    g.restore();
  }
  bolt(g, b, tick) {
    g.save(); g.translate(b.x, FLOOR + b.z - 88); g.scale(b.face, 1); const p = 1 + Math.sin(tick * 0.6) * 0.1;
    if (b.kind === 'shout') { g.lineWidth = 6; for (let i = 0; i < 3; i++) { g.strokeStyle = ['#ffd23e', '#fff', '#ff8a3c'][i]; g.beginPath(); g.arc(-26 + i * 11, 0, 20 + i * 9, -0.9, 0.9); g.stroke(); } }
    else {
      const [a, c] = b.mine ? ['#36b7e8', '#bff1ff'] : ['#8a3fae', '#f0b0ff'];
      g.fillStyle = a; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(16, -24); g.lineTo(-88, 0); g.lineTo(16, 24); g.fill(); g.globalAlpha = 1;
      for (const [r, q] of [[32, INK], [29, a], [21, c], [12, '#fff']]) { g.beginPath(); g.arc(0, 0, r * p, 0, 7); g.fillStyle = q; g.fill(); }
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 25 * p, tick * 0.4, tick * 0.4 + 2); g.stroke();
    }
    g.restore();
  }
  handShape(g, o) { // 巨掌輪廓（掌心朝前）
    g.beginPath(); const F = [[-74, -120, -22], [-32, -152, -8], [12, -148, 5], [54, -118, 18]];
    g.roundRect(-84 - o, -58 - o, 160 + o * 2, 150 + o * 2, 46);
    for (const [x, y, a] of F) { const r = (a * Math.PI) / 180, w = 19 + o, m = new DOMMatrix().translate(x, -30).rotate(a); const q = new Path2D(); q.roundRect(-w, y + 30 - o, w * 2, -y + 30, w); const pp = new Path2D(); pp.addPath(q, m); g.fill(pp); void r; }
    const t = new Path2D(), tt = new Path2D(); t.roundRect(-20 - o, -96 - o, 40 + o * 2, 110 + o * 2, 20 + o); tt.addPath(t, new DOMMatrix().translate(82, 40).rotate(52)); g.fill(tt); g.fill();
  }
  palm(g, G) {
    const t = G.cine.t; if (t < 34) return;
    const k = clamp((t - 34) / 40, 0, 1), y = -420 + (k * k * k) * 740, cx = G.cam + this.vw / 2, S = 2.1, sq = t > 74 ? 0.9 : 1;
    g.save(); g.globalAlpha = 0.5 * k; g.fillStyle = '#120812'; g.beginPath(); g.ellipse(cx, FLOOR + 60, 330 * k + 40, 56 * k + 8, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    g.translate(cx, y); g.scale(S * (2 - sq), S * sq);
    if (t < 75) { g.fillStyle = 'rgba(255,220,110,.35)'; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(i * 26 - 9, -70); g.lineTo(i * 32, -470); g.lineTo(i * 26 + 9, -70); g.fill(); } }
    g.fillStyle = '#5a2508'; this.handShape(g, 7); g.fillStyle = '#f0a51f'; this.handShape(g, 0); g.fillStyle = '#ffd65a'; g.save(); g.translate(-5, -4); g.scale(0.9, 0.93); this.handShape(g, -2); g.restore();
    g.strokeStyle = '#b8690f'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-66, -10); g.quadraticCurveTo(0, -34, 58, -8); g.moveTo(-68, 16); g.quadraticCurveTo(-10, 6, 34, 46); g.moveTo(40, -30); g.quadraticCurveTo(-10, 10, -16, 80); g.stroke();
    g.fillStyle = '#c8322b'; g.font = `900 54px ${FONT}`; g.textAlign = 'center'; g.fillText('巴', -4, 60);
    g.restore();
  }
  crater(g, c) { g.save(); g.globalAlpha = clamp(c.t / 60, 0, 0.55); g.translate(c.x, FLOOR + 66); g.scale(1.9, 0.5); g.fillStyle = '#1d1320'; this.handShape(g, 0); g.restore(); }

  // ================= HUD =================
  bar(g, x, y, w, h, v, c, back = '#3a2f42') {
    const sk = h * 0.45, sh = (a, b, o) => { g.beginPath(); g.moveTo(a + sk - o, y - o); g.lineTo(b + sk + o, y - o); g.lineTo(b + o, y + h + o); g.lineTo(a - o, y + h + o); g.closePath(); };
    sh(x, x + w, 3.5); g.fillStyle = INK; g.fill(); sh(x, x + w, 0); g.fillStyle = back; g.fill();
    if (v > 0) { sh(x, x + w * clamp(v, 0, 1), 0); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, y, w + 20, h * 0.36); g.restore(); }
  }
  text(g, s, x, y, size, c = '#fff', al = 'left', font = FONT, w = 900) { g.font = `${w} ${size}px ${font}`; g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = Math.max(3.5, size * 0.24); g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }

  // 一位玩家的頭像、血條、氣條
  panel(g, G, p, tick) {
    const full = p.ki >= 100;
    g.beginPath(); g.arc(50, 52, 37, 0, 7); g.fillStyle = G.duo ? TINT[p.no - 1] : INK; g.fill(); g.beginPath(); g.arc(50, 52, 33, 0, 7); g.fillStyle = full ? '#f0b429' : '#c8322b'; g.fill();
    g.save(); g.beginPath(); g.arc(50, 52, 33, 0, 7); g.clip(); g.translate(44, 251); g.scale(1.42, 1.42);
    drawFighter(g, { ...p.def.look, scale: 1 }, POSE.chill, { face: p.hp <= 0 ? 'dizzy' : p.state === 'hurt' || p.state === 'launch' ? 'hurt' : G.combo > 9 ? 'attack' : 'smug', prints: p.prints }); g.restore();
    this.text(g, G.duo ? `P${p.no} ${p.def.name}` : p.def.name, 96, 33, 19, G.duo ? TINT[p.no - 1] : '#fff');
    p.shown = p.shown === undefined || p.hp > p.shown ? p.hp : p.shown + (p.hp - p.shown) * 0.06;
    this.bar(g, 97, 41, 215, 17, p.shown / p.maxHp, '#fff1c9'); const r = p.hp / p.maxHp;
    if (r > 0) this.bar(g, 97, 41, 215, 17, r, r > 0.5 ? '#5fc26a' : r > 0.25 ? '#f0b429' : tick % 20 < 10 ? '#ff5a4a' : '#c8322b', p.shown > p.hp + 1 ? '#fff1c9' : undefined);
    this.text(g, '氣', 95, 83, 16, '#8fe3ff');
    for (let i = 0; i < 4; i++) this.bar(g, 118 + i * 45, 69, 39, 11, clamp((p.ki - i * 25) / 25, 0, 1), full ? (tick % 16 < 8 ? '#ffd23e' : '#fff3b0') : '#36b7e8');
    if (G.versus) for (let i = 0; i < 2; i++) this.star(g, 262 + i * 26, 27, 10, i < p.wins ? '#ffd23e' : '#3a2f42');
  }

  hud(g, G, tick) {
    const vw = this.vw, duo = G.duo;
    g.save(); g.textBaseline = 'alphabetic';
    const top = g.createLinearGradient(0, 0, 0, 120); top.addColorStop(0, 'rgba(23,14,26,.6)'); top.addColorStop(1, 'rgba(23,14,26,0)'); g.fillStyle = top; g.fillRect(0, 0, vw, 120);
    if (G.duo) { const k = clamp((vw - 150) / 660, 0.75, 1); for (const q of G.ps) { g.save(); g.translate(q.no > 1 ? vw - 322 * k : 0, 0); g.scale(k, k); this.panel(g, G, q, tick); g.restore(); } } else this.panel(g, G, G.ps[0], tick);
    // 中央與右上
    const left = G.queue.length + G.foes.filter((e) => !e.dead).length, where = G.mode === 'relax' ? '紓壓模式' : G.wave ? `第 ${G.wave} 波` : '準備開打';
    if (G.versus) this.text(g, `第 ${G.round} 回合`, vw / 2, 34, 19, '#fff', 'center');
    else if (duo) {
      this.text(g, where, vw / 2, 26, 16, '#fff', 'center'); this.text(g, String(G.score).padStart(6, '0'), vw / 2, 52, 21, '#fff', 'center', NUM);
      this.text(g, G.lock ? `還剩 ${left} 人` : `擊倒 ${G.kos} 人`, vw / 2, 72, 14, '#ffd23e', 'center');
    } else {
      const mid = Math.max(vw / 2, 382);
      this.text(g, String(G.score).padStart(6, '0'), vw - 22, 40, 27, '#fff', 'right', NUM);
      this.text(g, `擊倒 ${G.kos} 人`, vw - 22, 64, 16, '#ffd23e', 'right');
      this.text(g, where, mid, 34, 19, '#fff', 'center');
      if (G.lock) this.text(g, `還剩 ${left} 人`, mid, 55, 14, '#e9dfcf', 'center');
    }
    // 敵人血條
    const boss = G.bossRef && !G.bossRef.gone ? G.bossRef : null, e = boss || (G.lastFoeT > 0 ? G.lastFoe : null);
    if (e) { const w = boss ? 330 : 170, x = boss ? vw / 2 - w / 2 : vw - 22 - w, y = boss ? 496 : duo ? 102 : 90; this.bar(g, x, y, w, boss ? 15 : 10, e.hp / e.maxHp, boss ? '#e8413a' : '#f0702a'); this.text(g, e.def.name, boss ? vw / 2 : vw - 22, y + (boss ? -8 : 27), boss ? 18 : 14, '#fff', boss ? 'center' : 'right'); }
    // 連擊
    if (G.combo > 1) {
      const pop = 1 + Math.max(0, G.comboT - 127) * 0.045, c = G.combo, rank = c >= 80 ? '神之掌' : c >= 50 ? '巴爆全場' : c >= 30 ? '超猛' : c >= 15 ? '有夠狠' : c >= 7 ? '好爽' : '', cc = c >= 30 ? '#ff6b7d' : c >= 15 ? '#ffd23e' : '#fff';
      g.save(); g.translate(34, 172); g.rotate(-0.06); g.scale(pop, pop); this.text(g, String(c), 0, 0, 56, cc, 'left', NUM); const w = g.measureText(String(c)).width; this.text(g, '連擊', w + 10, -4, 24); if (rank) this.text(g, rank, 2, 34, 25, cc); g.restore();
      this.bar(g, 34, rank ? 218 : 186, 110, 4, G.comboT / 135, cc);
    }
    // 前進
    if (!G.lock && G.wave && G.alive.length && tick % 50 < 34) { this.text(g, '前進', vw - 74, 268, 34, '#ffd23e', 'right'); g.beginPath(); g.moveTo(vw - 62, 238); g.lineTo(vw - 24, 257); g.lineTo(vw - 62, 276); g.closePath(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#ffd23e'; g.fill(); }
    const r = duo ? 1 : G.ps[0].hp / G.ps[0].maxHp; if (r < 0.28 && r > 0) { const v = g.createRadialGradient(vw / 2, 270, 220, vw / 2, 270, vw * 0.752); v.addColorStop(0, 'rgba(200,20,20,0)'); v.addColorStop(1, `rgba(200,20,20,${0.3 + Math.sin(tick * 0.12) * 0.12})`); g.fillStyle = v; g.fillRect(0, 0, vw, 540); }
    if (G.banner) this.banner(g, G.banner, vw, duo ? 200 : 158);
    g.restore();
  }
  banner(g, b, vw, y) {
    const e = b.max - b.t, i = Math.min(1, e / 7), o = Math.min(1, b.t / 9), k = i * o;
    g.save(); g.globalAlpha = k; g.translate(vw / 2, y); g.rotate(-0.035); g.scale(0.82, (0.4 + 0.6 * k) * 0.82);
    g.fillStyle = INK; g.beginPath(); g.moveTo(-vw * 0.75 * i, -44); g.lineTo(vw * 0.75, -36); g.lineTo(vw * 0.75 * i, 38); g.lineTo(-vw * 0.75, 34); g.fill();
    g.fillStyle = '#c8322b'; g.beginPath(); g.moveTo(-vw * 0.75 * i, -37); g.lineTo(vw * 0.75, -30); g.lineTo(vw * 0.75 * i, 31); g.lineTo(-vw * 0.75, 28); g.fill();
    g.save(); g.transform(1, 0, -0.16, 1, 0, 0); this.text(g, b.text, (1 - i) * 200, 17, 52, '#fff', 'center'); g.restore();
    this.text(g, b.sub, 0, -46, 20, '#ffd23e', 'center'); g.restore();
  }
}
