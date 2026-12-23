// 整理清單與計算：篩選、排序、合併、轉換、去重、統計、設定變數、公式。全部在這台裝置上算，不花虹幣。
import { defineNode } from '../registry.mjs';
import { resolve, evaluate, split, compare } from '../expr.mjs';
import { eachPass, sortBy } from './data.mjs';
import { asList, getter, num, bullets, clip, show, fail, toText, itemText, hasVar, uniq } from './util.mjs';

const LIST = (o = {}) => ({ id: 'list', label: '清單', type: 'list', required: true, vars: true, hint: '選前面步驟給的清單。', ...o });
const PATH = (o) => ({ type: 'text', vars: false, ...o });
const SAMPLE = [{ id: 'a', title: '整理專案需求', due: '2026-12-24', priority: 'high' }, { id: 'b', title: '回信給小安', due: '2026-12-26', priority: 'normal' }];
const nameOf = (path) => String(path ?? '').replace(/^\{\{\s*|\s*\}\}$/g, '').replace(/^item\./, '').trim();
const COMMON = { title: '標題', name: '名稱', due: '期限', date: '日期', startAt: '開始時間', start: '開始時間', updatedAt: '更新時間', createdAt: '建立時間', priority: '優先程度', category: '分類', folder: '資料夾', project: '專案', amount: '金額', size: '大小', status: '狀態', tags: '標籤' };
const pathName = (path) => { const p = nameOf(path); return COMMON[p] || p; };

// ---------- 篩選、排序、去重 ----------
defineNode({
  type: 'data.filter', name: '篩選清單', desc: '只留下符合條件的', icon: 'list-filter', group: 'data', keywords: '過濾 條件 挑選',
  fields: [LIST(), { id: 'conditions', label: '留下符合這些的', type: 'conditions', of: 'item', required: true, hint: '每一筆都會檢查，用 {{item.欄位}}，例如 {{item.priority}} 等於 high。' }],
  outputs: [{ id: 'items', name: '符合的', type: 'list', sample: SAMPLE.slice(0, 1) }, { id: 'rest', name: '不符合的', type: 'list', sample: SAMPLE.slice(1) }, { id: 'count', name: '符合幾筆', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- 整理專案需求' }],
  summary: (p) => (p.conditions?.rules?.length ? `${p.conditions.rules.length} 個條件${p.conditions.rules.length > 1 ? (p.conditions.op === 'or' ? '，符合一個就留' : '，都要符合') : ''}` : '還沒設條件'),
  run: async ({ params: p, scope }) => { const list = asList(p.list), items = [], rest = []; list.forEach((x, i) => (eachPass(p.conditions, x, scope, i) ? items : rest).push(x)); return { items, rest, count: items.length, text: listText(items) }; }
});
export const listText = (items) => (items.length ? bullets(items.map((x) => itemText(x))) : '');
// 高中低、狀態這類有固定順序的字，照意思排，不是照筆畫
const RANK = { critical: 0, high: 1, normal: 2, low: 3 };
const rankOf = (path) => (nameOf(path).split('.').pop() === 'priority' ? (v) => RANK[v] ?? v : (v) => v);
defineNode({
  type: 'data.sort', name: '排序清單', desc: '照某個欄位排，可以只留前幾筆', icon: 'arrow-down-wide-narrow', group: 'data', keywords: '順序 最新 最大 前幾名',
  fields: [LIST(), PATH({ id: 'by', label: '照哪個欄位', placeholder: 'due', hint: '欄位名稱，例如 due（期限）、title（標題）。不填就照每一項本身。' }), { id: 'dir', label: '順序', type: 'select', default: 'asc', options: [{ v: 'asc', label: '小到大、早到晚' }, { v: 'desc', label: '大到小、晚到早' }] }, { id: 'limit', label: '只留前幾筆', type: 'number', min: 1, max: 5000, placeholder: '全部' }],
  outputs: [{ id: 'items', name: '排好的清單', type: 'list', sample: SAMPLE }, { id: 'count', name: '幾筆', type: 'number', sample: 2 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- 整理專案需求\n- 回信給小安' }],
  summary: (p) => [p.by ? `照${pathName(p.by)}` : '照內容', p.dir === 'desc' ? '大到小' : '小到大', p.limit && `留 ${show(p.limit)} 筆`].filter(Boolean).join('・'),
  run: async ({ params: p }) => { const get = getter(p.by), rank = rankOf(p.by), items = asList(p.list).map((x, i) => ({ x, i, k: rank(get(x)) })).sort((a, b) => sortBy(a.k, b.k, p.dir === 'desc') || a.i - b.i).map((r) => r.x).slice(0, num(p.limit) > 0 ? num(p.limit) : undefined); return { items, count: items.length, text: listText(items) }; }
});
const keyOf = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '').trim().toLowerCase());
defineNode({
  type: 'data.dedupe', name: '去掉重複', desc: '一樣的只留第一筆', icon: 'copy-minus', group: 'data', keywords: '重複 去重 唯一 相同',
  fields: [LIST(), PATH({ id: 'by', label: '看哪個欄位', placeholder: 'title', hint: '這個欄位一樣就算重複。不填就比對整筆內容。' }), { id: 'like', label: '內容幾乎一樣也算', type: 'toggle', default: false, advanced: true, hint: '用標題和內文比對，改了幾個字的副本也抓得到。' }],
  outputs: [{ id: 'items', name: '留下的', type: 'list', sample: SAMPLE }, { id: 'removed', name: '重複的', type: 'list', sample: [] }, { id: 'count', name: '留下幾筆', type: 'number', sample: 2 }],
  summary: (p) => (p.like ? '內容幾乎一樣也算' : p.by ? `${pathName(p.by)}一樣就算` : '整筆一樣才算'),
  run: async ({ params: p }) => {
    const list = asList(p.list), get = getter(p.by), seen = new Set(), items = [], removed = [];
    for (const x of list) { const v = get(x), bare = v && typeof v === 'object' && !Array.isArray(v) && !p.by ? Object.fromEntries(Object.entries(v).filter(([k]) => !['id', 'url', 'key', 'createdAt', 'updatedAt'].includes(k))) : v, k = keyOf(bare); if (p.by && !k) { items.push(x); continue; } (seen.has(k) ? removed : items).push(x); seen.add(k); }
    if (p.like && items.length > 1) { const { duplicates } = await import('../../text/index.mjs'), gone = new Set(); for (const g of duplicates(items.map((x, i) => ({ id: i, title: x?.title || '', text: typeof x === 'object' ? x?.text || x?.excerpt || x?.note || '' : String(x) }))).filter((g) => g.type === 'copy')) g.ids.map(Number).sort((a, b) => a - b).slice(1).forEach((i) => gone.add(i)); return { items: items.filter((_, i) => !gone.has(i)), removed: [...removed, ...items.filter((_, i) => gone.has(i))], count: items.length - gone.size }; }
    return { items, removed, count: items.length };
  }
});

// ---------- 合併、轉換 ----------
defineNode({
  type: 'data.merge', name: '合併兩份清單', desc: '接在一起，或用同一個欄位對起來', icon: 'merge', group: 'data', keywords: '合併 接起來 對應 vlookup join',
  fields: [{ id: 'mode', label: '怎麼合', type: 'select', default: 'concat', options: [{ v: 'concat', label: '接在一起' }, { v: 'join', label: '用欄位對起來' }] }, LIST({ id: 'a', label: '第一份' }), LIST({ id: 'b', label: '第二份' }), PATH({ id: 'key', label: '用哪個欄位對', placeholder: 'id', required: true, when: (p) => p.mode === 'join', hint: '兩邊的欄位名稱不同時，寫成 email=mail。對不到的保留第一份原本的樣子。' })],
  outputs: [{ id: 'items', name: '合併後的清單', type: 'list', sample: SAMPLE }, { id: 'count', name: '幾筆', type: 'number', sample: 2 }],
  summary: (p) => (p.mode === 'join' ? `用${pathName(p.key) || '欄位'}對起來` : '接在一起'),
  run: async ({ params: p, log }) => {
    const a = asList(p.a), b = asList(p.b); if (p.mode !== 'join') { const items = [...a, ...b]; return { items, count: items.length }; }
    const [ka, kb = ka] = String(p.key || '').split('=').map((s) => s.trim()); if (!ka) throw fail('還沒填要用哪個欄位對起來。'); const ga = getter(ka), gb = getter(kb), map = new Map(b.map((x) => [keyOf(gb(x)), x])); let miss = 0;
    const items = a.map((x) => { const y = map.get(keyOf(ga(x))); if (!y || !keyOf(ga(x))) { miss++; return x; } return { ...y, ...Object.fromEntries(Object.entries(Object(x)).filter(([, v]) => v !== null && v !== '')) }; }); if (miss) log?.(`有 ${miss} 筆在第二份裡找不到對應的`, 'warn'); return { items, count: items.length };
  }
});
const AS = [{ v: 'items', label: '清單' }, { v: 'text', label: '文字' }, { v: 'csv', label: 'CSV 表格' }, { v: 'json', label: 'JSON' }];
defineNode({
  type: 'data.transform', name: '轉換格式', desc: '重新命名欄位，或排成文字、表格', icon: 'shuffle', group: 'data', keywords: '格式 對應 欄位 csv json 文字 排版',
  fields: [
    LIST(), { id: 'as', label: '變成', type: 'select', default: 'items', options: AS },
    { id: 'template', label: '每一筆寫成', type: 'longtext', raw: true, of: 'item', vars: true, when: (p) => p.as === 'text', default: '- {{item.title}}', placeholder: '- {{item.title}}（{{item.due}}）', hint: '每一筆都會套用一次，用 {{item.欄位}} 放進內容。' },
    { id: 'map', label: '欄位', type: 'map', raw: true, of: 'item', vars: true, when: (p) => p.as !== 'text', hint: '左邊是新的名稱，右邊是原本的欄位，例如「標題」＝{{item.title}}。不填就保留全部欄位。' }
  ],
  outputs: [{ id: 'items', name: '轉換後的清單', type: 'list', sample: [{ 標題: '整理專案需求', 期限: '2026-12-24' }] }, { id: 'text', name: '轉換後的文字', type: 'longtext', sample: '- 整理專案需求' }],
  summary: (p) => { const n = Object.keys(p.map || {}).length; return `變成${AS.find((x) => x.v === (p.as || 'items'))?.label}${p.as !== 'text' && n ? `・${n} 個欄位` : ''}`; },
  run: async (ctx) => {
    const { params: p, scope } = ctx, raw = ctx.node?.params || p, list = asList(p.list), at = (item, index) => ({ ...scope, item, index }), as = p.as || 'items';
    if (as === 'text') { const tpl = String(raw.template ?? '- {{item.title}}'); const lines = list.map((x, i) => oneOf(tpl, x, at(x, i))); return { items: list, text: lines.join(tpl.includes('\n') ? '\n\n' : '\n') }; }
    const map = Object.entries(raw.map || {}).filter(([k]) => k.trim()), items = map.length ? list.map((x, i) => Object.fromEntries(map.map(([k, v]) => [k.trim(), cell(v, x, at(x, i))]))) : list;
    if (as === 'csv') { const { jsonToCsv } = await import('../../calc/data.mjs'); return { items, text: jsonToCsv(items.map((x) => (x && typeof x === 'object' ? x : { 內容: x })), { arrays: 'join', guard: true }) }; }
    return { items, text: as === 'json' ? JSON.stringify(items, null, 2) : listText(items) };
  }
});
// 右邊可以是 {{item.title}}、加了處理的變數，或只寫欄位名稱
const cell = (v, item, scope) => (hasVar(v) ? resolve(v, scope) : typeof v === 'string' && v.trim() ? getter(v)(item) ?? (item && typeof item === 'object' && nameOf(v) in item ? null : /^[\w.[\]]+$/.test(v.trim()) ? null : v) : v ?? null);
const oneOf = (tpl, item, scope) => toText(resolve(tpl, scope));

// ---------- 統計 ----------
const CALC = [{ v: 'count', label: '數有幾筆' }, { v: 'sum', label: '加總' }, { v: 'avg', label: '平均' }, { v: 'max', label: '最大' }, { v: 'min', label: '最小' }];
// 'sum'、'sum:amount'、{ op, field } 都接受
function calcOf(p) { const c = p.calc; if (c && typeof c === 'object') return { op: c.op || c.type || 'count', field: c.field || p.field }; const [op, ...f] = String(c || 'count').split(':'); return { op: CALC.some((x) => x.v === op) ? op : 'count', field: f.join(':') || p.field }; }
const DAY = /^\d{4}-\d{2}-\d{2}T/;
const groupName = (v) => (v === null || v === undefined || v === '' ? '（沒有填）' : typeof v === 'object' ? itemText(v) : DAY.test(v) ? v.slice(0, 10) : v === true ? '是' : v === false ? '否' : String(v));
defineNode({
  type: 'data.aggregate', name: '統計', desc: '分組數數量、加總或算平均', icon: 'sigma', group: 'data', keywords: '分組 加總 平均 數量 統計 圖表',
  fields: [LIST(), PATH({ id: 'by', label: '照什麼分組', placeholder: 'category', hint: '欄位名稱，例如 category（分類）。不填就全部算在一起。' }), { id: 'calc', label: '算什麼', type: 'select', default: 'count', options: CALC }, PATH({ id: 'field', label: '哪個數字欄位', placeholder: 'amount', required: true, when: (p) => !['count', undefined, ''].includes(p.calc) && !String(p.calc).includes(':') && typeof p.calc !== 'object' })],
  outputs: [{ id: 'groups', name: '各組結果', type: 'list', sample: [{ name: '工作', value: 5, count: 5 }, { name: '學習', value: 3, count: 3 }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- 工作：5\n- 學習：3' }, { id: 'total', name: '全部合起來', type: 'number', sample: 8 }],
  summary: (p) => { const c = calcOf(p); return [p.by && `照${pathName(p.by)}`, c.op === 'count' ? '數有幾筆' : `${pathName(c.field) || '數字'}${CALC.find((x) => x.v === c.op).label}`].filter(Boolean).join('・'); },
  run: async ({ params: p, log }) => {
    const list = asList(p.list), { op, field } = calcOf(p), get = getter(p.by), val = getter(field), map = new Map(); if (op !== 'count' && !field) throw fail('還沒填要算哪個數字欄位。'); let bad = 0;
    for (const x of list) { const g = p.by ? get(x) : null, names = !p.by ? ['全部'] : Array.isArray(g) ? (g.length ? uniq(g.map(groupName)) : ['（沒有填）']) : [groupName(g)]; const v = op === 'count' ? 1 : num(val(x)); if (v === null) { bad++; continue; } for (const n of names) (map.get(n) || map.set(n, []).get(n)).push(v); }
    if (bad) log?.(`有 ${bad} 筆的「${pathName(field)}」不是數字，沒有算進去`, 'warn');
    const groups = [...map].map(([name, vs]) => ({ name, value: round(work(op, vs)), count: vs.length })), byDate = groups.every((g) => /^\d{4}-\d{2}(-\d{2})?$/.test(g.name)); groups.sort((a, b) => (byDate ? a.name.localeCompare(b.name) : b.value - a.value || compare(a.name, b.name)));
    const all = [...map.values()].flat(), total = p.by && op === 'count' ? list.length - bad : round(work(op, all)); return { groups, total, text: groups.length ? bullets(groups.map((g) => `${g.name}：${g.value.toLocaleString('en-US')}${op === 'count' ? '' : `（${g.count} 筆）`}`)) : '沒有可以統計的資料。' };
  }
});
const work = (op, v) => { if (!v.length) return 0; const sum = v.reduce((s, x) => s + x, 0); return { count: v.length, sum, avg: sum / v.length, max: v.reduce((a, b) => Math.max(a, b), -Infinity), min: v.reduce((a, b) => Math.min(a, b), Infinity) }[op]; };
const round = (n) => Math.round(n * 1e6) / 1e6;

// ---------- 設定變數、公式 ----------
defineNode({
  type: 'data.set', name: '設定變數', desc: '把常用的值先整理好，後面直接用', icon: 'variable', group: 'data', keywords: '變數 固定值 名稱 參數',
  fields: [{ id: 'vars', label: '變數', type: 'map', required: true, vars: true, hint: '左邊是名稱，右邊是內容。後面用 {{這一步.名稱}} 拿出來。' }],
  outputs: (p = {}) => { const l = Object.entries(p.vars || {}).filter(([k]) => k.trim()); return l.length ? l.map(([k, v]) => ({ id: k.trim(), name: k.trim(), type: typeOf(v), sample: hasVar(v) ? null : v })) : [{ id: 'value', name: '變數', type: 'text', sample: '' }]; },
  summary: (p) => { const k = Object.keys(p.vars || {}).filter((x) => x.trim()); return k.length ? clip(k.join('、'), 24) : '還沒有變數'; },
  run: async ({ params: p }) => { const out = Object.fromEntries(Object.entries(p.vars || {}).filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), v])); if (!Object.keys(out).length) throw fail('還沒有填任何變數。'); return out; }
});
const typeOf = (v) => (typeof v === 'number' ? 'number' : Array.isArray(v) ? 'list' : v && typeof v === 'object' ? 'json' : 'text');
defineNode({
  type: 'calc.formula', name: '公式計算', desc: '算數字、日期，或用函式處理文字', icon: 'calculator', group: 'data', keywords: '計算 公式 加減 日期 函式 數學',
  fields: [{ id: 'expr', label: '算式', type: 'longtext', raw: true, required: true, vars: true, placeholder: '{{tasks.count}} * 25', hint: '可以用 + - * / 和 SUM、ROUND、IF、DAYS 這些函式。文字要加引號。' }],
  outputs: [{ id: 'value', name: '結果', type: 'json', sample: 75 }, { id: 'text', name: '結果（文字）', type: 'text', sample: '75' }],
  summary: (p) => (p.expr ? show(p.expr) : '還沒有算式'),
  run: async (ctx) => { const src = String(ctx.node?.params?.expr ?? ctx.params.expr ?? '').trim().replace(/^=/, ''); if (!src) throw fail('還沒有寫算式。'); const value = compute(src, ctx.scope || {}); return { value, text: toText(value) }; }
});
// {{變數}} 先取出原本的值再放進算式：文字不會破壞語法，日期和清單也保持原樣
function compute(src, scope) { const names = {}; let i = 0; const expr = split(src).map((s) => { if (s.expr === undefined) return s.text; const k = 'zz_' + String.fromCharCode(97 + (i % 26)) + '_' + i++; names[k] = resolve(s.raw, scope); return `(${k})`; }).join(''); return evaluate(expr, { ...scope, ...names }); }
