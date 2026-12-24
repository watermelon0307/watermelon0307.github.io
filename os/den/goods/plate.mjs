// 圖鑑的一頁：圖版號碼、肖像、直排的名字、日子、語錄、照片、紀錄。顏色用這一位自己的顏色（tint.mjs 保證讀得到）。
// 存成圖片的時候另外排一張（print），不是把畫面截下來。
import { h, icon, pic, time } from '../../social/kit.mjs';
import { mediaURL } from '../../social/media.mjs';
import { tint } from './tint.mjs';
import { thing } from './things.mjs';

export const KIND = { char: '角色', real: '真人', oc: '原創' };
export const NOTE = { show: ['場次', 'ticket'], event: ['活動', 'flag'], birth: ['生日應援', 'cake'], day: ['日常', 'feather'] };
export const ROLE = [['age', '年齡'], ['species', '種族'], ['height', '身高'], ['world', '世界'], ['likes', '喜歡'], ['dislikes', '討厭']], TALE = [['personality', '個性'], ['look', '外表'], ['story', '故事']];
export const hue = (o) => tint(o?.hue);
export const num = (n) => Number(n).toLocaleString('en-US');
/** 入坑第幾天（當天是第 1 天）；還沒到或沒填是 0 */
export const dayOf = (o) => (o.since ? Math.max(0, 1 - time.dayGap(time.fromKey(o.since))) : 0);
export const birthOf = (o) => (o.birth ? time.yearly(o.birth) : null);
export const birthText = (o) => { const m = /(\d{2})-(\d{2})$/.exec(o.birth || ''); return m ? +m[1] + ' 月 ' + +m[2] + ' 日' : ''; };
/** 離生日幾天的說法 */
export const awayText = (o) => { const b = birthOf(o); return !b ? '' : b.days === 0 ? '今天生日' : b.days === 1 ? '明天生日' : '生日還有 ' + b.days + ' 天'; };
export const soon = (o, n = 30) => { const b = birthOf(o); return !!b && b.days <= n; };
// ---------- 直排 ----------
// 有的字型沒有直排的資料，瀏覽器的直排會疊在一起，所以一個字一格自己排；英數橫躺，標點轉過來。
const CJK = (c) => c.codePointAt(0) > 0x2e7f, SIDE = /[ー～〜…—（）「」『』【】《》〈〉［］｛｝：；]/, LEAD = 1.13;
const parts = (t) => { const out = []; for (const c of t) { const k = CJK(c) ? (SIDE.test(c) ? 't' : 'c') : 'l'; if (k === 'l' && out.at(-1)?.[0] === 'l') out.at(-1)[1] += c; else out.push([k, c]); } return out.map(([k, s]) => (k === 'l' && /^[A-Za-z0-9]$/.test(s.trim()) ? ['c', s.trim()] : [k, s])); };
const tall = (t) => parts(t).reduce((n, [k, s]) => n + (k === 'l' ? [...s].length * .56 : LEAD), 0);
/** 一行放不下（字會小於 low）就找中間的空白或間隔號拆成兩行 */
function columns(t, room, low) { if (room / tall(t) >= low || [...t].length < 6) return [t]; const c = [...t], mid = c.length / 2; let at = -1; c.forEach((x, i) => { if (/[\s・·,，、]/.test(x) && Math.abs(i - mid) < Math.abs(at - mid)) at = i; }); return at > 0 ? [c.slice(0, at + 1).join('').trim(), c.slice(at + 1).join('')] : [c.slice(0, Math.ceil(mid)).join(''), c.slice(Math.ceil(mid)).join('')]; }
/** 名字和另一種寫法。room：最長幾 px，big：最大多大 */
const upright = (o, room, big) => { const cols = columns(o.name || '', room, big * .52), size = Math.max(13, Math.min(big, Math.floor(room / Math.max(...cols.map(tall), 1)))); return [h('b', { 'aria-hidden': 'true', style: { '--fs': size + 'px' } }, cols.map((c, i) => h('span', { key: i }, parts(c).map(([k, s], j) => h('i', { key: j, class: k }, s))))), o.alt && h('small', { 'aria-hidden': 'true' }, o.alt), h('span.so-sr', [o.name, o.alt].filter(Boolean).join('，'))]; };

/** 肖像。沒有照片就用名字的第一個字 */
export const face = (o, { c, key, onclick, alt } = {}) => (o.cover ? pic(() => mediaURL(o.cover), { key: key || o.cover, class: ['dg-face', c], ratio: '3 / 4', onclick, alt }) : h('span.dg-face.none', { key: key || 'none', class: c, 'aria-hidden': 'true', 'data-no-hans': '' }, o.name && h('b', [...o.name][0])));
export const names = (o, room, big, c) => h('span.dg-names', { key: 'names', class: c, 'data-no-hans': '' }, upright(o, room, big));

/** 頁首：一整塊自己的顏色，肖像貼在左邊，壓過下緣 */
export const field = (o, no, { room = 330, big = 42, onface } = {}) => h('header.dg-field', { key: 'field' }, h('p.dg-no', '圖版', no > 0 && h('b', String(no))), face(o, { c: 'tip', onclick: o.cover ? onface : undefined, alt: o.cover ? o.name + '的照片' : undefined }), h('h2.dg-names', { 'data-no-hans': '' }, upright(o, room, big)));
const fact = (k, v, m) => v && h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, v), m && h('span', m));
export function facts(o) {
  const d = dayOf(o), b = birthOf(o); return h('dl.dg-facts', { key: 'facts' }, fact('作品', o.work), fact('入坑', o.since && time.fullDate(time.fromKey(o.since)), d > 0 && ['第', h('b', num(d)), '天']), fact('生日', birthText(o), b && (b.days ? ['還有', h('b', num(b.days)), '天'] : '就是今天')));
}
/** 應援色：像印刷品邊上的色條 */
export const cheers = (list) => list?.length > 0 && h('div.dg-cheers', { key: 'cheers', role: 'group', 'aria-label': '應援色' }, list.map((x, i) => h('span', { key: i }, h('i', { style: { '--c': x.c } }), h('b', { 'data-no-hans': '' }, x.n || '應援色'), h('small', { 'data-no-hans': '' }, x.c))));
const open = (t) => (/^[「『“"]/.test(t) ? t : '「' + t + '」');
export const quotes = (list) => list?.length > 0 && h('div.dg-quotes', { key: 'quotes' }, list.map((q, i) => h('figure', { key: i }, h('blockquote', { 'data-no-hans': '' }, open(q.t)), q.from && h('figcaption', { 'data-no-hans': '' }, q.from))));
/** 照片怎麼排：b 大的、s 小方塊、h 半版、w 一整張、l 橫幅 */
export const plan = (n) => { if (n < 3) return n === 1 ? ['w'] : ['h', 'h'].slice(0, n); const out = ['b', 's', 's']; let r = n - 3; while (r > 0) { const k = r === 1 ? 1 : r === 2 || r === 4 ? r : 3; for (let i = 0; i < k; i++) out.push(k === 1 ? 'l' : k === 3 ? 's' : 'h'); r -= k; } return out; };
export const contact = (ids, onpick, key = 'photos') => { if (!ids?.length) return null; const p = plan(ids.length); return h('div.dg-contact', { key }, ids.map((id, i) => pic(() => mediaURL(id), { key: id, class: p[i], onclick: () => onpick(i), alt: '第 ' + (i + 1) + ' 張照片' }))); };

/** 紀錄：一條線，年份寫大，日期寫小 */
export function timeline(notes, { onpick, onphoto } = {}) {
  const out = []; let year = ''; for (const n of notes) {
    const y = n.day.slice(0, 4), [m, d] = n.day.slice(5).split('-').map(Number), [kind, glyph] = NOTE[n.kind] || NOTE.day; if (y !== year) { year = y; out.push(h('li.y', { key: 'y' + y }, h('b', y))); }
    const inside = [h('b', { 'data-no-hans': '' }, n.title), h('small', { 'data-no-hans': '' }, [kind, n.place].filter(Boolean).join('，')), n.note && h('p', { 'data-no-hans': '' }, n.note)];
    out.push(h('li', { key: n.id }, h('time', { datetime: n.day }, h('i', String(m)), h('i', String(d))), h('span.dot', icon(glyph, 14)), h('div', onpick ? h('button', { 'aria-label': n.title + '，更多', onclick: (e) => onpick(n, e.currentTarget) }, inside, n.mine && h('span.dg-mine', icon('lock', 12), '只有自己看得到')) : h('div', inside), n.photos?.length > 0 && h('div.dg-thumbs', n.photos.map((id, i) => pic(() => mediaURL(id), { key: id, onclick: () => onphoto(n.photos, i), alt: n.title + '的照片' }))))));
  }
  return h('ol.dg-time', { key: 'time' }, out);
}
/** 放在層板上的東西，可以橫著滑 */
export const shelf = (items, onpick, { u = .62, key = 'shelf', tail, hueOf } = {}) => h('div.dg-plank', { key }, h('div.dg-row', items.map((it) => h('button', { key: it.id, 'aria-label': it.name, onclick: () => onpick(it) }, thing({ ...it, hue: it.hue || hueOf?.(it) }, { u })))), tail);

/** 原創角色的設定 */
export function roleOf(o, rel) {
  const x = o.oc || {}, few = ROLE.filter(([k]) => x[k]), long = TALE.filter(([k]) => x[k]); if (!few.length && !long.length && !rel?.length) return null;
  return h('div.dg-role', { key: 'role' }, few.length > 0 && h('dl', { key: 'few' }, few.map(([k, n]) => h('div', { key: k, class: x[k].length > 8 && 'wide' }, h('dt', n), h('dd', { 'data-no-hans': '' }, x[k])))), long.map(([k, n]) => h('section', { key: k }, h('h4', n), h('p', { 'data-no-hans': '' }, x[k]))), rel?.length > 0 && h('section', { key: 'rel' }, h('h4', '關係'), h('ul', rel.map((r, i) => h('li', { key: i }, (() => { const body = [h('span', { 'data-no-hans': '' }, r.kind || '認識'), h('i'), r.who ? face(r.who, { c: 's', key: 'f' + r.who.id }) : h('span.dg-face.s.none', h('b', [...r.name][0])), h('b', { 'data-no-hans': '' }, r.name)]; return r.go ? h('button', { onclick: r.go }, body) : h('div', body); })())))));
}

/** 印出來的那一張：540 × 720，固定的紙色，不跟著 App 的主題變 */
export function print(o, no, { by } = {}) {
  const d = dayOf(o); return h('div.dg-print', { style: hue(o) }, h('header', h('p.no', '圖版', no > 0 && h('b', String(no))), face(o, { c: 'tip' }), names(o, 384, 64)),
    h('div.b', h('dl', [['作品', o.work], ['入坑', o.since && time.fullDate(time.fromKey(o.since)) + (d > 1 ? '，第 ' + num(d) + ' 天' : '')], ['生日', birthText(o)]].filter((x) => x[1]).map(([k, v]) => h('div', h('dt', k), h('dd', { 'data-no-hans': '' }, v)))), o.why && h('p.why', { 'data-no-hans': '' }, o.why)), h('footer', (o.cheers?.length ? o.cheers : [{ c: hue(o)['--h'] }]).map((x) => h('i', { style: { background: x.c } })), by && h('span', { 'data-no-hans': '' }, by)));
}
