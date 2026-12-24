// 給芝芝和自動化用的動作；一句話也能辦。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, routeOf } from '../../core/registry.mjs';
import { today, fmtDate, dateOf } from '../../core/time.mjs';
import { newField, TYPES as FIELD_TYPES, newOption } from '../../views/index.mjs';
import { typeList, typeInfo, typeKey, createObject, ready, openOf, makeType, starterFor, fieldsFrom, customTypes, homeOf } from './types.mjs';
import { relations, connect } from './data.mjs';
import { factsOf } from './relate.mjs';
import { PAIRS, SAME, inverseOf } from './names.mjs';
import { applyMerge, mergePlan, LABELS } from './merge.mjs';
import { findThing } from './pool.mjs';
import { has } from '../../core/find.mjs';

const must = (q, ctx) => { const o = findThing(q, null, ctx); if (!o) throw new Error(`找不到「${q}」，先新增或換個名稱`); return o; };
const typeBy = (name) => { const s = String(name || '').trim(), list = typeList(); return list.find((t) => t.key === s || t.name === s) || list.find((t) => s && (t.name.includes(s) || s.includes(t.name))) || null; };
/** 使用者說的種類有沒有了。名字要對得上才算（「書籤」不是「書」）；自己建的可以只說一半（「角色」就是「遊戲角色」） */
const typeNamed = (name) => { const s = String(name || '').trim(), mine = customTypes().filter((c) => s.length > 1 && c.title.includes(s)); return typeList().find((t) => t.name === s) || (mine.length === 1 ? typeInfo(mine[0].id) : null); };
/** 開一個新的種類。沒有說要記什麼，就借最接近的現成範本，並說清楚借了哪一份 */
function openType(name, fields = [], inNav = true) {
  const own = fields.filter((f) => f?.name).map((f) => newField(FIELD_TYPES[f.type] ? f.type : 'text', { name: f.name, ...(f.options?.length ? { options: f.options.reduce((l, n) => [...l, newOption(n, l)], []) } : {}) }));
  const like = own.length ? null : starterFor(name), type = makeType({ title: name, ...(like && { icon: like.icon, color: like.color }), fields: own.length ? own : like ? fieldsFrom(like) : [newField('text', { name: '說明' })], inNav });
  return { type, told: like ? `欄位用現成的「${like.title}」那一份（${like.fields.slice(0, 3).map((f) => f.name).join('、')}…），可以再改` : own.length ? '' : '先放了「說明」一欄，可以再加' };
}
export async function create(a, ctx) {
  const had = a.new_type ? typeNamed(a.type) : typeBy(a.type), to = a.link_to ? must(a.link_to, ctx) : null; if (!had && !a.new_type) throw new Error(`沒有「${a.type}」這個種類。可以用的有：${typeList().map((x) => x.name).join('、')}`);
  if (had) await ready(had.key); let made = null;
  const o = store.tx(`新增${had?.name || a.type}「${a.title}」`, () => { made = had ? null : openType(a.type); const x = createObject({ type: had?.key || made.type.id, title: a.title, props: a.fields || {}, note: a.note || '', tags: a.tags || [] }); if (to) connect(x.id, to.id, a.relation || '相關'); return x; });
  return { message: `${made ? `先開了「${a.type}」這個種類，${made.told}。` : ''}新增了${had?.name || a.type}「${a.title}」${to ? `，連到「${titleOf(to)}」` : ''}`, ids: [o.id], open: openOf(o) };
}
export function previewLink(a, ctx) { const x = must(a.a, ctx), y = must(a.b, ctx), rel = (a.relation || '相關').trim(), back = a.back || inverseOf(rel) || ''; if (x.id === y.id) throw new Error('這是同一個東西，不用連。'); return `會把「${titleOf(x)}」和「${titleOf(y)}」連起來${rel === '相關' ? '' : `：${titleOf(y)}是${titleOf(x)}的${rel}${back && back !== rel ? `，反過來是${back}` : ''}`}。兩邊的內容都不動，之後可以在關聯裡拿掉。`; }
export function link(a, ctx) { const x = must(a.a, ctx), y = must(a.b, ctx), rel = (a.relation || '相關').trim(); connect(x.id, y.id, rel, a.back || ''); return { message: rel === '相關' ? `把「${titleOf(x)}」和「${titleOf(y)}」連起來了` : `記下來了：${titleOf(y)} 是 ${titleOf(x)} 的${rel}`, ids: [x.id, y.id], open: routeOf(x) }; }
export function overview({ name }, ctx) {
  const o = must(name, ctx), g = relations(o), f = factsOf(g, today()), day = (v) => fmtDate(dateOf(v), { year: true, week: false }), lines = g.map((x) => `${x.name}（${x.items.length}）：${x.items.slice(0, 8).map((i) => [i.gift ? `${i.rel} ${i.gift.what}` : titleOf(i.o), i.when && day(i.when), !i.gift && i.rel && i.rel !== '相關' && i.rel !== '提到' ? i.rel : ''].filter(Boolean).join(' ')).join('；')}`);
  const head = o.kind === 'person' ? [f.last && `上次一起是 ${day(f.last)}`, f.next && `下次是 ${day(f.next)}`, f.times && `一共 ${f.times} 天有一起的行程`] : typeKey(o) === 'place' ? [f.times ? `去過 ${f.times} 次` : '還沒有去過的紀錄', f.last && `上次 ${day(f.last)}`, f.spent && `花了 NT$${f.spent}`] : [`${g.reduce((n, x) => n + x.items.length, 0)} 個關聯`];
  return { message: `${titleOf(o)}：${head.filter(Boolean).join('，') || '還沒有紀錄'}`, data: { id: o.id, title: titleOf(o), kind: typeInfo(typeKey(o))?.name || kindInfo(o.kind).name, facts: f, text: lines.join('\n') }, ids: [o.id], open: routeOf(o) };
}
export function previewMerge(a) { const x = must(a.keep), y = must(a.drop), { patch, conflicts } = mergePlan(x, y); return [{ title: `留下「${titleOf(x)}」，「${titleOf(y)}」移到垃圾桶`, before: conflicts.map((c) => `${LABELS[c.key] || c.key}：${c.b}`).join('\n'), after: [...conflicts.map((c) => `${LABELS[c.key] || c.key}：${c.a}`), ...Object.keys(patch).filter((k) => LABELS[k]).map((k) => `補上${LABELS[k]}`)].join('\n') || '沒有衝突' }]; }
export function merge(a) { const x = must(a.keep), y = must(a.drop); if (x.id === y.id) throw new Error('這兩個已經是同一個了'); if (typeKey(x) !== typeKey(y)) throw new Error('只有同一種東西可以合併'); const { moved } = applyMerge(store, x.id, y.id); return { message: `把「${titleOf(y)}」併進「${titleOf(x)}」了，${moved} 個地方一起改了`, ids: [x.id], open: routeOf(x) }; }
export function createType(a) {
  const had = typeList().find((t) => t.name === a.name.trim()); if (had) return { message: `已經有「${had.name}」這個種類了，打開給你看`, open: homeOf(had) };
  const { type, told } = openType(a.name.trim(), a.fields, a.sidebar !== false); return { message: `有「${type.title}」這個種類了${told ? `，${told}` : ''}`, ids: [type.id], open: '#/objects/type/' + type.id };
}

// ---------- 一句話 ----------
const bare = (s) => String(s || '').trim().replace(/^[《「『"]|[》」』"]$/g, '').trim(), ADD = '^(?:請|麻煩)?(?:幫我|我要|我想要?|我想)?(?:新增|建立|建|創建|加|開)(?:一?[個種份項])?(?:新的)?';
const AS_THING = new RegExp(`${ADD}\\s*([「『《]?.{1,14}?[」』》]?)\\s*(?:的)?物件\\s*(?:(?:叫做?|名字叫|名叫|名稱是|取名叫?|[:：,，])\\s*(.+))?$`), OWN_THING = new RegExp(`${ADD}\\s*(?:自訂|自定義?|自己的)(?:的)?物件\\s*[:：,，]?\\s*(.+?)(?:\\s*(?:叫做?|名字叫|名叫|取名叫?)\\s*(.+))?$`);
// 「3D 物件」是模型，「這個物件」「一個物件」沒有說種類
// 「一種」「一個」是量詞，不是種類的名字（「新增一種物件叫客戶」「新增一個物件」）
const NOT_TYPE = /^(?:3\s*[dD]|三維|立體|模型|這個?|那個?|[一二兩三四五六七八九十幾多\d]*[個種份項類]|新|空白?|另一?個?|其他|自訂|自定義?|所有|全部|多個|JSON|json|JS|js)$|[把將的是]|.[和跟]/;
/** 「建立一個遊戲角色物件叫澪」：說了種類。還沒有這個種類就先開一個 */
function matchThing(t) {
  const m = OWN_THING.exec(t) || AS_THING.exec(t); if (!m) return null; const name = bare(m[1]), title = bare(m[2]); if (!name || NOT_TYPE.test(name)) return null;
  const had = typeNamed(name), args = { type: had?.name || name, ...(title && { title }), ...(!had && { new_type: true }) }; return { args, score: title ? 0.92 : 0.9, ask: title ? null : [{ field: 'title', text: had ? `這個${had.name}叫什麼？` : `還沒有「${name}」這個種類，會先開一個。第一個叫什麼？`, type: 'text' }] };
}
// 第三條：「新增一種物件叫客戶」說的是多一個種類，不是一筆叫客戶的東西
const AS_TYPE = [new RegExp(`${ADD}\\s*(?:叫做?\\s*)?([「『《]?.{1,14}?[」』》]?)\\s*(?:這個|這種|的)(?:物件)?種類$`), new RegExp(`${ADD}\\s*(?:自訂|物件|自訂物件|物件的)?種類\\s*(?:叫做?|名叫|[:：,，])?\\s*(.{1,14}?)$`), /^(?:請|麻煩)?(?:幫我|我要|我想要?|我想)?(?:新增|建立|建|創建|加|開)一?[種類](?:新的?)?(?:物件|東西)\s*(?:叫做?|名字叫|名叫|名稱是|取名叫?|[:：,，])\s*([「『《]?.{1,14}?[」』》]?)$/];
/** 「新增一個叫香水的種類」：只要種類，不用新增東西 */
export function matchType(text) { const t = text.trim(), m = AS_TYPE.map((re) => re.exec(t)).find(Boolean), name = bare(m?.[1]); return name && !NOT_TYPE.test(name) ? { args: { name }, score: 0.88 } : null; }
export function matchCreate(text) {
  const thing = matchThing(text.trim()); if (thing) return thing;
  const names = typeList().filter((t) => ['place', 'book', 'work', 'item'].includes(t.key) || t.custom).map((t) => t.name).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), m = new RegExp(`^(?:請|幫我)?(?:新增|建立|記下|記錄|加入|加)(?:一?[個本件位部間])?(?:新的)?\\s*(${names})\\s*(?:叫做?|是)?\\s*[:：,，]?\\s*(.+)$`).exec(text.trim()); if (!m) return null;
  const title = m[2].replace(/^[《「『]|[》」』]$/g, '').trim(); return title ? { args: { type: m[1], title }, score: 0.85 } : { args: { type: m[1] }, score: 0.7, ask: [{ field: 'title', text: `這個${m[1]}叫什麼？` }] };
}
/** 「把小安和林小安合併」「小安跟林小安是同一個人」：兩個都要照名稱找得到、又是同一種，才給預覽；留下先說的那一個 */
export function matchMerge(text) {
  const t = text.trim().replace(/[。！!\s]+$/, ''), m = /^(?:請|麻煩)?(?:幫我)?(?:把|將)(.{1,20}?)(?:和|跟|與)(.{1,20}?)(?:這兩[個筆張])?(?:合併|併在一起|合在一起|合成一[個筆])(?:起來)?$/.exec(t) || /^(?:請|麻煩)?(?:幫我)?合併(.{1,20}?)(?:和|跟|與)(.{1,20}?)$/.exec(t) || /^(.{1,20}?)(?:和|跟|與)(.{1,20}?)(?:其實)?(?:是|就是)同一(?:個人?|間店?|個地方|本書?|樣東西)$/.exec(t); if (!m) return null;
  const named = (q) => { const o = findThing(bare(q)); return o && has(titleOf(o), bare(q)) ? o : null; }, a = named(m[1]), b = named(m[2]);
  return a && b && a.id !== b.id && typeKey(a) === typeKey(b) ? { args: { keep: a.id, drop: b.id }, score: 0.88 } : null;
}
const RELS = [...new Set([...PAIRS.flat(), ...SAME.filter((r) => r !== '相關')])].sort((a, b) => b.length - a.length).join('|');
export function matchLink(text) {
  const t = text.trim(), is = new RegExp(`^(.{1,20}?)(?:是|為)(.{1,20}?)的(${RELS})$`).exec(t); if (is) { const b = findThing(is[1]), a = findThing(is[2]); return a && b && a.id !== b.id ? { args: { a: a.id, b: b.id, relation: is[3], back: inverseOf(is[3]) }, score: 0.9 } : null; }
  const m = /^(?:請|幫我)?(?:把|將)?(.{1,30}?)(?:連到|連結到|關聯到|和(.{1,30}?)連起來)(.{0,30})$/.exec(t); if (!m) return null; const a = findThing(m[1]), b = findThing(m[2] || m[3]); return a && b && a.id !== b.id ? { args: { a: a.id, b: b.id }, score: 0.85 } : null;
}
export function matchOverview(text) {
  const t = text.trim(), m = /^(?:我)?(?:和|跟|與)(.{1,16}?)(?:上次|最近|下次)?(?:一起|見面|碰面|吃飯|見)/.exec(t) || /^(.{1,20}?)(?:去過(?:幾|多少)次|我?去過幾次|上次(?:是)?什麼時候去)/.exec(t) || /^(?:看|查|列出)(.{1,16}?)的(?:所有)?(?:關係|關聯|往來)$/.exec(t); if (!m || (/^(?:和|跟|與|我)/.test(t) && !/什麼時候|哪天|多久|幾次|\?|？|嗎/.test(t))) return null; const o = findThing(m[1], ['person', 'place', 'record', 'project']); return o ? { args: { name: o.id }, score: 0.88 } : null;
}
