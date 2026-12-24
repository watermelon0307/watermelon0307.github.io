// 模板：把一個東西連同裡面的東西存成樣子。用的時候換新編號、日期往後推、{{空格}} 問過再填。
import { store } from '../../core/store.mjs';
import { titleOf, kindInfo, routeOf } from '../../core/registry.mjs';
import { newId, shortId } from '../../core/id.mjs';
import { today, addDays, diffDays, nowISO, hm, weekday, WEEK } from '../../core/time.mjs';

export const CAN = new Set(['note', 'project', 'task', 'event', 'habit', 'folder', 'collection', 'deck', 'journal', 'goal', 'flow', 'space', 'sticky', 'record']);
const DROP = ['version', 'createdAt', 'updatedAt', 'syncStatus', 'deletedAt', 'pinned', 'spaceId', 'sample', 'archived', 'locked', 'source', 'frontmatter'];
const RESET = { task: { status: 'todo', doneAt: null, doneLog: [], spentMinutes: 0, plannedAt: null }, habit: { logs: {}, paused: false }, project: { status: 'active', doneAt: null }, event: { status: 'scheduled', exceptionDates: [], overrides: {}, extraDates: [] }, card: { due: null, srs: null } };
const DATE = /^\d{4}-\d{2}-\d{2}(?=$|T)/, VAR = /\{\{\s*([^{}|]{1,24}?)\s*(?:\|([^{}]*))?\}\}/g;
export const AUTO = { 今天: (d) => d, 日期: (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, 年: (d) => d.slice(0, 4), 月: (d) => String(+d.slice(5, 7)), 星期: (d) => '星期' + WEEK[weekday(d) % 7], 時間: () => hm(new Date()) };
const deep = (v, fn, k) => (typeof v === 'string' ? fn(v, k) : Array.isArray(v) ? v.map((x) => deep(x, fn, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, deep(b, fn, a)])) : v);
const undone = (v) => (Array.isArray(v) ? v.map(undone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, (k === 'checked' || k === 'done') && x === true && !('color' in v && k === 'done') ? false : undone(x)])) : v);

/** 裡面有什麼：專案的待辦、資料夾的筆記、資料庫的資料… */
export function inside(o) {
  const all = (kind, fn) => store.all(kind, { archived: true }).filter((x) => !x.secret && fn(x)), kids = (t) => all('task', (x) => x.parentId === t.id).flatMap((x) => [x, ...kids(x)]);
  if (o.kind === 'project') return all('task', (t) => t.projectId === o.id && t.status !== 'cancelled'); if (o.kind === 'task') return kids(o); if (o.kind === 'deck') return all('card', (c) => c.deckId === o.id); if (o.kind === 'collection') return all('record', (r) => r.collectionId === o.id);
  if (o.kind === 'folder') { const fs = [o], out = []; for (const f of fs) for (const x of all('folder', (y) => y.parentId === f.id)) { fs.push(x); out.push(x); } return [...out, ...all('note', (n) => fs.some((f) => f.id === n.folderId))]; } return [];
}
export const canMake = (o) => !!o && CAN.has(o.kind) && !o.secret;
/** 空格的名字（自動會填的不算）。自動化裡的 {{}} 是算式，不當空格 */
export function blanks(items) { const out = new Map(); for (const o of items) if (o.kind !== 'flow') deep(o, (s) => { for (const m of s.matchAll(VAR)) if (!AUTO[m[1]]) out.set(m[1], m[2] ?? out.get(m[1]) ?? ''); return s; }); return [...out].map(([name, def]) => ({ name, def })); }
function clean(o, ids) { const d = undone(structuredClone(o)); for (const k of DROP) delete d[k]; Object.assign(d, structuredClone(RESET[o.kind] || {})); d.links = (d.links || []).filter((l) => ids.has(l.to)); for (const k of ['projectId', 'folderId', 'parentId', 'goalId', 'wallId', 'taskId']) if (d[k] && !ids.has(d[k])) d[k] = null; if (d.marks && o.kind === 'project') d.marks = d.marks.map((m) => ({ ...m, done: false })); return d; }
const firstDate = (items) => { let min = null; for (const o of items) deep(o, (s) => { if (DATE.test(s)) { const x = s.slice(0, 10); if (!min || x < min) min = x; } return s; }); return min; };
export function saveAs(o, { title, desc = '', deep: all = true, id } = {}) {
  const raw = [o, ...(all ? inside(o) : [])], ids = new Set(raw.map((x) => x.id)), items = raw.map((x) => clean(x, ids)), data = { title: title || titleOf(o), desc, icon: o.icon || null, color: o.color || null, of: o.kind, root: o.id, items, base: firstDate(items) };
  return id && store.has(id) ? store.update(id, data, { label: `更新模板「${data.title}」` }) : store.create('template', { ...data, uses: 0, usedAt: null }, { label: `存成模板「${data.title}」` });
}
/** 照模板做一份 → 最上面那個物件。date：從哪天開始；values：{ 空格: 內容 } */
export function use(t, { title, date, values = {} } = {}) {
  const from = date || today(), shift = t.base ? diffDays(t.base, from) : 0, map = new Map(t.items.map((o) => [o.id, newId(o.kind)])), key = [...map.keys()].join('|'), re = key && new RegExp(key.replace(/[^\w|]/g, '\\$&'), 'g'), flow = t.of === 'flow';
  const fix = (s, k) => { if (map.has(s)) return map.get(s); if (t.base && DATE.test(s) && k !== 'title') return addDays(s.slice(0, 10), shift) + s.slice(10); let r = s; if (!flow && s.includes('{{')) r = r.replace(VAR, (m, n, def) => (AUTO[n] ? AUTO[n](from) : values[n] || def || (n in values ? '' : m))); return re && r.length > 20 ? r.replace(re, (m) => map.get(m)) : r; };
  return store.tx(`用模板「${t.title}」`, () => { let top = null; for (const raw of t.items) { const o = deep(raw, fix); o.id = map.get(raw.id); if (raw.id === t.root) { if (title) o.title = title; o.fromTemplate = t.id; } if (raw.kind === 'journal') o.date = from; const n = store.create(raw.kind, o); if (raw.id === t.root) top = n; } if (store.has(t.id)) store.update(t.id, { uses: (t.uses || 0) + 1, usedAt: nowISO() }, { keepTime: true }); return top || null; });
}
export const nameIn = (t, values, date) => deep(t.items.find((o) => o.id === t.root)?.title || t.title, (s) => s.replace(VAR, (m, n, def) => (AUTO[n] ? AUTO[n](date || today()) : values?.[n] || def || (values && n in values ? '' : `〔${n}〕`))));
/** 「1 個專案、6 件待辦」 */
const UNIT = { note: '篇', task: '件', habit: '個', event: '個', record: '筆', card: '張' };
export const sumOf = (t) => { const m = new Map(); for (const o of t.items) m.set(o.kind, (m.get(o.kind) || 0) + 1); return [...m].map(([k, n]) => `${n} ${UNIT[k] || '個'}${kindInfo(k).name}`).join('、'); };
/** 幾個平行的東西（四個習慣），沒有誰裝著誰 */
export const siblings = (t) => t.items.length > 1 && t.items.every((o) => o.kind === t.of && !o.parentId);
export const mine = () => store.all('template').slice().sort((a, b) => (Date.parse(b.usedAt || b.updatedAt) || 0) - (Date.parse(a.usedAt || a.updatedAt) || 0));
export const goOf = (o) => (o?.kind === 'folder' || routeOf(o) ? routeOf(o) : null);

/** 帶著走：一個 JSON 檔 */
export const packOf = (l) => JSON.stringify({ app: 'chizu', type: 'templates', format: 1, templates: l.map(({ title, desc, icon, color, of, root, items, base }) => ({ title, desc, icon, color, of, root, items, base })) }, null, 1);
export function readPack(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('這個檔案讀不懂。'); } if (j?.app !== 'chizu' || j.type !== 'templates' || !Array.isArray(j.templates)) throw new Error('這不是芝芝的模板檔。');
  return j.templates.filter((t) => t && CAN.has(t.of) && Array.isArray(t.items) && t.items.length && t.items.every((o) => o && typeof o.id === 'string' && /^[\w-]+$/.test(o.id) && (CAN.has(o.kind) || o.kind === 'card')) && t.items.some((o) => o.id === t.root)).map((t) => ({ title: String(t.title || '模板').slice(0, 120), desc: String(t.desc || '').slice(0, 300), icon: typeof t.icon === 'string' ? t.icon : null, color: typeof t.color === 'string' ? t.color : null, of: t.of, root: t.root, items: t.items.map((o) => (o.kind === 'flow' ? { ...o, enabled: false } : o)), base: DATE.test(t.base || '') ? t.base : null }));
}
export const addPack = (l) => store.tx(`加進 ${l.length} 個模板`, () => l.map((t) => store.create('template', { ...t, uses: 0, usedAt: null })));
export const tid = (kind) => `${kind}_x${shortId(8)}`;
