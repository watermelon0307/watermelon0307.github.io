// 畫布的節拍（像素農場和共同寵物共用）：有東西在動才每一格都畫，平常隔一陣子畫一張；看不到的時候完全停下來。
//   const b = new Beat((t, dt) => 下一張等幾毫秒);   // 0＝下一格就要、Infinity＝沒有事，等 poke()
const root = document.documentElement, EVENTS = ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered'];
const seen = () => !document.hidden && !root.matches('.wos-covered,.wos-parked');
/** 使用者要求少一點動態，或裝置開了省電模式：只在資料變了的時候畫一張 */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('wk-lite');
export class Beat {
  constructor(draw) { this.draw = draw; this.last = 0; this.shown = true; this.see = () => this.poke(); EVENTS.forEach((e) => document.addEventListener(e, this.see)); this.poke(); }
  #clear() { cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.raf = this.timer = 0; }
  /** 馬上畫一張（資料變了、有人點了） */
  poke() { this.#clear(); if (this.dead || !this.shown || !seen()) return; this.raf = requestAnimationFrame((t) => this.#tick(t)); }
  #tick(t) {
    this.raf = 0; if (this.dead || !this.shown || !seen()) return; const dt = Math.min(120, this.last ? t - this.last : 16); this.last = t;
    let wait = Infinity; try { wait = this.draw(t, dt); } catch (e) { console.error('[beat]', e); }
    if (wait <= 0) this.raf = requestAnimationFrame((x) => this.#tick(x)); else if (wait < Infinity) this.timer = setTimeout(() => { this.raf = requestAnimationFrame((x) => this.#tick(x)); }, wait);
  }
  /** 這一頁被別的頁蓋住（true＝看得到） */
  show(on) { this.shown = on; on ? this.poke() : this.#clear(); }
  stop() { this.dead = true; this.#clear(); EVENTS.forEach((e) => document.removeEventListener(e, this.see)); }
}
