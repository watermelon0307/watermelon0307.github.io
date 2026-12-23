// 回憶冊的規則排版：一段時間裡的照片與事情 → 一頁一頁。純計算，不碰畫面、不用 AI。
//
//   layBook({ photos, items, title, from, to, names }) → 要存的 data
//   fromDraft(草稿, 同上)                              → AI 草稿（runAction('memoir') 的 data）變成同一種 data
// photos：[{ id, w, h, at, text, by }] 依時間排好　items：[{ id, k, t, s, at, name, pics }]，k 見 KINDS
// 章節：不到四十天＝整本一章一章照週；不到八個月＝照月份；更長＝照季節。
import { uuid } from '../social/net.mjs';
import { TEXT_MAX } from './yearbook-page.mjs';

export const KINDS = [['memory', '共同記憶', 'heart-handshake'], ['diary', '日記', 'book-open'], ['step', '足跡', 'footprints'], ['trip', '旅行', 'luggage'], ['day', '一起赴的約', 'calendar'], ['wish', '實現的願望', 'star'], ['play', '一起玩的', 'gamepad'], ['film', '一起看的', 'film'], ['book', '一起讀的', 'book'], ['todo', '完成的待辦', 'list-checks']];
const LONG = new Set(['memory', 'diary']), NUM = '零一二三四五六七八九十'.split(''), two = (n) => String(n).padStart(2, '0');
const cn = (n) => (n <= 10 ? NUM[n] : n < 20 ? '十' + (NUM[n - 10] === '零' ? '' : NUM[n - 10]) : String(n));
const md = (t) => { const d = new Date(t); return two(d.getMonth() + 1) + '.' + two(d.getDate()); };
const SEASON = ['冬', '冬', '春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬'];
export const label = (x) => x.t || String(x.s || '').split('\n')[0].slice(0, 40) || KINDS.find(([k]) => k === x.k)?.[1] || '';
const cut = (s, n) => { const a = [...String(s || '').trim()]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
const firstLine = (x) => /^[\s\S]{4,60}?[。！？\n]/.exec(x.s || '')?.[0].trim() || label(x);
/** 太長的文章切成幾頁：在句子的結尾切 */
export function pagesOf(text) {
  const out = []; let rest = [...String(text || '').trim()];
  while (rest.length > TEXT_MAX) { let at = TEXT_MAX; for (let i = TEXT_MAX; i > TEXT_MAX * .6; i--) if (/[。！？\n.!?」]/.test(rest[i - 1])) { at = i; break; } out.push(rest.slice(0, at).join('').trim()); rest = rest.slice(at); }
  out.push(rest.join('').trim()); return out.filter(Boolean);
}
const shot = (p, cap = true) => ({ b: p.id, w: p.w, h: p.h, ...(cap && p.text ? { c: cut(p.text, 60) } : {}) });
const wide = (p) => (p.w || 1) / (p.h || 1) > 1.15;

/** 一組照片 → 幾頁：有寫字的自己一頁，最寬的一張跨頁，其他兩張三張四張輪著排 */
function photoPages(photos, first) {
  const out = [], rest = [...photos]; let turn = 0;
  if (rest.length >= 3) { const star = [...rest].filter((p) => (p.w || 1) / (p.h || 1) > 1.3).sort((a, b) => (b.like || 0) - (a.like || 0))[0]; if (star && first) { rest.splice(rest.indexOf(star), 1); out.push({ t: 'span', pics: [shot(star)], ...(star.text ? { say: cut(star.text, 60) } : {}) }); } }
  while (rest.length) {
    const n = rest.length, p = rest[0];
    if (n === 1 || (p.text && turn % 3 === 0)) { rest.shift(); out.push({ t: 'pic', pics: [shot(p)], ...(wide(p) && turn % 2 ? { look: 'side' } : {}) }); } else { const take = n === 4 ? 4 : n === 5 ? 3 : [3, 2, 4][turn % 3] > n ? n : [3, 2, 4][turn % 3], got = rest.splice(0, Math.min(4, take)); if (got.length === 3 && !wide(got[0]) && got.some(wide)) { const i = got.findIndex(wide); got.unshift(got.splice(i, 1)[0]); } out.push({ t: 'pics', pics: got.map((x) => shot(x)) }); }
    turn++;
  }
  return out;
}
function bucket(from, to) {
  const days = (to - from) / 864e5, y0 = new Date(from).getFullYear(), many = new Date(to - 1).getFullYear() !== y0;
  if (days <= 40) return (t) => { const i = Math.floor((t - from) / (7 * 864e5)); return [i, '第' + cn(i + 1) + '週']; };
  if (days <= 245) return (t) => { const d = new Date(t); return [d.getFullYear() * 12 + d.getMonth(), cn(d.getMonth() + 1) + '月']; };
  return (t) => { const d = new Date(t), m = d.getMonth(), y = d.getFullYear() + (m === 11 ? 1 : 0), s = SEASON[m]; return [y * 4 + '冬春夏秋'.indexOf(s), (many ? d.getFullYear() + ' ' : '') + s]; };
}
class Maker {
  constructor() { this.data = { order: [] }; }
  add(p) { const k = uuid().slice(0, 8); this.data['p_' + k] = p; this.data.order.push(k); }
  words(title, text, o = {}) { pagesOf(text).forEach((t, i) => this.add({ t: 'text', ...(i ? {} : { title: cut(title, 40) }), text: t, ...o, ...(i ? { pics: null } : {}) })); }
}
const clean = (d) => { for (const k in d) if (k.startsWith('p_')) for (const f in d[k]) if (d[k][f] == null) delete d[k][f]; return d; };
/** 封面用的照片：大家喜歡的、橫的先 */
const front = (photos) => [...photos].sort((a, b) => (b.like || 0) - (a.like || 0) || Number(wide(b)) - Number(wide(a)))[0];
const base = (o) => { const c = front(o.photos); return { from: o.from, to: o.to - 1, names: o.names, who: [...new Set(o.items.map((x) => x.by).filter(Boolean))], cover: { look: 'cloth', c: '#3E5873', ...(c ? { b: c.id, w: c.w, h: c.h } : {}) } }; };

export function layBook(o) {
  const m = new Maker(), of = bucket(o.from, o.to), by = new Map();
  for (const x of [...o.photos.map((p) => ({ p, at: p.at })), ...o.items.map((i) => ({ i, at: Date.parse(i.at) || +i.at }))].sort((a, b) => a.at - b.at)) { const [k, name] = of(x.at); if (!by.has(k)) by.set(k, { name, all: [] }); by.get(k).all.push(x); }
  const n = o.photos.length, things = o.items.length; m.data.p_open = { t: 'open', text: [n ? n + ' 張照片' : '', things ? things + ' 件事' : ''].filter(Boolean).join('，') + '。\n都是那段日子留下來的。' };
  for (const { name, all } of [...by].sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
    const photos = all.filter((x) => x.p).map((x) => x.p), items = all.filter((x) => x.i).map((x) => x.i), a = all[0].at, z = all[all.length - 1].at, say = items.find((x) => x.k === 'memory') || (photos.length > 4 && photos.slice(3).find((p) => p.text && [...p.text].length > 5));
    m.add({ t: 'ch', title: name, when: md(a) === md(z) ? md(a) : md(a) + ' – ' + md(z), ...(say ? { quote: cut(say.k ? firstLine(say) : say.text, 80) } : {}) });
    const pages = photoPages(photos, true), long = items.filter((x) => LONG.has(x.k) && [...String(x.s || '')].length > 24), short = items.filter((x) => !long.includes(x)); pages.splice(0, Math.ceil(pages.length / 2)).forEach((p) => m.add(p));
    for (const x of long) m.words(x.t || (x.k === 'diary' ? '日記' : '共同記憶'), cut(x.s, 1400), { by: x.k === 'diary' ? x.name : null, at: Date.parse(x.at) || +x.at }); pages.forEach((p) => m.add(p));
    for (let i = 0; i < short.length; i += 8) m.add({ t: 'list', title: '一起做過的事', rows: short.slice(i, i + 8).map((x) => [md(Date.parse(x.at) || +x.at), cut(label(x), 44)]) });
  }
  m.data.p_end = { t: 'end', text: '下一本，再一起寫。' }; return clean({ ...base(o), ...m.data });
}
/** AI 草稿 → 頁。照片沒有交給 AI（它只讀到文字），所以照時間分給每一章 */
export function fromDraft(j, o) {
  const m = new Maker(), byId = new Map(o.items.map((x) => [x.id, x])), left = [...o.photos], per = Math.ceil(left.length / j.chapters.length);
  m.data.p_open = { t: 'open', text: j.preface || '' };
  const own = j.chapters.map((c) => c.pick.map((id) => byId.get(id)).filter(Boolean)), shots = j.chapters.map((c) => c.pick.map((id) => o.photos.find((p) => p.id === id)).filter(Boolean)), end = own.map((xs, i) => Math.max(0, ...xs.map((x) => Date.parse(x.at) || +x.at), ...shots[i].map((p) => p.at)));
  for (const p of shots.flat()) if (left.includes(p)) left.splice(left.indexOf(p), 1);
  j.chapters.forEach((c, i) => {
    let mine = i === j.chapters.length - 1 ? left.splice(0) : end[i] ? left.filter((p) => p.at <= end[i] + 864e5).slice(0, 14) : left.slice(0, per); for (const p of mine) if (left.includes(p)) left.splice(left.indexOf(p), 1); mine = [...new Set([...shots[i], ...mine])].sort((a, b) => a.at - b.at);
    const from = c.quote && own[i].find((x) => (label(x) + x.s).includes(c.quote)); m.add({ t: 'ch', title: cut(c.title, 24), when: c.when, ...(c.quote ? { quote: c.quote, by: from?.name } : {}) }); m.words('', c.text); photoPages(mine, true).forEach((p) => m.add(p));
    if (own[i].length > 2) m.add({ t: 'list', title: '這一章的事', rows: own[i].slice(0, 8).map((x) => [md(Date.parse(x.at) || +x.at), cut(label(x), 44)]) });
  });
  m.data.p_end = { t: 'end', text: j.ending || '' }; return clean({ ...base(o), sub: cut(j.sub, 40), ...m.data });
}
/** 大約幾頁（還沒排之前給人看的數字） */
export const guess = (o) => { try { return layBook(o).order.length + 4; } catch { return 0; } };
