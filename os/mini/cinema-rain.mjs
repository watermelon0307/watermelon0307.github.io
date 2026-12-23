// 彈幕：照時間點飄過去。疊在自己的檔案上，或放在官方播放器下面的一條（官方播放器不能被蓋住）。
import { h, name } from '../social/kit.mjs';
export const COLORS = 5;
export class Rain {
  constructor(box, lanes) { this.box = box; this.lanes = lanes; this.free = Array(lanes).fill(0); this.last = null; this.seen = new Set(); this.on = true; }
  clear() { this.box.replaceChildren(); this.free.fill(0); this.seen.clear(); }
  /** notes 已照時間排好；pos 現在第幾秒 */
  feed(notes, pos, playing) {
    this.box.classList.toggle('hold', !playing);
    if (this.last == null || Math.abs(pos - this.last) > 3) { if (this.last != null) this.clear(); this.last = pos - .6; }
    if (this.on && pos > this.last) for (const x of notes) { const t = x.data.t; if (t > this.last - .4 && t <= pos && !this.seen.has(x.id)) this.fly(x); if (t > pos) break; }
    this.last = Math.max(this.last, pos); if (pos < this.last - 1) this.last = pos;
  }
  fly(x) {
    if (this.seen.has(x.id) || !this.on) return; this.seen.add(x.id); const now = performance.now(), W = this.box.clientWidth || 360; let k = this.free.findIndex((t) => t <= now); if (k < 0) { if (this.box.childElementCount > 24) return; k = this.free.indexOf(Math.min(...this.free)); }
    const el = h('span', { class: ['c' + ((+x.data.c || 0) % COLORS), x.mine && 'me'], style: { '--k': k } }, x.data.spoil && !x.mine ? '有劇透' : name(x.body)); this.box.append(el);
    const w = el.offsetWidth, ms = 7000 + Math.min(3000, w * 6); el.style.setProperty('--w', -(W + w + 8) + 'px'); el.style.animationDuration = ms + 'ms'; this.free[k] = now + (w + 24) / (W + w) * ms; el.addEventListener('animationend', () => el.remove()); setTimeout(() => el.remove(), ms * 6);
  }
}
