// 週報的版面：大家交的稿 → 一張小報（刊頭、頭條、三欄、數字）。規則排版，不用 AI。
//
//   paper({ week, parts, no, names }, { k 縮放, crop 縮圖只看上半張, big, eye, wait })
// 稿（part）：author、body 自己的一句話、data { items: [{ k, id, t, s, at, n, b, w, h }] }
// 只用交上來的東西算數字；誰勾了什麼不寫在報紙上。「聊天」那一格兩邊都勾才會出現。
import { h, css, time } from '../social/kit.mjs';
import { source } from './collage-page.mjs';
await Promise.all([css(import.meta.url, './collage.css'), css(import.meta.url, './weekly.css')]);
export const W = 780;
/** 種類：一般叫法、報上的欄名、圖示、一句話的數字 */
export const KINDS = [['photo', '新照片', '', 'images', '張照片'], ['day', '一起赴的約', '行程', 'calendar', '個約'], ['trip', '旅行', '遠行', 'luggage', '趟旅行'], ['play', '一起玩的', '玩樂', 'gamepad', '場遊戲'], ['film', '看完的片', '影劇', 'film', '部片'], ['book', '讀完的書', '讀書', 'book', '本書'], ['todo', '完成的待辦', '辦好了', 'list-checks', '件待辦'], ['wish', '願望', '願望', 'star', '個願望'], ['step', '去過的地方', '足跡', 'footprints', '個地方'], ['memory', '共同記憶', '記一筆', 'heart-handshake', '則記憶'], ['talk', '聊天', '', 'message-circle', '']];
const HEAD = ['trip', 'day', 'wish', 'memory', 'step', 'play', 'film', 'book', 'todo'], px = (n) => n + 'px';
export const label = (x) => x.t || String(x.s || '').split('\n')[0].slice(0, 40);
const day = (at) => { const d = new Date(at); return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日，' + time.weekday(d); }, wide = (p) => (p.w || 1) / (p.h || 1) >= 1;

/** 合在一起：同一件事只登一次 */
export function gather(parts) {
  const by = new Map(); for (const p of parts) for (const x of p.data?.items || []) { const y = by.get(x.id); by.set(x.id, y ? { ...y, votes: y.votes + 1 } : { ...x, votes: 1 }); }
  return [...by.values()].filter((x) => x.k !== 'talk' || (parts.length > 1 && x.votes === parts.length)).sort((a, b) => a.at - b.at);
}
export function paper({ week, parts, no, names }, o = {}) {
  const k = o.k || 1, all = gather(parts), photos = all.filter((x) => x.k === 'photo'), rest = all.filter((x) => x.k !== 'photo' && x.k !== 'talk'), talk = all.find((x) => x.k === 'talk');
  const img = (p) => { const i = h('img', { key: p.b, keep: true }); source(i, p.b, { ...o, big: o.big }); return h('span.wp-im', { style: { aspectRatio: String(Math.max(.72, Math.min(1.7, (p.w || 1) / (p.h || 1)))) } }, i); };
  const lead = [...photos].sort((a, b) => b.votes - a.votes || Number(!!b.t) - Number(!!a.t) || Number(wide(b)) - Number(wide(a)))[0], head = [...rest].sort((a, b) => HEAD.indexOf(a.k) - HEAD.indexOf(b.k) || b.votes - a.votes)[0], says = parts.filter((p) => p.body?.trim());
  const title = head ? label(head) : lead?.t || (says[0]?.body.trim() || '平靜的一週'), n = [...title].length, solo = !lead;
  // 三欄：照高度塞進最短的那一欄
  const blocks = []; for (const [kind, , name] of KINDS) { if (!name) continue; const xs = rest.filter((x) => x.k === kind && x !== head); if (xs.length) blocks.push({ hh: 70 + xs.reduce((s, x) => s + 24 + Math.ceil([...label(x)].length / 8) * 33, 0), el: h('section', { key: kind }, h('h3', name), h('ul', xs.slice(0, 9).map((x) => h('li', { key: x.id }, label(x), x.n > 1 && h('i', x.n + ' 次'))))) }); }
  for (const p of says) if (p.body.trim() !== title) blocks.push({ hh: 90 + Math.ceil([...p.body.trim()].length / 8) * 40, el: h('section.say', { key: 's' + p.id }, h('blockquote', p.body.trim()), h('cite', { 'data-no-hans': '' }, names[p.author] || '')) });
  for (const p of photos.filter((x) => x !== lead).slice(0, 8)) blocks.push({ hh: 212 / Math.max(.72, Math.min(1.7, (p.w || 1) / (p.h || 1))) + (p.t ? 60 : 20), el: h('figure', { key: p.id }, img(p), p.t && h('figcaption', p.t)) });
  const cols = Array.from({ length: Math.min(3, Math.max(1, blocks.length)) }, () => ({ hh: 0, els: [] })); for (const b of [...blocks].sort((a, c) => c.hh - a.hh)) { const c = cols.reduce((m, x) => (x.hh < m.hh ? x : m)); c.els.push(b.el); c.hh += b.hh; }
  const sums = KINDS.filter(([kind, , , , unit]) => unit && all.some((x) => x.k === kind)).map(([kind, , , , unit]) => [all.filter((x) => x.k === kind).reduce((s, x) => s + (kind === 'play' ? x.n || 1 : 1), 0), unit]); if (talk) sums.push([talk.n, '則訊息']);
  const sheet = h('div.wp', { style: { width: px(W), transform: k === 1 ? null : `scale(${k})` } },
    h('header', h('div', h('span', '第 ' + no + ' 期'), h('span', dates(week)), h('span', { 'data-no-hans': '' }, parts.map((p) => names[p.author]).filter(Boolean).slice(0, 4).join('　'))), h('h1', { style: { fontSize: px(Math.min(104, 640 / Math.max(4, [...(week.title || '週報')].length))) } }, week.title || '週報')),
    h('div.wp-lead', { class: [solo && 'solo'] }, lead && h('figure', img(lead), lead.t && lead.t !== title && h('figcaption', lead.t)), h('div', h('h2', { style: { fontSize: px(solo ? (n <= 8 ? 84 : n <= 14 ? 64 : 46) : n <= 5 ? 58 : n <= 10 ? 48 : n <= 18 ? 40 : 32) } }, title), h('small', head || lead ? day((head || lead).at) : ''), head?.s && head.s !== title && h('p', [...head.s].slice(0, solo ? 160 : 90).join('') + ([...head.s].length > (solo ? 160 : 90) ? '…' : '')))),
    blocks.length ? h('div.wp-cols', cols.map((c, i) => h('div', { key: i }, c.els))) : null,
    sums.length ? h('footer', sums.slice(0, 5).map(([v, u]) => h('span', { key: u }, h('b', Number(v).toLocaleString('en-US')), u))) : null);
  // 外框的高度跟著縮放之後的報紙走（transform 不會影響版面）；每次重畫都量一次
  return h('div.wp-box', { key: o.key, class: o.crop && 'crop', style: { width: px(W * k), height: o.crop ? px(W * k * 1.3) : undefined }, ref: o.crop || k === 1 ? undefined : (el) => { el.fit = () => { const n = el.firstElementChild?.offsetHeight; if (n) el.style.height = px(n * k); }; el.fit(); if (!el.ro && 'ResizeObserver' in window) { el.ro = new ResizeObserver(() => el.fit()); el.ro.observe(el.firstElementChild); } } }, sheet);
}
const pd = (key) => new Date(time.fromKey(key));
export const dates = (w) => { const a = pd(w.data.from), b = pd(w.data.to); return a.getFullYear() + ' 年 ' + (a.getMonth() + 1) + ' 月 ' + a.getDate() + ' 日 – ' + (a.getMonth() === b.getMonth() ? '' : b.getMonth() + 1 + ' 月 ') + b.getDate() + ' 日'; };
