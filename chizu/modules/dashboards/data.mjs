// 把散在各處的紀錄整理成算圖用的小表。健康資料要使用者打開才讀。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { ymd, toDate, addDays, diffMinutes, dateOf } from '../../core/time.mjs';
import { occurrences } from '../../core/agenda.mjs';
import { catName } from '../../core/kinds.mjs';
import { groupRows } from '../../charts/index.mjs';
import { metricOf, askOf, TEMPLATES } from './metrics.mjs';

export const healthOn = () => !!settings.get('dashboards.health', false), setHealth = (on) => settings.set('dashboards.health', !!on);
const day = (t) => (!t ? null : t.length === 10 ? t : ymd(toDate(t))), live = (k) => store.all(k, { archived: false }), catOf = (id) => (id ? catName?.(id) || id : '沒分類');
export function gather(r, health = null) {
  const tasks = live('task'), title = (id, d) => store.get(id)?.title || d, events = occurrences(r.id === 'today' ? addDays(r.from, -6) : r.from, r.to).filter((o) => !(o.allDay ?? o.event.allDay) && o.event.status !== 'cancelled').map((o) => ({ date: dateOf(o.startAt), minutes: Math.min(1440, Math.max(0, diffMinutes(o.startAt, o.endAt))) }));
  const done = tasks.flatMap((t) => [...(t.status === 'done' && t.doneAt ? [{ date: day(t.doneAt), category: t.category, projectId: t.projectId }] : []), ...(t.doneLog || []).filter((x) => x?.at || x?.due).map((x) => ({ date: day(x.at || x.due), category: t.category, projectId: t.projectId }))]);
  return { tasks, done, open: tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled' && !t.parentId), projects: live('project').filter((p) => p.status !== 'done'), habits: live('habit').filter((h) => !h.paused), notes: live('note').map((n) => ({ date: day(n.createdAt) })), events, health: health || { sleep: [], water: [], steps: [], weight: [] },
    focus: live('session').filter((s) => s.type !== 'break' && s.minutes > 0 && s.startAt).map((s) => { const at = toDate(s.startAt); return { date: ymd(at), hour: at.getHours(), minutes: s.minutes, category: s.category || (s.taskId && store.get(s.taskId)?.category), projectId: s.projectId || (s.taskId && store.get(s.taskId)?.projectId) || null }; }),
    foreign: live('expense').filter((e) => e.amount && (e.currency || 'TWD') !== 'TWD' && day(e.date) >= r.from && day(e.date) <= r.until).length, money: live('expense').filter((e) => e.date && e.amount && (e.currency || 'TWD') === 'TWD').map((e) => ({ date: day(e.date), type: e.type === 'in' || e.type === 'income' ? 'in' : e.type === 'transfer' ? 'move' : 'out', amount: Math.abs(+e.amount) || 0, category: e.category })),
    names: { cat: catOf, project: (id) => title(id, '刪掉的專案'), money: (id) => (!id ? '沒分類' : ledger.value?.(id) || MONEY[id] || id) } };
}
// 分類的說法以記帳模組為準；它還沒載到時先用這張小表
const ledger = signal(null); import('../ledger/cats.mjs').then((m) => { ledger.value = typeof m.catName === 'function' ? m.catName : null; }, () => {});
const MONEY = { food: '吃喝', drink: '飲料', traffic: '交通', transport: '交通', shopping: '購物', home: '居家', rent: '房租', bills: '帳單', fun: '娛樂', health: '醫療', study: '學習', travel: '旅行', social: '人情', salary: '薪水', other: '其他' };
/** h 是健康模組的 data.mjs，使用者打開權限後才會載入；只拿日期和數字 */
export const readHealth = (h) => { const l = (t) => h.listOf(t).filter((o) => o.value > 0).map((o) => ({ date: o.date, value: o.value })); return { sleep: l('sleep').map((x) => ({ date: x.date, minutes: x.value })), water: l('water'), steps: l('steps'), weight: l('weight') }; };

const show = (f, v) => { if (v === null || v === undefined || v === '') return null; if (Array.isArray(v)) { const l = v.map((x) => show({ ...f, many: true }, x)).filter(Boolean); return l.length ? l : null; } if (f.options?.length) return f.options.find((o) => o.id === v || o.name === v)?.name || String(v); if (typeof v === 'boolean') return v ? '有' : '沒有'; if (f.type === 'relation' || f.type === 'person') return store.get(v)?.title || String(v); return typeof v === 'object' ? v.title || v.name || null : String(v); };
export const isDate = (f) => f?.type === 'date', isNum = (f) => ['number', 'currency', 'percent', 'rating', 'progress', 'duration'].includes(f?.type), canSplit = (f) => ['select', 'multi', 'status', 'check', 'date', 'text', 'tags', 'person', 'relation', 'rating', 'number'].includes(f?.type);
export function runTable(cfg, r) {
  const col = store.get(cfg.collectionId); if (!col || col.deletedAt) return { gone: true }; const fields = col.fields || [], fx = cfg.x === 'title' ? { type: 'title' } : fields.find((f) => f.id === cfg.x), fy = fields.find((f) => f.id === cfg.y), when = fields.find((f) => f.id === cfg.when); if (!fx) return { gone: true };
  const all = live('record').filter((o) => o.collectionId === col.id), at = (o) => (cfg.when === 'created' ? day(o.createdAt) : when ? day(String(o.props?.[when.id] || '').slice(0, 25)) : null), rows = (cfg.when ? all.filter((o) => { const d = at(o); return d && d >= r.from && d <= r.to; }) : all).map((o) => ({ x: fx.type === 'title' ? o.title || '沒有名稱' : isDate(fx) ? day(String(o.props?.[fx.id] || '').slice(0, 25)) : show(fx, o.props?.[fx.id]) ?? '沒有填', y: fy ? +o.props?.[fy.id] : 1 })), agg = fy && cfg.agg !== 'count' ? cfg.agg : 'count';
  const g = groupRows(rows, { x: 'x', ...(agg !== 'count' && { y: 'y' }), agg, ...(isDate(fx) ? { bucket: r.bucket } : { limit: 8, sort: cfg.chart === 'line' ? undefined : 'desc' }) }), total = agg === 'count' ? rows.length : rows.reduce((s, x) => s + (x.y || 0), 0) / (agg === 'avg' ? Math.max(1, rows.filter((x) => Number.isFinite(x.y)).length) : 1), money = fy?.type === 'currency' || fy?.money, unit = agg === 'count' ? '筆' : fy?.unit || '';
  return { total, say: [money && agg !== 'count' ? `NT$ ${Math.round(total).toLocaleString('en-US')}` : `${(+total.toFixed(1)).toLocaleString('en-US')} ${unit}`, agg === 'avg' ? '平均' : agg === 'sum' ? '合計' : `一共${cfg.when ? '，在這段時間裡' : ''}`], chart: { type: cfg.chart === 'donut' ? 'donut' : cfg.chart === 'line' || isDate(fx) ? 'line' : 'bar', props: { ...g, unit, ...(money && agg !== 'count' && { format: 'money' }), legend: false, ...(cfg.chart !== 'line' && cfg.chart !== 'donut' && !isDate(fx) && { direction: 'horizontal', valueLabels: 'all' }) } }, blank: !rows.length };
}
// 同一份數字換一種畫法：各占多少的（錢花在哪裡）可以畫成圓環，照日子走的可以畫成折線；換了會看不懂的就不給換
const SHAPES = { bar: { v: 'bar', label: '長條' }, donut: { v: 'donut', label: '圓環' }, line: { v: 'line', label: '折線' } };
export function shapesOf(x) { const { type, props: p = {} } = x?.chart || {}; return type !== 'bar' || p.y !== 'value' || p.stacked || p.format === 'percent' ? [] : [SHAPES.bar, p.direction === 'horizontal' ? SHAPES.donut : SHAPES.line]; }
function reshape(x, want) {
  if (!want || !shapesOf(x).some((s) => s.v === want && want !== 'bar')) return x; const { data, format, unit, note } = x.chart.props;
  return { ...x, chart: { type: want, props: { data, x: 'name', y: 'value', format, unit, note, ...(want === 'line' && { xType: 'category', legend: false }) } } };
}
export const titleOf = (b, d, r) => b.title?.trim() || (b.metric === 'table' ? askOf(b.cfg || {}, store.get(b.cfg?.collectionId)) : metricOf(b.metric)?.ask(b.cfg, d, r) || '這一塊'), result = (b, r, d) => (b.metric === 'table' ? runTable(b.cfg || {}, r) : metricOf(b.metric) ? reshape(metricOf(b.metric).run({ r, d, cfg: b.cfg }), b.cfg?.chart) : { gone: true });
export const block = (metric, cfg, size) => ({ id: 'b' + shortId(5), metric, size: size || (metricOf(metric)?.wide ? 'l' : 'm'), ...(cfg && { cfg }) });
export const createBoard = (t, d = {}) => { const tpl = TEMPLATES.find((x) => x.id === t); return store.create('dashboard', { title: tpl?.name || '新的儀表板', range: tpl?.range || 'week', custom: null, blocks: (tpl?.blocks || []).map((b) => (Array.isArray(b) ? block(...b) : block(b))), ...d }, { label: `新增儀表板「${d.title || tpl?.name || ''}」` }); };
export const boards = () => store.all('dashboard', { archived: false }).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
