// 鍵盤與觸控輸入。用 e.code 判斷，中文輸入法開著也能操作。
// 右手方向鍵移動，左手九個鍵出招（Q W E / A S D / Z X C）。
const MAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyQ: 'grab', KeyW: 'special', KeyE: 'super', KeyA: 'punch', KeyS: 'kick', KeyD: 'slap', KeyZ: 'jump', KeyX: 'dash', KeyC: 'throw',
  Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash',
};
export const ACTIONS = ['punch', 'kick', 'slap', 'grab', 'special', 'super', 'jump', 'dash', 'throw'];

export class Input {
  constructor() {
    this.held = new Set(); this.buf = []; this.stick = null; this.enabled = false; this.runTap = false; this.lastTap = {}; this.onKey = null;
    addEventListener('keydown', (e) => {
      const a = MAP[e.code];
      if (this.enabled && a && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!e.repeat) this.press(a);
      }
      if (!e.repeat && this.onKey) this.onKey(e);
    });
    addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.release(a); });
  }
  press(a) {
    this.held.add(a);
    if (ACTIONS.includes(a)) this.buf.push({ a, t: 11 });
    else if (a === 'up') this.buf.push({ a: 'jump', t: 11 }); // 按上就跳，按著不放落地後會往裡走
    else if (a === 'left' || a === 'right') {
      const now = performance.now();
      if (now - (this.lastTap[a] || 0) < 240) this.runTap = true;
      this.lastTap[a] = now;
    }
  }
  release(a) {
    this.held.delete(a);
    if (!this.held.has('left') && !this.held.has('right')) this.runTap = false;
  }
  clear() { this.held.clear(); this.buf.length = 0; this.stick = null; this.runTap = false; }
  tick() { for (const b of this.buf) b.t--; this.buf = this.buf.filter((b) => b.t > 0); }
  take(...names) {
    const i = this.buf.findIndex((b) => names.includes(b.a));
    return i < 0 ? null : this.buf.splice(i, 1)[0].a;
  }
  get x() { return this.stick ? this.stick.x : (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0); }
  get y() { return this.stick ? this.stick.y : (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0); }
  get run() { return this.held.has('dash') || this.runTap || (this.stick && this.stick.m > 0.94 && Math.abs(this.stick.x) > 0.7); }
}

export function bindTouch(input, root) {
  const pad = root.querySelector('.stick'), nub = root.querySelector('.nub');
  let id = null, edge = false, downAt = 0;
  const move = (e) => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    nub.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
    const dead = (v) => (Math.abs(v) < 0.28 ? 0 : v);
    const full = m > 0.94 && Math.abs(x) > 0.7;
    if (full && !edge && performance.now() - downAt < 180) input.buf.push({ a: 'dash', t: 11 });
    edge = full;
    input.stick = { x: dead(x), y: dead(y), m: Math.min(1, m) };
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; input.stick = null; nub.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; edge = false; downAt = performance.now(); pad.setPointerCapture(id); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  for (const b of root.querySelectorAll('[data-act]')) {
    const a = b.dataset.act;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); input.press(a); });
    const up = () => { b.classList.remove('on'); input.release(a); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
  root.addEventListener('contextmenu', (e) => e.preventDefault());
}
