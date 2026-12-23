// 剪藏的資料。一份剪藏就是一個 clip：文章的區塊、畫線、翻譯、讀到哪裡都在它自己身上。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO, isDate, dateOf, fmtDate } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { urlKey, hostOf, plainUrl } from './url.mjs';

export const STATE = { new: '還沒讀', reading: '讀到一半', read: '讀過了' };
const texts = new WeakMap();
/** 純文字；同一份內容只算一次 */
export function textOf(clip) { const b = clip?.blocks; if (!Array.isArray(b) || !b.length) return ''; if (!texts.has(b)) texts.set(b, blocksToText(b.filter((x) => x && typeof x === 'object'))); return texts.get(b); }
export const hasText = (clip) => !!clip?.blocks?.length;
/** 大概要讀幾分鐘：中文一分鐘約 400 字，英文約 220 字 */
export function minutesOf(clip) { const t = textOf(clip), zh = (t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length, en = (t.match(/[A-Za-z][A-Za-z'’-]*/g) || []).length; return t ? Math.max(1, Math.round(zh / 400 + en / 220)) : 0; }
export const dayText = (v) => { const d = typeof v === 'string' ? v.slice(0, 10) : ''; return isDate(d) ? fmtDate(d, { week: false }) : ''; };

// 壞掉的資料（同步到一半、舊格式）先補成能用的樣子，整頁才不會打不開。同一筆只補一次
const mended = new WeakMap(), thing = (x) => !!x && typeof x === 'object', only = (v, ok) => (Array.isArray(v) ? (v.every(ok) ? v : v.filter(ok)) : []);
export function mendClip(o) { if (o?.kind !== 'webclip' && o?.kind !== 'tabset') return o; if (!mended.has(o)) { const out = { ...o, blocks: only(o.blocks, thing), marks: only(o.marks, (m) => thing(m) && typeof m.text === 'string'), tags: only(o.tags, (t) => typeof t === 'string'), trans: thing(o.trans) && thing(o.trans.items) ? o.trans : null, ...(o.kind === 'tabset' ? { urls: only(o.urls, (u) => thing(u) && typeof u.url === 'string') } : null) }; for (const k of ['title', 'url', 'site', 'byline', 'excerpt', 'published', 'lang']) if (typeof o[k] !== 'string') out[k] = o[k] == null ? '' : String(o[k]); mended.set(o, out); } return mended.get(o); }
export const lookClip = (id) => mendClip(store.get(id));
export const clips = () => store.all('webclip').map(mendClip).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export const unread = () => clips().filter((c) => c.state !== 'read');
export function findClip(url) { if (!url) return null; const k = urlKey(url); return mendClip(store.all('webclip').find((c) => typeof c.url === 'string' && c.url && !c.part && urlKey(c.url) === k)) || null; }

const str = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** 補齊欄位、收掉太長的東西。資料可能來自別的網頁，不相信它的格式 */
export function shape(d = {}) {
  const url = d.url ? plainUrl(d.url) : '', day = String(d.published || '');
  return { title: str(d.title, 300) || hostOf(url) || '沒有標題的網頁', url, site: str(d.site, 80) || hostOf(url), byline: str(d.byline, 200), published: /^\d{4}-\d{2}-\d{2}/.test(day) ? day.slice(0, 10) : '', lang: str(d.lang, 20), excerpt: str(d.excerpt, 300) || str(blocksToText((d.blocks || []).slice(0, 6)), 160), cover: d.cover || null, blocks: Array.isArray(d.blocks) ? d.blocks : [], part: !!d.part, via: str(d.via, 20), marks: Array.isArray(d.marks) ? d.marks : [], tags: [...new Set((d.tags || []).map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean))] };
}
/** 存一份新的 → clip。同一頁已經有的時候由呼叫的人先決定要更新還是另存 */
export const addClip = (data, opts) => store.create('webclip', { ...shape(data), state: 'new', ...(data.sample ? { sample: true } : null) }, { label: '剪下網頁', ...opts });
/** 用新抓到的內容換掉舊的，畫線、標籤、進度都留著；這次在原網頁新畫的也加進來 */
export function refreshClip(id, data) { const old = mendClip(store.peek(id)), n = shape(data), have = new Set(old.marks.map((m) => m.text)), marks = [...old.marks, ...n.marks.filter((m) => !have.has(m.text))]; return store.update(id, { title: n.title || old.title, site: n.site || old.site, byline: n.byline || old.byline, published: n.published || old.published, lang: n.lang || old.lang, excerpt: n.excerpt || old.excerpt, cover: n.cover || old.cover, blocks: n.blocks, marks, trans: null, via: n.via || old.via, gotAt: nowISO() }, { label: '更新剪藏的內容' }); }
export const setState = (ids, state) => store.updateMany([].concat(ids), () => ({ state, readAt: state === 'read' ? nowISO() : null, ...(state === 'new' ? { progress: 0 } : null) }), { label: state === 'read' ? '標成讀過了' : '放回還沒讀' });
/** 讀到哪裡：不算一步復原，也不動「修改時間」 */
export function keepPlace(id, progress) { const c = store.peek(id); if (!c || Math.abs((c.progress || 0) - progress) < 0.01) return; store.update(id, { progress, ...(c.state === 'new' && progress > 0.03 ? { state: 'reading' } : null) }, { undo: false, keepTime: true }); }

// ---------- 畫線 ----------
export function addMark(id, { from, to, text, color = 'cheese', type = 'highlight', note = '' }) { const m = { id: 'm_' + shortId(8), from, to, text, color, type, note, at: nowISO() }; store.update(id, (c) => ({ marks: [...(c.marks || []), m] }), { label: '畫線' }); return m.id; }
export const setMark = (id, mid, patch, label = '改畫線') => store.update(id, (c) => ({ marks: c.marks.map((m) => (m.id === mid ? { ...m, ...patch } : m)) }), { label, merge: patch.note !== undefined ? 'note-' + mid : undefined });
export const dropMark = (id, mid) => store.update(id, (c) => ({ marks: c.marks.filter((m) => m.id !== mid) }), { label: '刪掉畫線' });
export const allMarks = () => clips().flatMap((c) => (c.marks || []).map((m) => ({ ...m, clip: c }))).sort((a, b) => (a.at < b.at ? 1 : -1));

// ---------- 分頁組 ----------
export const tabsets = () => store.all('tabset').map(mendClip).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export const addTabset = ({ title, urls, note = '' }) => store.create('tabset', { title: str(title, 120) || `${fmtDate(dateOf(nowISO()), { week: false })}的分頁`, urls: urls.map((x) => ({ url: x.url, title: str(x.title, 200) })), note }, { label: '存一組分頁' });

export const viewOf = () => settings.get('clipper.view', 'list');
