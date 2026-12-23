// 時間播放：依建立時間一個一個長出來。這裡只管「現在是什麼時候、誰出生了幾成」，不碰畫面。
const GROW = 440, SHRINK = 200;                        // 長出來慢慢的，往回拉就俐落一點（毫秒）

export class Clock {
  constructor() { this.t = null; this.playing = false; this.born = null; this.load([], new Float64Array(0)); }
  get on() { return this.t !== null; }

  // times：排好序、去掉沒有日期的；each：每個節點的時間（沒有日期是 -Infinity，一直都在）
  load(times, each, oldIndex = null) {
    const n = times.length, first = times[0] ?? 0, last = times[n - 1] ?? 0, old = this.born;
    this.times = times; this.each = each; this.first = first; this.last = last;
    if (old) this.born = Float32Array.from(each, (t, i) => { const j = oldIndex ? oldIndex(i) : -1; return j >= 0 && j < old.length ? old[j] : t <= this.t ? 1 : 0; });
    if (this.t !== null && !n) this.stop();
    // 播放時間：很久沒動靜的空檔縮短，一天冒出很多個的拉長，才不會一下子全跑出來
    const gaps = times.slice(1).map((t, i) => t - times[i]), some = gaps.filter((g) => g > 0).sort((a, b) => a - b), usual = some[some.length >> 1] || 1;
    this.road = [0]; for (const g of gaps) this.road.push(this.road[this.road.length - 1] + 0.25 + Math.log1p(g / usual));
    this.length = Math.max(6000, Math.min(24000, 5000 + n * 45));
  }
  // 剛加進來的節點也用同一套「長出來」
  sprout(fresh) { if (this.on || !fresh.includes(true)) return; const old = this.born; this.born = Float32Array.from(fresh, (f, i) => (f ? 0 : old?.[i] ?? 1)); }
  // 播放進度 0–1 ↔ 時間
  timeAt(u) {
    const { road, times } = this, goal = u * road[road.length - 1];
    let lo = 0, hi = road.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (road[m] < goal) lo = m + 1; else hi = m; }
    if (lo === 0) return times[0] ?? 0;
    const a = road[lo - 1], b = road[lo]; return times[lo - 1] + (times[lo] - times[lo - 1]) * (b > a ? (goal - a) / (b - a) : 1);
  }
  progressOf(t) {
    const { road, times } = this, total = road[road.length - 1] || 1; let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; }
    if (!lo) return 0; if (lo >= times.length) return 1;
    const a = times[lo - 1], b = times[lo]; return (road[lo - 1] + (road[lo] - road[lo - 1]) * (b > a ? (t - a) / (b - a) : 0)) / total;
  }

  // t＝null 回到全部顯示
  set(t) {
    if (t === null || !this.times.length) { this.playing = false; this.t = null; return; }
    if (!this.born) this.born = new Float32Array(this.each.length).fill(1);
    this.t = Math.max(this.first - 1, Math.min(this.last, t));
  }
  play() {
    if (!this.times.length) return false;
    if (this.t === null || this.t >= this.last) { this.set(this.first - 1); this.at = 0; } else this.at = this.progressOf(this.t);
    this.playing = true; return true;
  }
  pause() { this.playing = false; }
  stop() { this.playing = false; this.t = null; }

  // 往前走 dt 毫秒；回傳還有沒有東西在動
  step(dt, calm) {
    if (this.playing) {
      this.at = Math.min(1, this.at + dt / this.length); this.t = this.at >= 1 ? this.last : this.timeAt(this.at);
      if (this.at >= 1) this.playing = false;
    }
    const { born, each, t } = this;
    if (!born) return false;
    let moving = false;
    for (let i = 0; i < born.length; i++) {
      const goal = t === null || each[i] <= t ? 1 : 0, v = born[i]; if (v === goal) continue;
      born[i] = calm ? goal : goal ? Math.min(1, v + dt / GROW) : Math.max(0, v - dt / SHRINK); if (born[i] !== goal) moving = true;
    }
    if (t === null && !moving) this.born = null;
    return moving || this.playing;
  }
  count() { if (this.t === null) return this.each.length; let n = 0; for (const t of this.each) if (t <= this.t) n++; return n; }
  // 時間軸上的長條：每一格新增幾個
  bars(slots) {
    const out = new Array(slots).fill(0), span = this.last - this.first || 1; for (const t of this.times) out[Math.min(slots - 1, Math.floor(((t - this.first) / span) * slots))]++;
    return out;
  }
}
