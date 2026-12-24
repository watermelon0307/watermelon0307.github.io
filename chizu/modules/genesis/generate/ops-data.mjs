// 會動到「選項名字」和「幾分制」的改法。畫面上的數字、篩選、算式、範例都寫著原本的名字或分數，
// 只換欄位的話，首頁那格「已看完」會變成 0，所以要一起換。
import { list, walkApp, updateNode } from '../../../genesis/spec.mjs';

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v), esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), nameOf = (o) => (plain(o) ? o.name : o);
const need = (v, text) => { if (!v) throw new Error(text); return v; };
const fieldOf = (s, table, id) => { const t = need(s.tables.find((x) => x.id === table && !x.kind), `沒有「${table}」這張資料表`); return { t, f: need(t.fields.find((x) => x.id === id), '沒有這個欄位') }; };
const putField = (s, table, id, patch) => ({ ...s, tables: s.tables.map((t) => (t.id !== table ? t : { ...t, fields: t.fields.map((f) => (f.id === id ? patch(f) : f)) })) });
const eachNode = (s, test, patch) => { const ids = []; walkApp(s, (n) => { if (test(n)) ids.push(n.id); }); return ids.reduce((x, id) => updateNode(x, id, patch), s); };
/** 走過每一個字串。own：是不是寫在這個欄位底下（{ status:'想看' }） */
const mapText = (v, fn, field, own = false, key = '') => (typeof v === 'string' ? fn(v, own, key) : Array.isArray(v) ? v.map((x) => mapText(x, fn, field, own, key)) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapText(x, fn, field, own || k === field, k)])) : v);
const PARTS = ['pages', 'dialogs', 'vars', 'actions', 'automations'], KEEP = new Set(['id', 'type', 'icon', 'do', 'page', 'table', 'field', 'group', 'var', 'op', 'color', 'tone', 'look']);

const COLORS = ['cheese', 'sea', 'matcha', 'strawberry', 'caramel', 'taro', 'cocoa', 'gray'];
const freeColor = (options) => COLORS.find((c) => !options.some((o) => o.color === c)) || COLORS[options.length % COLORS.length];
/** 自己列了選項的元件（篩選、分段）跟著多一個、少一個 */
const withOptions = (s, table, f, change) => { const names = new Set(f.options.map((o) => o.name)); return eachNode(s, (n) => Array.isArray(n.props?.options) && n.props.options.length && ((n.props.table === table && n.props.field === f.id) || (n.props.options.length === names.size && n.props.options.every((o) => names.has(nameOf(o))))), (n) => ({ ...n, props: { ...n.props, options: change(n.props.options) } })); };

function addOptions(s, { table, field, add }) {
  const { f } = fieldOf(s, table, field), options = [...list(f.options)]; for (const name of list(add)) { if (options.some((o) => o.name === name)) continue; let id = name, n = 2; while (options.some((o) => o.id === id)) id = `${name}_${n++}`; options.push({ id, name, color: freeColor(options) }); }
  const fresh = options.slice(list(f.options).length); return withOptions(putField(s, table, field, (x) => ({ ...x, options })), table, { ...f, options: list(f.options) }, (l) => [...l, ...fresh.map((o) => (plain(l[0]) ? { ...o } : o.name))]);
}
function removeOption(s, { table, field, remove }) {
  const { f } = fieldOf(s, table, field), gone = need(list(f.options).find((o) => o.name === remove), `沒有「${remove}」這個選項`), used = new RegExp(`\\.by\\.${esc(field)}\\.${esc(remove)}(?![\\p{L}\\p{N}_])`, 'u');
  const cut = putField(s, table, field, (x) => ({ ...x, ...([gone.id, gone.name].includes(x.def) ? { def: null } : null), options: x.options.filter((o) => o !== gone) })), next = withOptions(cut, table, f, (l) => l.filter((o) => nameOf(o) !== remove));
  return eachNode(next, (n) => n.type === 'stats' && list(n.props?.items).length > 1 && n.props.items.some((x) => used.test(String(x.value))), (n) => ({ ...n, props: { ...n.props, items: n.props.items.filter((x) => !used.test(String(x.value))) } }));
}
function renameOption(s, { table, field, rename: { from, to } }) {
  const { f } = fieldOf(s, table, field); need(list(f.options).some((o) => o.name === from), `沒有「${from}」這個選項`); need(!f.options.some((o) => o.name === to), `已經有「${to}」了`);
  // 別的欄位也有同名的選項時（兩張表都有「完成」），只換看得出是在講這一欄的
  const only = !s.tables.some((t) => list(t.fields).some((x) => !(t.id === table && x.id === field) && list(x.options).some((o) => o.name === from))), path = new RegExp(`(\\.by\\.${esc(field)})\\.${esc(from)}(?![\\p{L}\\p{N}_])`, 'gu'), by = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(to) ? `.${to}` : `[${JSON.stringify(to)}]`;
  const word = (v, own, key) => { if (v === from) return own || (only && !KEEP.has(key)) ? to : v; return v.replace(/\{\{[^}]*\}\}/g, (e) => { const x = e.replace(path, (_, head) => head + by); return own || only || new RegExp(`\\.${esc(field)}\\b`).test(e) ? x.split(`"${from}"`).join(`"${to}"`) : x; }); }, swap = (v) => mapText(v, word, field);
  const named = putField(s, table, field, (x) => ({ ...x, ...(x.def === from ? { def: to } : null), options: x.options.map((o) => (o.name === from ? { ...o, name: to } : o)) }));
  return { ...named, ...Object.fromEntries(PARTS.map((k) => [k, swap(named[k])])), tables: named.tables.map((t) => (t.kind ? t : { ...t, ...(t.on ? { on: swap(t.on) } : null), ...(t.id === table && t.rows ? { rows: t.rows.map((r) => ({ ...r, ...(r[field] === from ? { [field]: to } : null) })) } : null) })) };
}
/** 選項：add 多幾個、remove 拿掉一個、rename 改名 */
export const option = (s, o) => (o.add ? addOptions(s, o) : o.remove ? removeOption(s, o) : renameOption(s, o));

export const round = (n) => Math.round(n * 100) / 100;
/** 分數的上限：評分欄位沒寫就是 5；一般數字沒有上限就不算是分數 */
export const topOf = (f) => (f?.type === 'rating' ? f.max || 5 : f?.type === 'number' && f.max && f.unit === '分' ? f.max : 0);
/** 幾分制。10 分以內還是星星，再多就改用數字填 */
export function scale(s, { table, field, max }) {
  const { f } = fieldOf(s, table, field), was = need(topOf(f), '這一欄不是分數'), k = max / was, stars = max <= 10, mine = new RegExp(`\\b(?:record|form|item)\\.${esc(field)}$`), times = (v) => (typeof v === 'number' && v > 1 ? round(v * k) : v), inside = new RegExp(`(\\b(?:item|record)\\.${esc(field)}\\s*(?:>=|<=|>|<|=)\\s*)(\\d+(?:\\.\\d+)?)`, 'g');
  const { unit, min, max: _, ...rest } = f, next = putField(s, table, field, () => (stars ? { ...rest, type: 'rating', max } : { ...rest, type: 'number', min: 0, max, unit: '分' }));
  const rows = { ...next, tables: next.tables.map((t) => (t.id === table && t.rows ? { ...t, rows: t.rows.map((r) => (typeof r[field] === 'number' ? { ...r, [field]: round(r[field] * k) } : r)) } : t)) };
  // 篩選「4 分以上」要跟著變成「8 分以上」；「1 分以上」是在問有沒有打過分，不動
  const filters = eachNode(rows, (n) => n.data?.table === table && plain(n.data.filter?.[field]), (n) => ({ ...n, data: { ...n.data, filter: { ...n.data.filter, [field]: Object.fromEntries(Object.entries(n.data.filter[field]).map(([op, v]) => [op, times(v)])) } } }));
  const inputs = eachNode(filters, (n) => mine.test(n.bind || '') && ['rating', 'number', 'slider'].includes(n.type), (n) => ({ ...n, type: stars ? 'rating' : 'number', props: stars ? { label: n.props?.label, max } : { label: n.props?.label, min: 0, max, unit: '分' } }));
  const cards = stars ? inputs : eachNode(inputs, (n) => String(n.props?.rating || '').includes(`item.${field}`), (n) => { const { rating, ...props } = n.props; return { ...n, props: { ...props, sub: [props.sub, `{{item.${field}}} 分`].filter(Boolean).join('・') } }; });
  return { ...cards, ...Object.fromEntries(PARTS.map((key) => [key, mapText(cards[key], (v) => (v.includes('{{') ? v.replace(inside, (_, a, n) => a + times(+n)) : v), field)])) };
}
/** 欄位換位置：表單、明細列了欄位的也照同樣的順序 */
export function moveField(s, { table, field, to }) {
  const { t, f } = fieldOf(s, table, field), rest = t.fields.filter((x) => x !== f), fields = [...rest.slice(0, to), f, ...rest.slice(to)], order = ['title', ...fields.map((x) => x.id)], sort = (l) => [...l].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return eachNode({ ...s, tables: s.tables.map((x) => (x.id === table ? { ...x, fields } : x)) }, (n) => ['form', 'detail'].includes(n.type) && n.props?.table === table && Array.isArray(n.props.fields) && n.props.fields.includes(field), (n) => ({ ...n, props: { ...n.props, fields: sort(n.props.fields) } }));
}
