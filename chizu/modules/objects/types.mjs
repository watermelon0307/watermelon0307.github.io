// 物件的種類：內建的對應到各模組已經有的資料，書、作品、物品和自訂的種類放在自己的資料庫裡（collection.system＝'objects'）。
// 書和物品有專門的模組時就用它的：hub 是那個模組的資料庫（新增也放進去，模組關掉才用自己的），also 是別的模組裡也算這一種的（電子書、創作工坊的作品）。
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, modules, isOn, routeOf, titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';

const F = (id, name, type, more) => ({ id, name, type, ...more }), O = (list) => list.map(([id, name, color, done]) => ({ id, name, color, ...(done && { done: true }) }));
export const TYPES = [
  { key: 'person', name: '人物', icon: 'user', tint: 'sea', kinds: ['person'], home: '#/contacts', ask: '叫什麼名字' },
  { key: 'place', name: '地點', icon: 'map-pin', tint: 'matcha', kinds: ['place'], ask: '哪裡' },
  { key: 'book', name: '書', icon: 'book', tint: 'caramel', kinds: [], hub: { module: 'collection', part: 'book', make: () => import('../collection/data.mjs').then((m) => ({ title, own, props, note, cover, tags, links }) => m.add('book', { title, state: { reading: 'doing', read: 'done' }[own.state] || 'want', ...(own.author && { creator: own.author }), ...(own.stars && { score: own.stars * 20 }), ...(own.started && { startedAt: own.started }), ...(own.finished && { doneAt: own.finished }), ...valuesOf(m.bookOf('book').fields, props), ...(note && { review: note }), ...(cover && { photo: [{ blobId: cover }] }), tags, links })) }, also: [{ kind: 'book', module: 'reader' }], ask: '書名', fields: () => [F('author', '作者', 'text'), F('state', '讀到哪', 'status', { options: O([['want', '想讀', 'gray'], ['reading', '在讀', 'cheese'], ['read', '讀完了', 'matcha', true]]) }), F('stars', '喜歡程度', 'rating', { max: 5 }), F('started', '開始讀', 'date'), F('finished', '讀完', 'date'), F('publisher', '出版社', 'text'), F('isbn', 'ISBN', 'text'), F('note', '備註', 'longtext')] },
  { key: 'work', name: '作品', icon: 'palette', tint: 'strawberry', kinds: [], also: [{ kind: 'project', module: 'creator', test: (o) => !!o.work, route: (o) => '#/creator/w/' + o.id }], ask: '作品名稱', fields: () => [F('medium', '形式', 'select', { options: O([['art', '繪畫', 'strawberry'], ['anim', '動畫', 'taro'], ['model', '3D', 'sea'], ['game', '遊戲', 'matcha'], ['film', '影片', 'cocoa'], ['music', '音樂', 'caramel'], ['text', '文字', 'cheese'], ['code', '程式', 'gray']]) }), F('state', '進度', 'status', { options: O([['idea', '構想', 'gray'], ['doing', '進行中', 'cheese'], ['done', '完成', 'matcha', true]]) }), F('version', '版本', 'text'), F('made', '完成日', 'date'), F('url', '網址', 'url'), F('note', '備註', 'longtext')] },
  { key: 'project', name: '專案', icon: 'kanban', tint: 'cheese', kinds: ['project'], home: '#/projects', module: 'projects', ask: '專案名稱' },
  { key: 'course', name: '課程', icon: 'graduation-cap', tint: 'taro', kinds: ['course'], home: '#/academy', module: 'academy', ask: '課名' },
  { key: 'idea', name: '靈感', icon: 'lightbulb', tint: 'cheese', kinds: ['idea'], home: '#/bottle', module: 'bottle', ask: '想到什麼' },
  { key: 'event', name: '事件', icon: 'calendar-star', tint: 'sea', kinds: ['event', 'gathering'], ask: '發生什麼事' },
  { key: 'item', name: '物品', icon: 'package', tint: 'cocoa', kinds: [], hub: { module: 'things', part: 'thing', make: () => import('../things/data.mjs').then((m) => ({ title, own, props, note, cover, tags, links }) => { const at = own.keep && m.ensurePlace(own.keep); return m.things.add({ title, qty: 1, ...valuesOf(m.things.fields, props), bought: own.bought, shop: own.shop, price: own.price, until: own.warranty, serial: own.serial, note: note || own.note, placeId: at?.id || null, where: at ? m.pathText(at.id) : '', ...(cover && { photo: [{ blobId: cover }] }), tags, links }); }) }, ask: '什麼東西', fields: () => [F('keep', '收在哪', 'text'), F('bought', '哪天買的', 'date'), F('price', '價錢', 'currency', { currency: 'TWD' }), F('warranty', '保固到', 'date'), F('shop', '在哪買的', 'text'), F('serial', '序號', 'text'), F('note', '備註', 'longtext')] }
];
const BY_KEY = new Map(TYPES.map((t) => [t.key, t]));
const ownKind = (t) => t.kinds.find((k) => kinds.has(k)) || null;
export const setsOf = () => store.all('collection').filter((c) => c.system === 'objects');
const ownSet = (t) => store.all('collection').find((c) => c.system === 'objects' && c.otype === t.key) || null, inHub = (t, c) => !!t.hub && c?.system === t.hub.module && c.part === t.hub.part, hubSet = (t) => (t.hub && isOn(t.hub.module) ? store.all('collection').find((c) => inHub(t, c)) || null : null);
export const customTypes = () => setsOf().filter((c) => !c.otype).sort((a, b) => (a.order || 0) - (b.order || 0));
const fromSet = (c) => ({ key: c.id, name: c.title, icon: c.icon || 'cube', tint: c.color || 'taro', custom: true, set: c, ask: '名稱', nav: !!c.inNav });

/** 種類代號（內建的 key 或自訂種類的 id）→ 種類 */
export const typeInfo = (key) => { const t = BY_KEY.get(key); if (t) return { ...t, kind: ownKind(t), set: ownKind(t) ? null : ownSet(t) }; const c = key && store.get(key); return c?.kind === 'collection' ? fromSet(c) : null; };
export const typeList = () => [...TYPES.filter((t) => ownKind(t) || t.fields).filter((t) => !t.module || isOn(t.module)).map((t) => typeInfo(t.key)), ...customTypes().map(fromSet)];
/** 一個物件是哪一種 */
export function typeKey(o) {
  if (!o) return ''; if (o.kind === 'record') { const c = store.peek(o.collectionId); return c?.otype || TYPES.find((t) => inHub(t, c))?.key || (c?.system === 'objects' ? c.id : 'other'); }
  return TYPES.find((t) => alsoIn(t, o))?.key || TYPES.find((t) => t.kinds.includes(o.kind))?.key || 'other';
}
const alsoIn = (t, o) => t.also?.find((a) => a.kind === o.kind && isOn(a.module) && (!a.test || a.test(o)));
/** 種類的名字。不是這幾種的（角色、植物、衣服…）就用它那個資料庫的名字 */
export const typeName = (o) => typeInfo(typeKey(o))?.name || (o.kind === 'record' && titleOf(store.peek(o.collectionId))) || kindInfo(o.kind).name;
/** 打開一個物件：作品在創作工坊裡，其他照它自己的頁面 */
export const openOf = (o) => TYPES.map((t) => alsoIn(t, o)).find((a) => a?.route)?.route(o) || routeOf(o) || '#/objects/' + o.id;
/** 同一種東西放在哪幾處 → [{ id, name, set 或 kind＋test }]。書可能在收藏館、閱讀室，也可能是以前加在這裡的 */
export function originsOf(t) {
  if (t.custom) return [{ id: t.key, name: t.name, set: t.set }]; const own = t.fields && ownSet(t), hub = hubSet(t), named = (id) => modules.get(id)?.name || '';
  return [hub && { id: 'hub', name: named(t.hub.module), set: hub, home: hub.home }, ...(t.also || []).filter((a) => isOn(a.module) && kinds.has(a.kind)).map((a) => ({ id: a.module, name: named(a.module), kind: a.kind, test: a.test, home: '#/' + a.module })), ...t.kinds.filter((k) => kinds.has(k)).map((k) => ({ id: k, name: kindInfo(k).name, kind: k })), own && { id: 'own', name: hub || t.also ? '加在這裡的' : t.name, set: own }].filter(Boolean);
}
export const itemsIn = (s) => (s.set ? store.all('record').filter((r) => r.collectionId === s.set.id) : s.test ? store.all(s.kind).filter(s.test) : store.all(s.kind));
export const itemsOf = (t) => originsOf(t).flatMap(itemsIn);
export const homeOf = (t) => (t.home && (!t.module || modules.has(t.module)) ? t.home : `#/objects/type/${t.key}`);

// 書放進收藏館的書架、物品放進收納盒：用那個模組自己的新增方式，它的欄位和規矩才會對
const makers = new Map(), makerOf = (t) => (t.hub && isOn(t.hub.module) && makers.get(t.key)) || null;
/** 新增之前先等這個。載好了 createObject 才能一次做完、一次復原；沒等或那個模組關著，就先放在萬物自己的資料庫 */
export async function ready(type) { const t = BY_KEY.get(type); if (t?.hub && isOn(t.hub.module) && !makers.has(type)) await t.hub.make().then((fn) => makers.set(type, fn), (e) => console.error(`「${t.name}」先放在萬物裡`, e)); }
/** 填的值照欄位的 id 或名稱對上 → { 欄位 id: 值 }；選項可以給名稱 */
function valuesOf(fields, given) { const out = {}; for (const [k, v] of Object.entries(given || {})) { const f = fields.find((x) => x.id === k || x.name === k); if (!f || v === '' || v == null) continue; const x = ['select', 'status'].includes(f.type) ? f.options?.find((o) => o.id === v || o.name === v)?.id : v; if (x !== undefined) out[f.id] = x; } return out; }
/** 書、作品、物品的資料庫：第一次用到才建立 */
export function ensureSet(t) {
  if (t.set) return t.set; const def = BY_KEY.get(t.key); if (!def?.fields) return null; const had = ownSet(def); if (had) return had;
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
  return store.tx(`新增${t.name}「${name}」`, () => {
    const make = makerOf(t), made = make?.({ title: name, own: valuesOf(BY_KEY.get(t.key).fields(), props), props, note, cover, tags, links }); if (made) return made.raw || made;
    const set = ensureSet(t); return store.create('record', { title: name, collectionId: set.id, home: '#/objects', icon: null, cover, tags, links, props: valuesOf(set.fields, note ? { ...props, note } : props), order: Date.now() });
  });
}
// 欄位裡選到的人物和關聯：也算是兩個物件之間的關係
const refFields = (r) => (store.peek(r.collectionId)?.fields || []).filter((f) => f.type === 'person' || f.type === 'relation'), idsIn = (v) => [].concat(v ?? []).filter((x) => typeof x === 'string' && x.includes('_'));
export const refsOf = (o) => (o.kind === 'record' ? refFields(o).flatMap((f) => idsIn(o.props?.[f.id]).map((to) => ({ to, rel: f.name }))) : []);
export const refsInto = (id) => store.all('record').flatMap((r) => refsOf(r).filter((x) => x.to === id).map((x) => ({ from: r, link: { to: id, rel: x.rel, back: '' } })));
// 有的東西（回憶）存的是照片那一筆的編號，不是圖片檔的編號，要再轉一手
const fileOf = (v) => { const m = typeof v === 'string' && !v.startsWith('blob') ? store.peek(v) : null; return m?.kind === 'media' ? (m.mediaType === 'image' ? m.blobId || m.url : m.cover) || null : v; };
export const picOf = (o) => fileOf(rawPic(o)), rawPic = (o) => o?.avatar || o?.cover || (o?.kind === 'record' && (o.props?.photo?.[0]?.blobId || o.props?.photo?.[0]?.url)) || (o?.kind === 'book' && o.poster) || (o?.kind === 'media' && (o.mediaType === 'image' ? o.blobId || o.url : o.cover)) || o?.photos?.[0]?.blobId || (typeof o?.photos?.[0] === 'string' ? o.photos[0] : null) || null;
/** 起點：給自訂種類參考的幾種樣子。near：名字像這樣的種類，也可以借它的欄位 */
export const STARTERS = [
  { title: '遊戲角色', near: /角色|人設|英雄|怪物/, icon: 'sword', color: 'taro', fields: [F('f_role', '定位', 'text'), F('f_state', '進度', 'status', { options: O([['idea', '構想', 'gray'], ['doing', '製作中', 'cheese'], ['done', '完成', 'matcha', true]]) }), F('f_skill', '技能設計', 'longtext'), F('f_story', '劇情', 'longtext'), F('f_art', '立繪', 'image'), F('f_model', '3D 模型', 'file'), F('f_mocap', '動捕影片', 'file'), F('f_tasks', '開發任務', 'relation', { relation: { kind: 'task', many: true } })] },
  { title: '餐廳', near: /餐廳|餐館|小吃|咖啡[廳店館]|美食|店家|甜點店|酒吧/, icon: 'fork-knife', color: 'strawberry', fields: [F('f_place', '在哪裡', 'location'), F('f_must', '必點', 'text'), F('f_star', '喜歡程度', 'rating', { max: 5 }), F('f_with', '跟誰去', 'person', { many: true }), F('f_note', '備註', 'longtext')] },
  { title: '植物', near: /植物|盆栽|多肉|花草|觀葉/, icon: 'plant', color: 'matcha', fields: [F('f_from', '哪天帶回家', 'date'), F('f_water', '幾天澆一次水', 'number'), F('f_spot', '放在哪', 'text'), F('f_note', '照顧筆記', 'longtext')] },
  { title: '展覽', near: /展覽|特展|個展|畫展|看展|美術館/, icon: 'ticket', color: 'caramel', fields: [F('f_date', '哪天去', 'date'), F('f_place', '展場', 'location'), F('f_with', '跟誰去', 'person', { many: true }), F('f_star', '喜歡程度', 'rating', { max: 5 }), F('f_note', '心得', 'longtext')] }
];
/** 這個名字有沒有現成的樣子可以借 */
export const starterFor = (name) => STARTERS.find((s) => s.title === name) || STARTERS.find((s) => s.near.test(name)) || null;
export const fieldsFrom = (starter) => starter.fields.map((f) => ({ ...f, id: 'f_' + shortId(7) }));
