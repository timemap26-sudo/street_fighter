// 把鏡頭看到的骨架（MediaPipe 33 點）轉成出招。純運算、不碰 DOM，tests/pose.test.mjs 有測試。
// 座標一律先左右鏡射：玩家往自己的右邊走，x 就變大。距離以校正時的肩寬 U 為單位，站遠站近都一樣。
const N = 0, SH = [11, 12], EL = [13, 14], WR = [15, 16], HIP = [23, 24], KN = [25, 26], AN = [27, 28];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const lean = (sc, hc) => (Math.atan2(sc.x - hc.x, hc.y - sc.y) * 180) / Math.PI; // 上半身傾斜角度，往右為正
const seen = (p) => (p.visibility ?? 1) > 0.5;

export class PoseReader {
  constructor() { this.restart(); }

  // 重新站位：丟掉校正，下次站定時再抓
  restart() { this.base = null; this.still = []; this.progress = 0; this.lostAt = null; this.reset(); }
  // 只清掉動作記憶，保留校正
  reset() {
    this.hands = [0, 1].map(() => ({ log: [], armed: false, wait: 0 }));
    this.hist = []; this.teeT = 0; this.raiseT = 0; this.squatT = 0;
    this.kickArmed = false; this.tee = true; this.raise = true; // 先放下手腳才算新動作，免得一開場就誤觸
    this.squat = false;
    this.jumpWait = 0; this.apart = -1e9; this.clapWait = 0; this.kickWait = 0; this.dir = 0; this.legT = 0; this.lastT = null;
    this.raisedFor = 0;
  }

  // lm: 畫面座標（0~1）, wl: 公尺座標, aspect: 寬/高, t: 毫秒。回傳 { person, legs, moves, x, y }
  read(lm, wl, aspect, t) {
    const out = { person: false, legs: false, moves: [], x: 0, y: 0 };
    if (!lm || !SH.every((i) => seen(lm[i]))) { this.lostAt ??= t; this.lostFor = t - this.lostAt; this.still.length = 0; this.progress = 0; this.raiseT = this.teeT = this.squatT = 0; this.raisedFor = 0; return out; }
    this.lostAt = null; this.lostFor = 0; out.person = true;
    const P = lm.map((p) => ({ x: (1 - p.x) * aspect, y: p.y, visibility: p.visibility }));
    const sc = mid(P[11], P[12]), hips = HIP.every((i) => seen(P[i])), hc = mid(P[23], P[24]);
    out.legs = hips && KN.every((i) => seen(P[i]));
    const wide = Math.hypot(P[11].x - P[12].x, P[11].y - P[12].y);
    const size = Math.max(wide, hips ? Math.hypot(sc.x - hc.x, sc.y - hc.y) * 0.62 : 0); // 側身時肩寬會變窄，用軀幹補
    if (!this.base) { this.calibrate(sc, hc, hips, size, out.legs, t); return out; }

    const B = this.base, dt = this.lastT === null ? 0 : Math.min(200, t - this.lastT); this.lastT = t;
    const useHip = B.hip !== null && hips, U = B.U, dy = useHip ? (hc.y - B.hip) / U : (sc.y - B.sh) / U;
    // 慢慢跟上玩家前後移動，但蹲下、跳起時不跟
    if (Math.abs(dy) < 0.18) { const k = Math.min(1, dt / 3000); B.sh += (sc.y - B.sh) * k; if (useHip) B.hip += (hc.y - B.hip) * k; }
    if (size > U * 0.75 && size < U * 1.35) B.U += (size - U) * Math.min(1, dt / 4000);
    this.hist.push({ t, dy }); while (this.hist[0].t < t - 600) this.hist.shift();

    // ---- 身體傾斜 → 走路，站直就停。和站在哪裡無關 ----
    // 看不到腰時改用肩膀偏離中心的距離估角度；抬腳踢時身體本來就會歪，先維持原狀（最多半秒，雙腳前後站開的人才不會走不動）
    const legUp = out.legs && Math.abs(P[25].y - P[26].y) / U > 0.25;
    this.legT = legUp ? this.legT + dt : 0;
    if (B.hip !== null && !hips) this.dir = 0;
    else if (!legUp || this.legT > 500) {
      const a = B.hip !== null ? lean(sc, hc) - B.lean : (Math.atan2(sc.x - B.x, 1.6 * U) * 180) / Math.PI, m = Math.abs(a);
      const on = m > (this.dir ? 7 : 11), run = m > (Math.abs(this.dir) === 1 ? 17 : 21);
      this.dir = on ? Math.sign(a) * (run ? 1 : 0.68) : 0;
    }
    out.x = this.dir;

    // ---- 雙手高舉、張開、合掌 ----
    const W = WR.map((i) => P[i]), S = SH.map((i) => P[i]), arms = WR.map((i) => seen(P[i]));
    const both = arms[0] && arms[1], held = (on, key) => { this[key] = on ? this[key] + dt : 0; return this[key]; };
    const up = both && W.every((w) => w.y < P[N].y - 0.35 * U);
    this.raisedFor = held(up, 'raiseT');
    if (this.raiseT > 110 && !this.raise) { this.raise = true; out.moves.push('raise'); } else if (!up) this.raise = false;
    const side = both && !up && W.every((w, i) => Math.abs(w.x - S[i].x) > 0.95 * U && Math.abs(w.y - S[i].y) < 0.55 * U) && Math.abs(W[0].x - W[1].x) > 2.6 * U;
    held(side, 'teeT');
    if (this.teeT > 110 && !this.tee) { this.tee = true; out.moves.push('tee'); } else if (!side) this.tee = false;
    let clap = false;
    if (both) {
      const gap = Math.hypot(W[0].x - W[1].x, W[0].y - W[1].y) / U, h = (mid(W[0], W[1]).y - sc.y) / U;
      if (gap > 0.95) this.apart = t;
      if (gap < 0.42 && h > -0.5 && h < 1.2 && t - this.apart < 380 && t > this.clapWait) { clap = true; this.clapWait = t + 600; this.apart = -1e9; out.moves.push('clap'); for (const H of this.hands) { H.log.length = 0; H.armed = false; H.wait = t + 220; } }
    }

    // ---- 拳與巴掌，左右手分開看 ----
    for (let i = 0; i < 2; i++) {
      const H = this.hands[i]; if (!arms[i]) { H.log.length = 0; H.armed = false; continue; }
      const q = wl || P, up1 = d3(q[SH[i]], q[EL[i]]), lo = d3(q[EL[i]], q[WR[i]]);
      const ext = d3(q[SH[i]], q[WR[i]]) / (up1 + lo || 1); // 手臂伸直程度：折起來約 0.4，打直約 1
      // in：往身體內側為正（鏡射後 11 是畫面左邊的手）
      const s = S[i].x < S[1 - i].x ? 1 : -1, now = { t, ext, in: ((W[i].x - sc.x) / U) * s, h: (W[i].y - S[i].y) / U };
      H.log.push(now); while (H.log[0].t < t - 260) H.log.shift();
      if (ext < 0.72) H.armed = true;
      if (up || side || clap || t < H.wait) continue;
      const from = H.log.reduce((a, b) => (b.in < a.in ? b : a)), swing = now.in - from.in, drop = Math.abs(now.h - from.h);
      if (swing > 1.25 && now.in > 0.2 && from.in < -0.4 && now.h > -1.5 && now.h < 0.75 && swing > drop * 1.4) { out.moves.push('slap'); this.spent(H, t, 260); continue; }
      const least = H.log.reduce((a, b) => Math.min(a, b.ext), 9);
      if (H.armed && ext > 0.82 && ext - least > 0.2 && now.h > -0.9 && now.h < 0.62 && swing < 0.85) { out.moves.push('punch'); this.spent(H, t, 170); }
    }

    // ---- 踢：一腳比另一腳高很多 ----
    if (hips && KN.every((i) => seen(P[i]))) {
      const ankles = AN.every((i) => seen(P[i]));
      const lift = Math.max(Math.abs(P[25].y - P[26].y) / U / 0.42, ankles ? Math.abs(P[27].y - P[28].y) / U / 0.55 : 0);
      if (lift > 1 && this.kickArmed && t > this.kickWait) { this.kickArmed = false; this.kickWait = t + 260; out.moves.push('kick'); } else if (lift < 0.5) this.kickArmed = true;
    }

    // ---- 蹲與跳 ----
    const low = Math.min(...this.hist.map((q) => q.dy));
    held(dy > 0.5, 'squatT');
    if (this.squatT > 90 && !this.squat && dy - low > 0.4) { this.squat = true; out.moves.push('squat'); } else if (dy < 0.25) this.squat = false;
    if (dy > 0.3) this.jumpWait = Math.max(this.jumpWait, t + 350);
    const was = this.hist.filter((q) => q.t > t - 350).reduce((a, b) => Math.max(a, b.dy), -9);
    if (dy < -0.24 && was - dy > 0.2 && t > this.jumpWait) { this.jumpWait = t + 650; out.moves.push('jump'); }
    out.y = this.raise ? -1 : this.squat ? 1 : 0;
    return out;
  }
  spent(H, t, wait) { H.log.length = 0; H.armed = false; H.wait = t + wait; }

  // 站定一會兒就記住中心點、身高與肩寬。看不到腳也能玩，只是多等一下讓人有機會退後
  calibrate(sc, hc, hips, size, legs, t) {
    this.still.push({ t, x: (hips ? hc : sc).x, sh: sc.y, hip: hips ? hc.y : null, lean: hips ? lean(sc, hc) : 0, size, legs });
    const last = this.still[this.still.length - 1];
    const bad = this.still.findLastIndex((q) => Math.abs(q.x - last.x) > last.size * 0.22 || Math.abs(q.sh - last.sh) > last.size * 0.2 || Math.abs(q.lean - last.lean) > 6 || Math.abs(q.size - last.size) > last.size * 0.22);
    if (bad >= 0) this.still.splice(0, bad + 1);
    const need = legs ? 1400 : 4500; this.progress = clamp((t - this.still[0].t) / need, 0, 1);
    if (this.progress < 1) return;
    const m = (f) => { const v = this.still.map(f).sort((a, b) => a - b); return v[v.length >> 1]; };
    this.base = { x: m((q) => q.x), sh: m((q) => q.sh), hip: this.still.every((q) => q.hip !== null) ? m((q) => q.hip) : null, lean: m((q) => q.lean), U: m((q) => q.size) };
    this.still.length = 0; this.reset();
  }
}
