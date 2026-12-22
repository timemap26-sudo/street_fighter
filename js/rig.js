// 骨架角色：姿勢 → 關節 → 繪製。角度單位為度，0 = 垂直向下，正值 = 往前（面向的方向）。
export const INK = '#1a141c';
const R = Math.PI / 180;

const KEYS = ['t', 'h', 'a0', 'a1', 'b0', 'b1', 'l0', 'l1', 'm0', 'm1', 'rot', 'air', 'ly', 'tw', 'hx', 'open'];

// t 軀幹前傾, h 頭, a 近側手, b 遠側手, l 近側腳, m 遠側腳
export function P(t, h, a, b, l, m, o = {}) {
  return {
    t, h, a0: a[0], a1: a[1], b0: b[0], b1: b[1], l0: l[0], l1: l[1], m0: m[0], m1: m[1],
    rot: o.rot || 0, air: o.air || 0, ly: o.ly || 0, tw: o.tw || 0, hx: o.hx || 0, open: o.open || 0,
  };
}
export function lerpPose(p, q, k) {
  const r = {};
  for (const key of KEYS) r[key] = p[key] + (q[key] - p[key]) * k;
  return r;
}
// 取樣 keyframes: [[tick, pose, ease?], ...]
export function sample(kf, t) {
  if (t <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    if (t <= kf[i][0]) {
      const a = kf[i - 1], b = kf[i];
      let k = (t - a[0]) / (b[0] - a[0]);
      k = b[2] === 'l' ? k : b[2] === 'i' ? k * k : 1 - (1 - k) * (1 - k);
      return lerpPose(a[1], b[1], k);
    }
  }
  return kf[kf.length - 1][1];
}

const LEN = { torso: 44, up: 24, fore: 23, thigh: 32, shin: 31, foot: 6 };
const STAND = LEN.thigh + LEN.shin + LEN.foot;

export function solve(p) {
  const s = (d) => Math.sin(d * R), c = (d) => Math.cos(d * R);
  const reach = (u, v) => LEN.thigh * c(u) + LEN.shin * c(v) + LEN.foot;
  const ground = Math.max(reach(p.l0, p.l1), reach(p.m0, p.m1), 24);
  let hipH = ground + (STAND * 0.93 - ground) * p.air;
  hipH += (13 - hipH) * p.ly;
  const r = p.rot;
  const hip = { x: p.hx, y: -hipH };
  const limb = (o, u, v, l1, l2) => {
    const m = { x: o.x + l1 * s(u - r), y: o.y + l1 * c(u - r) };
    return [o, m, { x: m.x + l2 * s(v - r), y: m.y + l2 * c(v - r) }];
  };
  const T = p.t + r;
  const on = (d, side) => ({ x: hip.x + d * s(T) + side * c(T), y: hip.y - d * c(T) + side * s(T) });
  const neck = on(LEN.torso + 2, 1);
  const H = T * 0.75 + p.h + r * 0.25;
  const head = { x: neck.x + 17 * s(H) + 2 * c(H), y: neck.y - 17 * c(H) + 2 * s(H) };
  const sa = on(LEN.torso - 6, -4 + p.tw * 8), sb = on(LEN.torso - 6, 6 - p.tw * 8);
  const hl = on(0, -3), hm = on(0, 4);
  return {
    hip, neck, head, T, H,
    a: limb(sa, p.a0, p.a1, LEN.up, LEN.fore),
    b: limb(sb, p.b0, p.b1, LEN.up, LEN.fore),
    l: limb(hl, p.l0, p.l1, LEN.thigh, LEN.shin),
    m: limb(hm, p.m0, p.m1, LEN.thigh, LEN.shin),
    la: p.l1 - r, ma: p.m1 - r, aa: p.a1 - r, ba: p.b1 - r, open: p.open > 0.5,
  };
}

// ---------- 色彩工具 ----------
const memo = new Map();
export function mix(a, b, k) {
  const id = a + b + k;
  let v = memo.get(id);
  if (!v) {
    const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
    const p = h(a), q = h(b);
    v = '#' + p.map((n, i) => Math.round(n + (q[i] - n) * k).toString(16).padStart(2, '0')).join('');
    memo.set(id, v);
  }
  return v;
}

// ---------- 繪製 ----------
let g, flash, lit; // 目前繪圖狀態
const col = (c) => flash || c;
const dark = (c, k = 0.32) => flash || mix(c, '#2a1638', k);

function taper(x1, y1, r1, x2, y2, r2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.beginPath();
  g.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
  g.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
  g.closePath();
}
function seg(p, q, r1, r2, c, far) {
  taper(p.x, p.y, r1, q.x, q.y, r2);
  g.fillStyle = far ? dark(c, 0.5) : dark(c);
  g.fill();
  taper(p.x + lit * r1 * 0.2, p.y - r1 * 0.12, r1 * 0.74, q.x + lit * r2 * 0.2, q.y - r2 * 0.12, r2 * 0.74);
  g.fillStyle = far ? dark(c, 0.26) : col(c);
  g.fill();
}
function outline(p, q, r1, r2) {
  taper(p.x, p.y, r1 + 2.3, q.x, q.y, r2 + 2.3);
  g.fillStyle = INK; g.fill();
}
const mid = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });

function drawHand(p, ang, L, open, far, item) {
  g.save();
  g.translate(p.x, p.y); g.rotate(-ang * R);
  if (item) drawItem(item, far);
  const sk = far ? dark(L.glove || L.skin, 0.3) : col(L.glove || L.skin);
  if (open) {
    g.lineCap = 'round';
    for (const pass of [0, 1]) {
      g.strokeStyle = pass ? sk : INK;
      g.lineWidth = pass ? 4.4 : 8.4;
      g.beginPath();
      for (let i = 0; i < 4; i++) { g.moveTo(-4.5 + i * 3.2, 5); g.lineTo(-7.5 + i * 5, 15 - Math.abs(i - 1.4) * 1.4); }
      g.moveTo(5, 1); g.lineTo(11, 5);
      g.stroke();
      g.beginPath(); g.arc(0, 3, pass ? 6.6 : 8.6, 0, 7); g.fillStyle = pass ? sk : INK; g.fill();
    }
  } else {
    g.beginPath(); g.roundRect(-8.6, -5.4, 17.2, 16.4, 6.5); g.fillStyle = INK; g.fill();
    g.beginPath(); g.roundRect(-6.4, -3.2, 12.8, 12, 4.6); g.fillStyle = sk; g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.1; g.beginPath();
    g.moveTo(-2.4, 5); g.lineTo(-2.4, 8.4); g.moveTo(1.2, 5); g.lineTo(1.2, 8.4); g.moveTo(-5, 3); g.lineTo(4, 3.6);
    g.stroke();
  }
  g.restore();
}
function drawItem(item) {
  const box = (x, y, w, h, r, c) => {
    g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, h + 4, r + 1.5); g.fillStyle = INK; g.fill();
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = col(c); g.fill();
  };
  if (item === 'bag') {
    box(-15, 11, 30, 21, 3, '#6b4128');
    g.fillStyle = dark('#6b4128', 0.4); g.fillRect(-15, 24, 30, 8);
    g.fillStyle = col('#e0b34c'); g.fillRect(-3, 19, 6, 5);
  } else if (item === 'phone') {
    box(-1, 2, 7, 17, 2, '#22252e'); g.fillStyle = col('#a9e4ff'); g.fillRect(5, 4, 2, 13);
  } else if (item === 'fan') {
    g.beginPath(); g.ellipse(0, 24, 14, 16, 0, 0, 7); g.fillStyle = INK; g.fill();
    g.beginPath(); g.ellipse(0, 24, 11.6, 13.6, 0, 0, 7); g.fillStyle = col('#d9a35b'); g.fill();
    g.strokeStyle = dark('#d9a35b'); g.lineWidth = 1.2; g.beginPath();
    for (let i = -2; i < 3; i++) { g.moveTo(0, 11); g.lineTo(i * 5, 35); } g.stroke();
  } else if (item === 'mega') {
    box(-4, 4, 8, 12, 2, '#d8d8d8');
    g.beginPath(); g.moveTo(-6, 14); g.lineTo(6, 14); g.lineTo(14, 32); g.lineTo(-14, 32); g.closePath();
    g.fillStyle = col('#f2f2ee'); g.strokeStyle = INK; g.lineWidth = 2.2; g.fill(); g.stroke();
    g.fillStyle = col('#d7372e'); g.fillRect(-13, 28, 26, 4);
  } else if (item === 'spatula') {
    box(-1.5, 6, 3, 18, 1, '#8b5a34'); box(-6, 23, 12, 15, 2, '#c9ced6');
  }
}

function drawArm(j, L, far, open, ang, item) {
  const k = L.bulk, [s, e, h] = j;
  const r0 = 7.6 * k * (L.arm || 1), r1 = 6.2 * k * (L.arm || 1), r2 = 5;
  outline(s, e, r0, r1); outline(e, h, r1, r2);
  seg(s, e, r0, r1, L.skin, far); seg(e, h, r1, r2, L.skin, far);
  const slv = L.sleeveColor || L.topColor;
  if (L.sleeve === 1) {
    seg(s, e, r0 + 0.8, r1 + 0.9, slv, far); seg(e, mid(e, h, 0.86), r1 + 0.9, r2 + 1.4, slv, far);
  } else if (L.sleeve === 0.5) seg(s, mid(s, e, 0.62), r0 + 1.4, r1 + 2.2, slv, far);
  if (L.wrap) seg(mid(e, h, 0.52), mid(e, h, 0.92), r2 + 0.9, r2 + 0.6, L.wrap, far);
  drawHand(h, ang, L, open, far, item);
}

function drawFoot(p, ang, L, far) {
  // 接近地面時腳掌放平
  const flat = Math.max(0, Math.min(1, (p.y + 24) / 14));
  const a = -ang * R * (1 - flat);
  const c = far ? dark(L.shoe, 0.38) : col(L.shoe);
  g.save(); g.translate(p.x, p.y); g.rotate(a);
  const foot = (o) => {
    g.beginPath(); g.moveTo(-6 - o, -4 - o); g.lineTo(5, -4 - o);
    g.quadraticCurveTo(17 + o, -1 - o, 18 + o, 6 + o * 0.7); g.lineTo(-7 - o, 6 + o * 0.7); g.closePath();
  };
  foot(2.2); g.fillStyle = INK; g.fill();
  if (L.shoeType === 'slipper') { // 藍白拖
    foot(0); g.fillStyle = far ? dark(L.skin, 0.36) : col(L.skin); g.fill();
    g.fillStyle = col('#f3f1ea'); g.fillRect(-7, 3.4, 25, 3);
    g.beginPath(); g.moveTo(3, -4.4); g.quadraticCurveTo(12, -3, 14, 3.4); g.lineTo(4, 3.4); g.closePath();
    g.fillStyle = c; g.fill();
  } else {
    foot(0); g.fillStyle = c; g.fill();
    g.fillStyle = L.sole ? col(L.sole) : dark(L.shoe, 0.55); g.fillRect(-7, 3.6, 25, 2.6);
  }
  g.restore();
}
function drawLeg(j, L, far, ang) {
  const k = L.bulk, [h, n, f] = j;
  const r0 = 10 * k, r1 = 7.4 * k, r2 = 5.2 * (0.5 + k * 0.5);
  outline(h, n, r0, r1); outline(n, f, r1, r2);
  if (L.legs === 'shorts') {
    seg(h, n, r0, r1, L.skin, far); seg(n, f, r1, r2, L.skin, far);
    seg(h, mid(h, n, 0.82), r0 + 0.6, r1 + 3, L.pants, far);
  } else {
    seg(n, f, r1, r2 + 1.6, L.pants, far); seg(h, n, r0, r1, L.pants, far);
  }
  drawFoot(f, ang, L, far);
}

function torsoPath(L, o = 0) {
  const c = 14.5 * L.bulk + o, w = 11.5 * L.bulk + o, b = L.belly || 0;
  g.beginPath();
  g.moveTo(-w, 4 + o);
  g.bezierCurveTo(-w - 1, -14, -c - 1, -24, -c, -36);
  g.quadraticCurveTo(-c * 0.8, -47 - o, -3, -49 - o);
  g.quadraticCurveTo(c * 0.8, -48 - o, c, -35);
  g.bezierCurveTo(c + 2 + b * 0.4, -26, w + b + 2, -20, w + b, -6);
  g.quadraticCurveTo(w + b * 0.6, 3 + o, w - 1, 4 + o);
  g.closePath();
}
function drawTorso(J, L) {
  const c = 14.5 * L.bulk, w = 11.5 * L.bulk, b = L.belly || 0;
  g.save(); g.translate(J.hip.x, J.hip.y); g.rotate(J.T * R);
  if (L.backpack) {
    g.beginPath(); g.roundRect(-c - 17, -44, 24, 38, 7); g.fillStyle = INK; g.fill();
    g.beginPath(); g.roundRect(-c - 14.6, -41.6, 20, 33, 5); g.fillStyle = col(L.backpack); g.fill();
    g.fillStyle = dark(L.backpack); g.fillRect(-c - 14.6, -22, 20, 13.5);
  }
  if (L.box) { // 外送箱
    g.beginPath(); g.roundRect(-c - 33, -56, 38, 42, 4); g.fillStyle = INK; g.fill();
    g.beginPath(); g.roundRect(-c - 30.6, -53.6, 33, 37, 2); g.fillStyle = col(L.box); g.fill();
    g.fillStyle = dark(L.box, 0.25); g.fillRect(-c - 30.6, -53.6, 33, 9);
    g.fillStyle = col('#fff7e2'); g.font = '900 15px "Noto Sans TC"'; g.textAlign = 'center';
    g.save(); g.translate(-c - 14, -24); if (lit > 0) g.scale(-1, 1); g.fillText('送', 0, 0); g.restore();
  }
  torsoPath(L, 2.3); g.fillStyle = INK; g.fill();
  g.save(); torsoPath(L); g.clip();
  const base = L.topColor;
  g.fillStyle = dark(base); g.fillRect(-60, -70, 120, 90);
  g.fillStyle = col(base);
  g.beginPath(); g.ellipse(lit * 5 + b * 0.3, -24, c * 0.98 + b * 0.5, 34, 0, 0, 7); g.fill();
  if (!flash) {
    const f = 5; // 3/4 視角的身體中線
    if (L.top === 'tank') {
      g.fillStyle = L.skin;
      g.beginPath(); g.ellipse(f - 1, -50, 9, 14, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(-c - 2, -42, 8, 13, 0.2, 0, 7); g.fill();
      g.beginPath(); g.ellipse(c + 3, -42, 6, 12, 0, 0, 7); g.fill();
      if (L.emblem) { g.fillStyle = L.emblem[1]; g.font = '900 17px "Noto Sans TC"'; g.textAlign = 'center'; g.save(); g.translate(f, -16); if (lit > 0) g.scale(-1, 1); g.fillText(L.emblem[0], 0, 0); g.restore(); }
      if (L.stain) { g.strokeStyle = dark(base, 0.2); g.lineWidth = 1; g.beginPath(); g.moveTo(f, -30); g.lineTo(f, 4); g.moveTo(f - 7, -26); g.lineTo(f - 7, 4); g.moveTo(f + 8, -26); g.lineTo(f + 9, 4); g.stroke(); }
    } else if (L.top === 'crop') {
      g.fillStyle = mix(L.skin, '#2a1638', 0.18); g.fillRect(-60, -19, 120, 30);
      g.fillStyle = L.skin; g.beginPath(); g.ellipse(lit * 3 + 2, -8, w * 0.8, 14, 0, 0, 7); g.fill();
      g.strokeStyle = dark(L.skin, 0.4); g.lineWidth = 1.4; g.beginPath(); g.moveTo(f, -16); g.lineTo(f, -7); g.stroke();
      g.fillStyle = L.accent; g.fillRect(-60, -23, 120, 4);
      g.fillStyle = L.skin; g.beginPath(); g.ellipse(f - 1, -50, 8, 11, 0, 0, 7); g.fill();
    } else if (L.top === 'suit') {
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(f - 8, -52); g.lineTo(f + 9, -52); g.lineTo(f + 1, -16); g.closePath(); g.fill();
      if (L.tie) { g.fillStyle = L.tie; g.beginPath(); g.moveTo(f - 2, -46); g.lineTo(f + 4, -46); g.lineTo(f + 5, -23); g.lineTo(f + 1, -17); g.lineTo(f - 3, -23); g.closePath(); g.fill(); }
      if (L.chain) { g.strokeStyle = '#f2c230'; g.lineWidth = 3; g.beginPath(); g.arc(f + 1, -47, 9, 0.2, 2.9); g.stroke(); }
      g.strokeStyle = dark(base, 0.6); g.lineWidth = 1.6; g.beginPath(); g.moveTo(f - 9, -52); g.lineTo(f + 1, -15); g.lineTo(f + 1, 6); g.moveTo(f + 10, -52); g.lineTo(f + 1, -15); g.stroke();
    } else if (L.top === 'vest') {
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(f - 7, -52); g.lineTo(f + 9, -52); g.lineTo(f + 5, 6); g.lineTo(f - 1, 6); g.closePath(); g.fill();
      g.fillStyle = L.accent; g.fillRect(-60, -17, 61, 5); g.fillRect(f + 6, -17, 40, 5); g.fillRect(-60, -9, 61, 2.5);
    } else if (L.top === 'apron') {
      g.fillStyle = L.accent; g.beginPath(); g.roundRect(f - 9, -36, 26 + b, 50, 5); g.fill();
      g.strokeStyle = L.accent; g.lineWidth = 3; g.beginPath(); g.moveTo(f - 7, -36); g.lineTo(f - 6, -52); g.moveTo(f + 9, -36); g.lineTo(f + 6, -52); g.stroke();
      g.fillStyle = dark(L.accent, 0.25); g.fillRect(f - 4, -14, 15, 11);
    } else if (L.top === 'changshan') {
      g.strokeStyle = dark(base, 0.5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(f, -52); g.lineTo(f, 6); g.stroke();
      g.lineWidth = 2.4; g.strokeStyle = L.accent; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(f - 5, -40 + i * 10); g.lineTo(f + 5, -40 + i * 10); } g.stroke();
    } else if (L.top === 'jacket') {
      g.fillStyle = L.accent; g.fillRect(-60, -30, 120, 6);
      g.strokeStyle = dark(base, 0.6); g.lineWidth = 1.6; g.beginPath(); g.moveTo(f, -52); g.lineTo(f, 8); g.stroke();
    } else if (L.top === 'tee') {
      g.fillStyle = L.skin; g.beginPath(); g.ellipse(f, -51, 7, 7, 0, 0, 7); g.fill();
      if (L.accent) { g.fillStyle = L.accent; g.beginPath(); g.arc(f + b * 0.3, -25, 7, 0, 7); g.fill(); g.fillStyle = base; g.fillRect(f - 4 + b * 0.3, -28, 2.6, 3); g.fillRect(f + 2 + b * 0.3, -28, 2.6, 3); g.fillRect(f - 3 + b * 0.3, -22, 7, 1.8); }
    }
    if (L.belt) { g.fillStyle = L.belt; g.fillRect(-60, -3, 120, 6); g.fillStyle = '#e8d9a0'; g.fillRect(f - 3, -3, 6, 6); }
  }
  g.restore();
  g.restore();
}

function hairBack(L) {
  const H = L.hairColor;
  if (L.hair === 'pony') {
    const s = L.sway || 0;
    g.beginPath(); g.moveTo(-10, -12); g.bezierCurveTo(-30, -16 - s, -36, 4 + s, -30 - s, 25 + s);
    g.bezierCurveTo(-24, 14, -20, 4, -12, -1); g.closePath();
    g.lineWidth = 4.6; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); g.fillStyle = col(H); g.fill();
  } else if (L.hair === 'topknot') {
    g.beginPath(); g.arc(-6, -20, 6, 0, 7); g.lineWidth = 4.4; g.strokeStyle = INK; g.stroke(); g.fillStyle = col(H); g.fill();
  }
}
function hairFront(L) {
  const H = L.hairColor;
  const blob = (fn) => { g.beginPath(); fn(); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.4; g.strokeStyle = INK; g.stroke(); g.fillStyle = col(H); g.fill(); };
  const shine = () => { if (!flash) { g.strokeStyle = mix(H, '#ffffff', 0.3); g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(-1, -5, 11.5, -2.3, -1.4); g.stroke(); } };
  switch (L.hair) {
    case 'spiky':
      blob(() => { g.moveTo(-15, 3); g.lineTo(-23, -5); g.lineTo(-17, -8); g.lineTo(-22, -18); g.lineTo(-12, -16); g.lineTo(-11, -27); g.lineTo(-2, -19); g.lineTo(5, -28); g.lineTo(8, -18); g.lineTo(18, -21); g.lineTo(16, -8); g.lineTo(9, -10); g.lineTo(4, -7); g.lineTo(-3, -10); g.lineTo(-7, -2); g.lineTo(-10, 4); });
      break;
    case 'pony':
      blob(() => { g.moveTo(-15, 5); g.bezierCurveTo(-22, -16, -6, -24, 4, -21); g.bezierCurveTo(16, -20, 20, -9, 16, -4); g.quadraticCurveTo(13, -11, 4, -11); g.quadraticCurveTo(-5, -10, -8, 3); }); shine();
      break;
    case 'slick':
      blob(() => { g.moveTo(-15, 6); g.bezierCurveTo(-22, -12, -12, -23, 2, -22); g.bezierCurveTo(14, -23, 18, -13, 15, -9); g.quadraticCurveTo(4, -14, -6, -6); g.lineTo(-9, 5); }); shine();
      break;
    case 'bald':
      blob(() => { g.moveTo(-15, 7); g.quadraticCurveTo(-20, -3, -15, -8); g.quadraticCurveTo(-9, -5, -8, 6); });
      if (!flash) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, -4, 11, -1.9, -1.2); g.stroke(); }
      break;
    case 'bowl':
      blob(() => { g.moveTo(-15, 8); g.bezierCurveTo(-23, -14, -8, -24, 2, -22); g.bezierCurveTo(18, -21, 20, -8, 17, -4); g.lineTo(-4, -4); g.lineTo(-8, 7); }); shine();
      break;
    case 'buzz':
      blob(() => { g.moveTo(-15, 2); g.bezierCurveTo(-18, -14, -8, -20, 2, -19.5); g.bezierCurveTo(12, -19, 16, -12, 15, -9); g.lineTo(4, -11); g.lineTo(-7, -5); g.lineTo(-9, 2); });
      break;
    case 'perm': {
      const c = [[-15, 3], [-19, -6], [-14, -16], [-4, -22], [7, -21], [15, -14], [-9, -8], [2, -13], [11, -12]];
      for (const pass of [0, 1]) for (const [x, y] of c) { g.beginPath(); g.arc(x, y, pass ? 7 : 9.2, 0, 7); g.fillStyle = pass ? col(H) : INK; g.fill(); }
      if (!flash) { g.strokeStyle = dark(H, 0.45); g.lineWidth = 1.3; for (const [x, y] of c) { g.beginPath(); g.arc(x, y, 3.6, 0.4, 4.4); g.stroke(); } }
      break;
    }
    case 'topknot':
      blob(() => { g.moveTo(-15, 6); g.bezierCurveTo(-20, -12, -10, -21, 0, -20); g.bezierCurveTo(10, -21, 15, -14, 14, -10); g.quadraticCurveTo(0, -14, -8, 0); });
      break;
    case 'helmet':
      blob(() => { g.moveTo(-17, 12); g.bezierCurveTo(-25, -14, -10, -28, 3, -26); g.bezierCurveTo(18, -25, 22, -12, 20, -5); g.lineTo(-3, -5); g.lineTo(-8, 12); });
      if (!flash) {
        g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-17, -10); g.quadraticCurveTo(0, -20, 19, -12); g.lineTo(20, -8); g.quadraticCurveTo(0, -15, -18, -5); g.closePath(); g.fill();
      }
      break;
    case 'cap':
      blob(() => { g.moveTo(-16, -3); g.bezierCurveTo(-19, -20, -6, -24, 3, -22); g.bezierCurveTo(13, -21, 16, -12, 16, -8); g.lineTo(28, -4); g.lineTo(26, -1); g.lineTo(8, -5); });
      break;
  }
  if (L.band && !flash) {
    g.strokeStyle = INK; g.lineWidth = 9; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-16, -5); g.quadraticCurveTo(2, -12, 17, -7); g.stroke();
    g.strokeStyle = L.band; g.lineWidth = 5.4; g.beginPath(); g.moveTo(-15.6, -5); g.quadraticCurveTo(2, -12, 16.6, -7); g.stroke();
  }
}

// face: 'normal' | 'attack' | 'hurt' | 'dizzy' | 'ko' | 'smug'
function drawHead(J, L, face, prints) {
  g.save();
  // 脖子
  outline(mid(J.hip, J.neck, 0.86), J.head, 6 * L.bulk, 6);
  seg(mid(J.hip, J.neck, 0.86), J.head, 6 * L.bulk, 6, mix(L.skin, '#5a2a3a', 0.25), false);
  g.translate(J.head.x, J.head.y); g.rotate(J.H * R);
  const hs = L.headScale || 1; g.scale(hs, hs);
  hairBack(L);
  const skull = () => {
    g.beginPath();
    g.moveTo(-15, -2); g.bezierCurveTo(-17, -17, -6, -20, 2, -19.5); g.bezierCurveTo(12, -19, 16, -11, 15.5, -3);
    g.lineTo(18.6, 3.4); g.lineTo(15.4, 5.4); g.quadraticCurveTo(15.6, 14, 9, 17); g.quadraticCurveTo(2, 19, -4, 13); g.lineTo(-9, 7); g.closePath();
  };
  g.lineJoin = 'round';
  skull(); g.lineWidth = 4.6; g.strokeStyle = INK; g.stroke();
  g.save(); skull(); g.clip();
  g.fillStyle = dark(L.skin, 0.28); g.fillRect(-30, -30, 60, 60);
  g.fillStyle = col(L.skin); g.beginPath(); g.ellipse(3 + lit * 3, -3, 16, 18.5, 0, 0, 7); g.fill();
  if (!flash) {
    if (L.stubble) { g.fillStyle = 'rgba(40,30,50,.22)'; g.beginPath(); g.ellipse(7, 14, 13, 8, 0, 0, 7); g.fill(); }
    if (prints) { // 巴掌印
      g.globalAlpha = Math.min(0.85, 0.35 + prints * 0.08); g.strokeStyle = '#d3222a'; g.fillStyle = '#d3222a'; g.lineCap = 'round'; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(2, 9, 4.2, 4.6, 0, 0, 7); g.fill();
      g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(-1 + i * 2.2, 6); g.lineTo(-4 + i * 3.4, -1 - (i % 3 ? 1.6 : 0)); } g.stroke(); g.globalAlpha = 1;
    }
  }
  g.restore();
  if (!flash) {
    // 耳
    g.beginPath(); g.ellipse(-6, 3, 3.6, 5, 0, 0, 7); g.fillStyle = L.skin; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.7; g.stroke();
    if (L.earring) { g.fillStyle = L.earring; g.beginPath(); g.arc(-6, 9.6, 2, 0, 7); g.fill(); }
    g.strokeStyle = INK; g.fillStyle = INK; g.lineCap = 'round';
    const hurt = face === 'hurt' || face === 'ko', dz = face === 'dizzy';
    if (hurt) {
      g.lineWidth = 2.2; g.beginPath();
      g.moveTo(3, -3); g.lineTo(7, 0); g.lineTo(3, 2.6); g.moveTo(15, -3); g.lineTo(11.4, 0); g.lineTo(15, 2.6); g.stroke();
    } else if (dz) {
      g.lineWidth = 1.5;
      for (const x of [5, 13]) { g.beginPath(); for (let i = 0; i < 13; i++) { const a = i * 0.8, q = i * 0.33; g.lineTo(x + Math.cos(a) * q, Math.sin(a) * q); } g.stroke(); }
    } else {
      const wide = face === 'attack' ? 3.8 : 3.1;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(5.4, 0, 3, wide, 0, 0, 7); g.ellipse(13, 0, 2.4, wide, 0, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(6.6, 0.4, 1.8, 0, 7); g.arc(13.8, 0.4, 1.6, 0, 7); g.fill();
      if (L.lashes) { g.lineWidth = 1.8; g.beginPath(); g.moveTo(2, -2.6); g.lineTo(5, -3.6); g.lineTo(8.4, -2.4); g.moveTo(11, -2.8); g.lineTo(15.4, -3); g.stroke(); }
    }
    g.strokeStyle = L.browColor || (L.hairColor === '#f0f0ea' ? '#f0f0ea' : INK); g.lineWidth = L.brow || 2.6;
    g.beginPath();
    if (hurt || dz) { g.moveTo(1.6, -5); g.lineTo(7.6, -7.6); g.moveTo(11, -7.6); g.lineTo(16, -5.4); }
    else if (face === 'normal' && L.calm) { g.moveTo(2, -6); g.lineTo(8, -6.6); g.moveTo(11, -6.6); g.lineTo(15.6, -6); }
    else { g.moveTo(1.6, -7); g.lineTo(8.4, -4); g.moveTo(11, -4); g.lineTo(16, -6.6); }
    g.stroke();
    g.strokeStyle = INK;
    if (L.glasses === 'shade') {
      g.fillStyle = INK; g.beginPath(); g.roundRect(0.6, -4, 8.6, 6.8, 2); g.roundRect(10.6, -4, 6.6, 6.8, 2); g.fill();
      g.lineWidth = 2; g.beginPath(); g.moveTo(-6, -2); g.lineTo(17, -2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(3, 1); g.lineTo(6, -2.4); g.stroke(); g.strokeStyle = INK;
    } else if (L.glasses) {
      g.lineWidth = 1.8; g.beginPath(); g.arc(5.4, 0, 4.8, 0, 7); g.moveTo(17.4, 0); g.arc(13.4, 0, 4, 0, 7); g.moveTo(0.6, -1); g.lineTo(-5, -1); g.stroke();
      g.fillStyle = 'rgba(210,240,255,.35)'; g.beginPath(); g.arc(5.4, 0, 4.4, 0, 7); g.arc(13.4, 0, 3.7, 0, 7); g.fill();
    }
    // 嘴
    if (face === 'attack') {
      g.beginPath(); g.moveTo(5, 8); g.lineTo(14.6, 7.4); g.quadraticCurveTo(13.4, 14.4, 9, 14); g.quadraticCurveTo(5.6, 13.4, 5, 8); g.closePath();
      g.fillStyle = '#7c1822'; g.fill(); g.lineWidth = 1.7; g.stroke(); g.fillStyle = '#fff'; g.fillRect(6.4, 8.2, 7.4, 1.9);
    } else if (hurt || dz) {
      g.beginPath(); g.ellipse(10.4, 11, 3.8, dz ? 2.4 : 4.2, 0, 0, 7); g.fillStyle = '#7c1822'; g.fill(); g.lineWidth = 1.7; g.stroke();
      if (dz) { g.beginPath(); g.ellipse(12, 14, 2, 3.6, 0, 0, 7); g.fillStyle = '#e2707c'; g.fill(); }
    } else if (face === 'smug') { g.lineWidth = 2; g.beginPath(); g.moveTo(5.4, 9.6); g.quadraticCurveTo(11, 13, 14.8, 7.6); g.stroke(); }
    else { g.lineWidth = 2; g.beginPath(); g.moveTo(6.4, 10.4); g.lineTo(13.4, L.calm ? 10 : 9.4); g.stroke(); }
    if (L.lips) { g.fillStyle = L.lips; g.beginPath(); g.ellipse(10.6, 10, 4, 1.8, 0, 0, 7); if (face !== 'attack' && !hurt && !dz) g.fill(); }
    if (L.beard) {
      g.fillStyle = L.beard; g.strokeStyle = INK; g.lineWidth = 1.7; g.beginPath(); g.moveTo(4, 13); g.quadraticCurveTo(10, 11, 15, 12); g.quadraticCurveTo(16, 26, 9, 36); g.quadraticCurveTo(4, 24, 4, 13); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(5, 8); g.quadraticCurveTo(10, 4.6, 16, 7.6); g.quadraticCurveTo(10, 9, 5, 8); g.fill(); g.stroke();
    }
    if (L.moustache) { g.fillStyle = INK; g.beginPath(); g.moveTo(4.6, 8.6); g.quadraticCurveTo(10.5, 3.6, 16.4, 8); g.quadraticCurveTo(10, 8.4, 4.6, 8.6); g.fill(); }
    if (L.cig && !hurt && !dz) { g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(14, 10); g.lineTo(23, 11.4); g.stroke(); g.fillStyle = '#ff7a2e'; g.beginPath(); g.arc(24, 11.6, 1.8, 0, 7); g.fill(); }
  }
  hairFront(L);
  g.restore();
}

/** 在 (0,0)=腳底 的座標畫角色，永遠面向右；翻面由呼叫端 scale(-1,1)。 */
export function drawFighter(ctx, L, pose, o = {}) {
  g = ctx; flash = o.flash || null; lit = o.mirror ? 1 : -1;
  const J = solve(pose);
  const k = L.scale || 1;
  g.save(); g.scale(k, k);
  g.lineJoin = 'round';
  drawArm(J.b, L, true, J.open, J.ba, L.itemFar);
  drawLeg(J.m, L, true, J.ma);
  drawLeg(J.l, L, false, J.la);
  // 骨盆
  const w = 11 * L.bulk;
  g.beginPath(); g.ellipse(J.hip.x, J.hip.y, w, 9, J.T * R, 0, 7); g.fillStyle = dark(L.pants, 0.2); g.fill();
  drawTorso(J, L);
  drawHead(J, L, o.face || 'normal', o.prints || 0);
  if (L.towel && !flash) {
    g.save(); g.translate(J.neck.x, J.neck.y); g.rotate(J.T * R);
    g.beginPath(); g.moveTo(-9, 2); g.quadraticCurveTo(2, 9, 12, 1); g.lineTo(14, 5); g.lineTo(12, 23); g.lineTo(5, 23); g.lineTo(6, 10); g.quadraticCurveTo(-4, 12, -11, 7); g.closePath();
    g.lineWidth = 3.6; g.strokeStyle = INK; g.stroke(); g.fillStyle = L.towel; g.fill();
    g.fillStyle = '#4a86c8'; g.fillRect(5.4, 17, 6.8, 2.4); g.restore();
  }
  drawArm(J.a, L, false, J.open, J.aa, L.item);
  g.restore();
  return J;
}
