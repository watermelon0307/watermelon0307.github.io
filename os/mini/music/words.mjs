// 歌詞與大家送的話：照時間排在同一張紙上。話只在播到那一秒之後才出現（完整的一頁可以全部看到）。
import { h, icon, avatar, paint, name, time } from '../../social/kit.mjs';
import { lyrics } from './source.mjs';
import { marks, myMark } from '../store.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Words {
  /** o：{ app, all 全部都看得到, pick(秒), hold(一句話, 節點) } */
  constructor(o) { Object.assign(this, { o, ly: [], track: null, i: -1, list: [], seen: 0, touched: 0 }); this.box = h('div.music-in'); this.el = h('div.music-words', { class: o.all && 'all', keep: true, tabindex: o.all ? undefined : '-1' }, this.box); for (const e of ['touchstart', 'wheel', 'pointerdown']) this.el.addEventListener(e, () => { this.touched = Date.now(); }, { passive: true }); }
  /** 換歌或有人送了新的話 */
  async set(track, lines) {
    if (track?.id !== this.track?.id || track?.body !== this.track?.body) { this.track = track; this.ly = []; this.i = -1; this.shown = ''; const got = await lyrics(track); if (this.track?.id !== track?.id) return; this.ly = got; this.ready = true; }
    this.lines = lines; this.draw(this.now || 0, true);
  }
  draw(now, force = false) {
    this.now = now; const { app, all } = this.o, lines = (this.lines || []).filter((x) => all || x.pos <= now + .25), key = this.track?.id + ':' + this.ly.length + ':' + lines.length;
    if (force || key !== this.shown) {
      this.shown = key; const was = this.have || new Set(), have = (this.have = new Set(lines.map((x) => x.id)));
      const list = (this.list = [...this.ly.map((x, i) => ({ t: x.t, n: 0, i, x })), ...lines.map((x) => ({ t: x.pos, n: 1, x }))].sort((a, b) => a.t - b.t || a.n - b.n));
      paint(this.box, list.length ? list.map((e) => (e.n ? this.#line(e.x, was.size && !was.has(e.x.id)) : h(all ? 'button.ly' : 'p.ly', { key: 'l' + e.i, onclick: all ? () => this.o.pick?.(e.x.t) : null }, e.x.text, e.x.sub && h('small', e.x.sub)))) : this.#none());
      this.i = -2;
    }
    let i = -1; for (let k = 0; k < this.list.length; k++) if (this.list[k].t <= now + .12) i = k; else break;
    if (i !== this.i) {
      this.i = i; const kids = this.box.children; let on = -1; for (let k = i; k >= 0; k--) if (!this.list[k].n) { on = k; break; }
      for (let k = 0; k < kids.length; k++) if (this.list.length) { kids[k].classList.toggle('on', k === on); kids[k].classList.toggle('past', k < on); }
      this.#to(kids[Math.max(0, i)], on >= 0 ? kids[on] : null);
    }
  }
  #none() { return h('p.music-hush', { key: 'none' }, !this.track ? null : this.track.body || this.track.data.src?.t === 'ncm' ? this.ready ? '這首沒有歌詞。' : '歌詞打開中…' : '這首還沒有歌詞。', this.track && !this.o.all && h('small', '聽到喜歡的地方，按橘色的鈕留一句，下次播到這一秒會再出現。')); }
  #line(x, fresh) {
    const { app } = this.o, n = marks(x, 'like').length;
    return h('button.ln', { key: x.id, class: [x.author === app.me && 'me', fresh && 'fresh'], onclick: (e) => this.o.hold?.(x, e.currentTarget) }, avatar(app.room.person(x.author), 22), h('span', { 'data-no-hans': '' }, x.body), this.o.all && h('time', time.track(x.pos)), n > 0 && h('i.lv', { class: myMark(x, 'like') && 'on' }, icon('heart', 'fill'), n > 1 ? String(n) : null));
  }
  #to(el, ly) {
    if (!el || !this.list.length || Date.now() - this.touched < (this.o.all ? 6000 : 3500)) return; const H = this.el.clientHeight, at = (ly || el).offsetTop, end = el.offsetTop + el.offsetHeight;
    const top = Math.max(0, Math.max(at - H * .3, end - H * .86)); if (Math.abs(this.el.scrollTop - top) > 2) this.el.scrollTo({ top, behavior: still() || !this.moved ? 'auto' : 'smooth' }); this.moved = true;
  }
  get who() { return name; }
}
