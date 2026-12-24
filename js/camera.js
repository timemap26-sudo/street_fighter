// 鏡頭體感：開前鏡頭、跑骨架辨識、畫預覽。影像只在這台裝置上處理，不存檔也不上傳。
import { PoseReader, assign } from './pose.js';

const DIR = new URL('../vendor/mediapipe/', import.meta.url).href;
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const TINT = ['#ffd23e', '#8fe3ff']; // P1、P2 骨架顏色

export class Camera {
  constructor() { this.readers = [new PoseReader()]; this.last = []; this.video = null; this.stream = null; this.net = null; this.cpu = false; this.run = 0; this.lastFrame = -1; this.points = []; this.lock = null; this.onEnd = null; }
  get on() { return !!this.stream; }
  get ready() { return this.readers.every((r) => r.base); }
  set people(n) { if (n !== this.readers.length) this.readers = Array.from({ length: n }, () => new PoseReader()); }

  // 要在點擊事件裡呼叫，瀏覽器才會跳出鏡頭權限
  async open(video, say) {
    const run = this.run + 1;
    try { return await this.begin(video, say); } catch (e) { if (run !== this.run) return false; throw e; } // 已經取消或重開，錯誤不用理
  }
  async begin(video, say) {
    const run = ++this.run, stale = () => run !== this.run;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
    say('請允許使用鏡頭');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    if (stale()) { stream.getTracks().forEach((t) => t.stop()); return false; }
    this.stream = stream; this.video = video; video.srcObject = stream; await video.play();
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (!stale()) this.onEnd?.(); });
    if (stale()) return false;
    say('載入動作辨識，第一次要等一下');
    await this.load(); if (stale()) return false;
    const n = this.readers.length; if (this.poses !== n) { await this.net.setOptions({ numPoses: n }); this.poses = n; if (stale()) return false; }
    for (const r of this.readers) r.restart(); this.last = []; this.lastFrame = -1; this.blindSince = null;
    navigator.wakeLock?.request('screen').then((l) => { if (stale()) l.release(); else this.lock = l; }).catch(() => {});
    return true;
  }
  load() {
    return (this.loading ||= (async () => {
      this.mod ||= await import(DIR + 'vision_bundle.mjs');
      if (!this.model) { const r = await fetch(DIR + 'pose_landmarker_lite.task'); if (!r.ok) throw new Error('model'); this.model = new Uint8Array(await r.arrayBuffer()); }
      const n = this.readers.length, make = (delegate) => this.mod.PoseLandmarker.createFromOptions(
        { wasmLoaderPath: DIR + 'vision_wasm_internal.js', wasmBinaryPath: DIR + 'vision_wasm_internal.wasm' },
        { baseOptions: { modelAssetBuffer: this.model.slice(), delegate }, runningMode: 'VIDEO', numPoses: n, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      if (!this.cpu) try { this.net = await make('GPU'); this.poses = n; return; } catch { this.cpu = true; }
      this.net = await make('CPU'); this.poses = n;
    })().catch((e) => { this.loading = null; throw e; }));
  }
  // GPU 辨識在少數裝置會出錯或完全沒結果，換 CPU 再試
  useCpu() { if (this.cpu || !this.net) return; this.cpu = true; try { this.net.close(); } catch { /* 已經壞了 */ } this.net = null; this.loading = null; this.load().catch(() => this.onEnd?.()); }

  close() {
    this.run++; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.points = [];
    if (this.video) this.video.srcObject = null;
    this.lock?.release().catch(() => {}); this.lock = null;
  }
  wake() { if (this.on && this.video.paused) this.video.play().catch(() => {}); if (this.on && (!this.lock || this.lock.released)) navigator.wakeLock?.request('screen').then((l) => { if (this.on) this.lock = l; else l.release(); }).catch(() => {}); }

  // 每個畫面呼叫一次，有新影格才辨識。沒有新結果時回傳 null，否則是每位玩家的動作
  poll(now) {
    const v = this.video; if (!this.on || !this.net || v.readyState < 2 || v.currentTime === this.lastFrame) return null;
    this.lastFrame = v.currentTime; let r;
    try { r = this.net.detectForVideo(v, now); } catch { this.useCpu(); return null; }
    const who = assign(r.landmarks, this.readers.length, this.last); this.points = who.map((i) => r.landmarks[i] || null);
    if (r.landmarks.length) this.blindSince = Infinity; else if ((this.blindSince ??= now) < now - 8000) { this.blindSince = Infinity; this.useCpu(); }
    return this.readers.map((R, k) => R.read(this.points[k], r.worldLandmarks[who[k]], v.videoWidth / v.videoHeight, now));
  }

  draw(canvas) {
    const v = this.video; if (!this.on || !v.videoWidth) return;
    const w = 480, h = Math.round((w * v.videoHeight) / v.videoWidth); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const g = canvas.getContext('2d'); g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h);
    this.points.forEach((p, n) => {
      if (!p) return;
      const ok = (i) => (p[i].visibility ?? 1) > 0.5; g.lineCap = 'round';
      for (const [c, lw] of [['#17131c', 13], [this.readers[n].base ? TINT[n] : '#fff6df', 7]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const [a, b] of BONES) if (ok(a) && ok(b)) { g.moveTo(p[a].x * w, p[a].y * h); g.lineTo(p[b].x * w, p[b].y * h); } g.stroke(); }
      g.fillStyle = '#c8322b'; for (const i of [15, 16, 27, 28]) if (ok(i)) { g.beginPath(); g.arc(p[i].x * w, p[i].y * h, 11, 0, 7); g.fill(); }
    });
    g.restore();
  }
}
