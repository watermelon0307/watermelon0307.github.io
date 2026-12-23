// 白噪音的聲音：全部即時算出來，不用音檔，所以永遠不會聽到「又回到開頭」。
// 同一個檔案有三種用法：瀏覽器的音訊執行緒（最下面的 registerProcessor）、沒有 AudioWorklet 時先算好一段來循環、測試在 Node 直接跑。
//   const fill = make('rain', 48000, seed);  fill(L, R, n)   把 n 個取樣寫進兩個 Float32Array（左、右）
// 每種聲音是「底噪（一直在的那層）＋一顆一顆的短音（雨滴、氣泡、柴火）＋慢慢晃的強弱」疊起來的。
const TAU = Math.PI * 2;
export const SOUND_IDS = ['rain', 'downpour', 'window', 'waves', 'stream', 'wind', 'fire', 'night', 'cafe', 'train', 'keys', 'clock', 'purr', 'white', 'pink', 'brown'];

// ---------- 零件 ----------
class Rand {
  constructor(seed) { this.s = (seed | 0) || 20261224; for (let i = 0; i < 8; i++) this.next(); }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return (x >>> 0) / 4294967296; }
  bi() { return this.next() * 2 - 1; }
  in(a, b) { return a + (b - a) * this.next(); }
  log(a, b) { return a * Math.pow(b / a, this.next()); }                            // 音高用等比分布才自然
  wait(rate) { return -Math.log(1 - this.next()) / rate; }                          // 平均一秒 rate 次，下一次還要等幾秒
  loud(k = 2.4) { return Math.pow(this.next(), k); }                                // 多數很小聲，偶爾一顆大聲
}
const pole = (sr, f) => 1 - Math.exp((-TAU * Math.min(f, sr * 0.45)) / sr);
class Low { constructor(sr, f) { this.a = pole(sr, f); this.y = 0; } run(x) { return (this.y += this.a * (x - this.y)); } }
class High { constructor(sr, f) { this.a = pole(sr, f); this.y = 0; } run(x) { this.y += this.a * (x - this.y); return x - this.y; } }
// 帶通：中心和寬窄可以邊跑邊改，不會爆音
class Band {
  constructor(sr, f, q) { this.sr = sr; this.s1 = this.s2 = 0; this.low = 0; this.set(f, q); }
  set(f, q) { const g = Math.tan((Math.PI * Math.min(f, this.sr * 0.45)) / this.sr); this.k = 1 / q; this.a = 1 / (1 + g * (g + this.k)); this.g = g; }
  run(x) { const v3 = x - this.s2, v1 = this.a * (this.s1 + this.g * v3), v2 = this.s2 + this.g * v1; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; this.low = v2; return v1 * this.k; }
}
class Pink {
  constructor(r) { this.r = r; this.a = this.b = this.c = this.d = this.e = this.f = this.g = 0; }
  run() { const w = this.r.bi(); this.a = 0.99886 * this.a + w * 0.0555179; this.b = 0.99332 * this.b + w * 0.0750759; this.c = 0.969 * this.c + w * 0.153852; this.d = 0.8665 * this.d + w * 0.3104856; this.e = 0.55 * this.e + w * 0.5329522; this.f = -0.7616 * this.f - w * 0.016898; const p = this.a + this.b + this.c + this.d + this.e + this.f + this.g + w * 0.5362; this.g = w * 0.115926; return p * 0.25; }
}
class Brown { constructor(r) { this.r = r; this.y = 0; } run() { this.y = this.y * 0.992 + this.r.bi() * 0.055; return this.y; } }
// 慢慢晃的數值：在 lo 和 hi 之間走走停停，長度也不固定，所以聽不出週期
class Drift {
  constructor(sr, r, lo, hi, sec) { Object.assign(this, { sr, r, lo, hi, sec }); this.from = r.next(); this.to = r.next(); this.t = 0; this.len = sec * r.in(0.3, 1); this.v = this.at(); }
  at() { const k = 0.5 - Math.cos(Math.PI * Math.min(1, this.t / this.len)) / 2; return this.lo + (this.hi - this.lo) * (this.from + (this.to - this.from) * k); }
  go(n) { this.t += n / this.sr; if (this.t >= this.len) { this.t = 0; this.from = this.to; this.to = this.r.next(); this.len = this.sec * this.r.in(0.5, 1.6); } return (this.v = this.at()); }
}
// 敲一下、自己衰減的短音（雨滴、氣泡、杯子、鍵盤底）。rise＞0 會越來越高，像水裡的泡泡
class Pings {
  constructor(sr, max = 48) { this.sr = sr; this.n = max; for (const k of ['a', 'b', 'c', 'q', 'l', 'r', 'th', 'rr', 'up']) this[k] = new Float64Array(max); this.life = new Int32Array(max); this.next = 0; }
  hit(freq, decay, amp, pan = 0, rise = 0) {
    let i = -1; for (let k = 0; k < this.n; k++) { const j = (this.next + k) % this.n; if (this.life[j] <= 0) { i = j; break; } } if (i < 0) return; this.next = i + 1;
    const th = (TAU * Math.min(freq, this.sr * 0.42)) / this.sr, r = Math.exp(-1 / (decay * this.sr)), p = (pan + 1) * 0.7853981633974483;
    this.a[i] = 0; this.b[i] = (-amp * Math.sin(th)) / r; this.c[i] = 2 * r * Math.cos(th); this.q[i] = r * r; this.l[i] = Math.cos(p); this.r[i] = Math.sin(p); this.th[i] = th; this.rr[i] = r; this.up[i] = (rise * th) / this.sr; this.life[i] = Math.ceil(decay * this.sr * 7);
  }
  add(L, R, n) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue; let a = this.a[i], b = this.b[i], c = this.c[i]; const q = this.q[i], l = this.l[i], r = this.r[i], m = Math.min(n, this.life[i]), up = this.up[i];
      for (let j = 0; j < m; j++) { if (up && !(j & 31)) { this.th[i] = Math.min(2.6, this.th[i] + up * 32); c = 2 * this.rr[i] * Math.cos(this.th[i]); } const y = c * a - q * b; b = a; a = y; L[j] += y * l; R[j] += y * r; }
      this.a[i] = a; this.b[i] = b; this.c[i] = c; this.life[i] -= m;
    }
  }
}
// 很短的一小撮噪音（柴火劈啪、按鍵、撞擊）。tone 越低越悶
class Puffs {
  constructor(sr, r, max = 24) { this.sr = sr; this.rnd = r; this.n = max; for (const k of ['e', 'd', 'y', 'a', 'l', 'r', 'z']) this[k] = new Float64Array(max); this.life = new Int32Array(max); }
  hit(tone, decay, amp, pan = 0) { let i = 0; while (i < this.n && this.life[i] > 0) i++; if (i === this.n) return; const p = (pan + 1) * 0.7853981633974483; this.e[i] = amp; this.d[i] = Math.exp(-1 / (decay * this.sr)); this.a[i] = pole(this.sr, tone); this.y[i] = this.z[i] = 0; this.l[i] = Math.cos(p); this.r[i] = Math.sin(p); this.life[i] = Math.ceil(decay * this.sr * 7); }
  add(L, R, n) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; const m = Math.min(n, this.life[i]), d = this.d[i], a = this.a[i], l = this.l[i], r = this.r[i]; let e = this.e[i], y = this.y[i], z = this.z[i]; for (let j = 0; j < m; j++) { y += a * (this.rnd.bi() - y); z += 0.02 * (y - z); const v = (y - z) * e; e *= d; L[j] += v * l; R[j] += v * r; } this.e[i] = e; this.y[i] = y; this.z[i] = z; this.life[i] -= m; } }
}
// 「平均一秒幾次」的事件：go(n, rate) 回傳這一小段裡要發生幾次
class Often { constructor(sr, r) { this.sr = sr; this.r = r; this.t = r.next(); } go(n, rate) { let k = 0; this.t -= (n / this.sr) * rate; while (this.t <= 0) { k++; this.t += this.r.wait(1); } return k; } }
// 小房間的回音：四條長短不同的延遲互相餵，咖啡店用
class Room {
  constructor(sr, back = 0.62) { this.d = [0.0297, 0.0371, 0.0411, 0.0437].map((s) => new Float32Array(Math.round(s * sr))); this.i = [0, 0, 0, 0]; this.lp = [0, 0, 0, 0]; this.back = back; this.l = this.r = 0; }
  run(x) { const o = [0, 0, 0, 0], d = this.d; for (let k = 0; k < 4; k++) { o[k] = d[k][this.i[k]]; this.lp[k] += 0.42 * (o[k] - this.lp[k]); } const s = (this.lp[0] + this.lp[1] + this.lp[2] + this.lp[3]) * 0.5; for (let k = 0; k < 4; k++) { d[k][this.i[k]] = x + (this.lp[k] - s) * this.back; if (++this.i[k] >= d[k].length) this.i[k] = 0; } this.l = o[0] + o[2] - 0.5 * o[3]; this.r = o[1] + o[3] - 0.5 * o[2]; }
}
// 水滴、氣泡：越小顆音越高、消失得越快
const bubble = (k, f, amp, pan, up = 0.1) => { const d = 0.043 * f + 0.0014 * Math.pow(f, 1.5); k.pings.hit(f, 1 / d, amp, pan, up * d); };
const sign = (r) => (r.next() < 0.5 ? -1 : 1);

// ---------- 十六種聲音 ----------
// 每一個收到工具箱 k，回傳 (L, R, n) => void，把聲音「加」進 L、R
const SOUNDS = {
  white: ({ sr, r }) => { const a = new Low(sr, 11000), b = new Low(sr, 11000); return (L, R, n) => { for (let i = 0; i < n; i++) { const m = r.bi() * 0.5; L[i] += a.run(m + r.bi() * 0.6) * 0.2; R[i] += b.run(m + r.bi() * 0.6) * 0.2; } }; },
  pink: ({ r }) => { const m = new Pink(r), a = new Pink(r), b = new Pink(r); return (L, R, n) => { for (let i = 0; i < n; i++) { const c = m.run() * 0.6; L[i] += (c + a.run() * 0.7) * 0.52; R[i] += (c + b.run() * 0.7) * 0.52; } }; },
  brown: ({ sr, r }) => { const m = new Brown(r), a = new Brown(r), b = new Brown(r), h1 = new High(sr, 26), h2 = new High(sr, 26); return (L, R, n) => { for (let i = 0; i < n; i++) { const c = m.run() * 0.75; L[i] += h1.run(c + a.run() * 0.6) * 0.8; R[i] += h2.run(c + b.run() * 0.6) * 0.8; } }; },

  // 小雨：淡淡的沙沙聲，加上一顆一顆聽得見的雨滴
  rain: (k) => {
    const { sr, r } = k, bands = [new Band(sr, 3600, 0.45), new Band(sr, 3600, 0.45)], soft = [new Low(sr, 7500), new Low(sr, 7500)], pinks = [new Pink(r), new Pink(r)], how = new Drift(sr, r, 0.6, 1, 7), many = new Drift(sr, r, 34, 74, 9), tiny = new Often(sr, r), drip = new Often(sr, r); let g = 0.8;
    return (L, R, n) => {
      const to = how.go(n), rate = many.go(n); for (let i = 0; i < n; i++) { g += 0.0015 * (to - g); L[i] += soft[0].run(bands[0].run(pinks[0].run() + r.bi() * 0.1)) * 0.36 * g; R[i] += soft[1].run(bands[1].run(pinks[1].run() + r.bi() * 0.1)) * 0.36 * g; }
      for (let c = tiny.go(n, rate); c > 0; c--) k.pings.hit(r.log(1700, 7200), r.in(0.0015, 0.006), sign(r) * (0.03 + 0.2 * r.loud()), r.bi() * 0.9);
      for (let c = drip.go(n, 4.5); c > 0; c--) bubble(k, r.log(520, 1900), sign(r) * (0.02 + 0.12 * r.loud(1.6)), r.bi() * 0.8, 0.12);
    };
  },
  // 大雨：密密的一整片，底下有一點低沉的轟
  downpour: (k) => {
    const { sr, r } = k, P = [new Pink(r), new Pink(r)], hp = [new High(sr, 170), new High(sr, 170)], lp = [new Low(sr, 7800), new Low(sr, 7800)], deep = new Brown(r), dl = new Low(sr, 260), how = new Drift(sr, r, 0.74, 1, 5), side = new Drift(sr, r, -0.14, 0.14, 8), drops = new Often(sr, r); let g = 0.9, s = 0;
    return (L, R, n) => {
      const to = how.go(n), ts = side.go(n); for (let i = 0; i < n; i++) { g += 0.001 * (to - g); s += 0.0008 * (ts - s); const low = dl.run(deep.run()) * 0.42; L[i] += (lp[0].run(hp[0].run(P[0].run() + r.bi() * 0.16)) * 0.66 * (1 - s) + low) * g; R[i] += (lp[1].run(hp[1].run(P[1].run() + r.bi() * 0.16)) * 0.66 * (1 + s) + low) * g; }
      for (let c = drops.go(n, 150); c > 0; c--) k.pings.hit(r.log(1200, 6000), r.in(0.0012, 0.004), sign(r) * (0.02 + 0.13 * r.loud()), r.bi());
    };
  },
  // 打在窗上：外面的雨隔著玻璃變悶，雨滴敲在玻璃上清清楚楚
  window: (k) => {
    const { sr, r } = k, P = [new Pink(r), new Pink(r)], a = [new Low(sr, 620), new Low(sr, 620)], b = [new Low(sr, 1500), new Low(sr, 1500)], gust = new Drift(sr, r, 4, 26, 6), how = new Drift(sr, r, 0.7, 1, 8), hits = new Often(sr, r); let g = 0.85;
    return (L, R, n) => {
      const to = how.go(n), rate = gust.go(n); for (let i = 0; i < n; i++) { g += 0.001 * (to - g); const x = P[0].run(), y = P[1].run(); L[i] += (a[0].run(x) * 0.17 + b[0].run(x) * 0.1) * g; R[i] += (a[1].run(y) * 0.17 + b[1].run(y) * 0.1) * g; }
      for (let c = hits.go(n, rate); c > 0; c--) { const f = r.log(1300, 2500), v = sign(r) * (0.05 + 0.42 * r.loud(2.6)), p = r.bi() * 0.85; k.pings.hit(f, 0.011, v * 0.6, p); k.pings.hit(f * r.in(1.9, 2.3), 0.006, v * 0.42, p); k.pings.hit(f * 3.1, 0.003, v * 0.25, p); k.pings.hit(r.in(210, 320), 0.012, v * 0.35, p); }
    };
  },
  // 海浪：遠近幾道浪各走各的，湧上來、碎掉、退下去時有細細的泡沫聲
  waves: (k) => {
    const { sr, r } = k, far = new Brown(r), fl = new Low(sr, 190), air = new Pink(r), al = new Low(sr, 800);
    const born = (w, wait) => Object.assign(w, { t: -wait, up: r.in(2.6, 4.2), down: r.in(4.5, 7.5), size: r.in(0.55, 1), pan: r.in(-0.45, 0.45), to: r.in(-0.45, 0.45) });
    const list = [0, 1, 2].map((i) => born({ f: [new Band(sr, 400, 0.7), new Band(sr, 400, 0.7)], h: [new High(sr, 2600), new High(sr, 2600)], foam: 0 }, i * r.in(2.8, 4.4)));
    return (L, R, n) => {
      for (let i = 0; i < n; i++) { const b = fl.run(far.run()) * 0.15 + al.run(air.run()) * 0.035; L[i] += b; R[i] += b; }
      for (const w of list) {
        w.t += n / sr; if (w.t > w.up + w.down * 1.6) born(w, r.in(0.2, 3.4)); if (w.t < 0) continue;
        const e = w.t < w.up ? Math.pow(Math.sin((w.t / w.up) * Math.PI / 2), 2.4) : Math.exp((-(w.t - w.up) / w.down) * 2.6), v = e * w.size, pan = w.pan + (w.to - w.pan) * Math.min(1, w.t / (w.up + w.down)); w.now ??= 0;
        w.f[0].set(260 + 2900 * Math.pow(v, 1.5), 0.62); w.f[1].set(240 + 3000 * Math.pow(v, 1.5), 0.62); const ago = w.t - w.up * 0.86, late = ago > 0 ? 0.3 * w.size * (1 - Math.exp(-ago / 0.7)) * Math.exp(-ago / (w.down * 0.5)) : 0;
        for (let i = 0; i < n; i++) { w.now += 0.002 * (v - w.now); w.foam += 0.0004 * (late - w.foam); const x = r.bi(), y = r.bi(); w.f[0].run(x); w.f[1].run(y); L[i] += (w.f[0].low * w.now * 0.62 + w.h[0].run(x) * w.foam * 0.36) * (1 - pan); R[i] += (w.f[1].low * w.now * 0.62 + w.h[1].run(y) * w.foam * 0.36) * (1 + pan); }
      }
    };
  },
  // 溪流：很多小氣泡，加上水流過石頭的底聲
  stream: (k) => {
    const { sr, r } = k, P = [new Pink(r), new Pink(r)], a = [new Band(sr, 950, 0.6), new Band(sr, 1050, 0.6)], b = [new Band(sr, 2900, 0.5), new Band(sr, 3200, 0.5)], many = new Drift(sr, r, 105, 190, 3), fast = [new Drift(sr, r, 0.62, 1, 0.5), new Drift(sr, r, 0.62, 1, 0.6)], pops = new Often(sr, r), big = new Often(sr, r), g = [0.8, 0.8];
    return (L, R, n) => {
      const rate = many.go(n), to = [fast[0].go(n), fast[1].go(n)]; for (let i = 0; i < n; i++) { g[0] += 0.002 * (to[0] - g[0]); g[1] += 0.002 * (to[1] - g[1]); const x = P[0].run(), y = P[1].run(); L[i] += (a[0].run(x) * 0.17 + b[0].run(x) * 0.12) * g[0]; R[i] += (a[1].run(y) * 0.17 + b[1].run(y) * 0.12) * g[1]; }
      for (let c = pops.go(n, rate); c > 0; c--) { const f = r.log(480, 3000); bubble(k, f, sign(r) * (0.02 + 0.24 * r.loud(3)) * Math.sqrt(700 / f), r.bi() * 0.9, r.in(0.02, 0.14)); }
      for (let c = big.go(n, 5); c > 0; c--) bubble(k, r.log(260, 520), sign(r) * r.in(0.03, 0.1), r.bi() * 0.6, 0.1);
    };
  },
  // 風：一陣一陣的，高低跟著強弱走
  wind: (k) => {
    const { sr, r } = k, P = [new Pink(r), new Pink(r)], gust = new Drift(sr, r, 0.12, 1, 4.6), lean = new Drift(sr, r, -0.25, 0.25, 7), tone = new Drift(sr, r, 0, 1, 5), f = [0, 1].map(() => [new Band(sr, 240, 0.9), new Band(sr, 520, 1.5), new Band(sr, 1200, 1.8)]), cut = [new Low(sr, 2600), new Low(sr, 2600)], low = new Brown(r), ll = new Low(sr, 130); let g = 0.4, s = 0;
    return (L, R, n) => {
      const to = gust.go(n), t = tone.go(n), sd = lean.go(n); for (const [i, set] of f.entries()) { const o = 1 + i * 0.07; set[0].set((170 + 170 * t) * o, 0.9); set[1].set((330 + 420 * to) * o, 1.5); set[2].set((800 + 800 * to * t + 100) * o, 1.8); }
      for (let i = 0; i < n; i++) { g += 0.0007 * (to - g); s += 0.0007 * (sd - s); const x = P[0].run(), y = P[1].run(), b = ll.run(low.run()) * 0.3 * (0.4 + g), hi = g * g; L[i] += (cut[0].run(f[0][0].run(x) * 0.9 * (0.35 + g) + f[0][1].run(x) * 1.15 * g + f[0][2].run(x) * 0.5 * hi) * (1 - s) + b) * 0.7; R[i] += (cut[1].run(f[1][0].run(y) * 0.9 * (0.35 + g) + f[1][1].run(y) * 1.15 * g + f[1][2].run(y) * 0.5 * hi) * (1 + s) + b) * 0.7; }
    };
  },
  // 壁爐：低低的火焰聲，柴火有時安靜、有時連著劈啪好幾下
  fire: (k) => {
    const { sr, r } = k, base = new Brown(r), bl = new Low(sr, 240), flap = new Drift(sr, r, 0.35, 1, 0.16), slow = new Drift(sr, r, 0.6, 1, 6), P = [new Pink(r), new Pink(r)], air = [new Band(sr, 1100, 0.5), new Band(sr, 1250, 0.5)], busy = new Drift(sr, r, 0, 1, 2.6), snap = new Often(sr, r), pop = new Often(sr, r), sizz = new High(sr, 3800), zz = new Drift(sr, r, 0, 1, 3.4); let g = 0.5, h = 0;
    return (L, R, n) => {
      const to = flap.go(n) * slow.go(n), b = busy.go(n), z = Math.max(0, zz.go(n) - 0.72) * 0.2; for (let i = 0; i < n; i++) { g += 0.003 * (to - g); h += 0.002 * (z - h); const f = bl.run(base.run()) * 0.42 * g, s = sizz.run(r.bi()) * h * 0.5; L[i] += f + air[0].run(P[0].run()) * 0.07 * (0.5 + g) + s; R[i] += f + air[1].run(P[1].run()) * 0.07 * (0.5 + g) + s; }
      for (let c = snap.go(n, 1.2 + 24 * b * b * b); c > 0; c--) { const p = r.bi() * 0.6, v = 0.06 + 0.6 * r.loud(3); k.puffs.hit(r.log(2400, 9000), r.in(0.0006, 0.0028), v, p); if (v > 0.12) k.pings.hit(r.log(900, 3600), r.in(0.0015, 0.004), sign(r) * v * 0.45, p); }
      for (let c = pop.go(n, 0.3); c > 0; c--) { const p = r.bi() * 0.4, v = r.in(0.16, 0.36); k.puffs.hit(1500, 0.007, v, p); k.pings.hit(r.in(170, 380), 0.022, sign(r) * v * 0.8, p); }
    };
  },
  // 夜晚的蟲：五隻蟋蟀遠近不同、快慢不同，有時候會停一下
  night: ({ sr, r }) => {
    const air = [new Pink(r), new Pink(r)], al = [new Low(sr, 420), new Low(sr, 420)], leaf = [new Band(sr, 5200, 0.7), new Band(sr, 5600, 0.7)], calm = new Drift(sr, r, 0.4, 1, 6);
    const list = [[4350, 0.05, -0.55], [4720, 0.034, 0.6], [4080, 0.022, 0.15], [5050, 0.016, -0.85], [4500, 0.012, 0.9]].map(([f, amp, pan]) => { const w = (TAU * f * r.in(0.985, 1.015)) / sr; return { c: Math.cos(w), s: Math.sin(w), x: 1, y: 0, amp, l: Math.cos((pan + 1) * 0.785), r: Math.sin((pan + 1) * 0.785), beat: r.in(0.62, 1.05), n: r.next() < 0.5 ? 3 : 4, t: r.next(), rest: r.in(2, 14), hush: 1, gap: r.in(0.036, 0.043) }; });
    const trill = { c: Math.cos((TAU * 2950) / sr), s: Math.sin((TAU * 2950) / sr), x: 1, y: 0, p: 0, lv: new Drift(sr, r, 0, 1, 11), g: 0 };
    return (L, R, n) => {
      const q = calm.go(n), dt = 1 / sr, lv = Math.max(0, trill.lv.go(n) - 0.35) * 0.012; for (let i = 0; i < n; i++) { L[i] += al[0].run(air[0].run()) * 0.11 * q + leaf[0].run(r.bi()) * 0.01 * q; R[i] += al[1].run(air[1].run()) * 0.11 * q + leaf[1].run(r.bi()) * 0.01 * q; }
      for (const c of list) {
        c.rest -= n * dt; if (c.rest < 0) { c.hush = c.hush ? 0 : 1; c.rest = c.hush ? r.in(7, 22) : r.in(1, 5); c.beat *= r.in(0.97, 1.03); }
        for (let i = 0; i < n; i++) { const x = c.x * c.c - c.y * c.s; c.y = c.x * c.s + c.y * c.c; c.x = x; c.t += dt; if (c.t >= c.beat) { c.t -= c.beat; c.on = c.hush; } if (!c.on) continue; const j = Math.floor(c.t / c.gap); if (j >= c.n) continue; const u = (c.t - j * c.gap) / 0.018; if (u >= 1) continue; const e = Math.sin(Math.PI * u), v = e * e * c.y * c.amp * (0.72 + 0.1 * j); L[i] += v * c.l; R[i] += v * c.r; }
        const m = 1.5 - 0.5 * (c.x * c.x + c.y * c.y); c.x *= m; c.y *= m;           // 一直轉會慢慢偏大或偏小，每一段拉回來
      }
      for (let i = 0; i < n; i++) { const x = trill.x * trill.c - trill.y * trill.s; trill.y = trill.x * trill.s + trill.y * trill.c; trill.x = x; trill.g += 0.0002 * (lv - trill.g); trill.p = (trill.p + 46 * dt) % 1; const e = 0.5 - Math.cos(TAU * trill.p) / 2, v = trill.y * e * e * trill.g; L[i] += v * 0.5; R[i] += v; }
      const m = 1.5 - 0.5 * (trill.x * trill.x + trill.y * trill.y); trill.x *= m; trill.y *= m;
    };
  },
  // 咖啡店：九個人各自在聊天，聽得到語氣、聽不出內容，偶爾有杯盤聲
  cafe: (k) => {
    const { sr, r } = k, VOWEL = [[730, 1150], [300, 2150], [330, 880], [530, 1800], [560, 900], [500, 1450]], room = new Room(sr), tone = new Pink(r), tb = new Band(sr, 380, 0.6), out = [new Low(sr, 2300), new Low(sr, 2300)], hum = [new High(sr, 110), new High(sr, 110)], cups = new Often(sr, r);
    const people = [104, 118, 128, 97, 141, 186, 204, 222, 172].map((f0) => ({ f0, f: f0, p: r.next(), a: new Band(sr, 500, 5), b: new Band(sr, 1400, 6), breath: new Band(sr, 2600, 0.8), e: 0, to: 0, left: 0, count: 0, wait: r.in(0, 4), near: f0 === 118 || f0 === 204 ? 1.15 : r.in(0.35, 0.8), pan: r.bi() * 0.8, fa: 500, fb: 1400, ta: 500, tb: 1400, h: 0, len: 0.2, age: 0 }));
    const syllable = (v) => { const [a, b] = VOWEL[Math.floor(r.next() * 6)], high = v.f0 > 150 ? 1.14 : 1; v.ta = a * high * r.in(0.93, 1.07); v.tb = b * high * r.in(0.93, 1.07); v.len = r.in(0.12, 0.27); v.age = 0; v.f = v.f0 * (1.14 - 0.03 * v.said + r.in(-0.05, 0.07)); v.h = r.next() < 0.4 ? r.in(0.1, 0.3) : 0; v.power = r.in(0.6, 1); };
    return (L, R, n) => {
      const dt = n / sr; for (const v of people) {
        if (v.wait > 0) { v.wait -= dt; v.to = 0; if (v.wait <= 0) { v.count = 3 + Math.floor(r.next() * 9); v.said = 0; syllable(v); } }
        else { v.age += dt; if (v.age > v.len) { v.said++; if (v.said >= v.count) { v.wait = r.in(0.5, 3.8); v.f0 *= r.in(0.98, 1.02); } else syllable(v); } v.to = v.wait > 0 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, v.age / v.len)), 0.7) * v.power; }
        v.fa += 0.12 * (v.ta - v.fa); v.fb += 0.12 * (v.tb - v.fb); v.a.set(v.fa, 5); v.b.set(v.fb, 6);
      }
      for (let i = 0; i < n; i++) {
        let l = 0, rr = 0, all = 0; for (const v of people) { v.e += 0.0035 * (v.to - v.e); if (v.e < 0.0005) continue; v.p += v.f / sr; if (v.p >= 1) v.p -= 1; const src = (v.p < 0.62 ? Math.sin(Math.PI * v.p / 0.62) - 0.395 : -0.395) * 1.3 + (v.p < 0.02 ? 0.9 : 0) + r.bi() * 0.05, s = (v.a.run(src) * 3.3 + v.b.run(src) * 2.4 + (v.h ? v.breath.run(r.bi()) * v.h * Math.max(0, 1 - v.age * 14) : 0)) * v.e * v.near; l += s * (1 - v.pan); rr += s * (1 + v.pan); all += s; }
        room.run(all * 0.5); const t = tb.run(tone.run()) * 0.075; L[i] += out[0].run(hum[0].run(l * 0.17 + room.l * 0.17 + t)) * 1.15; R[i] += out[1].run(hum[1].run(rr * 0.17 + room.r * 0.17 + t)) * 1.15;
      }
      for (let c = cups.go(n, 0.26); c > 0; c--) { const f = r.log(1900, 3300), v = r.in(0.012, 0.045), p = r.bi() * 0.8; for (const [m, d, g] of [[1, 0.11, 1], [1.83, 0.07, 0.6], [2.71, 0.045, 0.4]]) k.pings.hit(f * m, d, v * g, p); if (r.next() < 0.4) k.pings.hit(f * 1.07, 0.09, v * 0.6, p); }
    };
  },
  // 火車：車廂裡聽到的，每過一段鐵軌的接縫就「叩囉、叩囉」
  train: (k) => {
    const { sr, r } = k, low = new Brown(r), ll = new Low(sr, 320), P = [new Pink(r), new Pink(r)], mid = [new Band(sr, 470, 0.7), new Band(sr, 520, 0.7)], air = [new Low(sr, 2400), new Low(sr, 2400)], sway = new Drift(sr, r, 0.72, 1, 3.5), speed = new Drift(sr, r, 1.24, 1.42, 22), beat = [[0, 1, -0.3], [0.123, 0.86, -0.3], [0.72, 0.7, 0.35], [0.843, 0.6, 0.35]]; let t = 0, i0 = 0, g = 0.85, len = 1.32;
    return (L, R, n) => {
      const to = sway.go(n); speed.go(n); for (let i = 0; i < n; i++) { g += 0.0008 * (to - g); const b = ll.run(low.run()) * 0.26 * g, x = P[0].run(), y = P[1].run(); L[i] += b + mid[0].run(x) * 0.15 * g + air[0].run(x) * 0.05; R[i] += b + mid[1].run(y) * 0.15 * g + air[1].run(y) * 0.05; }
      t += n / sr; while (i0 < 4 && t >= beat[i0][0] * len / 1.32) { const [, v0, p] = beat[i0++], v = v0 * r.in(0.8, 1.1); k.pings.hit(r.in(60, 68), 0.055, v * 0.34, p * 0.5); k.pings.hit(r.in(128, 150), 0.034, -v * 0.3, p); k.pings.hit(r.in(330, 390), 0.014, v * 0.17, p); k.puffs.hit(1300, 0.012, v * 0.42, p); k.pings.hit(r.in(1500, 1800), 0.005, v * 0.025, p); }
      if (t >= len) { t -= len; i0 = 0; len = speed.v; }
    };
  },
  // 鍵盤：打一串、停一下想一想，再接著打
  keys: (k) => {
    const { sr, r } = k, hush = new Pink(r), hl = new Low(sr, 700); let wait = 0.3, word = 5, line = 24, up = [];
    const press = (v, big) => { const p = r.bi() * 0.55, f = big ? 0.72 : 1; k.puffs.hit(5200 * f, 0.0016, v * 0.95, p); k.pings.hit(r.in(1900, 2500) * f, 0.0035, sign(r) * v * 0.34, p); k.pings.hit(r.in(210, 300) * f, 0.013, sign(r) * v * 0.85, p); k.pings.hit(r.in(560, 720) * f, 0.007, sign(r) * v * 0.4, p); up.push([r.in(0.06, 0.11), v * 0.3, p]); };
    return (L, R, n) => {
      const dt = n / sr; for (let i = 0; i < n; i++) { const h = hl.run(hush.run()) * 0.02; L[i] += h; R[i] += h; }
      up = up.filter((u) => { if ((u[0] -= dt) > 0) return true; k.puffs.hit(6000, 0.0012, u[1], u[2]); k.pings.hit(r.in(900, 1200), 0.004, sign(r) * u[1] * 0.4, u[2]); return false; });
      wait -= dt; if (wait > 0) return; const space = --word <= 0; press(r.in(0.2, 0.36) * (space ? 1.15 : 1), space); wait = 0.075 * Math.exp(Math.abs(r.bi() + r.bi()) * 0.62); if (space) { word = 2 + Math.floor(r.next() * 7); wait += r.in(0.06, 0.32); if (--line <= 0) { line = 4 + Math.floor(r.next() * 16); wait += r.in(1.1, 3.8); } }
    };
  },
  // 時鐘：一秒一下，滴答兩聲不一樣高
  clock: (k) => {
    const { sr, r } = k, hush = new Pink(r), hl = new Low(sr, 500); let t = 0.4, tick = 0;
    return (L, R, n) => {
      for (let i = 0; i < n; i++) { const h = hl.run(hush.run()) * 0.02; L[i] += h; R[i] += h; }
      t += n / sr; if (t < 1) return; t -= 1; tick ^= 1; const f = tick ? 1 : 0.86, v = r.in(0.92, 1.06) * 0.3, s = sign(r);
      k.puffs.hit(7000, 0.0011, v * 0.8, 0.05); for (const [q, d, g] of [[2650, 0.006, 0.8], [4300, 0.004, 0.45], [6100, 0.0025, 0.25], [820, 0.009, 0.5], [390, 0.016, 0.35]]) k.pings.hit(q * f, d, s * v * g, 0.05); k.pings.hit(3100 * f, 0.003, s * v * 0.14, 0.4);
    };
  },
  // 貓的呼嚕：跟著呼吸走，吸氣輕一點、吐氣重一點
  purr: (k) => {
    const { sr, r } = k, P = new Pink(r), breath = new Band(sr, 1000, 0.6); let t = 0, len = 1.5, out = true, p = 0, e = 0, size = 1;
    return (L, R, n) => {
      const dt = n / sr; t += dt; if (t > len + 0.16) { t = 0; out = !out; len = out ? r.in(1.45, 1.9) : r.in(1.1, 1.45); size = r.in(0.86, 1.06); }
      const u = Math.min(1, t / len), to = t > len ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)), 0.45) * (out ? 1 : 0.66) * size, hz = (out ? 24.2 : 26.6) + Math.sin(u * Math.PI) * 1.3;
      p += dt * hz; if (p >= 1 && e > 0.03) { p -= 1; const v = e * r.in(0.84, 1.12); k.pings.hit(r.in(88, 102), 0.012, v * 0.3, 0); k.pings.hit(r.in(168, 196), 0.008, -v * 0.2, 0); k.pings.hit(r.in(360, 430), 0.005, v * 0.09, 0); k.puffs.hit(out ? 1300 : 1700, 0.008, v * 0.26, r.bi() * 0.15); } else if (p >= 1) p -= 1;
      for (let i = 0; i < n; i++) { e += 0.0006 * (to - e); const b = breath.run(P.run()) * 0.07 * e; L[i] += b; R[i] += b; }
    };
  }
};
// 各種聲音的大小先調到差不多，音量條一樣高時聽起來才一樣大聲
const LEVEL = { white: 0.7, pink: 0.38, brown: 0.66, rain: 1.06, downpour: 0.43, window: 1.15, waves: 1.3, stream: 1.1, wind: 0.65, fire: 1.6, night: 2.3, cafe: 1.35, train: 1.2, keys: 1.15, clock: 1.1, purr: 1.5 };

export function make(id, sr = 48000, seed = (Math.random() * 2 ** 31) | 0) {
  const build = SOUNDS[id]; if (!build) throw new Error(`沒有「${id}」這種聲音`);
  const r = new Rand(seed), kit = { sr, r, pings: new Pings(sr), puffs: new Puffs(sr, r) }, run = build(kit), g = LEVEL[id] || 1, dc = 1 - pole(sr, 20); let xl = 0, yl = 0, xr = 0, yr = 0;
  // 最後一關：去掉直流偏移；偶爾太大的一顆往下壓，不會破音
  const cap = (x) => { const a = Math.abs(x); return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); };
  return (L, R, n = L.length) => {
    L.fill(0, 0, n); R.fill(0, 0, n);
    for (let at = 0; at < n; at += 128) { const m = Math.min(128, n - at), l = L.subarray(at, at + m), rr = R.subarray(at, at + m); run(l, rr, m); kit.pings.add(l, rr, m); kit.puffs.add(l, rr, m); }
    for (let i = 0; i < n; i++) { const a = L[i] * g, b = R[i] * g; yl = a - xl + dc * yl; xl = a; yr = b - xr + dc * yr; xr = b; L[i] = cap(yl); R[i] = cap(yr); }
  };
}
// 沒有 AudioWorklet 時：先算好一段，頭尾疊在一起淡入淡出，循環時才接得起來
export function loop(id, sr, seconds = 24, seed) {
  const cross = Math.round(sr * 2), n = Math.round(sr * seconds), L = new Float32Array(n + cross), R = new Float32Array(n + cross); make(id, sr, seed)(L, R, n + cross);
  for (let i = 0; i < cross; i++) { const k = i / cross, a = Math.sqrt(k), b = Math.sqrt(1 - k); L[i] = L[i] * a + L[n + i] * b; R[i] = R[i] * a + R[n + i] * b; }
  return [L.subarray(0, n), R.subarray(0, n)];
}

if (typeof registerProcessor === 'function') {
  registerProcessor('chizu-noise', class extends AudioWorkletProcessor {
    constructor({ processorOptions: o = {} }) { super(); this.fill = make(o.sound, sampleRate, o.seed); this.live = true; this.port.onmessage = () => { this.live = false; }; }
    process(_, [out]) { this.fill(out[0], out[1] || new Float32Array(out[0].length), out[0].length); return this.live; }
  });
}
