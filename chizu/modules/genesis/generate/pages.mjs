// 常用的頁：年度報告、統計、月曆、看板、地圖、時間軸、排行、照片牆、抽一個、表格。
// 「加一頁…」和「一句話做應用」都從這裡拿；資料不夠時會說要先補哪個欄位。
import { el, box, from, css, click, go, open, show, options, bind, aria, undated, filler, SOUND, FILM, SOLID } from '../templates/kit.mjs';
import { finishOf, withStamp } from '../../../genesis/stamp.mjs';
import { list, walkApp, uniqueId } from '../../../genesis/spec.mjs';

export const ownTables = (spec) => spec.tables.filter((t) => !t.kind);
/** 應用的主角：畫面上最常用到的那張表 */
export function mainTable(spec) { const n = new Map(); walkApp(spec, (x) => { const id = x.data?.table || x.props?.table; if (id) n.set(id, (n.get(id) || 0) + 1); }); return ownTables(spec).map((t, i) => [t, (n.get(t.id) || 0) - i * 0.1]).sort((a, b) => b[1] - a[1])[0]?.[0] || null; }
export function rolesOf(t) { const g = (...types) => list(t.fields).filter((f) => types.includes(f.type)); return { image: g('image')[0], date: g('date')[0], pick: g('select', 'status')[0], picks: g('select', 'status', 'multi', 'tags'), nums: g('currency', 'number', 'duration'), num: g('currency', 'number', 'duration')[0], money: g('currency')[0], rating: g('rating')[0], tags: g('tags', 'multi')[0], check: g('check')[0], long: g('longtext')[0], place: g('location')[0] }; }
const val = (f, more = '') => (f ? `{{item.${f.id}${more}}}` : ''), join = (...parts) => parts.filter(Boolean).join('・');
const toRecord = (spec, t) => { const p = spec.pages.find((x) => x.of === t.id); return p ? click(go(p.id)) : null; };
/** 一筆一筆的樣子：有圖用卡片牆，沒有圖用清單 */
export function itemsOf(spec, t, data = {}, look) {
  const r = rolesOf(t), date = val(r.date, ' | date:"M月D日"'), src = from(t.id, { sort: [{ field: r.date?.id || 'createdAt', dir: 'desc' }], ...data }), tap = toRecord(spec, t);
  if (r.image && look !== 'list') return el('cards', { image: val(r.image), title: '{{item.title}}', sub: join(val(r.pick), date), ...(r.rating ? { rating: val(r.rating) } : null), min: 150, empty: '還沒有東西' }, src, tap);
  return el('list', { title: '{{item.title}}', sub: join(date, val(r.tags || (r.long && look !== 'list' ? r.long : null))), ...(r.pick ? { badge: val(r.pick) } : null), ...(r.num ? { meta: val(r.num) } : null), empty: '還沒有東西' }, src, tap);
}
/** 聲音、影片、3D 模型：在一筆的頁上要能直接聽、直接看，不是只有一個檔名 */
export function previewOf(f) {
  const src = `{{record.${f.id}}}`, type = { [SOUND]: ['audio', { title: f.name }], [FILM]: ['video', {}], [SOLID]: ['model3d', { height: 280 }] }[f.accept]; return f.type === 'file' && type ? el(type[0], { src, ...type[1] }, show(`record.${f.id}.count > 0`), aria(f.name)) : null;
}
/** 說出來的欄位變成規格裡的欄位：「人物關係」要連回同一張表 */
export const fieldFor = ({ self, ...f }, table) => (self ? { ...f, relation: { table, many: true } } : f);
const unitOf = (f) => (f?.type === 'currency' ? '元' : f?.unit || '');
const charts = (t, r, data) => [r.pick && el('donut', { title: r.pick.name, unit: '筆' }, from(t.id, { ...data, group: r.pick.id, calc: 'count' })), r.tags && el('bar', { title: r.tags.name, unit: '筆', horizontal: true }, from(t.id, { ...data, group: r.tags.id, calc: 'count' })), r.rating && el('ranking', { title: '{{item.title}}', field: r.rating.id, unit: '分', top: 5 }, from(t.id, { ...data, sort: [{ field: r.rating.id, dir: 'desc' }] }))];
const DATE = { id: 'day', name: '日期', type: 'date', def: 'today' };
// 一年看了什麼，照「看完那天」算；沒有這種日期才用第一個日期欄
const yearDate = (t) => finishOf(t)?.date || rolesOf(t).date;
const lacking = (t, dialog) => { const p = finishOf(t); return { ...(p ? { state: p.state.id, done: p.done || ['是'] } : null), dialog }; };
const KINDS = {
  year: { name: '年度報告', icon: 'sparkles', need: (r) => !r.date && DATE, width: 'narrow', side: (t, dialog) => { const d = yearDate(t); return filler(t.id, d.id, d.name, lacking(t, dialog)); }, make: (t, r, title, spec, v, dialog) => { const d = yearDate(t), y = { filter: { [d.id]: 'thisYear' } }; return [
    el('heading', { level: 1, text: '{{today | date:"YYYY"}}', sub: title }, css({ text: 'center', mt: 24 })),
    box('grid', { min: 120, gap: 12 }, [el('stat', { label: '今年一共', unit: '筆' }, from(t.id, { ...y, calc: 'count' })), r.num && el('stat', { label: r.num.name, unit: unitOf(r.num) }, from(t.id, { ...y, calc: 'sum', field: r.num.id })), r.rating && el('stat', { label: '平均' + r.rating.name, unit: '分' }, from(t.id, { ...y, calc: 'avg', field: r.rating.id }))].filter(Boolean)), undated(t.id, d.id, lacking(t, dialog)),
    el('bar', { title: '每個月', unit: '筆' }, from(t.id, { ...y, group: d.id, bucket: 'month', calc: 'count' })), ...charts(t, r, y)]; } },
  stats: { name: '統計', icon: 'chart-pie', make: (t, r) => [
    box('grid', { min: 120, gap: 12 }, [el('stat', { label: '一共', unit: '筆' }, from(t.id, { calc: 'count' })), r.num && el('stat', { label: r.num.name + '加總', unit: unitOf(r.num) }, from(t.id, { calc: 'sum', field: r.num.id })), r.rating && el('stat', { label: '平均' + r.rating.name, unit: '分' }, from(t.id, { calc: 'avg', field: r.rating.id }))].filter(Boolean)),
    r.date && el('area', { title: '每個月', unit: r.num ? unitOf(r.num) : '筆' }, from(t.id, { group: r.date.id, bucket: 'month', ...(r.num ? { calc: 'sum', field: r.num.id } : { calc: 'count' }) })), ...charts(t, r, {})] },
  calendar: { name: '月曆', icon: 'calendar-days', need: (r) => !r.date && DATE, make: (t, r, title, spec) => [el('calendar', { date: r.date.id, title: '{{item.title}}' }, from(t.id), toRecord(spec, t))] },
  board: { name: '看板', icon: 'square-kanban', width: 'full', need: (r) => !r.pick && { id: 'state', name: '狀態', type: 'select', options: options(['還沒|gray', '進行中|cheese', '完成|matcha|done']), def: '還沒' }, make: (t, r, title, spec) => [el('board', { group: r.pick.id, show: [r.date, r.tags, r.num].filter(Boolean).map((f) => f.id), height: 560 }, from(t.id), toRecord(spec, t))] },
  gantt: { name: '甘特圖', icon: 'chart-gantt', width: 'full', need: (r) => !r.date && DATE, make: (t, r, title, spec) => [el('gantt', { date: r.date.id, height: 420 }, from(t.id), toRecord(spec, t))] },
  map: { name: '地圖', icon: 'map-pin', need: (r) => !r.place && { id: 'spot', name: '在哪裡', type: 'location' }, make: (t, r, title, spec) => [el('map', { field: r.place.id, title: '{{item.title}}', height: 420 }, from(t.id), toRecord(spec, t)), itemsOf(spec, t, { filter: { [r.place.id]: { filled: true } } }, 'list')] },
  timeline: { name: '時間軸', icon: 'history', need: (r) => !r.date && DATE, make: (t, r, title, spec) => [el('timeline', { date: val(r.date), title: '{{item.title}}', text: val(r.long || r.pick) }, from(t.id, { sort: [{ field: r.date.id, dir: 'desc' }] }), toRecord(spec, t))] },
  rank: { name: '排行', icon: 'trophy', need: (r) => !r.rating && !r.num && { id: 'rating', name: '評分', type: 'rating', max: 5 }, make: (t, r, title, spec) => { const f = r.rating || r.num; return [el('ranking', { title: '{{item.title}}', field: f.id, unit: r.rating ? '分' : unitOf(f), top: 20 }, from(t.id, { sort: [{ field: f.id, dir: 'desc' }] }), toRecord(spec, t))]; } },
  gallery: { name: '相簿', icon: 'images', need: (r) => !r.image && { id: 'photo', name: '照片', type: 'image' }, make: (t, r, title, spec) => [el('cards', { image: val(r.image), title: '{{item.title}}', sub: val(r.date, ' | date:"M月D日"'), min: 160, empty: '放第一張照片，這裡就會亮起來' }, from(t.id, { filter: { [r.image.id]: { filled: true } } }), toRecord(spec, t))] },
  random: { name: '抽一個', icon: 'dices', width: 'narrow', make: (t) => [el('heading', { level: 1, text: '讓運氣決定' }, css({ text: 'center', mt: 24 })), el('lots', { text: '抽一個' }, from(t.id))] },
  table: { name: '總表', icon: 'table', width: 'wide', make: (t) => [el('table', { show: ['title', ...list(t.fields).slice(0, 6).map((f) => f.id)], edit: true }, from(t.id))] },
  note: { name: '新的一頁', icon: 'file-text', width: 'narrow', make: (t, r, title, spec, v) => [el('textarea', { placeholder: '想寫什麼都可以', rows: 14 }, bind('vars.' + v), aria(title))] }
};
export const PAGE_NAMES = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.name]));
export const PAGE_SAYS = { year: '這一年有多少、每個月的變化、最喜歡的', stats: '總數、每個月的變化、各占多少', calendar: '照日期放在月曆上', board: '照狀態分欄，可以拖來拖去', gantt: '照日期排成一條一條，看得到先後', map: '有地點的放到地圖上', timeline: '照日期一路往下看', rank: '分數高的在前面', gallery: '只看照片', random: '不知道選哪個時讓它抽', table: '像試算表一樣一次改很多', note: '可以自己寫字的一頁' };
/** 照種類做一頁 → { ops, page, need:[要補的欄位] }。沒有資料表可以用時給一頁能寫字的 */
export function pageOps(kind, spec, { table = mainTable(spec), title } = {}) {
  const k = KINDS[table ? kind : 'note'] || KINDS.note, name = title || k.name, id = uniqueId(kind || 'more', spec.pages.map((p) => p.id)), need = table && k.need ? k.need(rolesOf(table)) : null, ops = [];
  let t = table; if (need) { const f = { ...need, id: uniqueId(need.id, t.fields.map((x) => x.id)) }; ops.push({ op: 'field', table: t.id, field: f }); t = { ...t, fields: [...t.fields, f] }; }
  let v = ''; if (k === KINDS.note) { v = uniqueId('page_text', spec.vars.map((x) => x.id)); ops.push({ op: 'var', value: { id: v, name, type: 'text', value: '', keep: true } }); }
  const side = k.side ? uniqueId('undated', spec.dialogs.map((d) => d.id)) : ''; if (side) ops.push({ op: 'dialog', value: k.side(t, side) });
  const page = { id, title: name, icon: k.icon, ...(k.width ? { width: k.width } : null), children: k.make(t, rolesOf(t || { fields: [] }), name, spec, v, side).filter(Boolean) };
  ops.push({ op: 'page', value: page }); return { ops, page, need: need ? [need] : [] };
}
export const hasComp = (spec, ...types) => { let hit = false; walkApp(spec, (n) => { if (types.includes(n.type)) hit = true; return !hit; }); return hit; };
/** 應用裡是不是已經有這種頁 */
export function hasPage(spec, kind) { if (kind === 'year') return spec.pages.some((p) => /年度|今年|年終/.test(p.title)); if (kind === 'stats') return hasComp(spec, 'bar', 'area', 'line', 'donut', 'radar', 'ranking'); return hasComp(spec, { calendar: 'calendar', board: 'board', gantt: 'gantt', map: 'map', timeline: 'timeline', rank: 'ranking', random: 'lots', table: 'table', gallery: 'cards' }[kind] || '-') || (kind === 'random' && hasComp(spec, 'wheel')); }

/** 沒有合適的骨架時，照說出來的欄位做一個 */
export function scratch({ name, fields, thing }) {
  // 列出來的第一個欄位像名字（書名、路線），或不知道在記什麼的時候，它就是每一筆的名稱
  const first = fields[0], head = fields.length > 1 && first.type === 'text' && !first.id && (!thing || first.name === thing || /(?:名|名稱|名字|標題|品項|項目|路線|題目|主題|題)$/.test(first.name)) ? first.name : ''; if (head) fields = fields.slice(1);
  const f = [], add = (x) => { if (!f.some((y) => y.id === x.id || y.name === x.name)) f.push(x); };
  fields.forEach((x, i) => add({ ...fieldFor(x, 'items'), id: x.id && !f.some((y) => y.id === x.id) ? x.id : `f${i + 1}` })); if (f.length < 2) { add({ id: 'kind', name: '分類', type: 'tags' }); add({ id: 'day', name: '日期', type: 'date', def: 'today' }); add({ id: 'note', name: '備註', type: 'longtext' }); }
  thing = thing || head; name = name || (thing ? thing + '紀錄' : ''); const t = { id: 'items', name: thing || '紀錄', icon: 'folder', titleName: head || '名稱', fields: f }, r = rolesOf(t), base = { pages: [{ id: 'one', of: 'items' }] };
  return { name: name || '我的小應用', icon: 'shapes', color: 'cheese', desc: `記下${thing || '每一筆'}`, theme: { id: 'auto' }, nav: { type: 'bottom' }, tables: [withStamp(t)], vars: [{ id: 'q', name: '搜尋', type: 'text', value: '' }, ...(r.pick ? [{ id: 'pick', name: r.pick.name, type: 'text', value: '' }] : [])],
    pages: [
      { id: 'home', title: thing || '全部', icon: 'layout-list', header: 'none', children: [box('row', { justify: 'between' }, [el('heading', { level: 1, text: name || '我的小應用', sub: '{{items.count}} 筆' })], css({ mt: 16 })), el('search', { placeholder: '找名稱或內容' }, bind('vars.q')), r.pick && el('filter', { table: 'items', field: r.pick.id, all: '全部', look: 'chips' }, bind('vars.pick')), itemsOf(base, t, { search: '{{vars.q}}', ...(r.pick ? { filter: { [r.pick.id]: '{{vars.pick}}' } } : null) }), el('float', { icon: 'plus', text: '新增' }, click(open('add')))].filter(Boolean) },
      { id: 'look', title: '回頭看', icon: 'chart-pie', children: KINDS.stats.make(t, r).filter(Boolean) },
      { id: 'one', of: 'items', title: '{{record.title}}', icon: 'file-text', width: 'narrow', children: [r.image && el('image', { src: `{{record.${r.image.id}}}`, alt: '{{record.title}}', ratio: '4/3' }, show(`record.${r.image.id} != ""`)), ...f.map(previewOf), el('detail', { table: 'items', record: '{{params.id}}', edit: true }), el('button', { text: '刪掉這一筆', icon: 'trash-2', kind: 'plain' }, css({ align: 'start', mt: 24 }), click({ do: 'delete', table: 'items', id: '{{params.id}}', confirm: true }, { do: 'back' }))].filter(Boolean) }
    ],
    dialogs: [{ id: 'add', title: '新增', children: [el('form', { table: 'items', fields: ['title', ...f.filter((x) => !['formula', 'created', 'updated'].includes(x.type)).slice(0, 7).map((x) => x.id)], submit: '存起來' }, { on: { done: [{ do: 'close' }, { do: 'notify', text: '記好了' }] } })] }] };
}
