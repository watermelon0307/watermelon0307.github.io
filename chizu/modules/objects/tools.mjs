// 給芝芝和自動化用的動作；一句話也能辦。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, routeOf } from '../../core/registry.mjs';
import { today, fmtDate, dateOf } from '../../core/time.mjs';
import { foldText } from '../../core/find.mjs';
import { newField, TYPES as FIELD_TYPES, newOption } from '../../views/index.mjs';
import { typeList, typeInfo, typeKey, createObject, ready, openOf, makeType } from './types.mjs';
import { relations, connect } from './data.mjs';
import { factsOf } from './relate.mjs';
import { PAIRS, SAME, inverseOf } from './names.mjs';
import { applyMerge, mergePlan, LABELS } from './merge.mjs';

const POOL = ['person', 'place', 'record', 'project', 'course', 'idea', 'note', 'event', 'gathering', 'media', 'task'];
/** 名稱或編號找一個東西：完全一樣的優先，再來是暱稱、開頭一樣、包含 */
export function findThing(q, kinds = POOL) {
  const s = foldText(String(q || '').trim().replace(/^[《「『"]|[》」』"]$/g, '')); if (!s) return null; const direct = store.peek(q); if (direct && !direct.deletedAt) return direct; let best = null;
  for (const [i, k] of kinds.entries()) for (const o of store.all(k)) { const t = foldText(titleOf(o)), n = foldText(o.nick || ''), score = t === s ? 100 : n && n === s ? 95 : t.startsWith(s) ? 70 : s.length > 1 && t.includes(s) ? 50 : 0; if (score && (!best || score - i > best.score)) best = { o, score: score - i }; } return best?.o || null;
}
const must = (q) => { const o = findThing(q); if (!o) throw new Error(`找不到「${q}」，先新增或換個名稱`); return o; };
const typeBy = (name) => { const s = String(name || '').trim(), list = typeList(); return list.find((t) => t.key === s || t.name === s) || list.find((t) => s && (t.name.includes(s) || s.includes(t.name))) || null; };
export async function create(a) {
  const t = typeBy(a.type); if (!t) throw new Error(`沒有「${a.type}」這個種類。可以用的有：${typeList().map((x) => x.name).join('、')}`); const to = a.link_to ? must(a.link_to) : null; await ready(t.key); const o = store.tx(`新增${t.name}「${a.title}」`, () => { const made = createObject({ type: t.key, title: a.title, props: a.fields || {}, note: a.note || '', tags: a.tags || [] }); if (to) connect(made.id, to.id, a.relation || '相關'); return made; });
  return { message: `新增了${t.name}「${a.title}」${to ? `，連到「${titleOf(to)}」` : ''}`, ids: [o.id], open: openOf(o) };
}
export function link(a) { const x = must(a.a), y = must(a.b), rel = (a.relation || '相關').trim(); connect(x.id, y.id, rel, a.back || ''); return { message: rel === '相關' ? `把「${titleOf(x)}」和「${titleOf(y)}」連起來了` : `記下來了：${titleOf(y)} 是 ${titleOf(x)} 的${rel}`, ids: [x.id, y.id], open: routeOf(x) }; }
export function overview({ name }) {
  const o = must(name), g = relations(o), f = factsOf(g, today()), day = (v) => fmtDate(dateOf(v), { year: true, week: false }), lines = g.map((x) => `${x.name}（${x.items.length}）：${x.items.slice(0, 8).map((i) => [i.gift ? `${i.rel} ${i.gift.what}` : titleOf(i.o), i.when && day(i.when), !i.gift && i.rel && i.rel !== '相關' && i.rel !== '提到' ? i.rel : ''].filter(Boolean).join(' ')).join('；')}`);
  const head = o.kind === 'person' ? [f.last && `上次一起是 ${day(f.last)}`, f.next && `下次是 ${day(f.next)}`, f.times && `一共 ${f.times} 天有一起的行程`] : typeKey(o) === 'place' ? [f.times ? `去過 ${f.times} 次` : '還沒有去過的紀錄', f.last && `上次 ${day(f.last)}`, f.spent && `花了 NT$${f.spent}`] : [`${g.reduce((n, x) => n + x.items.length, 0)} 個關聯`];
  return { message: `${titleOf(o)}：${head.filter(Boolean).join('，') || '還沒有紀錄'}`, data: { id: o.id, title: titleOf(o), kind: typeInfo(typeKey(o))?.name || kindInfo(o.kind).name, facts: f, text: lines.join('\n') }, ids: [o.id], open: routeOf(o) };
}
export function previewMerge(a) { const x = must(a.keep), y = must(a.drop), { patch, conflicts } = mergePlan(x, y); return [{ title: `留下「${titleOf(x)}」，「${titleOf(y)}」移到垃圾桶`, before: conflicts.map((c) => `${LABELS[c.key] || c.key}：${c.b}`).join('\n'), after: [...conflicts.map((c) => `${LABELS[c.key] || c.key}：${c.a}`), ...Object.keys(patch).filter((k) => LABELS[k]).map((k) => `補上${LABELS[k]}`)].join('\n') || '沒有衝突' }]; }
export function merge(a) { const x = must(a.keep), y = must(a.drop); if (x.id === y.id) throw new Error('這兩個已經是同一個了'); if (typeKey(x) !== typeKey(y)) throw new Error('只有同一種東西可以合併'); const { moved } = applyMerge(store, x.id, y.id); return { message: `把「${titleOf(y)}」併進「${titleOf(x)}」了，${moved} 個地方一起改了`, ids: [x.id], open: routeOf(x) }; }
export function createType(a) { if (typeBy(a.name)?.name === a.name) throw new Error(`已經有「${a.name}」這個種類了`); const fields = (a.fields || []).filter((f) => f?.name).map((f) => newField(FIELD_TYPES[f.type] ? f.type : 'text', { name: f.name, ...(f.options?.length ? { options: f.options.reduce((l, n) => [...l, newOption(n, l)], []) } : {}) })), c = makeType({ title: a.name, fields: fields.length ? fields : [newField('text', { name: '說明' })], inNav: a.sidebar !== false }); return { message: `有「${a.name}」這個種類了`, ids: [c.id], open: '#/objects/type/' + c.id }; }

// ---------- 一句話 ----------
export function matchCreate(text) {
  const names = typeList().filter((t) => ['place', 'book', 'work', 'item'].includes(t.key) || t.custom).map((t) => t.name).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), m = new RegExp(`^(?:請|幫我)?(?:新增|建立|記下|記錄|加入|加)(?:一?[個本件位部間])?(?:新的)?\\s*(${names})\\s*(?:叫做?|是)?\\s*[:：,，]?\\s*(.+)$`).exec(text.trim()); if (!m) return null;
  const title = m[2].replace(/^[《「『]|[》」』]$/g, '').trim(); return title ? { args: { type: m[1], title }, score: 0.85 } : { args: { type: m[1] }, score: 0.7, ask: [{ field: 'title', text: `這個${m[1]}叫什麼？` }] };
}
const RELS = [...new Set([...PAIRS.flat(), ...SAME.filter((r) => r !== '相關')])].sort((a, b) => b.length - a.length).join('|');
export function matchLink(text) {
  const t = text.trim(), is = new RegExp(`^(.{1,20}?)(?:是|為)(.{1,20}?)的(${RELS})$`).exec(t); if (is) { const b = findThing(is[1]), a = findThing(is[2]); return a && b && a.id !== b.id ? { args: { a: a.id, b: b.id, relation: is[3], back: inverseOf(is[3]) }, score: 0.9 } : null; }
  const m = /^(?:請|幫我)?(?:把|將)?(.{1,30}?)(?:連到|連結到|關聯到|和(.{1,30}?)連起來)(.{0,30})$/.exec(t); if (!m) return null; const a = findThing(m[1]), b = findThing(m[2] || m[3]); return a && b && a.id !== b.id ? { args: { a: a.id, b: b.id }, score: 0.85 } : null;
}
export function matchOverview(text) {
  const t = text.trim(), m = /^(?:我)?(?:和|跟|與)(.{1,16}?)(?:上次|最近|下次)?(?:一起|見面|碰面|吃飯|見)/.exec(t) || /^(.{1,20}?)(?:去過(?:幾|多少)次|我?去過幾次|上次(?:是)?什麼時候去)/.exec(t) || /^(?:看|查|列出)(.{1,16}?)的(?:所有)?(?:關係|關聯|往來)$/.exec(t); if (!m || (/^(?:和|跟|與|我)/.test(t) && !/什麼時候|哪天|多久|幾次|\?|？|嗎/.test(t))) return null; const o = findThing(m[1], ['person', 'place', 'record', 'project']); return o ? { args: { name: o.id }, score: 0.88 } : null;
}
