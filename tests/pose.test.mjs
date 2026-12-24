// node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseReader } from '../js/pose.js';

const ASPECT = 4 / 3, U = 0.12;
// 假人：手的位置以肩寬為單位、相對於自己的肩膀，[往外, 往下, 往前]。手臂上下段各 0.8
const REST = [0.05, 1.55, 0], GUARD = [-0.1, 0.1, 0.55];
function body({ l = REST, r = REST, x = 0, y = 0, kneeL = 0, kneeR = 0, size = 1, legs = true, hips = true, lean = 0 } = {}) {
  const u = U * size, w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  const set = (i, X, Y, Z = 0) => { w[i] = { x: X + x, y: Y + y, z: Z, visibility: 1 }; };
  set(0, 0, -0.6);
  // 鏡射後：左手(11)在畫面左邊
  for (const [k, s, h] of [[0, -1, l], [1, 1, r]]) {
    const S = [0.5 * s, 0, 0], W = [0.5 * s + h[0] * s, h[1], -h[2]], v = W.map((q, i) => q - S[i]), D = Math.min(1.6, Math.hypot(...v)) || 0.01, b = Math.sqrt(Math.max(0, 0.64 - (D / 2) ** 2));
    set(11 + k, ...S); set(15 + k, ...W); set(13 + k, (S[0] + W[0]) / 2, (S[1] + W[1]) / 2 + b, (S[2] + W[2]) / 2);
    set(23 + k, 0.3 * s, 1.6); const kn = k ? kneeR : kneeL; set(25 + k, 0.3 * s, 2.8 - kn); set(27 + k, 0.3 * s, 4 - kn);
  }
  // 以腰為軸往旁邊傾斜，腳不動
  const c = Math.cos((lean * Math.PI) / 180), s = Math.sin((lean * Math.PI) / 180);
  for (let i = 0; i < 17; i++) { const X = w[i].x - x, Y = w[i].y - y - 1.6; w[i].x = X * c - Y * s + x; w[i].y = X * s + Y * c + y + 1.6; }
  if (!hips) for (const i of [23, 24]) w[i].visibility = 0.1;
  // 蹲下時腳不動
  if (y > 0) for (const i of [27, 28]) w[i].y -= y;
  if (!legs) for (const i of [25, 26, 27, 28]) w[i].visibility = 0.1;
  const lm = w.map((p) => ({ x: 1 - (ASPECT / 2 + p.x * u) / ASPECT, y: 0.3 + p.y * u, z: 0, visibility: p.visibility }));
  return [lm, w.map((p) => ({ ...p }))];
}
const mix = (a, b, k) => { const o = {}; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const p = a[key] ?? dflt[key], q = b[key] ?? dflt[key]; o[key] = Array.isArray(p) ? p.map((v, i) => v + (q[i] - v) * k) : typeof p === 'number' ? p + (q - p) * k : q; } return o; };
const dflt = { l: REST, r: REST, x: 0, y: 0, kneeL: 0, kneeR: 0, size: 1, legs: true, hips: true, lean: 0 };

function player(start = {}, fps = 30) {
  const R = new PoseReader(); let t = 1000, cur = { ...dflt, ...start }, out; const moves = [];
  const tick = () => { out = R.read(...body(cur), ASPECT, t); moves.push(...out.moves); t += 1000 / fps; };
  const api = {
    R, get out() { return out; },
    hold(ms) { for (let i = 0; i < (ms / 1000) * fps; i++) tick(); return api; },
    to(pose, ms) { const from = cur, n = Math.max(1, Math.round((ms / 1000) * fps)); for (let i = 1; i <= n; i++) { cur = mix(from, pose, i / n); tick(); } return api; },
    gone(ms) { for (let i = 0; i < (ms / 1000) * fps; i++) { out = R.read(null, null, ASPECT, t); t += 1000 / fps; } return api; },
    take() { return moves.splice(0); },
  };
  return api;
}
const ready = (fps) => { const p = player({}, fps).hold(1800); assert.ok(p.R.base, '應該校正完成'); assert.deepEqual(p.take(), []); return p; };
const guard = { l: GUARD, r: GUARD };

for (const fps of [15, 30, 60]) {
  test(`${fps}fps：直拳（往鏡頭）與側拳`, () => {
    const p = ready(fps).to(guard, 300).hold(300); assert.deepEqual(p.take(), [], '舉起手不算出拳');
    p.to({ ...guard, r: [-0.2, 0, 1.55] }, 130).hold(60).to(guard, 160).hold(200); assert.deepEqual(p.take(), ['punch']);
    p.to({ ...guard, l: [1.5, 0, 0.3] }, 130).hold(60).to(guard, 160).hold(200); assert.deepEqual(p.take(), ['punch']);
    p.to({}, 300).hold(300); assert.deepEqual(p.take(), [], '放下手不算出拳');
  });
  test(`${fps}fps：巴掌`, () => {
    const p = ready(fps).to({ r: [0.7, 0, 0.4] }, 350).hold(300); p.take();
    p.to({ r: [-1.3, 0.1, 0.9] }, 180).hold(150); assert.deepEqual(p.take(), ['slap']);
    p.to({ r: [0.7, 0, 0.4] }, 250).hold(200); assert.deepEqual(p.take().filter((m) => m === 'slap'), [], '收手不算第二下');
  });
  test(`${fps}fps：踢、蹲、跳`, () => {
    const p = ready(fps);
    p.to({ kneeR: 0.8 }, 180).to({}, 180).hold(200); assert.deepEqual(p.take(), ['kick']);
    p.to({ kneeL: 0.8 }, 180).to({}, 180).hold(200); assert.deepEqual(p.take(), ['kick']);
    p.to({ y: 0.9 }, 250).hold(250); assert.deepEqual(p.take(), ['squat']); assert.equal(p.out.y, 1);
    p.to({}, 250).hold(400); assert.deepEqual(p.take(), [], '站起來不算跳');
    p.to({ y: -0.5 }, 170).to({}, 170).hold(300); assert.deepEqual(p.take(), ['jump']);
  });
  test(`${fps}fps：高舉、張開、合掌`, () => {
    const p = ready(fps);
    p.to({ l: [0.2, -1.5, 0], r: [0.2, -1.5, 0] }, 350).hold(700); assert.deepEqual(p.take(), ['raise']); assert.ok(p.R.raisedFor > 500); assert.equal(p.out.y, -1);
    p.to({}, 350).hold(300); assert.deepEqual(p.take(), []);
    p.to({ l: [1.5, 0, 0], r: [1.5, 0, 0] }, 300).hold(300); assert.deepEqual(p.take(), ['tee']);
    p.to({}, 300).hold(300); p.take();
    p.to({ l: [0.2, 0.5, 0.8], r: [0.2, 0.5, 0.8] }, 300).hold(200); p.take();
    p.to({ l: [-0.42, 0.5, 0.9], r: [-0.42, 0.5, 0.9] }, 150).hold(200); assert.deepEqual(p.take(), ['clap']);
  });
}
for (const o of [{}, { hips: false, legs: false }]) test(`身體傾斜控制走路與跑步${o.legs === false ? '（看不到腰）' : ''}`, () => {
  const p = player(o).hold(5200); assert.ok(p.R.base);
  p.to({ ...o, lean: 5 }, 200).hold(200); assert.equal(p.out.x, 0, '微晃不走');
  for (const s of [1, -1]) {
    p.to({ ...o, lean: 15 * s }, 250).hold(200); assert.equal(p.out.x, 0.68 * s);
    p.to({ ...o, lean: 28 * s }, 200).hold(200); assert.equal(p.out.x, s);
    p.to({ ...o }, 300).hold(200); assert.equal(p.out.x, 0);
  }
  assert.deepEqual(p.take(), []);
});
test('換位置站不會走；邊歪邊出拳照樣算；踢腿時身體歪不會走', () => {
  const p = ready(30).to({ x: 1.5 }, 600).hold(200); assert.equal(p.out.x, 0); assert.deepEqual(p.take(), []);
  p.to({ ...guard, lean: 15 }, 300).hold(200); p.to({ ...guard, lean: 15, r: [-0.2, 0, 1.55] }, 130).hold(60); assert.deepEqual(p.take(), ['punch']); assert.equal(p.out.x, 0.68);
  p.to({}, 300).hold(300); p.take(); p.to({ kneeR: 0.8, lean: -18 }, 180).hold(100); assert.equal(p.out.x, 0); assert.deepEqual(p.take(), ['kick']);
});
test('雙腳高低不一樣地站著，傾斜還是能走', () => {
  const p = ready(30).to({ kneeR: 0.35 }, 300).hold(700); p.to({ kneeR: 0.35, lean: 15 }, 250).hold(200); assert.equal(p.out.x, 0.68);
});
test('站著呼吸晃動、慢慢往前走都不會亂出招', () => {
  const p = ready(30);
  for (let i = 0; i < 12; i++) p.to({ ...guard, x: 0.1 * (i % 2), y: 0.06 * (i % 2) }, 400);
  p.to({ ...guard, size: 1.2 }, 5000); assert.deepEqual(p.take(), []);
});
test('看不到腳要等久一點才開始；走動時不校正；離開會回報', () => {
  const p = player({ legs: false }).hold(2500); assert.equal(p.R.base, null); p.hold(2500); assert.ok(p.R.base);
  const q = player(); for (let i = 0; i < 6; i++) q.to({ x: i % 2 ? -1 : 1 }, 500); assert.equal(q.R.base, null);
  p.gone(1000); assert.ok(p.R.lostFor > 900); assert.equal(p.out.person, false); p.hold(100); assert.equal(p.R.lostFor, 0);
});
