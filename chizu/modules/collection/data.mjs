// 收藏的存取與動作：每一種架子是一個資料庫，加一集、換狀態、評分、借出都從這裡走，才會一起記時間、能復原。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { foldText } from '../../core/find.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { SHAPES, SHELVES, STATES, TONE } from './kinds.mjs';

const NONE = [], made = new Map();
/** 自己開的架子：種類的設定存在那個資料庫的 custom 裡 */
const customs = () => store.all('collection').filter((c) => c.system === 'collection' && c.custom && !c.archived);
function fromCustom(c) { const k = c.custom; return { id: c.part, name: c.title, icon: c.icon || 'bookmark', color: c.color || 'cheese', shape: k.shape || 'poster', ratio: SHAPES.find((s) => s.v === k.shape)?.ratio || 0.675, by: k.by || '作者', unit: k.unit || '', words: { ...SHELVES[0].words, ...k.words }, logs: k.logs || ['notes'], style: 'stars', custom: true, book: c.id }; }
export const shelves = ({ hidden = false } = {}) => { const off = settings.get('collection.hide', NONE); return [...SHELVES, ...customs().map(fromCustom)].filter((s) => hidden || !off.includes(s.id)); };
export const shelfOf = (id) => SHELVES.find((s) => s.id === id) || customs().filter((c) => c.part === id).map(fromCustom)[0] || null;

const fieldsOf = (s) => [
  ...(s.flat ? NONE : [field('state', '狀態', 'select', { options: STATES.map((k) => option(k, s.words[k], TONE[k])) }), field('score', '評分（滿分 100）', 'number')]), field('creator', s.by, 'text'), field('year', '年份', 'number'), ...(s.unit ? [field('at', `到第幾${s.unit}`, 'number'), field('total', `總共幾${s.unit}`, 'number')] : NONE),
  ...(s.id === 'anime' ? [field('firstAir', '首播日', 'date'), field('airTime', '幾點更新', 'text'), field('remind', '更新時提醒', 'check')] : NONE), ...(s.id === 'game' ? [field('platform', '平台', 'text')] : NONE), ...(s.id === 'book' ? [field('isbn', 'ISBN', 'text')] : NONE), field('startedAt', '開始', 'date'), field('doneAt', s.words.done, 'date'), field('review', '心得', 'longtext'), field('photo', '封面', 'image'), field('place', '放在哪裡', 'text'), field('lentTo', '借給誰', 'text'), field('lentAt', '借出日期', 'date'), field('url', '網址', 'url')
];
export function bookOf(part) {
  if (made.has(part)) return made.get(part); const s = shelfOf(part); if (!s) return null;
  const b = defineBook({ system: 'collection', part, title: s.name, icon: s.icon, color: s.color, home: '#/collection/' + part, fields: fieldsOf(s), views: [{ id: 'all', type: 'table', name: '全部' }, ...(s.flat ? NONE : [{ id: 'board', type: 'board', name: '看板', groupBy: 'state' }])] }); made.set(part, b); return b;
}
const mark = (rows, part) => { for (const r of rows) r.part = part; return rows; };
export const itemsOf = (part) => mark(bookOf(part)?.all() || NONE, part);
export const everything = () => shelves({ hidden: true }).flatMap((s) => itemsOf(s.id));
export function itemOf(id) { const r = store.get(id), c = r && store.peek(r.collectionId); if (c?.system !== 'collection') return null; const x = bookOf(c.part)?.get(id); if (x) x.part = c.part; return x; }
export const doing = () => everything().filter((x) => x.state === 'doing').sort((a, b) => (a.raw.updatedAt < b.raw.updatedAt ? 1 : -1));
const plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s《》「」『』:：,，.。!！?？~～\-—・·]/g, '');
export const sameTitle = (a, b) => plain(a) === plain(b);
export const findSame = (title, part) => (part ? itemsOf(part) : everything()).find((x) => sameTitle(x.title, title)) || null;
const squash = (t) => foldText(String(t || '')).replace(/\s/g, '');
const works = () => shelves({ hidden: true }).filter((s) => !s.flat).flatMap((s) => itemsOf(s.id));
/** 說的是哪一件：一模一樣的只給那一件；不然找名稱包含的，剛好有一件正在看就是它。回傳 0 件、1 件或好幾件 */
export function like(title, among = works()) {
  const exact = among.find((x) => sameTitle(x.title, title)); if (exact) return [exact]; const q = squash(title); if (!q) return NONE;
  const hit = among.filter((x) => { const n = squash(x.title); return n.includes(q) || (q.length > 2 && n.length > 1 && q.includes(n)); }), live = hit.filter((x) => x.state === 'doing'); return live.length === 1 ? live : hit;
}

const num = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? null : +v);
export function add(part, { title, state = 'want', ...more }, opts = {}) {
  const T = today(), name = String(title || '').trim(); if (!name) throw new Error('先寫名稱'); const s = shelfOf(part); if (!s) throw new Error('沒有這個架子'); if (s.flat) { state = 'done'; more.doneAt = null; }
  const x = bookOf(part).add({ title: name, state, ...(state === 'doing' && { startedAt: more.startedAt || T }), ...(state === 'done' && !('doneAt' in more) && { doneAt: T }), ...more, ...(s.unit && state === 'done' && more.total && !more.at && { at: more.total }) }, { label: `收藏「${name}」`, ...opts }); x.part = part; return x;
}
export const save = (x, patch, label, opts) => bookOf(x.part).save(x.id, patch, { label: label || `修改「${x.title}」`, ...opts });
export function setState(x, state) {
  const T = today(), p = { state }; if (state === 'doing') { if (x.state === 'done') { p.startedAt = T; p.at = shelfOf(x.part).unit === '小時' ? x.at : 0; p.doneAt = null; if (x.doneAt) p.times = [...(x.times || NONE), { id: shortId(), date: x.doneAt, note: '' }]; } else if (!x.startedAt) p.startedAt = T; }
  if (state === 'done') { p.doneAt = T; if (x.total && shelfOf(x.part).unit !== '小時') p.at = x.total; } return save(x, p, `「${x.title}」${shelfOf(x.part).words[state]}`);
}
/** 進度改成 at；看到最後一集自動算看完。每天到哪裡記一筆，年度報告和統計才有得算 */
export function setAt(x, at, label) {
  const s = shelfOf(x.part), T = today(), n = Math.max(0, num(at) ?? 0), v = x.total && s.unit !== '小時' ? Math.min(x.total, n) : n, end = !!x.total && s.unit !== '小時' && v >= x.total, log = [...(x.log || NONE).filter((l) => l[0] !== T), [T, v]].slice(-400);
  return save(x, { at: v, log, ...(end ? { state: 'done', doneAt: T } : x.state !== 'doing' && v > 0 ? { state: 'doing' } : {}), ...(!x.startedAt && { startedAt: T }) }, label || `「${x.title}」到第 ${v} ${s.unit || '集'}`, { merge: 'at-' + x.id });
}
export const step = (x, n = 1) => setAt(x, (x.at || 0) + n);
export const rate = (x, score) => save(x, { score }, score === null ? '拿掉評分' : `幫「${x.title}」評分`, { merge: 'score-' + x.id });
export const lend = (x, who) => save(x, { lentTo: who, lentAt: today() }, `「${x.title}」借給${who}`);
export const giveBack = (x) => save(x, { lentTo: '', lentAt: null }, `「${x.title}」還回來了`);
export const remove = (x) => bookOf(x.part).drop(x.id, `刪除「${x.title}」`);
export const lentOut = () => everything().filter((x) => x.lentTo);

export function newShelf({ title, icon = 'bookmark', color = 'cheese', shape = 'poster', by = '作者', unit = '' }) {
  const part = 'x' + shortId(8), c = store.create('collection', { title: title.trim(), system: 'collection', part, icon, color, home: '#/collection/' + part, custom: { shape, by, unit, logs: ['notes'] }, fields: [], views: [{ id: 'all', type: 'table', name: '全部' }] }, { label: `新增「${title}」架子` }); bookOf(part).ensure(); return store.peek(c.id);
}
/** 一行進度：37 / 50 話、讀到 120 頁、42 小時 */
export function progressText(x, s = shelfOf(x.part)) { if (!s?.unit) return ''; const at = x.at || 0; if (s.unit === '小時') return at ? `${at} 小時` : ''; return x.total ? `${at} / ${x.total} ${s.unit}` : at ? `第 ${at} ${s.unit}` : ''; }
export const lastOf = (x) => x.doneAt || x.startedAt || (x.createdAt || '').slice(0, 10);
export const SORTS = [{ v: 'recent', label: '最近的在前' }, { v: 'score', label: '分數高的在前' }, { v: 'title', label: '照名稱' }, { v: 'year', label: '照年份' }];
export function sorted(list, by = 'recent') { const c = { recent: (a, b) => (lastOf(a) < lastOf(b) ? 1 : lastOf(a) > lastOf(b) ? -1 : a.createdAt < b.createdAt ? 1 : -1), score: (a, b) => (b.score ?? -1) - (a.score ?? -1), title: (a, b) => a.title.localeCompare(b.title, 'zh-Hant', { numeric: true }), year: (a, b) => (b.year || 0) - (a.year || 0) }[by]; return [...list].sort(c); }
