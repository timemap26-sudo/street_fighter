import { Game } from './game.js';
import { Renderer } from './render.js';
import { Stage } from './stage.js';
import { Input, bindTouch } from './input.js';
import { drawFighter } from './rig.js';
import { HEROES } from './cast.js';
import { POSE, MOVES } from './moves.js';
import { Camera } from './camera.js';
import { initAudio, startMusic, stopMusic, setMuted, isMuted, sfx } from './audio.js';

const $ = (s) => document.querySelector(s);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('slapking.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('slapking.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } } };

const input = new Input();
const stage = new Stage();
const view = new Renderer($('#game'), stage);
const game = new Game(input, { gameOver });
let mode = 'title', tick = 0; // title | cam | play | pause | over
const cam = new Camera();

// ---------- 主迴圈：固定 60Hz 模擬 ----------
let prev = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  acc += Math.min(100, now - prev); prev = now;
  if (cam.on) camera(now);
  let n = 0;
  while (acc >= 1000 / 60 && n++ < 5) {
    acc -= 1000 / 60;
    if (mode === 'pause' || mode === 'cam') continue;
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
  $('#title').hidden = m !== 'title'; $('#pause').hidden = m !== 'pause'; $('#over').hidden = m !== 'over'; $('#corner').hidden = m !== 'play'; $('#cam').hidden = m !== 'cam';
  camUi(m);
  document.body.classList.toggle('playing', m === 'play' || m === 'pause');
  if (m === 'title') { const b = store.get('best', null); $('#best').textContent = b ? `最高分 ${b.score.toLocaleString()}（第 ${b.wave} 波）` : document.body.classList.contains('touch') ? '左手搖桿移動，右手按鍵打人' : '方向鍵移動，A 拳　S 踢　D 巴掌　C 過肩摔'; }
}
let lastMode = 'endless';
function start(m) {
  initAudio(); lastMode = m;
  if (useCam && !(cam.on && cam.reader.base)) { openCam(); return; }
  startMusic(); sfx('gong');
  const hero = document.querySelector('[name=hero]:checked').value; store.set('hero', hero);
  view.shown = undefined; show('play'); resize(); game.reset(hero, m);
  document.activeElement?.blur();
}
function pause() { if (mode === 'play') { show('pause'); stopMusic(); $('#btn-resume').focus(); } }
function resume() { if (mode !== 'pause') return; $('#moves').hidden = true; show('play'); initAudio(); startMusic(); }
function home() { stopMusic(); cam.close(); show('title'); game.reset(document.querySelector('[name=hero]:checked').value, 'endless'); }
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
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else cam.wake(); });

// ---------- 觸控 ----------
bindTouch(input, $('#touch'));
const touchOn = () => { document.body.classList.add('touch'); };
if (matchMedia('(hover: none) and (pointer: coarse)').matches) touchOn(); else addEventListener('touchstart', () => { touchOn(); moveTable(true); }, { once: true, passive: true });

// ---------- 鏡頭體感 ----------
let useCam = false, camReturn = null, shownAt = 0, stickUntil = 0, stickY = 0, labelT = 0;
const CAM_MOVES = [['拳', '出拳'], ['巴掌', '手張開往內橫掃'], ['踢', '抬腳踢'], ['過肩摔', '雙手合掌一拍'], ['跳', '往上跳'], ['移動', '身體往左右傾斜，歪多一點就跑'], ['氣功彈／旋風腿', '雙手張開／邊走邊張開'], ['沖天砲／如來大巴掌', '雙手高舉／氣滿時高舉'], ['震地拳', '蹲下']];
const camRows = () => CAM_MOVES.map(([a, b]) => `<p><span>${a}</span><kbd>${b}</kbd></p>`).join('');
$('#cam-table').innerHTML = `<div>${camRows()}</div>`;
const say = (s) => { const e = $('#cam-say'); if (e.textContent !== s) e.textContent = s; };
const label = (s, ms = 600) => { $('#pip b').textContent = s; labelT = performance.now() + ms; };
function setCam(v) { useCam = v; $('#btn-cam').setAttribute('aria-checked', v); store.set('cam', v); }
function camUi(m) {
  const v = useCam && cam.on; shownAt = performance.now(); input.assist = v; document.body.classList.toggle('cam', v);
  $('#pip').hidden = !v || !['play', 'pause', 'over'].includes(m); $('#pause-cam').hidden = $('#over-cam').hidden = $('#btn-recam').hidden = !v;
  cam.reader.reset(); stickUntil = 0; label('');
}
const CAM_ERR = { NotAllowedError: '鏡頭沒有開放。請在瀏覽器設定允許鏡頭；從 FB 點進來的話，改用 Safari 或 Chrome 開啟', NotFoundError: '找不到鏡頭', NotReadableError: '鏡頭被其他 App 佔用，關掉後再試', nocam: '這個瀏覽器不能用鏡頭，請改用 Safari 或 Chrome 開啟' };
async function openCam() {
  stopMusic(); cam.close(); show('cam'); $('#btn-cam-retry').hidden = true; $('.meter i').style.width = 0;
  const c = $('.cam-view canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
  try { await cam.open($('#cam-video'), say); } catch (e) { cam.close(); say(CAM_ERR[e.name] || CAM_ERR[e.message] || '動作辨識載入失敗，請檢查網路後再試'); $('#btn-cam-retry').hidden = false; }
}
cam.onEnd = () => { cam.close(); if (mode === 'title') return; if (mode === 'play') camReturn = 'game'; openCam(); };
function camera(now) {
  const r = cam.poll(now), R = cam.reader;
  if (mode === 'cam') cam.draw($('.cam-view canvas')); else if (!$('#pip').hidden) cam.draw($('#pip canvas'));
  if (labelT && now > labelT && mode === 'play') { labelT = 0; $('#pip b').textContent = ''; }
  if (!r) return;
  if (mode === 'cam') {
    $('.meter i').style.width = `${R.progress * 100}%`;
    if (R.base) { if (camReturn) { camReturn = null; show('pause'); resume(); } else start(lastMode); return; }
    say(!r.person ? '往後站，讓鏡頭看到你全身' : R.progress < 0.12 ? '站直，別動' : r.legs ? '很好，別動' : '再退後一點，看到膝蓋才能踢'); return;
  }
  $('#pip').classList.toggle('lost', !r.person);
  if (mode === 'pause' || mode === 'over') { if (R.raisedFor > 700 && now - shownAt > 1200) { if (mode === 'pause') resume(); else start(lastMode); } return; }
  if (mode !== 'play') return;
  if (!r.person) { input.stick = null; if (R.lostFor > 1500 && now - shownAt > 2500) { pause(); label('看不到你'); } return; }
  for (const m of r.moves) {
    const full = game.ki >= 100, walk = r.x !== 0;
    const [a, name] = { punch: ['punch', '拳！'], kick: ['kick', '踢！'], slap: ['slap', '巴掌！'], jump: ['jump', '跳！'], clap: ['throw', '過肩摔！'], tee: ['special', walk ? '旋風腿！' : '氣功彈！'], squat: ['special', '震地拳！'], raise: full ? ['super', '如來大巴掌！'] : ['special', '沖天砲！'] }[m];
    stickY = m === 'raise' ? -1 : m === 'squat' ? 1 : 0; stickUntil = stickY ? now + 260 : 0;
    input.buf.push({ a, t: 16 }); label(name);
  }
  input.stick = { x: r.x, y: now < stickUntil ? stickY : 0, m: Math.abs(r.x) };
}
$('#btn-cam').onclick = () => { setCam(!useCam); if (useCam) cam.load().catch(() => {}); };
$('#btn-cam-retry').onclick = openCam; $('#btn-cam-back').onclick = () => { camReturn = null; setCam(false); home(); };
$('#btn-recam').onclick = () => { camReturn = 'game'; openCam(); };
setCam(store.get('cam', false));

// ---------- 選角立繪與招式表 ----------
const saved = store.get('hero', 'tiger'); const radio = document.querySelector(`[name=hero][value="${saved}"]`); if (radio) radio.checked = true;
document.querySelectorAll('.heroes label').forEach((l) => {
  const r = l.querySelector('input'), g = l.querySelector('canvas').getContext('2d');
  g.translate(104, 246); g.scale(1.42, 1.42); drawFighter(g, HEROES[r.value].look, r.value === 'tiger' ? POSE.idle : MOVES.slapBig.kf[1][1], { face: 'smug' });
  r.onchange = () => { sfx('ui'); if (mode === 'title') game.reset(r.value, 'endless'); };
});
const keys = [['方向鍵', '左邊搖桿'], ['按住 X，或連點兩下方向', '搖桿推到底'], ['點一下 X', '搖桿快速推到底'], ['C', '抓摔連按兩下']];
const touchKey = (k) => { const i = keys.find((q) => q[0] === k); return i ? i[1] : k.replace(/[ASDQWEZ]/g, (c) => ({ A: '拳', S: '踢', D: '掌', Q: '抓摔', W: '氣功', E: '大絕', Z: '跳' })[c]); };
const moveTable = (touch) => { $('#move-table').innerHTML = [
  ['基本操作', [['移動', '方向鍵'], ['跑步', '按住 X，或連點兩下方向'], ['閃避（短暫無敵）', '點一下 X'], ['跳', 'Z']]],
  ['打人', [['拳擊四連段（最後上勾拳）', 'A A A A'], ['踢技三連段（最後迴旋踢）', 'S S S'], ['連環巴掌（第五下大巴掌）', 'D D D D D'], ['衝撞／飛踢／衝刺巴掌', '跑步中 A / S / D'], ['重搥／飛踢／連環掌', '空中 A / S / D']]],
  ['抓人', [['過肩摔', 'C'], ['抓住路人（再按一次也是過肩摔）', 'Q'], ['拋飛（可以撞倒別人）', '抓住後 方向 + Q'], ['膝擊', '抓住後 A 或 S'], ['抓領連環巴掌', '抓住後連打 D']]],
  ['氣功必殺（耗一格氣）', [['氣功彈', 'W'], ['旋風腿', '前 + W'], ['沖天砲', '上 + W'], ['震地拳', '下 + W'], ['如來大巴掌（氣要全滿）', 'E']]],
].map(([h, rows]) => `<div><h3>${h}</h3>${rows.map(([a, b]) => `<p><span>${a}</span><kbd>${touch ? touchKey(b) : b}</kbd></p>`).join('')}</div>`).join('') + `<div><h3>鏡頭體感</h3>${camRows()}</div>`; };
moveTable(document.body.classList.contains('touch'));

game.reset(document.querySelector('[name=hero]:checked').value, 'endless');
show('title'); resize();
if (location.hash === '#debug') window.__game = { game, input, view, step: (n = 1) => { while (n--) { tick++; game.step(); } }, hold: () => { mode = 'pause'; }, tick: () => tick };
// 等字型載入再開始，否則快取的招牌會用到替代字
Promise.race([Promise.all([document.fonts.load('900 20px "Noto Sans TC Game"', '巴'), document.fonts.load('20px "Dela Game"', '巴')]), new Promise((r) => setTimeout(r, 2500))])
  .catch(() => {}).then(() => { stage.cache.clear(); requestAnimationFrame((t) => { prev = t; frame(t); }); });
