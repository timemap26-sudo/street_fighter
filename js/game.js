// 戰鬥模擬：玩家、路人 AI、命中判定、波次。不負責繪圖。
import { MOVES, CHAINS, POSE } from './moves.js';
import { HEROES, FOES, BOSSES, talk } from './cast.js';
import { Fx } from './fx.js';
import { sfx, setHot } from './audio.js';

export const FLOOR = 392, DEPTH = 118;
const GRAV = 0.62;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FREE = new Set(['free', 'land']);
const WORDS = { punch: ['碰！', '砰！', '咚！'], kick: ['砰！', '碰！', '咚！'], slap: ['啪！', '啪！', '啪啪！'], heavy: ['轟！', '砰！'], special: ['轟！'], throw: ['轟！'], super: ['轟！'] };

const WINS = 2; // 對打先贏幾回合

let uid = 0;
class Fighter {
  constructor(def, x, z, face) {
    Object.assign(this, {
      id: ++uid, def, look: { ...def.look }, x, z, y: 0, vx: 0, vz: 0, vy: 0, face, hp: def.hp, maxHp: def.hp, state: 'free', t: 0, pt: 0,
      move: null, mv: null, rate: 1, hits: null, inv: 0, flash: 0, stun: 0, prints: 0, juggle: 0, poise: def.armor || 0, walk: rnd(0, 6), moving: 0, running: false,
      dead: false, fade: 1, spin: 0, grab: null, missile: false, last: null, blendFrom: null, blend: 0, say: null, scale: def.look.scale || 1,
    });
  }
  set(state, t = 0) { this.blendFrom = this.last; this.blend = 5; this.state = state; this.t = t; this.pt = t; this.move = null; this.mv = null; this.spin = 0; this.override = null; }
  start(id, rate = 1) { this.set('attack'); this.move = id; this.mv = MOVES[id]; this.rate = rate; this.pt = -1; this.hits = new Map(); this.landed = false; }
  cross(k) { return this.pt < k && this.t >= k; }
}

export class Game {
  // pads：每位玩家一個 Pad
  constructor(pads, ui) { this.pads = pads; this.ui = ui; this.vw = 960; this.fx = new Fx(); this.reset(['tiger'], 'endless'); }

  // heroes：一或兩個角色代號。mode：endless | relax | versus（兩人對打）
  reset(heroes, mode) {
    this.mode = mode; this.versus = mode === 'versus';
    this.ps = heroes.map((k, i) => {
      const p = new Fighter(HEROES[k], 200 - i * 70, heroes.length > 1 ? 40 + i * 45 : 60, 1);
      return Object.assign(p, { hero: true, key: k, no: i + 1, inp: this.pads[i], ki: 50, chain: { cat: null, i: -1, t: 0 }, hurtLog: 0, hurtLogT: 0, kos: 0, wins: 0, rescue: 0 });
    });
    this.foes = []; this.props = []; this.items = []; this.bolts = []; this.fx = new Fx();
    this.cam = 0; this.zoom = 1; this.zoomTo = 1; this.zoomT = 0;
    this.score = 0; this.kos = 0; this.combo = 0; this.comboT = 0; this.maxCombo = 0; this.slaps = 0; this.throws = 0;
    this.wave = 0; this.lock = null; this.nextX = 330; this.queue = []; this.spawnT = 0;
    this.stop = 0; this.slow = 0; this.tick = 0; this.cine = null; this.crater = null; this.banner = null; this.bossRef = null; this.lastFoe = null; this.lastFoeT = 0;
    this.over = 0; this.propX = 500; this.comboBy = null; this.ready = 0; this.round = 0; this.roundT = 0; this.winner = null;
    if (this.versus) { this.newRound(); setHot(true); return; }
    // 開場就有路人在逛街
    this.addFoe('office', 520, 40, true); this.addFoe('uncle', 700, 88, true); this.addFoe('auntie', 850, 24, true);
    this.seedProps(1300);
    setHot(false);
  }

  get duo() { return this.ps.length > 1; }
  get alive() { return this.ps.filter((p) => !p.dead); }
  // 鏡頭與特寫的中心
  get midX() { const a = this.alive, l = a.length ? a : this.ps; return l.reduce((n, p) => n + p.x, 0) / l.length; }
  get leadX() { return Math.max(...(this.alive.length ? this.alive : this.ps).map((p) => p.x)); }
  rivals(p) { return this.versus ? this.ps.filter((o) => o !== p) : []; }
  nearHero(x, z) { const d = (p) => Math.abs(p.x - x) + Math.abs(p.z - z); return this.alive.reduce((a, b) => (d(b) < d(a) ? b : a), this.alive[0] || this.ps[0]); }

  // ================= 兩人對打 =================
  newRound() {
    this.round++; this.roundT = 0; this.ready = 80; this.lock = { x: 0 }; this.bolts = []; this.items = []; this.props = []; this.propX = this.vw * 0.42; this.seedProps(this.vw * 0.6); this.combo = 0; this.comboT = 0;
    this.ps.forEach((p, i) => {
      p.set('free'); p.blend = 0; p.maxHp = p.def.hp * 2; p.shown = undefined; p.grab = null;
      Object.assign(p, { x: this.vw * (i ? 0.72 : 0.28), z: 60, y: 0, vx: 0, vy: 0, vz: 0, face: i ? -1 : 1, hp: p.maxHp, dead: false, inv: 0, juggle: 0, prints: 0, dash: 0, missile: false });
    });
    this.caption(`第 ${this.round} 回合`, this.ps.map((p) => p.def.name).join(' 對 '), 80); sfx('gong');
  }
  stepVersus() {
    if (this.ready > 0) { if (--this.ready === 0) { this.caption('開打！', `先贏 ${WINS} 回合`, 40); sfx('go'); } return; }
    if (this.roundT > 0) { if (--this.roundT === 0 && !this.winner) this.newRound(); return; }
    if (this.tick % 600 === 0 && this.items.length < 2) this.dropItem(rnd(0.25, 0.75) * this.vw, rnd(15, 105));
  }

  // ================= 合作：救隊友 =================
  stepRescue() {
    for (const p of this.ps) {
      if (!p.dead || p.state !== 'down') continue;
      const by = this.alive.some((o) => o.y < 10 && ['free', 'land'].includes(o.state) && Math.abs(o.x - p.x) < 62 && Math.abs(o.z - p.z) < 34);
      p.rescue = by ? p.rescue + 1 : Math.max(0, p.rescue - 0.5);
      if (p.rescue >= 90) this.revive(p, 0.45);
    }
  }
  revive(p, k) {
    p.dead = false; p.rescue = 0; p.hp = Math.max(p.hp, p.maxHp * k); p.prints = 0; p.juggle = 0; p.y = 0; p.set('getup'); p.inv = 110;
    this.fx.word(p.x, FLOOR + p.z - 120, '站起來！', 36, '#a8f0a0', { life: 50 }); sfx('go');
  }

  addFoe(type, x, z, calm = false, dir) {
    const boss = typeof type === 'object', def = boss ? type : FOES[type];
    const e = new Fighter(def, x, z, dir || (x > this.midX ? -1 : 1));
    const n = Math.max(0, this.wave - 1);
    e.hp = e.maxHp = Math.round(def.hp * (1 + n * 0.055)); e.power = (1 + n * 0.035) * (def.boss ? 1.15 : 1);
    e.calm = calm; e.calmT = rnd(300, 560); e.cd = rnd(30, 90); e.phone = calm && !def.look.item && Math.random() < 0.6; e.drift = rnd(0, 6);
    this.foes.push(e); return e;
  }
  seedProps(to) {
    while (this.propX < to) {
      this.props.push({ id: ++uid, prop: true, kind: pick(['stool', 'crate', 'cone', 'stool']), x: this.propX, z: rnd(4, 110), y: 0, hp: 12, shake: 0 });
      this.propX += rnd(260, 520);
    }
  }

  // ================= 主迴圈 =================
  step() {
    this.tick++;
    if (this.stop > 0) { this.stop--; for (const p of this.ps) p.inp.tick(); this.fx.step(0.35); return; }
    if (this.slow > 0) { this.slow--; if (this.tick % 3) { this.fx.step(0.33); return; } }
    this.fx.step();
    if (this.zoomT > 0) this.zoomT--; else this.zoomTo = 1;
    this.zoom += (this.zoomTo - this.zoom) * 0.14;
    if (this.banner && --this.banner.t <= 0) this.banner = null;
    if (this.crater && --this.crater.t <= 0) this.crater = null;
    if (this.cine) { this.stepCine(); return; }

    for (const p of this.ps) this.player(p);
    for (const e of this.foes) this.foe(e);
    this.separate();
    this.stepBolts(); this.stepItems();
    if (this.versus) this.stepVersus(); else { this.stepRescue(); this.waves(); this.camera(); }
    for (const f of [...this.ps, ...this.foes]) { if (f.flash > 0) f.flash--; if (f.say && --f.say.t <= 0) f.say = null; if (f.blend > 0) f.blend--; }
    for (const o of this.props) if (o.shake > 0) o.shake--;
    this.foes = this.foes.filter((e) => !e.gone);
    this.props = this.props.filter((o) => !o.gone && o.x > this.cam - 200);
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    if (this.lastFoeT > 0) this.lastFoeT--;
    for (const p of this.ps) {
      if (p.hurtLogT > 0 && --p.hurtLogT === 0) p.hurtLog = 0;
      if (this.mode === 'relax') { p.hp = Math.min(p.maxHp, p.hp + 0.25); p.ki = Math.min(100, p.ki + 0.12); }
    }
    if (this.over && --this.over === 0) this.ui.gameOver(this);
  }

  // ================= 玩家 =================
  player(p) {
    const inp = p.inp; inp.tick(); if (this.ready > 0) inp.buf.length = 0;
    p.pt = p.t; p.t += 1;
    if (p.inv > 0) p.inv--;
    if (p.jolt > 0) p.jolt--;
    if (p.chain.t > 0) p.chain.t--;
    const ix = this.ready > 0 ? 0 : inp.x, iz = this.ready > 0 ? 0 : inp.y || (inp.assist ? this.lane(p) : 0);
    switch (p.state) {
      case 'land': if (p.t > 5) p.set('free'); /* fallthrough */
      case 'free': {
        if (this.act(p)) break;
        const run = inp.run && ix !== 0, sp = p.def.speed * (run ? 1.8 : 1);
        p.running = run;
        if (p.dash > 0) { p.dash--; p.vx = p.face * 8; } else { p.vx += (ix * sp - p.vx) * 0.4; p.vz += (iz * sp * 0.62 - p.vz) * 0.4; }
        if (ix) p.face = Math.sign(ix);
        p.moving = Math.hypot(p.vx, p.vz * 1.3); p.walk += p.moving * (run ? 0.052 : 0.062);
        if (run && this.tick % 9 === 0) this.fx.dust(p.x - p.face * 12, FLOOR + p.z, 1, 0.6);
        break;
      }
      case 'air':
        p.vx += (ix * p.def.speed * 1.15 - p.vx) * 0.08;
        if (ix && Math.abs(p.vx) < 5) p.face = Math.sign(ix);
        this.airAct(p); break;
      case 'attack': this.runMove(p, this.foes.concat(this.props, this.rivals(p))); break;
      case 'hold': this.hold(p); break;
      default: this.common(p);
    }
    this.physics(p);
    const lo = this.lock ? this.lock.x : this.cam, hi = lo + this.vw;
    p.x = clamp(p.x, lo + 26, this.lock || this.duo ? hi - 26 : hi + 200);
  }

  act(p, from) {
    const inp = p.inp;
    const b = inp.take('super', 'special', 'grab', 'throw', 'punch', 'kick', 'slap', 'jump', 'dash');
    if (!b) return false;
    if (inp.x) p.face = Math.sign(inp.x);
    if (inp.assist && b !== 'jump' && b !== 'dash') this.aim(p);
    const fwd = inp.x * p.face > 0;
    if (b === 'super') {
      if (p.ki < 100) { this.noKi(p); return false; }
      p.ki -= 100; p.start('palm'); p.inv = 130; this.cine = { t: 0, p }; sfx('gong'); this.caption('如來大巴掌', '終極奧義', 48); return true;
    }
    if (b === 'special') {
      if (p.ki < 25) { this.noKi(p); return false; }
      const id = inp.y < -0.4 ? 'rocket' : inp.y > 0.4 ? 'quake' : fwd ? 'cyclone' : 'chi';
      p.ki -= 25; p.start(id); p.inv = MOVES[id].inv || 0; this.fx.word(p.x + p.face * 10, FLOOR + p.z - 200, MOVES[id].name + '！', 50, '#ffd23e', { life: 48, vx: 0 }); sfx('chi'); return true;
    }
    if (b === 'jump') {
      if (from) return false;
      p.set('air'); p.vy = 11; p.y = 1; p.vx = inp.x * p.def.speed * (inp.run ? 1.7 : 1.1); sfx('jump'); this.fx.dust(p.x, FLOOR + p.z, 3); return true;
    }
    if (b === 'dash') { if (from) p.set('free'); p.dash = 9; p.inv = Math.max(p.inv, 11); sfx('whoosh'); this.fx.dust(p.x, FLOOR + p.z, 4); return !!from; }
    if (b === 'grab' || b === 'throw') { p.start('grab'); p.autoThrow = b === 'throw'; return true; }
    const running = !from && Math.abs(p.vx) > p.def.speed * 1.35;
    if (running) {
      if (b === 'punch') p.start('shoulder');
      else if (b === 'slap') p.start('dashSlap');
      else { p.start('flyKick'); p.y = 1; p.vy = 6.2; p.vx = p.face * 8; }
      sfx('whoosh'); return true;
    }
    const c = p.chain, seq = CHAINS[b];
    c.i = c.cat === b && c.t > 0 ? (c.i + 1) % seq.length : 0; c.cat = b; c.t = 60;
    p.start(seq[c.i], p.def === HEROES.chili ? 1.12 : 1); sfx('whoosh'); return true;
  }
  // 鏡頭體感沒有上下走位，也很難精準轉身：自動對齊前後排、轉向最近的人並滑近一點
  nearFoe(p, far) {
    let best = null, bd = far;
    for (const e of this.foes.concat(this.rivals(p))) { if (e.dead || e.gone || e.y > 60 || ['down', 'getup', 'thrown'].includes(e.state)) continue; const d = Math.abs(e.x - p.x) + Math.abs(e.z - p.z) * 0.8; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  lane(p) { const e = this.ps.find((o) => o !== p && o.dead && Math.abs(o.x - p.x) < 90) || this.nearFoe(p, 420), d = e ? e.z - p.z : 0; return Math.abs(d) < 5 ? 0 : clamp(d / 24, -1, 1); }
  aim(p) {
    const e = this.nearFoe(p, 230); if (!e) return;
    const dx = e.x - p.x; p.face = Math.sign(dx) || p.face;
    p.vx += p.face * clamp((Math.abs(dx) - 58) / 2, 0, 16); p.vz = clamp((e.z - p.z) * 0.35, -14, 14);
  }
  noKi(p) { this.fx.word(p.x, FLOOR + p.z - 175, '氣不夠！', 22, '#9fd8ff'); }
  airAct(p) {
    const b = p.inp.take('punch', 'kick', 'slap', 'special');
    if (!b || p.y < 8) return;
    if (p.inp.x) p.face = Math.sign(p.inp.x);
    if (b === 'kick') { p.start('flyKick'); p.vx = p.face * 7.4; p.vy = Math.max(p.vy, 1.5); }
    else if (b === 'slap') p.start('airSlap');
    else if (b === 'punch') { p.start('airPunch'); p.vy = Math.max(p.vy, 3); }
    else return;
    sfx('whoosh');
  }

  runMove(f, targets) {
    const m = f.mv;
    f.t = f.pt + f.rate;
    f.vz *= 0.7; if (!m.air && !m.glide && f.y <= 0) f.vx *= 0.8; if (m.glide && f.t > 44) f.vx *= 0.86;
    if (m.lunge && f.cross(m.lunge[0])) f.vx = f.face * m.lunge[1] * (m.glide ? 1 : 1.6);
    if (m.lunge2 && f.cross(m.lunge2[0])) f.vx = f.face * m.lunge2[1] * 1.6;
    if (m.rise && f.cross(m.rise[0])) { f.vy = m.rise[1]; f.y = 1; f.vx = f.face * 1.6; }
    if (m.drive && f.t >= m.drive[0] && f.t < m.drive[1]) f.vx = f.face * m.drive[2];
    if (m.hoverY && f.t > 6 && f.t < 54) { f.y += (m.hoverY - f.y) * 0.2; f.vy = 0; if (Math.floor(f.t) % 10 === 0) sfx('whoosh'); }
    if (m.hover && f.t < 27) f.vy = Math.max(f.vy, -0.5);
    if (f.move === 'airPunch' && f.cross(8)) f.vy = -10;
    f.spin = 0;
    if (m.turn && f.t >= m.turn[0] && f.t <= m.turn[1]) f.spin = ((f.t - m.turn[0]) / (m.turn[1] - m.turn[0])) * (f.move === 'rocket' ? 3 : 1);
    if (m.spin && f.t >= m.spin[0] && f.t <= m.spin[1]) f.spin = (f.t - m.spin[0]) / 10;
    if (m.glow && this.tick % 2 === 0) this.fx.add({ k: 'glow', x: f.x + rnd(-24, 24), y: FLOOR + f.z - f.y - rnd(10, 140), vx: 0, vy: -1.4, size: rnd(4, 9), c: pick(['#ffd23e', '#fff3b0', '#ff8a3c']), life: 16 });
    if (m.shoot && f.cross(m.shoot)) this.shoot(f, m.bolt || 'chi');

    for (let i = 0; i < (m.h || []).length; i++) {
      const h = m.h[i];
      if (f.t < h.a || f.t > h.b) continue;
      let set = f.hits.get(i); if (!set) f.hits.set(i, (set = new Set()));
      for (const v of targets) if (!set.has(v.id) && this.reach(f, v, h)) { set.add(v.id); this.hit(f, v, h, m); }
      if (h.quake && !set.has('q')) { set.add('q'); sfx('slam'); this.fx.shake = 9; this.fx.ring(f.x + f.face * 60, FLOOR + f.z, 90); this.fx.dust(f.x + f.face * 60, FLOOR + f.z, 8, 1.6); }
    }
    if (m.grabAt && f.t >= m.grabAt[0] && f.t <= m.grabAt[1]) this.tryGrab(f);
    if (f.state !== 'attack') return;
    if (m.holdHit && f.cross(m.holdHit.t) && f.grab) this.holdHit(f, m.holdHit, m);
    if (m.script && f.grab) this[m.script](f, f.grab);
    if (!f.hero) { if (f.t >= m.len) { f.set('free'); f.cd = rnd(50, 120) / Math.min(2, 1 + this.wave * 0.05); f.token = false; } return; }

    if (m.air) return; // 落地時結束
    if (m.hold) {
      if (f.state === 'attack' && f.t >= m.can && !m.script && f.grab) { f.set('hold', f.holdT); this.hold(f); return; }
      if (f.t >= m.len) f.set(f.grab ? 'hold' : 'free');
      return;
    }
    if (f.t >= m.can && f.y <= 0 && this.act(f, true)) return;
    if (f.t >= m.len) f.set(f.y > 0 ? 'air' : 'free');
  }

  reach(f, v, h) {
    if (v.gone || v.dead && v.state !== 'launch' || v.inv > 0 || v.state === 'down' || v.state === 'getup' || v.state === 'thrown' || v.juggle > (v.hero ? 4 : 11)) return false;
    if (v.state === 'held' && f.grab !== v) return false;
    const dx = (v.x - f.x) * f.face, s = f.scale;
    if (dx > h.x * s + (v.prop ? 14 : 8) || dx < -(h.back || 8)) return false;
    if (Math.abs(v.z - f.z) > (h.z || 23)) return false;
    const [lo, hi] = h.y || [10, 130], vh = v.prop ? 50 : v.state === 'launch' ? 46 : 130;
    return f.y + hi >= v.y && f.y + lo <= v.y + vh;
  }

  hit(att, v, h, m) {
    if (v.prop) return this.breakProp(v, att);
    const own = att.owner || (att.hero ? att : null); // 是哪位玩家打的，路人打的就是 null
    const hx = v.x - (att.face || 1) * 8, low = h.r === 'low';
    const hy = FLOOR + v.z - v.y - (v.state === 'launch' ? 26 : low ? 52 : h.r === 'slap' || h.r === 'twirl' ? 122 * v.scale : 100 * v.scale);
    const slap = m.cat === 'slap';
    let d = h.d * (own ? own.def.power : att.power || 1) * rnd(0.92, 1.1);
    const big = !!h.v || m.fin;

    if (v.hero) { this.hurtPlayer(v, att, own, h, m, d, hx, hy, slap); return; }

    // 命中敵人
    if (v.calm) this.enrage(v, true);
    d *= Math.max(0.55, 1 - v.juggle * 0.05);
    v.hp -= d; v.flash = 5; v.hitAt = this.tick; this.lastFoe = v; this.lastFoeT = 150;
    if (slap) { v.prints++; this.slaps++; }
    this.addCombo(d); this.gainKi(own, m.cat === 'special' || m.cat === 'super' ? 0.6 : slap ? 3.6 : 3);
    this.fx.burst(hx, hy, big ? 50 : 30, slap ? '#ff8f9c' : '#ffd23e');
    if (!att.quiet && (big || Math.random() < 0.6 || slap)) this.fx.word(hx + att.face * 14, hy - 34, pick(WORDS[m.cat] || WORDS.punch), big ? 58 : slap ? 38 : 32, slap ? '#ff6b7d' : big ? '#ffd23e' : '#fff');
    this.fx.sweat(hx, hy, att.face); if (big && Math.random() < 0.6) this.fx.tooth(hx, hy, att.face, FLOOR + v.z);
    if (v.look.shoeType === 'slipper' && big && Math.random() < 0.7) this.fx.slipper(v.x, hy + 60, att.face, FLOOR + v.z, v.look.shoe);
    sfx(slap ? (big ? 'bigslap' : 'slap') : big ? 'heavy' : m.cat === 'kick' ? 'kick' : 'punch');
    if (Math.random() < 0.5) sfx('ouch');
    this.stop = big ? 7 : slap ? 3 : 4; this.fx.shake = Math.max(this.fx.shake, big ? 10 : 4);
    this.react(att, v, h, own);
  }

  react(att, v, h, own) {
    const dir = att.face || Math.sign(v.x - att.x) || 1;
    if (v.hp <= 0 && !v.dead) this.kill(v, own);
    if (v.state === 'held') { if (v.dead) { this.release(own); this.launch(v, dir * 5, 6); } return; }
    if (v.state === 'launch') { v.juggle++; this.launch(v, dir * Math.max(1.6, (h.k || 2) * 0.7), h.v ? h.v * 0.86 : Math.max(3.4, 5.6 - v.juggle * 0.25)); return; }
    v.stun += h.stun || 3;
    if (v.def.armor && !v.dead && v.state !== 'dizzy' && v.state !== 'hurt') {
      v.poise -= h.d;
      if (v.poise > 0) { v.vx += dir * 0.8; return; }
      v.poise = v.def.armor;
    }
    v.token = false; v.face = -dir;
    if (v.dead) { if (h.r === 'twirl') { v.set('twirl'); v.vx = dir * 5; } else this.launch(v, dir * Math.max(4.5, h.k), Math.max(5, Math.abs(h.v || 0))); return; }
    if (h.r === 'launch') this.launch(v, dir * h.k, h.v);
    else if (h.r === 'knock') this.launch(v, dir * h.k, h.v < 0 ? 6 : h.v);
    else if (h.r === 'twirl') { v.set('twirl'); v.vx = dir * h.k; v.twDir = dir; }
    else { v.set('hurt'); v.hurt = h.r === 'low' ? 'lo' : 'hi'; v.vx = dir * h.k; v.hurtLen = h.r === 'spin' ? 30 : 22; if (h.r === 'spin') v.hurtSpin = true; }
  }
  launch(v, vx, vy) {
    if (v.state !== 'launch') { v.set('launch'); v.y = Math.max(v.y, 34); v.bounced = false; }
    v.vx = vx; v.vy = vy; v.t = 0;
  }
  kill(v, own) {
    v.dead = true; this.kos++; if (own) own.kos++; const c = Math.max(1, this.combo);
    this.score += Math.round((v.def.pts || 100) * (1 + Math.min(c, 60) * 0.04));
    sfx('ko'); if (own) this.gainKi(own, 6);
    if (v.def.boss) { this.slow = 80; this.zoomTo = 1.25; this.zoomT = 60; this.stop = 14; this.fx.flash = 0.5; this.caption(v.def.name + ' 倒地！', 'K.O.'); for (const e of this.foes) if (e !== v && !e.dead) { e.hp = 0; e.dead = true; this.kos++; this.launch(e, rnd(-5, 5), 8); } this.queue.length = 0; this.dropItem(v.x, v.z, 'steak'); }
    else if (this.lock && !this.queue.length && this.foes.every((e) => e.dead || e.gone)) { this.slow = 34; this.zoomTo = 1.14; this.zoomT = 26; }
    if (!v.def.boss && Math.random() < 0.11) this.dropItem(v.x, v.z);
  }
  addCombo(d) {
    this.combo++; this.comboT = 135; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += Math.round(d * 5 * (1 + Math.min(this.combo, 60) * 0.03));
  }
  gainKi(p, n) { const was = p.ki; p.ki = Math.min(100, p.ki + n); if (was < 100 && p.ki >= 100) { this.fx.word(p.x, FLOOR + p.z - 180, '氣滿了！', 30, '#ffd23e', { life: 50 }); sfx('gong'); } }

  // 玩家被打：路人打的，或對打時被另一位玩家（own）打的
  hurtPlayer(p, att, own, h, m, d, hx, hy, slap) {
    if (p.dead || this.roundT > 0) return;
    const held = p.state === 'held';
    if (own) {
      d *= Math.max(0.5, 1 - p.juggle * 0.12) * (m.cat === 'super' ? 0.7 : 1);
      if (this.comboBy !== own) { this.combo = 0; this.comboBy = own; }
      this.addCombo(d); this.gainKi(own, m.cat === 'special' || m.cat === 'super' ? 0.6 : slap ? 3.6 : 3); if (slap) this.slaps++;
    } else { this.combo = 0; this.comboT = 0; }
    p.hp -= d; p.flash = 5; p.hitAt = this.tick; if (p.grab) this.release(p);
    if (this.mode === 'relax') p.hp = Math.max(1, p.hp);
    if (slap) p.prints = Math.min(6, p.prints + 1);
    this.fx.burst(hx, hy, h.v ? 46 : 28, '#ff5a4a'); this.fx.shake = h.v ? 11 : 6; this.stop = h.v ? 7 : 4;
    this.fx.word(hx, hy - 30, slap ? '啪！' : pick(WORDS.punch), h.v ? 48 : 32, '#ff5a4a');
    sfx(slap ? 'slap' : h.v ? 'heavy' : 'punch'); this.gainKi(p, 4);
    const dir = att.face || 1; p.hurtLog++; p.hurtLogT = 100;
    if (p.hp <= 0) { if (held) this.release(own); this.fall(p, own); this.launch(p, dir * 5, 8); return; }
    if (held) return;
    if (h.v || p.y > 0 || p.hurtLog >= 4) { p.hurtLog = 0; p.juggle++; this.launch(p, dir * (h.k || 4), Math.abs(h.v || 5)); } else { p.face = -dir; p.set('hurt'); p.hurt = h.r === 'low' ? 'lo' : 'hi'; p.hurtLen = 17; p.vx = dir * h.k; }
  }
  // 玩家血歸零
  fall(p, own) {
    p.hp = 0; p.dead = true; p.rescue = 0; p.dash = 0; sfx('ko'); this.zoomTo = 1.2;
    if (this.versus) {
      const w = own || this.rivals(p)[0]; w.wins++; w.kos++; this.slow = 90; this.zoomT = 80; this.fx.flash = 0.4; this.roundT = 170;
      this.caption(`${w.def.name} 贏了！`, 'K.O.', 130); if (w.wins >= WINS) { this.winner = w; this.over = 150; } return;
    }
    if (this.alive.length) { this.slow = 40; this.zoomT = 36; this.caption(`${p.def.name} 倒了！`, '站到旁邊救人', 90); return; }
    this.slow = 90; this.zoomT = 80; this.over = 110;
  }

  // 受擊、倒地、暈眩（玩家與敵人共用）
  common(f) {
    switch (f.state) {
      case 'hurt':
        f.vx *= 0.86; f.vz = 0; f.spin = f.hurtSpin ? Math.min(1, f.t / 16) : 0;
        if (f.t >= f.hurtLen) { f.hurtSpin = false; this.recover(f); } break;
      case 'twirl':
        f.vx *= 0.95; f.vz = 0; f.spin = (f.t / 11) * (1 - f.t / 140);
        if (f.t >= 38) { if (f.dead || f.stun < 90) { this.launch(f, (f.twDir || 1) * 1.5, 3.4); } else this.recover(f); } break;
      case 'dizzy': f.vx *= 0.8; f.vz = 0; f.stun = 0; if (f.t > (f.def.boss ? 120 : 170)) f.set('free'); break;
      case 'launch': break;
      case 'down':
        f.vx *= 0.8; f.vz = 0;
        if (f.dead) { if (!f.hero && f.t > 46) { f.fade -= 0.05; if (f.fade <= 0) f.gone = true; } } else if (f.t > (f.hero ? 20 : 38)) { f.set('getup'); f.inv = f.hero ? 60 : 16; } break;
      case 'getup': f.vx = 0; if (f.t > 20) { f.juggle = 0; f.set('free'); } break;
      case 'held': case 'thrown': break;
    }
  }
  recover(f) {
    f.juggle = 0;
    if (!f.hero && f.stun >= (f.def.boss ? 200 : 90)) { f.set('dizzy'); this.fx.word(f.x, FLOOR + f.z - 170, '暈！', 34, '#ffe27a'); } else f.set('free');
  }

  physics(f) {
    if (f.state === 'held' || f.state === 'thrown') return;
    f.x += f.vx; f.z = clamp(f.z + f.vz, 0, DEPTH);
    if (f.y > 0 || f.vy > 0) {
      if (!(f.mv && f.mv.hoverY && f.t > 6 && f.t < 54)) f.vy -= f.state === 'launch' ? 0.5 : GRAV;
      f.y += f.vy;
      if (f.state === 'launch' && f.missile) this.bowl(f);
      if (f.y <= 0) {
        f.y = 0;
        if (f.state === 'launch') {
          this.fx.dust(f.x, FLOOR + f.z, 5, 1.2); sfx('land');
          if (!f.bounced && f.vy < -5) { f.bounced = true; f.vy = -f.vy * 0.36; f.y = 0.5; f.vx *= 0.6; if (f.missile) this.fx.shake = 7; } else { f.vy = 0; f.missile = false; f.set('down'); }
          return;
        }
        f.vy = 0;
        if (f.state === 'air') { f.set('land'); sfx('land'); this.fx.dust(f.x, FLOOR + f.z, 2); }
        else if (f.state === 'attack' && f.mv.air) {
          if (f.move === 'airPunch' && f.t > 8) { this.shock(f, 74, { d: 6, k: 3, v: 5, r: 'knock' }, f.mv, true); }
          f.set('land'); sfx('land'); this.fx.dust(f.x, FLOOR + f.z, 3); f.vx *= 0.4;
        } else if (f.state === 'attack' && f.mv.slamAt && f.t > 12) {
          this.shock(f, 215, { d: 15, k: 4, v: 9.5, r: 'launch' }, f.mv); this.fx.word(f.x + f.face * 40, FLOOR + f.z - 90, '轟！', 90, '#ffd23e', { life: 44 }); this.fx.shake = 18; f.t = 27; f.vx = 0; sfx('boom');
        } else if (f.move === 'rocket') f.set('land');
      }
    } else if (f.state === 'attack' && f.mv.air && f.t > 3) f.set('land');
    else if (f.state === 'launch') f.set('down');
  }

  shock(f, r, h, m, small) {
    const x = f.x + f.face * (small ? 40 : 30), y = FLOOR + f.z;
    this.fx.ring(x, y, r, '#fff'); if (!small) this.fx.ring(x, y, r * 0.65, '#ffd23e');
    this.fx.dust(x, y, small ? 6 : 14, small ? 1.2 : 2.2);
    for (const v of [...this.foes, ...this.props, ...(f.hero ? this.rivals(f) : [])]) {
      if (v === f.grab || v.gone || v.dead || v.state === 'thrown' || v.y > 60 || Math.abs(v.x - x) > r || Math.abs(v.z - f.z) > r * 0.5) continue;
      if (v.prop) { this.breakProp(v, f); continue; }
      if (v.hero && (v.inv > 0 || v.state === 'down' || v.state === 'getup')) continue;
      if (v.state === 'down' || v.state === 'getup') { v.inv = 0; v.set('launch'); }
      this.hit({ ...f, face: Math.sign(v.x - x) || 1, owner: f.hero ? f : null, power: f.power, quiet: true }, v, h, m);
    }
  }
  bowl(f) {
    for (const v of this.foes) {
      if (v === f || v.dead || f.bowled.has(v.id) || v.state === 'down' || v.state === 'launch' || Math.abs(v.x - f.x) > 46 || Math.abs(v.z - f.z) > 30 || f.y > 100) continue;
      f.bowled.add(v.id); this.hit({ x: f.x, face: Math.sign(f.vx) || 1, owner: f.thrower }, v, { d: 11, k: 6, v: 6, r: 'knock' }, MOVES.toss); f.vx *= 0.82;
    }
    for (const o of this.props) if (!o.gone && Math.abs(o.x - f.x) < 40 && Math.abs(o.z - f.z) < 34) this.breakProp(o, f);
  }

  // ================= 抓技 =================
  tryGrab(p) {
    const ok = this.foes.concat(this.rivals(p)).filter((e) => !e.dead && !(e.inv > 0) && e.y <= 0 && ['free', 'land', 'attack', 'hold', 'hurt', 'dizzy', 'twirl'].includes(e.state) && Math.abs(e.z - p.z) < 26 && (e.x - p.x) * p.face > -6 && (e.x - p.x) * p.face < 72 * p.scale)
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (!ok) return;
    if (ok.def.armor && ok.state !== 'dizzy' && ok.state !== 'hurt' && ok.state !== 'twirl') { // 太重，抓不動
      this.fx.word(ok.x, FLOOR + ok.z - 180, '抓不動！', 26, '#fff'); sfx('grab'); p.vx = -p.face * 5; p.t = p.mv.grabAt[1] + 1; return;
    }
    if (ok.calm) this.enrage(ok, true);
    if (ok.grab) this.release(ok);
    p.set('hold'); p.grab = ok; p.holdT = 0; p.vx = p.vz = 0; ok.set('held'); ok.token = false; ok.face = -p.face; ok.vx = ok.vz = ok.vy = 0;
    sfx('grab');
    if (p.autoThrow) { p.autoThrow = false; p.inp.buf.unshift({ a: 'throw', t: 11 }); } // C：抓到就直接過肩摔
  }
  hold(p) {
    const e = p.grab; if (!e) { p.set('free'); return; }
    p.holdT = (p.holdT || 0) + 1; p.vx = p.vz = 0; this.place(p, e, 40);
    if (e.hero && e.inp.take('punch', 'kick', 'slap', 'grab', 'throw', 'special', 'super', 'jump', 'dash')) { // 對打時被抓的人猛按可以掙脫
      p.holdT += 24; e.jolt = 6; if (p.holdT > 110) { this.release(p); e.inv = 24; e.vx = p.face * 4; p.vx = -p.face * 5; this.fx.word(e.x, FLOOR + e.z - 170, '掙脫！', 32, '#8fe3ff'); return; }
    }
    const b = p.inp.take('grab', 'throw', 'punch', 'kick', 'slap', 'super', 'jump', 'special');
    if (b === 'grab' || b === 'throw') { p.start(b === 'grab' && p.inp.x ? 'toss' : 'shoulderThrow'); if (p.move === 'toss') p.face = Math.sign(p.inp.x); e.face = -p.face; p.inv = 60; this.throws++; }
    else if (b === 'punch' || b === 'kick') p.start('knee', 1.1);
    else if (b === 'slap') p.start('holdSlap', 1.15);
    else if (b === 'super' && p.ki >= 100) { this.release(p); p.inp.buf.push({ a: 'super', t: 8 }); }
    else if (p.holdT > (e.hero ? 100 : 150)) { this.release(p); p.vx = -p.face * 3; }
  }
  place(p, e, d) { e.x = p.x + p.face * d; e.z = Math.max(0, p.z - 0.5); e.y = 0; }
  release(p) { const e = p.grab; p.grab = null; if (e && (e.state === 'held' || e.state === 'thrown')) { e.y = 0; e.set('free'); e.cd = 50; } if (p.state === 'hold') p.set('free'); return e; }
  holdHit(p, hh, m) { const e = p.grab; this.hit(p, e, { d: hh.d, k: 0, r: hh.r, stun: 0 }, m); e.jolt = 8; if (!p.grab) p.set('free'); }

  shoulderThrow(p, e) {
    const t = p.t;
    if (t < 9) { this.place(p, e, 40 - t * 2.4); return; }
    if (p.cross(9)) { p.face *= -1; e.state = 'thrown'; e.face = p.face; sfx('whoosh'); this.zoomTo = 1.2; this.zoomT = 44; }
    if (t <= 27) {
      const k = (t - 9) / 18, q = k * k * (3 - 2 * k);
      e.x = p.x + p.face * (-20 + 88 * q); e.z = p.z + 0.5;
      const H = k < 0.5 ? 64 + 62 * Math.sin(k * Math.PI) : 14 + 112 * Math.cos((k - 0.5) * Math.PI);
      e.y = H - 64; e.override = { ...POSE.toss, rot: 10 + 260 * q };
    }
    if (p.cross(27)) {
      e.last = null; e.y = 0; p.grab = null; this.landThrow(p, e, 27, '過肩摔！');
      e.state = 'free'; this.launch(e, p.face * 1.4, 4.6); e.y = 2; e.bounced = true; e.blend = 0;
      this.shock(p, 118, { d: 8, k: 5, v: 6, r: 'knock' }, MOVES.toss, true);
    }
  }
  toss(p, e) {
    if (p.t < 15) this.place(p, e, 40 - Math.sin((p.t / 15) * Math.PI) * 14);
    if (p.cross(15)) {
      p.grab = null; this.landThrow(p, e, 14, '拋飛！', true);
      e.state = 'free'; this.launch(e, p.face * 13, 5.4); e.missile = true; e.bowled = new Set(); e.thrower = p;
    }
  }
  landThrow(p, e, d, word, light) {
    e.hp -= d * p.def.power; e.flash = 6; e.hitAt = this.tick; this.addCombo(d); this.gainKi(p, 9);
    if (!e.hero) { this.lastFoe = e; this.lastFoeT = 150; }
    if (e.hp <= 0 && !e.dead) { if (e.hero) this.fall(e, p); else this.kill(e, p); }
    this.fx.word(p.x + p.face * 30, FLOOR + p.z - (light ? 190 : 150), word, light ? 48 : 72, '#ffd23e', { life: 52, vx: 0 });
    if (light) { sfx('whoosh'); this.stop = 4; return; }
    this.fx.burst(e.x, FLOOR + e.z - 16, 66); this.fx.shake = 17; this.stop = 11; this.slow = Math.max(this.slow, 18); sfx('slam');
    if (e.look.shoeType === 'slipper') this.fx.slipper(e.x, FLOOR + e.z - 40, p.face, FLOOR + e.z, e.look.shoe);
  }

  // ================= 如來大巴掌 =================
  stepCine() {
    const c = this.cine, p = c.p; c.t++; for (const q of this.ps) q.inp.tick();
    p.pt = p.t; p.t++; p.vx = 0; if (p.blend > 0) p.blend--;
    if (c.t % 2 === 0 && c.t < 60) this.fx.add({ k: 'glow', x: p.x + rnd(-60, 60), y: FLOOR + p.z - rnd(0, 60), vx: 0, vy: -4, size: rnd(5, 12), c: pick(['#ffd23e', '#fff3b0']), life: 26 });
    if (c.t === 74) {
      sfx('boom'); sfx('bigslap'); this.fx.shake = 30; this.fx.flash = 0.45; this.stop = 8;
      const cx = this.cam + this.vw / 2; c.hitX = cx;
      this.fx.word(cx, 210, '啪————！', 128, '#ff5a6e', { life: 70, vx: 0 });
      for (let i = 0; i < 5; i++) this.fx.dust(this.cam + rnd(0, this.vw), FLOOR + rnd(0, 110), 6, 2.6);
      for (const v of [...this.foes, ...this.props, ...this.rivals(p)]) {
        if (v.x < this.cam - 40 || v.x > this.cam + this.vw + 40 || v.dead) continue;
        if (v.prop) { this.breakProp(v, p); continue; }
        v.inv = 0; v.poise = 0; v.prints += 8; v.juggle = 0; if (v.state === 'down' || v.state === 'getup') v.set('free');
        this.hit({ x: p.x, face: Math.sign(v.x - p.x) || 1, owner: p, quiet: true }, v, { d: 85, k: rnd(3, 7), v: rnd(9, 12), r: 'launch' }, MOVES.palm);
      }
      this.stop = 12;
    }
    if (c.t > 82) { this.cine = null; this.slow = 26; }
    if (c.t === 74) this.crater = { x: c.hitX, t: 240 };
  }

  shoot(f, kind) {
    const mine = !!f.hero; sfx('chi');
    this.bolts.push({ id: ++uid, x: f.x + f.face * 60, z: f.z, y: 0, vx: f.face * (mine ? 11 : 6.2), face: f.face, kind, mine, owner: mine ? f : null, power: f.power, t: 0, life: 95, hit: new Set(), scale: 1 });
    this.fx.ring(f.x + f.face * 60, FLOOR + f.z - 88, 60, mine ? '#8fe3ff' : '#ffb27a', 1);
    if (kind === 'shout') this.fx.word(f.x + f.face * 60, FLOOR + f.z - 170, '各位里民！', 34, '#ffd23e');
  }
  stepBolts() {
    for (const b of this.bolts) {
      b.t++; b.x += b.vx;
      const h = b.mine ? { x: 40, back: 40, z: 32, d: 17, k: 7, v: 5.4, r: 'knock' } : { x: 30, back: 24, z: 22, d: 9, k: 5, v: 4.4, r: 'knock' };
      for (const v of b.mine ? this.foes.concat(this.props, this.rivals(b.owner)) : this.alive) if (!b.hit.has(v.id) && this.reach(b, v, h)) { b.hit.add(v.id); this.hit(b, v, h, MOVES.chi); if (!b.mine) b.t = 999; }
    }
    this.bolts = this.bolts.filter((b) => b.t < b.life);
  }

  // ================= 道具 =================
  breakProp(o, att) {
    if (o.gone) return; o.gone = true; sfx('crash'); this.stop = 3; this.fx.shake = Math.max(this.fx.shake, 5);
    const c = { stool: ['#e0342c', '#b3201f'], crate: ['#c78a4a', '#8e5a2c', '#7fb648'], cone: ['#f0702a', '#fff'] }[o.kind];
    this.fx.bits(o.x, FLOOR + o.z - 24, 12, c, FLOOR + o.z); this.fx.burst(o.x, FLOOR + o.z - 24, 30); this.fx.word(o.x, FLOOR + o.z - 70, '喀啦！', 28); this.score += 50;
    if (Math.random() < 0.62) this.dropItem(o.x, o.z);
  }
  dropItem(x, z, kind) { const p = this.ps.reduce((a, b) => (!b.dead && b.hp / b.maxHp < a.hp / a.maxHp ? b : a)); this.items.push({ x, z, y: 20, vy: 6, kind: kind || (p.hp < p.maxHp * 0.5 ? pick(['rice', 'steak', 'tea']) : pick(['rice', 'tea', 'tea'])), t: 0 }); }
  stepItems() {
    for (const i of this.items) {
      i.t++; i.vy -= 0.4; i.y = Math.max(0, i.y + i.vy); if (i.y === 0) i.vy = 0;
      if (i.t > 18) for (const p of this.alive) if (!i.gone && Math.abs(i.x - p.x) < 34 && Math.abs(i.z - p.z) < 24 && p.y < 30) {
        i.gone = true; sfx('eat'); const y = FLOOR + p.z - 175; p.prints = 0;
        if (i.kind === 'tea') { this.gainKi(p, 35); this.fx.word(p.x, y, '珍奶 氣+35', 24, '#ffd9a0'); }
        else { const n = i.kind === 'steak' ? 60 : 28; p.hp = Math.min(p.maxHp, p.hp + n); this.fx.word(p.x, y, (i.kind === 'steak' ? '大雞排' : '滷肉飯') + ` 血+${n}`, 24, '#a8f0a0'); }
      }
    }
    this.items = this.items.filter((i) => !i.gone && i.t < 900 && i.x > this.cam - 60);
  }

  // ================= 路人 AI =================
  enrage(e, hit) {
    e.calm = false; e.phone = false; e.cd = hit ? 60 : rnd(20, 60); e.say = { text: talk(hit ? 'hit' : 'mad'), t: 95 };
    if (hit) for (const o of this.foes) if (o.calm && Math.abs(o.x - e.x) < 520) o.calmT = Math.min(o.calmT, rnd(40, 130));
  }
  foe(e) {
    e.pt = e.t; e.t += 1; if (e.inv > 0) e.inv--; if (e.jolt > 0) e.jolt--;
    if (e.stun > 0 && e.state !== 'hurt') e.stun -= 0.25;
    if (e.state === 'attack') this.runMove(e, this.alive);
    else if (FREE.has(e.state)) this.think(e);
    else this.common(e);
    this.physics(e);
    if (this.lock && !e.calm && e.state !== 'held' && e.state !== 'thrown') {
      const a = this.lock.x + 14, b = this.lock.x + this.vw - 14;
      if (e.entered) { if ((e.x < a && e.vx < 0) || (e.x > b && e.vx > 0)) { if (e.state === 'launch' && Math.abs(e.vx) > 4) { this.fx.shake = 6; sfx('land'); } e.vx *= -0.5; } e.x = clamp(e.x, a, b); } else if (e.x > a + 10 && e.x < b - 10) e.entered = true;
    }
    if (!this.lock && e.x < this.cam - 160) e.gone = true;
  }
  think(e) {
    if (!e.tgt || e.tgt.dead || !e.token && this.tick % 20 === 0 || !this.ps.includes(e.tgt)) e.tgt = this.nearHero(e.x, e.z); // 盯上最近的玩家，出手途中不換人
    const p = e.tgt, d = e.def, dx = p.x - e.x, dz = p.z - e.z, ad = Math.abs(dx);
    let tx = 0, tz = 0;
    if (e.calm) {
      tx = e.face * 0.85; e.calmT--;
      if (this.lock) { if (e.x < this.lock.x + 50) e.face = 1; else if (e.x > this.lock.x + this.vw - 50) e.face = -1; }
      if (e.calmT < 0 && this.lock) this.enrage(e);
      else if (!this.lock && e.calmT < -900) e.gone = true;
    } else if (p.dead) { tx = 0; if (!e.gloat) { e.gloat = true; e.say = { text: pick(['早說過別惹我', '就這樣？', '回家練練吧']), t: 200 }; } } else {
      e.face = Math.sign(dx) || 1; e.cd--;
      const side = dx > 0 ? -1 : 1;
      if (e.token) {
        const m = MOVES[(e.want = e.want || pick(d.moves))];
        const far = m.range > 150, r = far ? m.range * 0.8 : (m.range - 8) * e.scale;
        const gx = p.x + side * r - e.x;
        tx = Math.abs(gx) > 7 ? Math.sign(gx) * d.speed * 1.25 : 0; tz = Math.abs(dz) > 6 ? Math.sign(dz) * d.speed * 0.85 : 0;
        if (Math.abs(dz) < 13 && ad < r + 12 && (far || ad > 20) && p.state !== 'down' && p.state !== 'getup' && e.cd <= 0) {
          e.start(e.want, 0.86 + Math.min(0.3, this.wave * 0.02)); e.want = null; e.vx = e.vz = 0; sfx('whoosh'); return;
        }
        if (e.t > 260) { e.token = false; e.t = 0; e.cd = 40; }
      } else {
        const r = 135 + (e.id % 4) * 34, gx = p.x + side * r - e.x, wob = Math.sin(this.tick * 0.02 + e.drift);
        tx = Math.abs(gx) > 26 ? Math.sign(gx) * d.speed * (gx * side > 0 ? 0.7 : 1) : wob * 0.6;
        const gz = 59 + Math.sin(e.id * 2.4 + this.tick * 0.006) * 56 - e.z; tz = Math.abs(gz) > 8 ? Math.sign(gz) * d.speed * 0.5 : 0;
      }
    }
    e.vx += (tx - e.vx) * 0.16; e.vz += (tz - e.vz) * 0.16;
    e.moving = Math.hypot(e.vx, e.vz * 1.2); e.walk += (e.calm ? 1 : Math.sign(e.vx * e.face) || 1) * e.moving * 0.068;
  }
  separate() {
    const max = Math.min(3, 1 + Math.floor(this.wave / 3)) + (this.duo ? 1 : 0); let used = 0;
    const near = (e) => Math.min(...this.ps.map((p) => Math.abs(e.x - p.x)));
    const live = this.foes.filter((e) => !e.calm && !e.dead && !e.gone);
    for (const e of live) if (e.token) used++;
    if (used < max) { const n = live.filter((e) => !e.token && e.state === 'free' && e.cd <= 0).sort((a, b) => near(a) - near(b))[0]; if (n) { n.token = true; n.t = 0; } }
    const all = this.foes.filter((e) => FREE.has(e.state) || e.state === 'hurt' || e.state === 'dizzy');
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) { const b = all[j], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) < 40 && Math.abs(dz) < 16) { const s = dz === 0 ? 1 : Math.sign(dz); a.z = clamp(a.z - s * 0.6, 0, DEPTH); b.z = clamp(b.z + s * 0.6, 0, DEPTH); const q = Math.sign(dx) || 1; a.x -= q * 0.4; b.x += q * 0.4; } }
      for (const p of this.alive) { const dx = a.x - p.x; if (p.y < 20 && !p.grab && Math.abs(dx) < 34 && Math.abs(a.z - p.z) < 13) a.x += (Math.sign(dx) || 1) * 2.4; }
    }
    if (this.versus) { const [a, b] = this.ps, dx = b.x - a.x; if (a.y < 20 && b.y < 20 && !a.grab && !b.grab && !a.dead && !b.dead && Math.abs(dx) < 36 && Math.abs(a.z - b.z) < 13) { const q = (Math.sign(dx) || 1) * 1.4; a.x -= q; b.x += q; } }
  }

  // ================= 波次與鏡頭 =================
  waves() {
    if (!this.alive.length) return;
    if (!this.lock) {
      if (this.leadX > this.nextX) this.startWave();
      else if (this.wave && this.tick % 200 === 0 && this.foes.length < 2) this.addFoe(pick(['office', 'uncle', 'auntie', 'gamer', 'hip']), this.cam + this.vw + 50, rnd(8, 110), true, -1);
      return;
    }
    if (this.spawnT > 0) this.spawnT--;
    const alive = this.foes.filter((e) => !e.dead).length;
    if (this.queue.length && this.spawnT <= 0 && alive < Math.min(3 + Math.floor(this.wave / 2), 7) + (this.duo ? 2 : 0)) {
      const s = this.queue.shift(), left = s.boss ? false : Math.random() < 0.42;
      const e = this.addFoe(s.type, left ? this.lock.x - 50 : this.lock.x + this.vw + 50, rnd(10, 108), s.calm);
      if (s.boss) { this.bossRef = e; e.say = { text: s.type.title, t: 170 }; }
      this.spawnT = rnd(26, 70);
    }
    if (!this.queue.length && !this.foes.length) this.endWave();
  }
  startWave() {
    const n = ++this.wave, boss = n % 5 === 0;
    this.lock = { x: this.cam }; this.spawnT = 30;
    const pool = ['office', 'uncle', 'auntie']; if (n > 1) pool.push('gamer', 'hip'); if (n > 2) pool.push('rider'); if (n > 6) pool.push('gym');
    const count = Math.round((boss ? 2 + Math.floor(n / 5) : Math.min(2 + n, 14)) * (this.duo ? 1.5 : 1)); // 兩個人就多來一些
    for (let i = 0; i < count; i++) this.queue.push({ type: pick(pool), calm: Math.random() < (n < 3 ? 0.5 : 0.25) });
    if (n % 5 === 3) this.queue.push({ type: 'gym' });
    if (boss) { const b = BOSSES[(n / 5 - 1) % BOSSES.length]; this.queue.unshift({ type: b, boss: true }); this.caption(b.name, '警告！大魔王出沒', 130); sfx('warn'); setHot(true); } else { this.caption(`第 ${n} 波`, n === 1 ? '看到路人就打' : pick(['又來一群路人', '路人越聚越多', '這條街不平靜', '圍觀的都不許走']), 85); sfx('gong'); }
  }
  endWave() {
    this.lock = null; this.bossRef = null; this.nextX = this.leadX + this.vw * 0.62; sfx('go'); setHot(false);
    for (const p of this.ps) if (p.dead) this.revive(p, 0.3); else p.hp = Math.min(p.maxHp, p.hp + (this.wave % 5 === 0 ? 35 : 8));
    this.score += this.wave * 100;
  }
  caption(text, sub, t = 80) { this.banner = { text, sub, t, max: t }; }
  camera() {
    if (this.lock) { this.cam += (this.lock.x - this.cam) * 0.1; return; }
    const want = this.midX - this.vw * 0.4;
    if (want > this.cam) this.cam += (want - this.cam) * 0.09;
    this.seedProps(this.cam + this.vw + 500);
  }
}
