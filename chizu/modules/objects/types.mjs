// 物件的種類：內建的對應到各模組已經有的資料，書、作品、物品和自訂的種類放在自己的資料庫裡（collection.system＝'objects'）。
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, modules, isOn } from '../../core/registry.mjs';

const F = (id, name, type, more) => ({ id, name, type, ...more }), O = (list) => list.map(([id, name, color, done]) => ({ id, name, color, ...(done && { done: true }) }));
export const TYPES = [
  { key: 'person', name: '人物', icon: 'user', tint: 'sea', kinds: ['person'], home: '#/contacts', ask: '叫什麼名字' },
  { key: 'place', name: '地點', icon: 'map-pin', tint: 'matcha', kinds: ['place'], ask: '哪裡' },
  { key: 'book', name: '書', icon: 'book', tint: 'caramel', kinds: ['book'], systems: ['reader'], ask: '書名', fields: () => [F('author', '作者', 'text'), F('state', '讀到哪', 'status', { options: O([['want', '想讀', 'gray'], ['reading', '在讀', 'cheese'], ['read', '讀完了', 'matcha', true]]) }), F('stars', '喜歡程度', 'rating', { max: 5 }), F('started', '開始讀', 'date'), F('finished', '讀完', 'date'), F('publisher', '出版社', 'text'), F('isbn', 'ISBN', 'text'), F('note', '備註', 'longtext')] },
  { key: 'work', name: '作品', icon: 'palette', tint: 'strawberry', kinds: ['work'], systems: ['gallery', 'creator'], ask: '作品名稱', fields: () => [F('medium', '形式', 'select', { options: O([['art', '繪畫', 'strawberry'], ['anim', '動畫', 'taro'], ['model', '3D', 'sea'], ['game', '遊戲', 'matcha'], ['film', '影片', 'cocoa'], ['music', '音樂', 'caramel'], ['text', '文字', 'cheese'], ['code', '程式', 'gray']]) }), F('state', '進度', 'status', { options: O([['idea', '構想', 'gray'], ['doing', '進行中', 'cheese'], ['done', '完成', 'matcha', true]]) }), F('version', '版本', 'text'), F('made', '完成日', 'date'), F('url', '網址', 'url'), F('note', '備註', 'longtext')] },
  { key: 'project', name: '專案', icon: 'kanban', tint: 'cheese', kinds: ['project'], home: '#/projects', module: 'projects', ask: '專案名稱' },
  { key: 'course', name: '課程', icon: 'graduation-cap', tint: 'taro', kinds: ['course'], home: '#/academy', module: 'academy', ask: '課名' },
  { key: 'idea', name: '靈感', icon: 'lightbulb', tint: 'cheese', kinds: ['idea'], home: '#/bottle', module: 'bottle', ask: '想到什麼' },
  { key: 'event', name: '事件', icon: 'calendar-star', tint: 'sea', kinds: ['event', 'gathering'], ask: '發生什麼事' },
  { key: 'item', name: '物品', icon: 'package', tint: 'cocoa', kinds: ['item'], systems: ['things'], ask: '什麼東西', fields: () => [F('keep', '收在哪', 'text'), F('bought', '哪天買的', 'date'), F('price', '價錢', 'currency', { currency: 'TWD' }), F('warranty', '保固到', 'date'), F('shop', '在哪買的', 'text'), F('serial', '序號', 'text'), F('note', '備註', 'longtext')] }
];
const BY_KEY = new Map(TYPES.map((t) => [t.key, t]));
/** 別的模組有專屬的種類（例如書櫃的書）就用它的，沒有才用這裡的資料庫 */
const ownKind = (t) => t.kinds.find((k) => kinds.has(k)) || null;
export const setsOf = () => store.all('collection').filter((c) => c.system === 'objects');
const setFor = (t) => store.all('collection').find((c) => (c.system === 'objects' && c.otype === t.key) || t.systems?.includes(c.system)) || null;
export const customTypes = () => setsOf().filter((c) => !c.otype).sort((a, b) => (a.order || 0) - (b.order || 0));
const fromSet = (c) => ({ key: c.id, name: c.title, icon: c.icon || 'cube', tint: c.color || 'taro', custom: true, set: c, ask: '名稱', nav: !!c.inNav });

/** 種類代號（內建的 key 或自訂種類的 id）→ 種類 */
export const typeInfo = (key) => { const t = BY_KEY.get(key); if (t) return { ...t, kind: ownKind(t), set: ownKind(t) ? null : setFor(t) }; const c = key && store.get(key); return c?.kind === 'collection' ? fromSet(c) : null; };
export const typeList = () => [...TYPES.filter((t) => ownKind(t) || t.fields).filter((t) => !t.module || isOn(t.module)).map((t) => typeInfo(t.key)), ...customTypes().map(fromSet)];
/** 一個物件是哪一種 */
export function typeKey(o) {
  if (!o) return ''; if (o.kind === 'record') { const c = store.peek(o.collectionId); return c?.otype || TYPES.find((t) => t.systems?.includes(c?.system))?.key || (c?.system === 'objects' ? c.id : 'other'); }
  return TYPES.find((t) => t.kinds.includes(o.kind))?.key || 'other';
}
export const itemsOf = (t) => (t.kind ? t.kinds.flatMap((k) => store.all(k)) : t.set ? store.all('record').filter((r) => r.collectionId === t.set.id) : []);
export const homeOf = (t) => (t.home && (!t.module || modules.has(t.module)) ? t.home : `#/objects/type/${t.key}`);

/** 書、作品、物品的資料庫：第一次用到才建立 */
export function ensureSet(t) {
  if (t.set) return t.set; const def = BY_KEY.get(t.key); if (!def?.fields) return null; const had = setFor(def); if (had) return had;
  return store.create('collection', { title: def.name, system: 'objects', otype: def.key, home: '#/objects/type/' + def.key, icon: def.icon, color: def.tint, titleName: def.key === 'book' ? '書名' : '名稱', fields: def.fields(), views: [{ id: 'all', type: 'gallery', name: '圖庫', sort: [], filter: { op: 'and', rules: [] }, show: [], cover: 'cover', opts: {} }] }, { undo: false });
}
/** 建一種自己的物件 */
export function makeType({ title, icon = 'cube', color = 'taro', fields = [], inNav = false, desc = '' }) {
  const n = customTypes().length + 1, c = store.create('collection', { title: title.trim(), system: 'objects', icon, color, desc, inNav, order: n * 1000, fields, views: [{ id: 'all', type: 'gallery', name: '圖庫', sort: [], filter: { op: 'and', rules: [] }, show: fields.slice(0, 2).map((f) => f.id), cover: 'cover', opts: {} }] }, { label: `新的種類「${title.trim()}」` });
  store.update(c.id, { home: '#/objects/type/' + c.id }, { undo: false }); return store.peek(c.id);
}
const defaultsFor = (kind, title) => { const now = new Date(), next = new Date(now.getTime() + 36e5); if (kind === 'event') { const iso = (d) => d.toISOString(); return { startAt: iso(now), endAt: iso(next), allDay: false, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }; } return kind === 'idea' ? { content: title } : {}; };
/** 建一個物件。type 是種類代號；props 是欄位的值（可以用欄位名稱或 id） */
export function createObject({ type, title, props = {}, cover = null, tags = [], links = [], note = '' }) {
  const t = typeInfo(type); if (!t) throw new Error('沒有這個種類'); const name = String(title || '').trim(); if (!name) throw new Error('還沒有名稱');
  if (t.kind) return store.create(t.kind, { title: name, ...defaultsFor(t.kind, name), ...props, ...(note && { note }), ...(cover && { [t.kind === 'person' ? 'avatar' : 'cover']: cover }), tags, links }, { label: `新增${t.name}「${name}」` });
  return store.tx(`新增${t.name}「${name}」`, () => { const set = ensureSet(t), values = {}; for (const [k, v] of Object.entries(note ? { ...props, note } : props)) { const f = set.fields.find((x) => x.id === k || x.name === k); if (f && v !== '' && v != null) values[f.id] = ['select', 'status'].includes(f.type) ? f.options?.find((o) => o.id === v || o.name === v)?.id ?? null : v; } return store.create('record', { title: name, collectionId: set.id, home: '#/objects', icon: null, cover, tags, links, props: values, order: Date.now() }); });
}
// 欄位裡選到的人物和關聯：也算是兩個物件之間的關係
const refFields = (r) => (store.peek(r.collectionId)?.fields || []).filter((f) => f.type === 'person' || f.type === 'relation'), idsIn = (v) => [].concat(v ?? []).filter((x) => typeof x === 'string' && x.includes('_'));
export const refsOf = (o) => (o.kind === 'record' ? refFields(o).flatMap((f) => idsIn(o.props?.[f.id]).map((to) => ({ to, rel: f.name }))) : []);
export const refsInto = (id) => store.all('record').flatMap((r) => refsOf(r).filter((x) => x.to === id).map((x) => ({ from: r, link: { to: id, rel: x.rel, back: '' } })));
export const picOf = (o) => o?.avatar || o?.cover || (o?.kind === 'media' && (o.mediaType === 'image' ? o.blobId || o.url : o.cover)) || o?.photos?.[0]?.blobId || (typeof o?.photos?.[0] === 'string' ? o.photos[0] : null) || null;
/** 起點：給自訂種類參考的幾種樣子 */
export const STARTERS = [
  { title: '遊戲角色', icon: 'sword', color: 'taro', fields: [F('f_role', '定位', 'text'), F('f_state', '進度', 'status', { options: O([['idea', '構想', 'gray'], ['doing', '製作中', 'cheese'], ['done', '完成', 'matcha', true]]) }), F('f_skill', '技能設計', 'longtext'), F('f_story', '劇情', 'longtext'), F('f_art', '立繪', 'image'), F('f_model', '3D 模型', 'file'), F('f_mocap', '動捕影片', 'file'), F('f_tasks', '開發任務', 'relation', { relation: { kind: 'task', many: true } })] },
  { title: '餐廳', icon: 'fork-knife', color: 'strawberry', fields: [F('f_place', '在哪裡', 'location'), F('f_must', '必點', 'text'), F('f_star', '喜歡程度', 'rating', { max: 5 }), F('f_with', '跟誰去', 'person', { many: true }), F('f_note', '備註', 'longtext')] },
  { title: '植物', icon: 'plant', color: 'matcha', fields: [F('f_from', '哪天帶回家', 'date'), F('f_water', '幾天澆一次水', 'number'), F('f_spot', '放在哪', 'text'), F('f_note', '照顧筆記', 'longtext')] },
  { title: '展覽', icon: 'ticket', color: 'caramel', fields: [F('f_date', '哪天去', 'date'), F('f_place', '展場', 'location'), F('f_with', '跟誰去', 'person', { many: true }), F('f_star', '喜歡程度', 'rating', { max: 5 }), F('f_note', '心得', 'longtext')] }
];
