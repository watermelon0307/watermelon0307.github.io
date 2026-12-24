// 跟著鐘走的東西：每秒叫一次畫面、換段的時候記分鐘數、響一聲、說一句。整個小程式只有一個。
import { hidden } from '../../social/net.mjs';
import { hm } from './clock.mjs';

export const SOUNDS = [['library', '圖書館'], ['studyroom', '深夜書房'], ['cafestudy', '咖啡廳'], ['rain', '窗外的雨'], ['rainlight', '細雨'], ['stream', '小溪'], ['waves', '海浪'], ['fire', '壁爐'], ['pencil', '寫字聲'], ['page', '翻書聲'], ['brownnoise', '低低的雜音']];
let load = null; const sound = () => (load ||= import('../../timelab-sound.js').then(() => window.TLSound, () => null));

export class Beat {
  constructor(app, desk) {
    this.app = app; this.desk = desk; this.subs = new Set(); this.play = null; this.level = 40; this.key = this.#key(desk.read());
    const wake = () => this.poke(), evs = [[document, 'visibilitychange'], [window, 'wos:shown'], [window, 'wos:uncovered']];
    for (const [t, e] of evs) t.addEventListener(e, wake);
    app.on(() => { clearTimeout(this.t); this.dead = true; for (const [t, e] of evs) t.removeEventListener(e, wake); this.ambient(null); }).on(app.store.on(wake));
    desk.settle().catch(() => {}); this.poke();
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #key(r) { return r ? this.desk.d.s + ':' + r.k + (r.paused ? 'p' : '') : ''; }
  /** 重新對時：資料變了、回到畫面上的時候 */
  poke() {
    clearTimeout(this.t); if (this.dead || hidden()) return;   // 看不見就不走，回來再對
    const r = this.desk.read(), key = this.#key(r); if (key !== this.key) { const was = this.key; this.key = key; this.#turned(was, r); }
    for (const f of [...this.subs]) f(r);
    if (r && !r.paused) this.t = setTimeout(() => this.poke(), (r.left % 1000 || 1000) + 8);
  }
  async #turned(was, r) {
    const seat = this.desk.mine(), d = this.desk.d, [s0, k0] = was.split(':'), same = s0 && s0 === d.s, k = parseInt(k0, 10), moved = same && (r ? r.k > k : true);
    if (!r && this.play) this.ambient(null);
    if (!seat || !moved || d.e) return;   // 自己沒坐下、是暫停或收工：不用響
    if (!seat.q) sound().then((S) => { try { S?.cue(!r ? 'done' : r.kind === 'rest' ? 'brk' : 'start', 'forest'); } catch { /* 瀏覽器不讓出聲 */ } });
    if (r?.kind === 'work') { this.app.toast('第 ' + r.round + ' 輪開始'); return; }
    try { const got = await this.desk.settle(); if (got > 0) this.app.toast(r ? '讀了 ' + hm(got) + '，休息一下' : '全部讀完了，這一輪 ' + hm(got)); } catch (e) { this.app.stage.fail(e); }
  }
  /** 背景的聲音：一次一種，離開就停。要在按下按鈕的時候叫，瀏覽器才准出聲 */
  async ambient(id) {
    const was = this.play; this.play = id; const S = id || was ? await sound() : null; if (!S) { this.play = null; return !id; }
    if (was && was !== id) S.set(was, 0); if (id && this.play === id) { if (!S.ready()) { this.play = null; return false; } S.set(id, this.level); } return true;
  }
  volume(v) { this.level = v; if (this.play) sound().then((S) => S?.set(this.play, v)); }
}
