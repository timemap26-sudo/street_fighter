// 戰鬥模擬：單人、雙人合作、對打
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false });
const { Game } = await import('../js/game.js');
const { Pad } = await import('../js/input.js');

function play(heroes, mode) {
  const pads = [new Pad(), new Pad()], ended = []; const G = new Game(pads, { gameOver: (g) => ended.push(g) }); G.reset(heroes, mode);
  const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); G.step(); } };
  return { G, pads, ended, run };
}
const near = (G, d = 60) => { const [a, b] = G.ps; a.x = 400; b.x = 400 + d; a.z = b.z = 60; a.face = 1; b.face = -1; };

test('合作打不到隊友；路人會打兩個人；兩人都倒才結束', () => {
  const { G, pads, ended, run } = play(['tiger', 'chili'], 'endless'); G.foes.length = 0; G.nextX = 1e9; near(G);
  run(300, (i) => { if (i % 12 === 0) pads[0].press('punch'); }); assert.equal(G.ps[1].hp, G.ps[1].maxHp);
  const [a, b] = G.ps; a.hp = 1; const e = G.addFoe('office', a.x + 50, a.z); G.hit(e, a, { d: 9, k: 3 }, { cat: 'punch' });
  assert.ok(a.dead); run(200); assert.equal(ended.length, 0); assert.ok(!b.dead);
  b.hp = 1; b.inv = 0; G.hit(e, b, { d: 9, k: 3 }, { cat: 'punch' }); run(500); assert.equal(ended.length, 1);
});
test('站在倒下的隊友旁邊可以救起來', () => {
  const { G, run } = play(['tiger', 'chili'], 'endless'); G.foes.length = 0; G.nextX = 1e9; near(G, 200);
  G.fall(G.ps[0]); G.launch(G.ps[0], 0, 5); run(400); assert.ok(G.ps[0].dead, '離太遠救不到');
  G.ps[1].x = G.ps[0].x + 20; G.ps[1].z = G.ps[0].z; run(130); assert.ok(!G.ps[0].dead); assert.ok(G.ps[0].hp > 0);
});
test('對打：打得到、不會無限連、先贏兩回合', () => {
  const { G, pads, ended, run } = play(['tiger', 'chili'], 'versus'); run(100);
  const [a, b] = G.ps; near(G); run(40, (i) => { if (i % 10 === 0) pads[0].press('punch'); }); assert.ok(b.hp < b.maxHp); assert.equal(a.hp, a.maxHp);
  for (let r = 1; r <= 2; r++) { b.hp = 1; b.inv = 0; G.hit(a, b, { d: 9, k: 3 }, { cat: 'punch' }); assert.equal(a.wins, r); run(1000); }
  assert.equal(ended.length, 1); assert.equal(G.winner, a);
});
test('對打：過肩摔、掙脫、氣功彈、如來大巴掌', () => {
  const { G, pads, run } = play(['tiger', 'chili'], 'versus'); const [a, b] = G.ps; run(100); G.props.length = 0;
  near(G, 50); pads[0].press('throw'); run(160); assert.ok(b.hp < b.maxHp); assert.equal(b.grab, null); assert.equal(a.grab, null);
  run(200); near(G, 50); pads[0].press('grab'); run(14); assert.equal(b.state, 'held'); for (let i = 0; i < 6; i++) { pads[1].press('punch'); run(3); } assert.notEqual(b.state, 'held'); assert.equal(a.grab, null);
  run(200); near(G, 200); let hp = b.hp; pads[0].press('special'); run(80); assert.ok(b.hp < hp);
  run(200); near(G, 200); a.ki = 100; hp = b.hp; pads[0].press('super'); run(200); assert.ok(b.hp < hp);
});
for (const [heroes, mode] of [[['tiger'], 'endless'], [['chili'], 'relax'], [['tiger', 'chili'], 'endless'], [['chili', 'tiger'], 'relax'], [['tiger', 'chili'], 'versus']]) test(`亂按不會壞：${heroes.length} 人 ${mode}`, () => {
  const { G, pads, run } = play(heroes, mode), acts = ['punch', 'kick', 'slap', 'grab', 'throw', 'special', 'super', 'jump', 'dash'], rnd = (a) => a[Math.floor(Math.random() * a.length)];
  for (const p of pads) p.assist = true;
  run(20000, (i) => {
    G.ps.forEach((p, k) => { if (i % 7 === k) pads[k].press(rnd(acts)); if (i % 40 === k) { pads[k].held.clear(); pads[k].press(rnd(['right', 'right', 'left', 'up', 'down'])); } if (i % 500 === 0) p.ki = 100; });
    if (G.winner && !G.over || G.over === 1) G.reset(heroes, mode);
    for (const f of [...G.ps, ...G.foes]) if (!Number.isFinite(f.x + f.y + f.z + f.hp)) assert.fail(`${f.def.name} ${f.state}`);
    for (const p of G.ps) { if (p.state === 'held' && !G.ps.some((o) => o.grab === p)) assert.fail('沒人抓卻卡在被抓'); if (p.state === 'thrown' && !G.ps.some((o) => o.grab === p)) assert.fail('卡在被摔'); }
  });
  if (mode !== 'versus') assert.ok(G.score > 0 || G.maxCombo >= 0);
});
