import { Game } from './game.js';
import { Renderer } from './render.js';
import { Stage } from './stage.js';
import { Input, bindTouch } from './input.js';
import { drawFighter } from './rig.js';
import { HEROES } from './cast.js';
import { POSE, MOVES } from './moves.js';
import { initAudio, startMusic, stopMusic, setMuted, isMuted, sfx } from './audio.js';

const $ = (s) => document.querySelector(s);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('slapking.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('slapking.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } } };

const input = new Input();
const stage = new Stage();
const view = new Renderer($('#game'), stage);
const game = new Game(input, { gameOver });
let mode = 'title', tick = 0; // title | play | pause | over

// ---------- 主迴圈：固定 60Hz 模擬 ----------
let prev = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  acc += Math.min(100, now - prev); prev = now;
  let n = 0;
  while (acc >= 1000 / 60 && n++ < 5) {
    acc -= 1000 / 60;
    if (mode === 'pause') continue;
    tick++;
    if (mode === 'title' && game.foes.length < 4) game.addFoe(['office', 'uncle', 'auntie', 'gamer', 'hip', 'rider'][tick % 6], game.cam + game.vw + 40 + Math.random() * 300, 10 + Math.random() * 100, true, -1);
    game.step();
  }
  if (n > 5) acc = 0;
  view.draw(game, tick, mode !== 'title');
}
function resize() {
  const r = $('#view').getBoundingClientRect(); if (!r.width || !r.height) return;
  view.resize(r.width, r.height); game.vw = view.vw;
}
new ResizeObserver(resize).observe($('#view'));

// ---------- 畫面切換 ----------
function show(m) {
  mode = m; input.clear(); input.enabled = m === 'play';
  $('#title').hidden = m !== 'title'; $('#pause').hidden = m !== 'pause'; $('#over').hidden = m !== 'over'; $('#corner').hidden = m !== 'play';
  document.body.classList.toggle('playing', m === 'play' || m === 'pause');
  if (m === 'title') { const b = store.get('best', null); $('#best').textContent = b ? `最高分 ${b.score.toLocaleString()}（第 ${b.wave} 波）` : document.body.classList.contains('touch') ? '左手搖桿移動，右手按鍵打人' : '方向鍵移動，上 跳　A 拳　S 踢　D 巴掌　C 過肩摔'; }
}
let lastMode = 'endless';
function start(m) {
  initAudio(); startMusic(); sfx('gong'); lastMode = m;
  const hero = document.querySelector('[name=hero]:checked').value; store.set('hero', hero);
  view.shown = undefined; show('play'); resize(); game.reset(hero, m);
  document.activeElement?.blur();
}
function pause() { if (mode === 'play') { show('pause'); stopMusic(); $('#btn-resume').focus(); } }
function resume() { if (mode !== 'pause') return; $('#moves').hidden = true; show('play'); initAudio(); startMusic(); }
function home() { stopMusic(); show('title'); game.reset(document.querySelector('[name=hero]:checked').value, 'endless'); }
function gameOver(G) {
  const best = store.get('best', null), rec = !best || G.score > best.score;
  if (rec) store.set('best', { score: G.score, wave: G.wave });
  $('#over-score').textContent = G.score.toLocaleString();
  $('#over-new').textContent = rec ? '新紀錄！' : `最高分 ${best.score.toLocaleString()}`;
  $('#over-stats').innerHTML = [['撐到', `第 ${G.wave} 波`], ['擊倒路人', `${G.kos} 人`], ['最高連擊', G.maxCombo], ['甩出巴掌', `${G.slaps} 下`], ['摔出去', `${G.throws} 次`]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  stopMusic(); show('over'); $('#btn-again').focus();
}
for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => start(b.dataset.start);
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => { $('#moves').hidden = false; $('[data-close]').focus(); };
$('[data-close]').onclick = () => { $('#moves').hidden = true; };
$('#btn-resume').onclick = resume; $('#btn-pause').onclick = pause; $('#btn-quit').onclick = home; $('#btn-home').onclick = home;
$('#btn-again').onclick = () => start(lastMode);
function mute(m) { setMuted(m); store.set('mute', m); $('#btn-mute').classList.toggle('off', m); }
$('#btn-mute').onclick = () => mute(!isMuted()); mute(store.get('mute', false));
input.onKey = (e) => {
  if (e.code === 'KeyM') mute(!isMuted());
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!$('#moves').hidden) $('#moves').hidden = true; else if (mode === 'play') pause(); else resume(); }
};
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- 觸控 ----------
bindTouch(input, $('#touch'));
const touchOn = () => { document.body.classList.add('touch'); };
if (matchMedia('(hover: none) and (pointer: coarse)').matches) touchOn(); else addEventListener('touchstart', () => { touchOn(); moveTable(true); }, { once: true, passive: true });

// ---------- 選角立繪與招式表 ----------
const saved = store.get('hero', 'tiger'); const radio = document.querySelector(`[name=hero][value="${saved}"]`); if (radio) radio.checked = true;
document.querySelectorAll('.heroes label').forEach((l) => {
  const r = l.querySelector('input'), g = l.querySelector('canvas').getContext('2d');
  g.translate(104, 246); g.scale(1.42, 1.42); drawFighter(g, HEROES[r.value].look, r.value === 'tiger' ? POSE.idle : MOVES.slapBig.kf[1][1], { face: 'smug' });
  r.onchange = () => { sfx('ui'); if (mode === 'title') game.reset(r.value, 'endless'); };
});
const keys = [['方向鍵', '左邊搖桿'], ['按住 X，或連點兩下方向', '搖桿推到底'], ['點一下 X', '搖桿快速推到底'], ['上 或 Z', '跳'], ['C', '抓摔連按兩下']];
const touchKey = (k) => { const i = keys.find((q) => q[0] === k); return i ? i[1] : k.replace(/[ASDQWEZ]/g, (c) => ({ A: '拳', S: '踢', D: '掌', Q: '抓摔', W: '氣功', E: '大絕', Z: '跳' })[c]); };
const moveTable = (touch) => { $('#move-table').innerHTML = [
  ['基本操作', [['移動（按住上往裡走）', '方向鍵'], ['跑步', '按住 X，或連點兩下方向'], ['閃避（短暫無敵）', '點一下 X'], ['跳', '上 或 Z']]],
  ['打人', [['拳擊四連段（最後上勾拳）', 'A A A A'], ['踢技三連段（最後迴旋踢）', 'S S S'], ['連環巴掌（第五下大巴掌）', 'D D D D D'], ['衝撞／飛踢／衝刺巴掌', '跑步中 A / S / D'], ['重搥／飛踢／連環掌', '空中 A / S / D']]],
  ['抓人', [['過肩摔', 'C'], ['抓住路人（再按一次也是過肩摔）', 'Q'], ['拋飛（可以撞倒別人）', '抓住後 方向 + Q'], ['膝擊', '抓住後 A 或 S'], ['抓領連環巴掌', '抓住後連打 D']]],
  ['氣功必殺（耗一格氣）', [['氣功彈', 'W'], ['旋風腿', '前 + W'], ['沖天砲', '上 + W'], ['震地拳', '下 + W'], ['如來大巴掌（氣要全滿）', 'E']]],
].map(([h, rows]) => `<div><h3>${h}</h3>${rows.map(([a, b]) => `<p><span>${a}</span><kbd>${touch ? touchKey(b) : b}</kbd></p>`).join('')}</div>`).join(''); };
moveTable(document.body.classList.contains('touch'));

game.reset(document.querySelector('[name=hero]:checked').value, 'endless');
show('title'); resize();
if (location.hash === '#debug') window.__game = { game, input, view, step: (n = 1) => { while (n--) { tick++; game.step(); } }, hold: () => { mode = 'pause'; }, tick: () => tick };
// 等字型載入再開始，否則快取的招牌會用到替代字
Promise.race([Promise.all([document.fonts.load('900 20px "Noto Sans TC Game"', '巴'), document.fonts.load('20px "Dela Game"', '巴')]), new Promise((r) => setTimeout(r, 2500))])
  .catch(() => {}).then(() => { stage.cache.clear(); requestAnimationFrame((t) => { prev = t; frame(t); }); });
