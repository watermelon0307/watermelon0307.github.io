// 願望牆的圖：六種剪紙、短冊、繩子、印章。顏色都從色調算，換色調自己跟著變；位置和歪斜照編號算，每次打開都一樣。
import { h, svg, face, time } from '../../social/kit.mjs';
import { marks } from '../store.mjs';

// 剪紙：一刀剪出來的樣子，只有一個顏色，洞就是洞
export const CATS = [
  { id: 'go', label: '去', tone: 't6', re: /去|旅行|爬山|登山|步道|走走|散步|搭|住|露營|海邊|海|山上|島|溫泉|騎車|環島|兜風|動物園|水族館|遊樂園|出國|京都|東京|花蓮|台東|墾丁/, d: 'M1.6 20.4 8.7 7l4.4 8.2 2.5-4 6.8 9.2ZM17.4 3a3 3 0 1 1-.01 0Z' },
  { id: 'eat', label: '吃', tone: 't5', re: /吃|喝|餐|咖啡|茶|火鍋|拉麵|早午餐|甜點|蛋糕|飯|麵|燒肉|烤肉|壽司|酒|冰|鍋|煮|烤|下廚|包水餃/, d: 'M2.6 11.4h18.8a9.4 9.4 0 0 1-5.8 8.2v1.6H8.4v-1.6a9.4 9.4 0 0 1-5.8-8.2ZM12.9 9.9l5.8-7.5 1.2.9-4.7 6.6ZM9.4 9.9l4-8.1 1.3.7-2.9 7.4Z' },
  { id: 'see', label: '看', tone: 't4', re: /看|電影|影集|展|演唱會|劇|球賽|煙火|日出|日落|夕陽|星空|流星|螢火蟲|美術館|博物館|聽/, d: 'M2 6.6h20v3.3a2.1 2.1 0 0 0 0 4.2v3.3H2v-3.3a2.1 2.1 0 0 0 0-4.2Zm13.2 1.7v1.5h1.4V8.3Zm0 3v1.5h1.4v-1.5Zm0 3v1.5h1.4v-1.5ZM5.4 9.6v4.8h6.4V9.6Z' },
  { id: 'learn', label: '學', tone: 't2', re: /學|課|練|讀書|讀完|讀|考|語|陶|手作|自己做|做一|畫|彈|織|縫|拼完|種/, d: 'M12 6.4C9.4 4.7 5.9 4.2 2 4.6v13.6c3.9-.4 7.4.1 10 1.8 2.6-1.7 6.1-2.2 10-1.8V4.6c-3.9-.4-7.4.1-10 1.8Zm-.6 2.1h1.2v9h-1.2Z' },
  { id: 'buy', label: '買', tone: 't3', re: /買|逛|挑|選|換一|訂|收集|入手|市集|禮物/, d: 'M4.9 8.6h14.2l1.7 12.6H3.2ZM7.8 7.4V7a4.2 4.2 0 0 1 8.4 0v.4h-1.8V7a2.4 2.4 0 0 0-4.8 0v.4ZM9 11.2a3 3 0 0 0 6 0h-1.4a1.6 1.6 0 0 1-3.2 0Z' },
  { id: 'other', label: '其他', tone: 't1', re: /$^/, d: 'M12 1.9a4.3 4.3 0 0 1 3.7 6.4 4.3 4.3 0 1 1 0 7.4 4.3 4.3 0 1 1-7.4 0 4.3 4.3 0 1 1 0-7.4A4.3 4.3 0 0 1 12 1.9Zm0 8.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z' }
];
export const catOf = (id) => CATS.find((c) => c.id === id) || CATS[5];
/** 照寫的字猜是哪一種：開頭就寫「學、看、吃、買」的照它；不然先看吃、學、買這些不會弄錯的，「去」放最後 */
export const guess = (t) => CATS.find((c) => c.label === /^(?:一起|再|去)*(吃|看|學|買)/.exec(t || '')?.[1])?.id || ['eat', 'learn', 'see', 'buy', 'go'].find((k) => catOf(k).re.test(t || '')) || 'other';
export const mark = (id, o = {}) => svg('svg.wish-mark', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'data-so': '', ...o }, svg('path', { d: catOf(id).d, 'fill-rule': 'evenodd' }));
export const TAGS = [['cheap', '省錢'], ['near', '在附近'], ['rain', '下雨也行'], ['night', '晚上也行']];
export const tagText = (x) => TAGS.filter(([k]) => x.data.tags?.includes?.(k)).map(([, t]) => t);

/** 照編號抽的固定亂數：[0,1) */
export const dice = (id, n = 0) => { let v = 2166136261 ^ n * 7919; for (const c of String(id)) v = Math.imul(v ^ c.charCodeAt(0), 16777619); v ^= v >>> 13; v = Math.imul(v, 1274126177); return ((v ^ v >>> 16) >>> 0) / 4294967296; };

// ---------- 直排的字 ----------
const LAT = /[\x20-\x7e\u00c0-\u024f]/, END = /[，。、；：？）」』…]/, heavy = (c) => (LAT.test(c) ? .56 : 1);
export const weigh = (t) => [...t].reduce((n, c) => n + heavy(c), 0);
/** 把一句話折成幾行：標點不放在行首，英文字不從中間拆開；放不下就 … */
export function fold(text, per, rows) {
  const t = String(text || '').replace(/\s+/g, ' ').trim(), bits = t.match(/[\x21-\x7e\u00c0-\u024f]+|[\s\S]/gu) || [], out = [''], cut = () => { out[rows - 1] = [...out[rows - 1].trimEnd()].slice(0, -1).join('') + '…'; return out; };
  for (const b of bits) {
    const now = weigh(out.at(-1)), w = weigh(b);
    if (now && now + w > per + .01 && !(b.length === 1 && END.test(b))) { if (out.length === rows) return cut(); if (b === ' ') { out.push(''); continue; } out.push(''); }
    if (w > per) { for (const c of b) { if (weigh(out.at(-1)) + heavy(c) > per) { if (out.length === rows) return cut(); out.push(''); } out[out.length - 1] += c; } } else if (b !== ' ' || out.at(-1)) out[out.length - 1] += b;
  }
  return out.filter(Boolean);
}
// 斷得不好看的地方：「看完一／部電影」「霍爾／的城堡」
const odd = (l) => l.some((s, i) => (i < l.length - 1 && /[一二兩三幾這那每第最很不去]$/.test(s)) || (i && /^[的了嗎吧呢過著們個部次場完到]/.test(s)));
/** 自己挑字級：短的一行大字，長的兩行，再長就三、四行小一點 */
export function setType(text, steps) {
  const w = weigh(String(text || '').trim()); const pack = (size, lines) => ({ size, lines, long: Math.max(...lines.map(weigh)) });
  for (const [size, rows, per] of steps) {
    if (w > rows * per) continue; let ok = null;
    for (let p = Math.max(rows === 1 ? 1 : Math.min(per, Math.ceil(w / rows)), 1); p <= per; p++) { const l = fold(text, p, rows); if (l.length > rows || l.at(-1)?.endsWith('…')) continue; if (!odd(l)) return pack(size, l); ok ||= l; }
    if (ok) return pack(size, ok);
  }
  const [size, rows, per] = steps.at(-1); return pack(size, fold(text, per, rows));
}
export const tall = (type, cls = '') => h('span.wish-tall', { class: cls, style: { fontSize: type.size + 'px' }, 'data-no-hans': '' }, type.lines.map((l, i) => h('span', { key: i }, l)));

// ---------- 中文數字 ----------
const N = '〇一二三四五六七八九';
export const kan = (n) => (n < 10 ? N[n] : n < 100 ? (n < 20 ? '' : N[Math.floor(n / 10)]) + '十' + (n % 10 ? N[n % 10] : '') : [...String(n)].map((c) => N[+c]).join(''));
/** 二〇二六年十二月三十一日 */
export const inked = (key) => { const [y, m, d] = String(key || '').split('-').map(Number); return d ? kan(y) + '年' + kan(m) + '月' + kan(d) + '日' : ''; };

// ---------- 印章 ----------
/** 每個人的小圓章；off＝還沒蓋，留一個位子 */
export const chop = (label, { size = 22, off = false, fresh = false, turn = 0 } = {}) => svg('svg.wish-chop', { viewBox: '0 0 26 26', class: [off && 'off', fresh && 'fresh'], style: { width: size + 'px', height: size + 'px', '--turn': turn + 'deg' }, 'aria-hidden': 'true', 'data-so': '' },
  svg('circle', { cx: 13, cy: 13, r: 11.2 }), off ? null : svg('text', { x: 13, y: 13, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, face(label)));
/** 說好了：直的一條，陰刻 */
export const agreed = ({ size = 21, fresh = false } = {}) => svg('svg.wish-agreed', { viewBox: '0 0 24 60', class: fresh && 'fresh', style: { width: size + 'px', height: size * 2.5 + 'px' }, 'aria-hidden': 'true', 'data-so': '' },
  svg('path', { class: 'b', d: 'M2.4 1.2 21.6.9Q23.2 1 23.1 2.6L23.4 57.2Q23.3 59 21.7 58.9L2.5 59.2Q.8 59.1.9 57.4L.7 2.9Q.8 1.2 2.4 1.2Z' }), ['說', '好', '了'].map((c, i) => svg('text', { x: 12, y: 12.4 + i * 17.8, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, c)));
/** 做到了：方的大章。右邊一行「做到」，左邊「了」拉長，照刻章的老規矩 */
export const doneSeal = ({ size = 84, fresh = false } = {}) => svg('svg.wish-seal', { viewBox: '0 0 80 80', class: fresh && 'fresh', style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true', 'data-so': '' },
  svg('path', { class: 'o', d: 'M4.6 3.2 75.2 2.6Q77.6 2.8 77.4 5.4L77.8 74.4Q77.6 77.2 74.8 77.1L5.4 77.6Q2.6 77.5 2.7 74.6L2.2 6Q2.2 3.4 4.6 3.2Z' }), svg('path', { class: 'i', d: 'M8.4 7.4 71.8 6.9Q73 7 72.9 8.4L73.2 71.6Q73.1 73 71.8 72.9L8.6 73.3Q7.2 73.2 7.3 71.8L7 8.8Q7 7.4 8.4 7.4ZM39.6 11.4 40 68.8' }),
  svg('text', { x: 56.6, y: 25.6 }, '做'), svg('text', { x: 56.6, y: 55 }, '到'), svg('text', { class: 'l', transform: 'translate(23.6 40.2) scale(.94 1.72)', x: 0, y: 0 }, '了'));

// ---------- 短冊 ----------
const STEPS = [[19, 1, 8], [16.5, 2, 9]];
// 直排時一個字往下走多少：有的字型不是剛好一個字高，量一次才知道紙要多長。--serif 只在 .so 裡面有，要放在裡面量才是真的那個字型；換了字型就再量
let step = 0, serif = ''; export const pace = () => {
  const box = document.querySelector('.so'); if (!box) return step || 1.12; const now = getComputedStyle(box).getPropertyValue('--serif'); if (step && now === serif) return step;
  const el = h('span', { style: { position: 'absolute', visibility: 'hidden', writingMode: 'vertical-rl', fontFamily: 'var(--serif)', fontSize: '20px', letterSpacing: '.07em', whiteSpace: 'nowrap' } }, '願望牆願望'); box.append(el); const one = el.offsetHeight / 100; el.remove();
  if (!(one > .9 && one < 1.6)) return 1.12; serif = now; return (step = one);   // 量不到（畫面還沒放上去）：先用大概的，下次再量
};
/** 這張紙多大：字決定長度，說好了的多留一塊蓋章，每張再差一點點 */
export function size(x, yes) {
  const t = setType(x.title, STEPS), two = t.lines.length > 1;
  return { t, w: two ? 74 : 52, h: Math.round(25 + 18 + 9 + t.long * t.size * pace() + (yes ? 72 : 44) + (x.data.day ? 23 : 0) + dice(x.id) * 18) };
}
/** when＝短冊底下寫的日期 12/31 */
export const short = (day) => { const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(day || ''); return m ? +m[1] + '/' + +m[2] : ''; };
/** 一張短冊的裡面：剪紙、直的字、誰蓋了章 */
export function inside(app, x, t, { fresh } = {}) {
  const who = new Set(marks(x, 'want').map((m) => m.p)), on = app.room.people.filter((p) => who.has(p.id)), all = on.length >= app.room.people.length && on.length > 1;
  return [h('i.hole'), mark(x.data.cat), tall(t), h('span.sg', all ? agreed({ fresh }) : [on.slice(0, on.length > 2 ? 1 : 2).map((p, i) => chop(p.name || p.nick || p.nickname, { fresh: fresh && p.id === app.me, turn: dice(x.id + p.id) * 24 - 12 })), on.length > 2 ? h('small', '＋' + (on.length - 1)) : app.room.people.length < 3 || !on.length ? app.room.people.slice(on.length, 2).map(() => chop('', { off: true })) : null]), x.data.day ? h('em', short(x.data.day)) : null];
}
/** 繩子：兩頭釘在畫面外，中間垂下來 */
export const sag = (W) => Math.min(30, 12 + W * .026);
export const ropeY = (px, W) => { const t = (px + 12) / (W + 24); return 8 + 4 * sag(W) * t * (1 - t); };
export const rope = (W, hangs) => svg('svg.wish-rope', { width: W, height: 90, viewBox: `0 0 ${W} 90`, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { class: 'r', d: `M-12 8Q${W / 2} ${8 + 2 * sag(W)} ${W + 12} 8` }), hangs.map(({ x, y0, y1 }) => svg('path', { class: 's', d: `M${x - 3.2} ${y0 - .6}Q${x - 1.6} ${(y0 + y1) / 2} ${x} ${y1}Q${x + 1.8} ${(y0 + y1) / 2} ${x + 3.2} ${y0 - .4}` })));
export const longDay = (d, t) => { const ms = time.fromKey(d); return Number.isNaN(ms) ? '' : time.date(ms) + ' ' + time.weekday(ms) + (t ? ' ' + t : ''); };
