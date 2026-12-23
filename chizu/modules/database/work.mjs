// 資料庫工具真正做事的地方。給模型看的一律用欄位名稱和文字，不用欄位編號。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { collectionSource } from '../../views/source.mjs';
import { TYPES, guessType, statOf, uniqueName, newField } from '../../views/fields.mjs';
import { applyView } from '../../views/filter.mjs';
import { readTable, planImport, applyImport } from '../../views/io.mjs';
import { databases, buildDatabase, addTexts, fieldBy, valueOf, optionsOf } from './build.mjs';
import { designFrom, cleanDesign } from './design.mjs';

const fromAI = (ctx) => ctx?.source && ctx.source !== 'user', norm = (s) => String(s || '').toLowerCase().replace(/[\s「」『』"'，。]/g, ''), open = (id) => '#/database/' + id;
/** 名稱或編號 → 來源。找不到、好幾個都像，就把有哪些說出來。 */
export function findDb(which, ctx) {
  const own = store.peek(which), all = databases().filter((c) => !fromAI(ctx) || canShareWithAI(c)); if (own?.kind === 'collection' && !own.deletedAt && all.includes(own)) return collectionSource(own.id);
  const n = norm(which), same = all.filter((c) => norm(titleOf(c)) === n), like = same.length ? same : all.filter((c) => n && (norm(titleOf(c)).includes(n) || n.includes(norm(titleOf(c))))); if (like.length === 1) return collectionSource(like[0].id);
  throw new Error(like.length ? `有好幾個像「${which}」的資料庫：${like.map(titleOf).join('、')}。說清楚是哪一個。` : all.length ? `找不到「${which}」這個資料庫。現在有：${all.slice(0, 12).map(titleOf).join('、')}` : '還沒有任何資料庫。可以先說想管理什麼，建立一個。');
}
const fieldOf = (source, name) => { const f = fieldBy(source, name); if (!f) throw new Error(`「${source.name}」沒有「${name}」這個欄位。有的欄位：${source.fields.map((x) => x.name).join('、')}`); return f; };
const visible = (source, ctx) => source.items.filter((o) => !fromAI(ctx) || canShareWithAI(o));
const rowText = (source, o, fields) => ({ id: o.id, ...Object.fromEntries(fields.map((f) => [f.name, source.text(o, f.id)]).filter(([, v]) => v !== '')) });

// ---------- 一句話 → 條件 ----------
const NOISE = /(有哪些|哪些|哪個|哪幾個|什麼|所有的?|全部的?|列出|看看|給我|請問|請|幫我|幾[本部筆個]|多少[本部筆個]?|是不是|有沒有|裡面|裡|中|內|的|嗎|呢|還有|[?？。，,\s])/g, LESS = /(還沒|還未|尚未|沒有?|未|不)/;
/** 「還沒讀的」「作者是村上春樹」「評分 4 以上」→ { rules, query } */
export function readQuery(source, text) {
  let rest = ' ' + String(text || '').replace(/\s*(的)?(有哪些|有哪幾.|有幾.|有多少.?|是哪些|嗎|呢)?[？?。\s]*$/, '') + ' '; const rules = [], add = (field, op, value) => rules.push({ field: field.id, op, value }), opts = source.fields.flatMap((f) => (f.options || []).map((o) => ({ f, o }))).sort((a, b) => b.o.name.length - a.o.name.length);
  for (const f of source.fields.filter((x) => !x.main).sort((a, b) => b.name.length - a.name.length)) {
    const m = new RegExp(esc(f.name) + '\\s*(?:是|為|=|：|:|在)?\\s*(大於|超過|高於|小於|低於|不到|至少|最多)?\\s*([^，,。？?]+?)\\s*(以上|以下)?(?:的|嗎)?\\s*(?=[，,。？?]|$)', 'i').exec(rest); if (!m || !m[2].trim() || /^(有哪些|多少|是什麼|幾)/.test(m[2])) continue; const num = ['number', 'currency', 'percent', 'progress', 'rating', 'duration', 'formula'].includes(f.type), v = valueOf(source, f, m[2].trim());
    if (v.bad || (num && Number.isNaN(Number(v.value)))) continue; if (num) add(f, m[3] === '以上' || m[1] === '至少' ? 'gte' : m[3] === '以下' || m[1] === '最多' ? 'lte' : /大於|超過|高於/.test(m[1] || '') ? 'gt' : /小於|低於|不到/.test(m[1] || '') ? 'lt' : 'eq', v.value); else if (f.options) add(f, 'in', [].concat(v.value)); else add(f, 'has', m[2].trim()); rest = rest.replace(m[0], ' ');
  }
  for (const { f, o } of opts) { const i = rest.indexOf(o.name); if (i < 0) continue; const not = LESS.test(rest.slice(Math.max(0, i - 2), i)); add(f, not ? 'nin' : 'in', [o.id]); rest = rest.slice(0, i).replace(not ? /(還沒|還未|尚未|沒有?|未|不)$/ : /$^/, '') + ' ' + rest.slice(i + o.name.length); }
  const st = source.stateField, not = /(還沒|還未|尚未|未)\s*[^\s，。的]{0,3}/.exec(rest), yes = /(已經?|都)?\s*(完成|做完|讀完|看完|買了|去過|結束|搞定)了?/.exec(rest);
  if (st && not && !rules.some((r) => r.field === st.id)) { if (st.type === 'check') add(st, 'ne', true); else add(st, 'nin', (st.options || []).filter((o) => o.done).map((o) => o.id)); rest = rest.replace(not[0], ' '); } else if (st && yes && !rules.some((r) => r.field === st.id)) { if (st.type === 'check') add(st, 'eq', true); else add(st, 'in', (st.options || []).filter((o) => o.done).map((o) => o.id)); rest = rest.replace(yes[0], ' '); }
  const day = /(今天|明天|昨天|這週|本週|下週|上週|這個月|本月|下個月|上個月|今年|過期|逾期|到期)/.exec(rest), date = source.fields.find((f) => f.type === 'date' && f.due) || source.fields.find((f) => f.type === 'date'); if (day && date) { const op = { 今天: 'today', 明天: 'tomorrow', 昨天: 'yesterday', 這週: 'thisWeek', 本週: 'thisWeek', 下週: 'nextWeek', 上週: 'lastWeek', 這個月: 'thisMonth', 本月: 'thisMonth', 下個月: 'nextMonth', 上個月: 'lastMonth', 今年: 'thisYear', 過期: 'past', 逾期: 'past', 到期: 'past' }[day[1]]; add(date, op); rest = rest.replace(day[0], ' '); }
  return { rules, query: rest.replace(NOISE, ' ').trim() };
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ruleOf = (source, r) => { const f = fieldOf(source, r.field); if (['empty', 'filled', 'today', 'thisWeek', 'nextWeek', 'thisMonth', 'past', 'future'].includes(r.op)) return { field: f.id, op: r.op }; if (['has', 'lacks'].includes(r.op)) return { field: f.id, op: r.op, value: String(r.value ?? '') }; const v = valueOf(source, f, r.value); if (v.bad) throw new Error(`「${r.value}」不能拿來比「${f.name}」。`); return f.options ? { field: f.id, op: r.op === 'ne' ? 'nin' : 'in', value: [].concat(v.value) } : { field: f.id, op: r.op, value: v.value }; };
const pickBy = (source, rules, { query = '', sort = [], ctx } = {}) => { const ok = new Set(visible(source, ctx).map((o) => o.id)); return applyView(source, { type: 'table', filter: { op: 'and', rules }, sort, opts: {} }, { query }).items.filter((o) => ok.has(o.id)); };

// ---------- 讀 ----------
export function listDatabases({ database } = {}, ctx) {
  const all = database ? [findDb(database, ctx)] : databases().filter((c) => !fromAI(ctx) || canShareWithAI(c)).map((c) => collectionSource(c.id)); return { message: all.length ? `${all.length} 個資料庫：${all.map((s) => `${s.name}（${s.items.length}）`).join('、')}` : '還沒有資料庫', ids: all.map((s) => s.id), open: all.length === 1 ? open(all[0].id) : '#/database',
    data: all.map((s) => ({ id: s.id, name: s.name, count: s.items.length, desc: s.collection.desc || undefined, fields: s.fields.map((f) => ({ name: f.name, type: f.type, ...(f.options ? { options: f.options.map((o) => o.name) } : null), ...(f.formula ? { formula: f.formula } : null) })), views: s.views.map((v) => v.name) })) };
}
export function queryDatabase({ database, query = '', filter = [], sort, desc, fields, stat, statField, limit = 50 }, ctx) {
  const s = findDb(database, ctx), read = readQuery(s, query), by = sort ? [{ field: fieldOf(s, sort).id, dir: desc ? 'desc' : 'asc' }] : []; let rules = [...filter.map((r) => ruleOf(s, r)), ...read.rules], rows = pickBy(s, rules, { query: read.query, sort: by, ctx });
  // 一句話裡多出來的字可能只是語助詞：有條件卻一筆都沒有時，拿掉文字再找一次
  if (!rows.length && read.query && rules.length) rows = pickBy(s, rules, { sort: by, ctx }); const show = fields?.length ? fields.map((n) => fieldOf(s, n)) : s.fields.filter((f) => !f.hidden), total = rows.length, st = stat && stat !== 'count' ? fieldOf(s, statField || s.fields.find((f) => ['number', 'currency', 'duration', 'rating', 'progress'].includes(f.type))?.name) : null, value = st && statOf(st, stat, rows.map((o) => s.get(o, st.id)), s);
  const names = rows.slice(0, 5).map(titleOf).join('、'); return { message: value ? `「${s.name}」${total} 筆，${st.name}${{ sum: '合計', avg: '平均', min: '最小', max: '最大' }[stat]} ${value.text}` : total ? `「${s.name}」有 ${total} 筆：${names}${total > 5 ? '…' : ''}` : `「${s.name}」沒有符合的`, ids: rows.slice(0, 50).map((o) => o.id), open: total === 1 ? s.hash?.(rows[0]) || `${open(s.id)}/${rows[0].id}` : open(s.id), data: { database: s.name, total, ...(value ? { stat: value.text } : null), rows: rows.slice(0, limit).map((o) => rowText(s, o, [s.fields[0], ...show.filter((f) => !f.main)])) } };
}

// ---------- 建立 ----------
const designOfArgs = (a) => { const dbs = databases().map((c) => ({ id: c.id, name: titleOf(c) })); return a.fields?.length ? cleanDesign({ ...a, name: a.name || a.description }, { databases: dbs, text: a.description || a.name }) : { ...designFrom(a.description || a.name || '', { databases: dbs }), ...(a.name ? { name: a.name } : null) }; };
export const previewCreate = (a) => { const d = designOfArgs(a); return `建立「${d.name}」\n${d.title}（標題）\n${d.fields.map((f) => `${f.name}（${TYPES[f.type].name}）${f.options?.length ? '：' + f.options.map((o) => String(o.name ?? o).replace(/\*$/, '')).join('、') : ''}`).join('\n')}${a.records?.length ? `\n先放 ${a.records.length} 筆` : ''}`; };
export function createDatabase(a) {
  if (!a.description && !a.name && !a.fields?.length) throw new Error('先說想管理什麼，例如「訂閱的服務，記月費和扣款日」。'); const d = designOfArgs(a), c = store.tx(`建立資料庫「${d.name}」`, () => { const made = buildDatabase(d); if (a.records?.length) addTexts(collectionSource(made.id), a.records); return made; }), s = collectionSource(c.id);
  return { message: `已建立「${titleOf(c)}」，有 ${s.fields.length} 個欄位${a.records?.length ? `、${s.items.length} 筆資料` : ''}`, ids: [c.id], open: open(c.id), data: { id: c.id, name: titleOf(c), fields: s.fields.map((f) => ({ name: f.name, type: f.type })) } };
}
/** 離線時的一句話：「小王子，作者 聖修伯里」 */
const listOf = (s, { records, text }) => { if (records?.length) return records; if (!text?.trim()) throw new Error('要新增什麼？至少給一個名稱。'); return text.split(/\n+/).filter((l) => l.trim()).map((line) => { const out = {}; line.split(/[，,；;]/).forEach((p, i) => { const f = s.fields.filter((x) => !x.main && p.trim().startsWith(x.name)).sort((x, y) => y.name.length - x.name.length)[0]; if (f && i) out[f.name] = p.trim().slice(f.name.length).replace(/^[\s：:是為=]+/, ''); else if (!out.title) out.title = p.trim(); }); return out; }); };
const linesOf = (v) => Object.entries(v).map(([k, x]) => `${k === 'title' ? '名稱' : k}：${Array.isArray(x) ? x.join('、') : typeof x === 'object' && x ? JSON.stringify(x) : x}`).join('\n');
export const previewAdd = (a) => { const s = findDb(a.database); return listOf(s, a).slice(0, 20).map((r, i) => ({ title: `新增到「${s.name}」${i ? `（第 ${i + 1} 筆）` : ''}`, before: '', after: linesOf(r) })); };
export function addRecords(a, ctx) {
  const s = findDb(a.database, ctx), rows = listOf(s, a), r = addTexts(s, rows, { label: rows.length > 1 ? `新增 ${rows.length} 筆` : '新增一筆' }), first = store.peek(r.ids[0]);
  return { message: (rows.length > 1 ? `已在「${s.name}」新增 ${r.ids.length} 筆` : `已在「${s.name}」新增「${titleOf(first)}」`) + (r.unknown.length ? `；沒有「${r.unknown.join('」「')}」這些欄位，先略過` : '') + (r.bad.length ? `；看不懂 ${r.bad.slice(0, 3).join('、')}，先留空` : ''), ids: r.ids, open: r.ids.length === 1 ? `${open(s.id)}/${r.ids[0]}` : open(s.id), data: { added: r.ids.length, unknownFields: r.unknown } };
}

// ---------- 改 ----------
function chosen(s, { ids, filter }, ctx) {
  const all = visible(s, ctx); if (ids?.length) return ids.map((k) => { const hit = all.find((o) => o.id === k) || all.filter((o) => norm(titleOf(o)) === norm(k)); if (Array.isArray(hit) && hit.length > 1) throw new Error(`「${s.name}」有 ${hit.length} 筆都叫「${k}」，請用編號指定。`); const o = Array.isArray(hit) ? hit[0] : hit; if (!o) throw new Error(`「${s.name}」找不到「${k}」。`); return o; });
  if (filter?.length) { const l = pickBy(s, filter.map((r) => ruleOf(s, r)), { ctx }); if (!l.length) throw new Error('沒有符合條件的資料。'); return l; } throw new Error('要改哪幾筆？給 ids 或 filter。');
}
export const previewUpdate = (a) => { const s = findDb(a.database), rows = chosen(s, a), sets = Object.entries(a.set || {}).map(([k, v]) => [fieldOf(s, k), v]); return rows.slice(0, 40).map((o) => ({ title: titleOf(o), before: sets.map(([f]) => `${f.name}：${s.text(o, f.id) || '（空白）'}`).join('\n'), after: sets.map(([f, v]) => `${f.name}：${Array.isArray(v) ? v.join('、') : v ?? '（空白）'}`).join('\n') })); };
export function updateRecords(a, ctx) {
  const s = findDb(a.database, ctx), rows = chosen(s, a, ctx), ids = rows.map((o) => o.id), entries = Object.entries(a.set || {}); if (!entries.length) throw new Error('要改成什麼？'); const label = rows.length > 1 ? `修改 ${rows.length} 筆` : `修改「${titleOf(rows[0])}」`;
  store.tx(label, () => { for (const [k, v] of entries) { const live = s.again(), f = fieldOf(live, k); if (live.isReadonly?.(f) || ['formula', 'rollup', 'created', 'updated', 'autonumber'].includes(f.type)) throw new Error(`「${f.name}」是自動算的，不能直接改。`); const x = v === '' || v === null ? { value: null } : valueOf(live, f, v); if (x.bad) throw new Error(`「${v}」放不進「${f.name}」（${TYPES[f.type].name}）。`); live.again().set(ids, f.id, x.value, { label }); } });
  const what = entries.map(([k, v]) => `${k}改成「${Array.isArray(v) ? v.join('、') : v ?? '空白'}」`).join('、'); return { message: rows.length > 1 ? `已把 ${rows.length} 筆的${what}` : `「${titleOf(rows[0])}」的${what}`, ids, open: rows.length === 1 ? `${open(s.id)}/${ids[0]}` : open(s.id), data: { updated: rows.length } };
}
export const previewDelete = (a) => { const s = findDb(a.database); return chosen(s, a).map((o) => ({ title: titleOf(o), before: linesOf(rowText(s, o, s.fields.slice(0, 5))).replace(/^id：.*\n?/, ''), after: '移到垃圾桶' })); };
export function deleteRecords(a, ctx) { const s = findDb(a.database, ctx), rows = chosen(s, a, ctx); store.remove(rows.map((o) => o.id), { label: `刪除 ${rows.length} 筆` }); return { message: rows.length > 1 ? `已把 ${rows.length} 筆移到垃圾桶` : `「${titleOf(rows[0])}」已移到垃圾桶`, ids: rows.map((o) => o.id), open: open(s.id) }; }
const fieldDef = (s, a) => { const g = guessType(a.name), type = TYPES[a.type] ? a.type : g.type, name = uniqueName(a.name.trim(), s.fields.map((f) => f.name)), done = a.done || []; return { ...newField(type, { name, ...(a.unit ? { unit: a.unit } : null), ...(a.formula ? { formula: a.formula } : null) }), ...(a.options?.length ? { options: optionsOf(a.options.map((o) => (done.includes(o) ? o + '*' : o)), type) } : null), ...(type === 'relation' ? { relation: relationOf(s, a.to) } : null) }; };
const relationOf = (s, to = 'self') => { if (to === 'self' || norm(to) === norm(s.name)) return { collectionId: s.id, many: true, two: true }; if (['person', 'task', 'note', 'project', 'event'].includes(to)) return { kind: to, many: true }; return { collectionId: findDb(to).id, many: true, two: true }; };
export const previewField = (a) => { const s = findDb(a.database), g = TYPES[a.type] ? a.type : guessType(a.name).type; return `在「${s.name}」加一個欄位：${a.name}（${TYPES[g].name}）`; };
export function addField(a, ctx) { const s = findDb(a.database, ctx), f = s.addField(fieldDef(s, a)); return { message: `「${s.name}」多了「${f.name}」（${TYPES[f.type].name}）`, ids: [s.id], open: open(s.id), data: { field: f.name, type: f.type } }; }

// ---------- 匯入 ----------
async function tableOfText(a, ctx) { const t = await readTable(a.text, a.name); if (!t.rows?.length) throw new Error('看不出表格。第一列放欄位名稱，每一列用逗號、Tab 或直線分開。'); const s = a.database ? findDb(a.database, ctx) : null; return { t, s, ...planImport(t, s) }; }
export async function previewImport(a) { const { s, plan, body } = await tableOfText(a); return `${s ? `加進「${s.name}」` : `新的資料庫「${a.name || '匯入的資料'}」`}：${body.length} 筆\n${plan.filter((p) => p.to !== 'skip').map((p) => `${p.name}（${p.to === 'title' ? '標題' : p.to === 'new' ? TYPES[p.def.type].name : TYPES[s.field(p.to).type].name}）`).join('、')}`; }
export async function importText(a, ctx) {
  const { t, s, plan, body } = await tableOfText(a, ctx); if (s) { const r = applyImport(s, body, plan, { label: `匯入 ${body.length} 筆` }); return { message: `已在「${s.name}」加入 ${r.added} 筆${r.lost ? `，有 ${r.lost} 格看不懂留空` : ''}`, ids: [s.id], open: open(s.id), data: { added: r.added } }; }
  const { importAsDatabase } = await import('./create.mjs'), r = importAsDatabase(a.name || t.name || '匯入的資料', plan, body); return { message: `已匯入成「${titleOf(r.col)}」，${r.added} 筆${r.lost ? `，有 ${r.lost} 格看不懂留空` : ''}`, ids: [r.col.id], open: open(r.col.id), data: { id: r.col.id, added: r.added } };
}

// ---------- 搜尋面板 ----------
/** 「書單 在讀」這種打法：在那個資料庫裡找。沒提到資料庫時，補上一般搜尋找不到的選項、數字和關聯。 */
export function findRows(q, hit, limit = 5) {
  if (hit) { const s = collectionSource(hit.c.id), rest = q.slice(0, q.toLowerCase().indexOf(hit.name.toLowerCase())) + ' ' + q.slice(q.toLowerCase().indexOf(hit.name.toLowerCase()) + hit.name.length); if (!rest.trim()) return []; const r = readQuery(s, rest); return (r.rules.length || r.query ? pickBy(s, r.rules, { query: r.query }) : []).slice(0, limit).map((o) => resultOf(s, o)); }
  const t = q.trim().toLowerCase(), out = []; for (const c of databases()) { const s = collectionSource(c.id), fields = s.fields.filter((f) => !f.main && !['text', 'longtext', 'tags', 'url', 'email', 'phone'].includes(f.type)); for (const o of s.items) { if (titleOf(o).toLowerCase().includes(t)) continue; const f = fields.find((x) => s.text(o, x.id).toLowerCase().includes(t)); if (f) out.push(resultOf(s, o, f)); if (out.length >= limit) return out; } } return out;
}
const resultOf = (s, o, f) => { const side = f ? [f] : s.fields.filter((x) => !x.main && ['status', 'select', 'date', 'text', 'number', 'currency', 'rating'].includes(x.type) && s.text(o, x.id)).slice(0, 2); return { id: o.id, icon: o.icon || s.icon, title: titleOf(o), sub: [s.name, ...side.map((x) => `${x.name}：${s.text(o, x.id)}`)].join('・'), hash: `${open(s.id)}/${o.id}` }; };
