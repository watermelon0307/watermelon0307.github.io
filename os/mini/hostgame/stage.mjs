// 戲台和劇本：House 是上面那座紙劇場（布幕、佈景、名牌），Show 是藏著答案、要自己拉開的大幕，其他是劇本裡的一行一行。
import { h, name, paint, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { toDOM } from '../nest/tree.mjs';
import { LOOK, SCENE, drape, valance, half, boards, lamps } from './art.mjs';

const pic = (cls, box, fit, tree) => toDOM(['svg', { class: cls, viewBox: box, preserveAspectRatio: fit, 'aria-hidden': 'true', 'data-so': '' }, tree]);
const val = (o) => pic('val', '-195 0 390 66', 'xMidYMin meet', valance(o)), feet = (o) => pic('feet', '-195 0 390 18', 'xMidYMax meet', lamps(o)), side = (c, o) => h('span.half', { class: c }, pic('fold', '0 0 100 100', 'none', half(o))), base = (o) => pic('floor', '0 0 390 60', 'none', boards(o));

/** 一座戲台。佈景的內容變了（少一根手指、有人出局）才重畫那一張，布幕不動 */
export class House {
  constructor(play, { small = false } = {}) {
    const o = LOOK[play]; this.play = play; this.scene = h('div.scene'); this.tags = h('div.tags'); this.box = h('div.prop');
    this.el = h('div.host-house', { class: small && 's', style: { '--sky': o.sky, '--hi': o.ink } }, this.scene, base(o), pic('drape', '0 0 104 262', 'xMinYMin meet', drape(o)), pic('drape r', '0 0 104 262', 'xMinYMin meet', drape(o)), val(o), feet(o), this.tags, this.box); this.set();
  }
  /** now：現在的樣子（手指、字、帽子），tags：站在台上的人的名牌 */
  set(now, tags = []) {
    const sig = JSON.stringify(now ?? null); if (sig !== this.sig) { this.sig = sig; this.scene.replaceChildren(pic('set', '0 0 390 230', 'xMidYMax meet', SCENE[this.play](now))); }
    if (this.held) { this.held = false; paint(this.box); this.scene.hidden = false; }
    this.tags.replaceChildren(...tags.map((t) => h('span', { class: t.on && 'on' }, t.text))); this.tags.style.setProperty('--n', tags.length || 1); return this.el;
  }
  /** 台上不擺佈景，擺一樣真的能用的東西（題目卡） */
  hold(...kids) { this.held = true; this.scene.hidden = true; this.tags.replaceChildren(); paint(this.box, ...kids); return this.el; }
}
/** 藏著答案的大幕。先合著，按一下才拉開；拉開過的下次直接看得到 */
export class Show {
  constructor(play, id, redraw) { this.play = play; this.id = id; this.redraw = redraw; this.open = (prefs.peek('host:seen', []) || []).includes(id); const o = LOOK[play]; this.kit = [side('l', o), side('r', o), val(o), base(o), feet(o)]; this.style = { '--sky': o.sky, '--hi': o.ink }; }
  draw(call, ...kids) { return h('div.host-show', { key: 'show', class: this.open && 'open', style: this.style }, h('div.txt', { inert: !this.open, 'aria-hidden': this.open ? null : 'true' }, kids), this.kit, !this.open && h('button.pull', { onclick: () => this.pull() }, h('b', call), h('span', '拉開布幕'))); }
  pull() { this.open = true; prefs.set('host:seen', [this.id, ...(prefs.peek('host:seen', []) || []).filter((x) => x !== this.id)].slice(0, 200)); this.redraw(); }
}

// ---------- 劇本 ----------
const STAMP = { y: '是', n: '不是', x: '無關', p: '部分是', hit: '中', miss: '不中', out: '出局' };
let tilt = 0;
/** 橡皮章。每個蓋得有點歪，同一個章每次都歪一樣多 */
export const stamp = (v, seed = tilt++, fresh = false) => h('i.host-stamp', { class: [v, fresh && 'new'], style: { '--r': ((typeof seed === 'string' ? seed.charCodeAt(0) + seed.charCodeAt(3) : seed) * 37 % 13) - 6 + 'deg' } }, STAMP[v] || v);
/** 劇本的一行：誰、說了什麼、右邊蓋章 */
export const line = (key, who, text, { end, note, me, free = true, cls, onclick } = {}) => h('li.host-line', { key, class: [cls, me && 'me'] }, h('b.who', who), h(onclick ? 'button.say' : 'div.say', onclick && { onclick }, h('p', free ? { 'data-no-hans': '' } : null, text), note && h('small', note)), end);
/** 舞台指示：括號裡的一句 */
export const cue = (key, ...text) => h('li.host-cue', { key }, h('p', '（', text, '）'));
/** 照日子分場：跨好幾天玩的，一天是一場 */
export function script(list, draw, key = 'script') {
  let day = '', n = 0; const out = []; for (const t of list) { const d = time.dayKey(t.made); if (d !== day) { day = d; n++; out.push(h('li.host-act', { key: 'd' + d }, h('b', '第' + num(n) + '場'), h('span', time.day(t.made)))); } out.push(draw(t)); }
  return h('ol.host-script', { key }, out);
}
const D = '零一二三四五六七八九';
export const num = (n) => (n > 99 || n < 0 ? String(n) : n < 10 ? D[n] : (n < 20 ? '' : D[(n / 10) | 0]) + '十' + (n % 10 ? D[n % 10] : ''));
/** 剛剛才發生的（蓋章動一下用） */
export const fresh = (store, at) => at != null && store.now() - at < 5000;
export const says = (app, id) => (id === app.me ? '我' : name(app.room.nameOf(id)));
