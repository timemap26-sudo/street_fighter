// 打擊特效：漫畫爆炸、狀聲字、灰塵、碎片
import { INK } from './rig.js';
const rnd = (a, b) => a + Math.random() * (b - a);
export const FONT = '"Noto Sans TC Game","PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';

export class Fx {
  constructor() { this.list = []; this.shake = 0; this.flash = 0; }
  add(o) { o.t = 0; if (this.list.length < 260) this.list.push(o); return o; }
  step(dt = 1) {
    this.shake *= 0.86; if (this.shake < 0.3) this.shake = 0;
    this.flash = Math.max(0, this.flash - 0.08 * dt);
    for (const p of this.list) {
      p.t += dt;
      if (p.vx !== undefined) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.vx *= p.drag || 1; if (p.vr) p.r += p.vr * dt;
        if (p.floor !== undefined && p.y > p.floor) { p.y = p.floor; p.vy *= -0.4; p.vx *= 0.6; p.vr = (p.vr || 0) * 0.4; }
      }
    }
    this.list = this.list.filter((p) => p.t < p.life);
  }
  burst(x, y, size, c = '#ffd23e') { this.add({ k: 'burst', x, y, size, c, r: rnd(0, 6), life: 9, top: 1 }); }
  word(x, y, text, size, c = '#fff', o = {}) { this.add({ k: 'word', x: x + rnd(-10, 10), y, text, size, c, r: rnd(-0.22, 0.16), life: o.life || 32, vx: o.vx ?? rnd(-0.6, 0.6), vy: -1.1, drag: 0.95, top: 1 }); }
  ring(x, y, size, c = '#fff', flat = 0.32) { this.add({ k: 'ring', x, y, size, c, flat, life: 18 }); }
  dust(x, y, n = 4, pow = 1) { for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + rnd(-10, 10), y: y + rnd(-4, 3), vx: rnd(-2.4, 2.4) * pow, vy: rnd(-1.4, -0.2) * pow, drag: 0.92, size: rnd(6, 13) * Math.sqrt(pow), life: rnd(16, 30) }); }
  bits(x, y, n, colors, floor, pow = 1) { for (let i = 0; i < n; i++) this.add({ k: 'bit', x, y, vx: rnd(-5, 5) * pow, vy: rnd(-8, -2) * pow, g: 0.42, r: rnd(0, 6), vr: rnd(-0.4, 0.4), w: rnd(4, 11), h: rnd(3, 7), c: colors[i % colors.length], floor, life: rnd(34, 60) }); }
  sweat(x, y, dir) { for (let i = 0; i < 4; i++) this.add({ k: 'drop', x, y, vx: dir * rnd(1.5, 6), vy: rnd(-5, -1), g: 0.36, life: rnd(12, 24), size: rnd(2, 4) }); }
  tooth(x, y, dir, floor) { this.add({ k: 'bit', x, y, vx: dir * rnd(3, 7), vy: rnd(-8, -5), g: 0.42, r: 0, vr: 0.5, w: 6, h: 7, c: '#fffef2', floor, life: 70 }); }
  slipper(x, y, dir, floor, c) { this.add({ k: 'slipper', x, y, vx: dir * rnd(2, 5), vy: rnd(-11, -8), g: 0.4, r: 0, vr: rnd(0.2, 0.5) * dir, c, floor, life: 90 }); }

  draw(g, top) {
    for (const p of this.list) {
      if (!!p.top !== top) continue;
      const k = p.t / p.life;
      g.save(); g.translate(p.x, p.y);
      switch (p.k) {
        case 'burst': {
          const s = p.size * (0.55 + 0.6 * Math.sqrt(k)) * (k > 0.6 ? 1 - (k - 0.6) * 1.6 : 1);
          g.rotate(p.r);
          for (const [m, c] of [[1.18, INK], [1, p.c], [0.62, '#fff']]) {
            g.beginPath();
            for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = s * m * (i % 2 ? 0.46 : i % 4 ? 0.82 : 1.12); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
            g.closePath(); g.fillStyle = c; g.fill();
          }
          break;
        }
        case 'word': {
          const pop = p.t < 5 ? 0.5 + p.t * 0.16 : p.t < 9 ? 1.3 - (p.t - 5) * 0.075 : 1;
          g.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
          g.rotate(p.r); g.transform(1, 0, -0.18, 1, 0, 0); g.scale(pop, pop);
          g.font = `900 ${p.size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
          g.lineWidth = p.size * 0.3; g.strokeStyle = INK; g.strokeText(p.text, 0, 2);
          g.fillStyle = p.c; g.fillText(p.text, 0, 0);
          break;
        }
        case 'ring':
          g.scale(1, p.flat); g.globalAlpha = 1 - k; g.lineWidth = 13 * (1 - k) + 1; g.strokeStyle = p.c;
          g.beginPath(); g.arc(0, 0, p.size * (0.2 + 0.8 * Math.sqrt(k)), 0, 7); g.stroke(); break;
        case 'dust':
          g.globalAlpha = 0.55 * (1 - k); g.fillStyle = '#e6d6c3'; g.beginPath(); g.arc(0, 0, p.size * (0.5 + k * 0.8), 0, 7); g.fill(); break;
        case 'bit':
          g.rotate(p.r); g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1; g.fillStyle = INK; g.fillRect(-p.w / 2 - 1.5, -p.h / 2 - 1.5, p.w + 3, p.h + 3); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); break;
        case 'slipper':
          g.rotate(p.r); g.globalAlpha = k > 0.85 ? (1 - k) * 6.6 : 1;
          g.beginPath(); g.roundRect(-13, -4, 26, 9, 4); g.fillStyle = INK; g.fill(); g.beginPath(); g.roundRect(-11, -1, 22, 4, 2); g.fillStyle = '#f3f1ea'; g.fill();
          g.beginPath(); g.moveTo(-1, -1); g.quadraticCurveTo(5, -10, 9, -1); g.lineWidth = 4; g.strokeStyle = p.c; g.stroke(); break;
        case 'drop': g.fillStyle = '#dff3ff'; g.beginPath(); g.arc(0, 0, p.size * (1 - k * 0.6), 0, 7); g.fill(); break;
        case 'glow':
          g.globalAlpha = (1 - k) * 0.8; g.fillStyle = p.c; g.beginPath(); g.arc(0, 0, p.size * (1 - k), 0, 7); g.fill(); break;
      }
      g.restore();
    }
  }
}
