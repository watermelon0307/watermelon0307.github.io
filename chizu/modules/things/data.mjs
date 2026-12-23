// 收納盒的資料：位置（房間 → 櫃子 → 盒子，一層包一層）和東西。東西只記自己在哪一格，完整的位置文字另外存一份，搜尋和表格才看得到。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { has } from '../../core/find.mjs';
import { today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { CATS, catOf, isRoom, pathOf, readThings, roomIcon } from './words.mjs';

export const LEVELS = [{ v: 'room', label: '房間', icon: 'door-open' }, { v: 'spot', label: '櫃子', icon: 'archive' }, { v: 'box', label: '盒子', icon: 'package' }];
export const places = defineBook({ system: 'things', part: 'place', title: '收納位置', icon: 'archive', color: 'cocoa', home: '#/things/at', fields: [
  field('level', '種類', 'select', { options: LEVELS.map((l) => option(l.v, l.label)) }), field('inside', '在哪裡面', 'text'), field('no', '編號', 'number'), field('photo', '照片', 'image'), field('note', '備註', 'longtext')] });
export const things = defineBook({ system: 'things', part: 'thing', title: '收納盒', icon: 'package', color: 'cocoa', home: '#/things', fields: [
  field('where', '放在哪', 'text'), field('placeId', '位置編號', 'text', { hidden: true }), field('qty', '數量', 'number'), field('unit', '單位', 'text'), field('cat', '分類', 'select', { options: CATS.map((c) => option(c.v, c.label)) }), field('photo', '照片', 'image'),
  field('bought', '買的日期', 'date'), field('shop', '哪裡買的', 'text'), field('price', '買的價格', 'currency'), field('until', '保固到', 'date'), field('value', '現在值多少', 'currency'), field('serial', '序號', 'text'),
  field('proof', '購買證明', 'file'), field('manual', '說明書', 'file'), field('manualUrl', '說明書網址', 'url'), field('lentTo', '借給誰', 'text'), field('lentWay', '借的方向', 'select', { options: [option('out', '借給別人'), option('in', '跟別人借的')] }), field('lentAt', '哪天借的', 'date'), field('lentDue', '說好哪天還', 'date'), field('note', '備註', 'longtext')] });

// ---------- 位置 ----------
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1);
export const kids = (id) => places.all().filter((p) => (p.inside || null) === (id || null)).sort(byOrder);
export const rooms = () => kids(null);
export const placeIcon = (p) => (p.level === 'room' ? roomIcon(p.title) : p.level === 'box' ? 'package' : 'archive');
/** 從房間一路到這一格 */
export function chain(id) { const out = []; for (let p = places.peek(id); p && out.length < 12; p = places.peek(p.inside)) { if (out.includes(p)) break; out.unshift(p); } return out; }
export const pathText = (id) => chain(id).map((p) => p.title).join(' › ');
/** 這一格與裡面每一層的編號 */
export function within(id) { const out = [id]; for (let i = 0; i < out.length && out.length < 2000; i++) for (const k of places.all()) if (k.inside === out[i]) out.push(k.id); return out; }
export const thingsIn = (id, deep) => { const ids = deep ? new Set(within(id)) : null; return things.all().filter((t) => (deep ? ids.has(t.placeId) : (t.placeId || null) === id)).sort((a, b) => (a.title || '').localeCompare(b.title || '', 'zh-Hant')); };
export const loose = () => things.all().filter((t) => !t.placeId || !places.get(t.placeId));
export const allPlaces = () => { const out = []; const walk = (id, depth) => { for (const p of kids(id)) { out.push({ ...p, depth }); if (depth < 10) walk(p.id, depth + 1); } }; walk(null, 0); return out; };

export function addPlace({ title, inside = null, level, ...more }) {
  const up = inside && places.peek(inside), kind = level || (!up ? 'room' : up.level === 'room' ? 'spot' : 'box'), boxes = places.all().map((p) => p.no || 0);
  return places.add({ title: title.trim(), inside, level: kind, ...(kind === 'box' && { no: Math.max(0, ...boxes) + 1 }), order: kids(inside).length, ...more }, { label: `新增「${title}」` });
}
/** 位置改名、搬家後，裡面每樣東西寫著的位置也要跟著改 */
function rewrite(id) { for (const t of things.all()) if (within(id).includes(t.placeId)) { const where = pathText(t.placeId); if (where !== t.where) things.save(t.id, { where }); } }
export const savePlace = (id, patch) => store.tx(`修改「${places.peek(id)?.title}」`, () => {
  if (patch.inside && within(id).includes(patch.inside)) throw new Error('不能放進自己裡面，換一個地方。');
  const p = places.save(id, patch); if ('title' in patch || 'inside' in patch) rewrite(id); return places.read(store.peek(p.id));
});
/** 刪掉一格：裡面的東西和小盒子移到上一層，不會跟著不見 */
export const dropPlace = (id) => store.tx(`刪除「${places.peek(id)?.title}」`, () => {
  const p = places.peek(id), up = p.inside || null;
  for (const k of kids(id)) places.save(k.id, { inside: up, ...(!up && { level: 'room' }) });
  for (const t of thingsIn(id)) things.save(t.id, { placeId: up, where: up ? pathText(up) : '', pin: null });
  places.drop(id); for (const k of up ? [up] : []) rewrite(k); return p;
});

const flat = (s) => String(s || '').replace(/[\s的›>/]/g, '').toLowerCase();
/** 認得出是哪一格：名稱一樣最準，再來是整條路徑、最後才是包含 */
export function findPlace(text) {
  const q = flat(pathOf(text).join('')), all = places.all(); if (!q) return null;
  return all.find((p) => flat(p.title) === q) || all.find((p) => flat(pathText(p.id)) === q) || all.find((p) => flat(pathText(p.id)).endsWith(q)) || all.filter((p) => flat(pathText(p.id)).includes(q) || (p.title.length > 1 && q.includes(flat(p.title)))).sort((a, b) => chain(b.id).length - chain(a.id).length)[0] || null;
}
/** 找不到就照說的建一條：第一個是房間，裡面是櫃子，再裡面是盒子 */
export function ensurePlace(text) {
  const hit = findPlace(text), names = pathOf(text); if (hit && (names.length < 2 || flat(pathText(hit.id)).endsWith(flat(names.join(''))))) return hit;
  if (!names.length) throw new Error('要放在哪裡？說個地方就好，例如「書房的抽屜」。');
  let up = null; for (const [i, title] of names.entries()) { const same = kids(up).find((p) => flat(p.title) === flat(title)) || (i === 0 && places.all().find((p) => flat(p.title) === flat(title))); up = (same || addPlace({ title, inside: up, level: up || isRoom(title) || names.length > 1 ? undefined : /箱|盒|袋|罐/.test(title) ? 'box' : /櫃|架|抽屜|桌|床/.test(title) ? 'spot' : 'room' })).id; }
  return places.peek(up);
}

// ---------- 東西 ----------
/** 放進去。那一格已經有同名的就把數量加上去 */
export function putThings(list, placeId, { label } = {}) {
  const rows = list.filter((x) => x.name?.trim()); if (!rows.length) throw new Error('寫個名稱就好，例如「捲尺、電池 3 顆」。');
  if (placeId) remember(placeId);
  return store.tx(label || (rows.length === 1 ? `收好「${rows[0].name}」` : `收好 ${rows.length} 樣`), () => rows.map(({ name, qty = 1, unit = '', ...more }) => {
    const same = things.all().find((t) => t.title === name.trim() && (t.placeId || null) === (placeId || null) && (t.unit || '') === unit);
    return same ? things.save(same.id, { qty: (same.qty || 1) + qty }) : things.add({ title: name.trim(), qty, unit, cat: catOf(name), placeId: placeId || null, where: placeId ? pathText(placeId) : '', ...more });
  }));
}
export const putText = (text, placeId) => putThings(readThings(text), placeId);
export function moveThings(ids, placeId) {
  if (placeId) remember(placeId); const where = placeId ? pathText(placeId) : '';
  return store.tx(ids.length === 1 ? `「${things.peek(ids[0])?.title}」搬到${where || '還沒放好'}` : `搬了 ${ids.length} 樣`, () => ids.map((id) => things.save(id, { placeId: placeId || null, where, pin: null })));
}
/** 最近放過的地方，挑位置時排在前面 */
const remember = (id) => settings.set('things.recent', [id, ...settings.peek('things.recent', []).filter((x) => x !== id)].slice(0, 5));
export const recentPlaces = () => settings.get('things.recent', []).map((id) => places.get(id)).filter(Boolean);

/** 找東西：名稱開頭符合的在前面，再來是名稱裡有、位置或備註裡有的 */
export function findThings(q) {
  const word = flat(q), rank = (t) => (flat(t.title) === word ? 0 : flat(t.title).startsWith(word) ? 1 : flat(t.title).includes(word) ? 2 : 3);
  return things.all().filter((t) => has([t.title, t.where, t.note, t.serial, t.lentTo, ...(t.tags || [])], q)).sort((a, b) => rank(a) - rank(b) || (a.title.length - b.title.length));
}
export const oneThing = (name) => { const q = flat(name), all = things.all(); return all.find((t) => flat(t.title) === q) || all.filter((t) => flat(t.title).includes(q) || (t.title.length > 1 && q.includes(flat(t.title)))).sort((a, b) => b.title.length - a.title.length)[0] || null; };

// ---------- 借出與保固 ----------
export const lent = () => things.all().filter((t) => t.lentTo).sort((a, b) => ((a.lentDue || '9') < (b.lentDue || '9') ? -1 : 1));
export const lend = (id, { who, way = 'out', due = null, at = today() }) => things.save(id, { lentTo: who.trim(), lentWay: way, lentDue: due || null, lentAt: at }, { label: way === 'in' ? `跟${who}借了「${things.peek(id).title}」` : `「${things.peek(id).title}」借給${who}` });
export const giveBack = (id) => { const t = things.peek(id); return things.save(id, { lentTo: '', lentDue: null, lentAt: null, history: [...(t.history || []), { who: t.lentTo, way: t.lentWay || 'out', from: t.lentAt, to: today() }].slice(-30) }, { label: `「${t.title}」還了` }); };
export const covered = () => things.all().filter((t) => t.until).sort((a, b) => (a.until < b.until ? -1 : 1));
export const qtyText = (t) => ((t.qty || 1) !== 1 || t.unit ? `${t.qty || 1}${t.unit ? ' ' + t.unit : ''}` : '');
/** 盒子的網址，印成 QR 用手機相機掃就會打開 */
export const linkTo = (id) => `${location.origin}${location.pathname}#/things/at/${id}`;
