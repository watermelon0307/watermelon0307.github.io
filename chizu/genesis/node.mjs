// 畫一個節點：算屬性、看顯示條件、接上資料與事件，再交給 kit/ 裡那一種元件去畫。
//   每個元件的畫面收到：n 節點、d 目錄裡的定義、p 算好的屬性、ctx、rt、design（編輯中）、fire(事件, 內容, ctx?)、on(事件) 有沒有接東西、
//   kids(ctx?, 方向?) 畫裡面的元件、value／set 綁定的值、field 綁到的欄位、rows 清單資料、one(第幾筆) 這一筆的屬性與 ctx、label 無障礙名稱
import { html, useErrorBoundary, useMemo, useState } from '../core/lib.mjs';
import { Icon, cx, toast } from '../core/ui.mjs';
import { compOf, defaultsOf } from './catalog.mjs';
import { list } from './spec.mjs';
import { queryRows, rowInfo, rowView, fieldOf, calcOf, groupRows } from './scope.mjs';
import { MemoryDB, fakeRows } from './tables.mjs';
import { boxStyle, lookStyle } from './theme.mjs';

const views = new Map();
/** 登記一種元件的畫面。box：外框的 class；own：樣式交給元件自己放（外框不套） */
export const view = (types, fn, more = {}) => [].concat(types).forEach((t) => views.set(t, { fn, ...more }));
export const viewOf = (type) => views.get(type) || null;
export const drawn = () => [...views.keys()];

const defaults = new Map(), defaultProps = (type) => { if (!defaults.has(type)) defaults.set(type, defaultsOf(type)); return defaults.get(type); };
/** 照現在的寬度把 at.mid、at.wide 疊上去 */
export function sized(n, size) { if (!n.at || size === 'narrow') return n; const l = [n.at.mid, size === 'wide' ? n.at.wide : null].filter(Boolean); return l.length ? l.reduce((a, x) => ({ ...a, props: { ...a.props, ...x.props }, style: { ...a.style, ...x.style }, hidden: x.hidden ?? a.hidden }), n) : n; }
const PER_ITEM = /\{\{[^}]*\b(?:item|index)\b/, perItem = (v) => typeof v === 'string' && PER_ITEM.test(v);
// 元件的無障礙名稱：「每一筆的標題」（{{item.title}}）不是這個元件叫什麼，拿來當名稱會把大括號原樣唸出來
const named = (v) => (perItem(v) ? '' : v);

export const Nodes = ({ nodes, ctx, dir = 'column' }) => list(nodes).map((n, i) => html`<${Node} key=${n.id} n=${n} ctx=${ctx} dir=${dir} i=${i} />`);

// 顏色可以跟著資料走（色票、分類）：bg、color 寫成 {{…}} 時照這一筆算
const painted = (s, rt, ctx) => (/\{\{/.test(`${s?.bg}${s?.color}`) ? { ...s, bg: rt.soft(s.bg, ctx, ''), color: rt.soft(s.color, ctx, '') } : s);
export function Node({ n: raw, ctx, dir = 'column', i = 0 }) {
  const { rt, design } = ctx, size = rt.size.value, n = useMemo(() => sized(raw, size), [raw, size]), d = compOf(n.type), V = viewOf(n.type), [broken, retry] = useErrorBoundary((e) => rt.problem(e, { node: raw.id })), here = useMemo(() => ({ ...ctx, node: raw.id }), [ctx, raw.id]);
  let ok = !n.hidden; if (ok && n.show !== undefined) { try { ok = rt.test(n.show, here); } catch (e) { rt.problem(e, here); ok = false; } } if (!ok && !design) return null;
  const look = lookStyle(painted(n.style, rt, here)), m = n.motion || {}, cls = cx('gn-n', 'is-' + n.type, V?.box, !V?.own && (n.style?.bg || n.style?.border) && 'has-look', !ok && 'is-off', !design && m.in && 'in-' + m.in, m.hover && 'hv-' + m.hover, !design && m.loop && 'lp-' + m.loop);
  const style = { ...(n.type === 'float' ? null : boxStyle(n.style, dir)), ...(V?.own ? null : look), ...(m.in ? { '--gn-delay': (m.delay || 0) + 'ms' } : null) }, wrap = (kids, more = '') => html`<div class=${cx(cls, more)} data-gid=${raw.id} data-dir=${dir} style=${style} role=${n.aria && !V?.named ? 'group' : undefined} aria-label=${n.aria && !V?.named ? n.aria : undefined}>${kids}</div>`;
  if (!d || !V) return design ? wrap(html`<p class="gn-bad"><${Icon} n="circle-alert" />不認得的元件「${n.type}」</p>`) : null;
  if (broken) return wrap(html`<p class="gn-bad" role="alert"><${Icon} n="circle-alert" />這一塊沒有畫出來：${broken.message}<button type="button" onClick=${retry}>再試一次</button></p>`);
  return wrap(html`<${Body} n=${n} d=${d} V=${V} ctx=${here} look=${V.own ? look : null} dir=${dir} i=${i} />`);
}

function Body({ n, d, V, ctx, look, i }) {
  const { rt, design } = ctx, all = { ...defaultProps(n.type), ...n.props }, p = {}; for (const [k, v] of Object.entries(all)) p[k] = k === 'code' ? v : d.item && perItem(v) ? v : rt.soft(v, ctx, typeof v === 'string' ? '' : v);
  const fire = (event, payload = {}, at) => { if (design || !n.on?.[event]?.length) return; return rt.fire(n, event, payload, { ...(at || ctx), node: n.id }); }, on = (event) => !!n.on?.[event]?.length;
  // 沒有綁定時自己記著，拉進畫面馬上就能玩
  const [own, setOwn] = useState(undefined), bound = d.bind && n.bind; let value = own; if (bound) { try { value = rt.read(n.bind, ctx); } catch (e) { rt.problem(e, ctx); value = undefined; } }
  const set = (v, more) => { if (design) return; if (bound) { try { rt.write(n.bind, v, ctx); } catch (e) { return toast(e.message, { tone: 'warn' }); } } else setOwn(v); fire('change', { value: v, ...more }); };
  const field = bound ? boundField(rt, n.bind, ctx) : null, rows = d.data === 'list' ? rowsOf(rt, n, ctx, d, design) : null, one = (k) => perRow(rt, n, d, all, p, ctx, rows.entries[k], k);
  const error = bound && n.bind.startsWith('form.') ? ctx.form?.errors.value[n.bind.slice(5)] : null, kids = (c, dir) => html`<${Kids} n=${n} ctx=${c || ctx} dir=${dir} design=${design} />`;
  return html`<${V.fn} ...${{ n, d, p, ctx, rt, design, fire, on, kids, value, set, field, rows, one, look, error, i, size: rt.size.value }} label=${n.aria || p.label || named(p.title) || named(p.text) || ''} />`;
}
const Kids = ({ n, ctx, dir, design }) => (n.children?.length ? html`<${Nodes} nodes=${n.children} ctx=${ctx} dir=${dir || 'column'} />` : design ? html`<div class="gn-drop" data-drop=${n.id}><${Icon} n="plus" />把元件放進來</div>` : null);
function boundField(rt, bind, ctx) { const [root, k] = bind.split('.'); try { const s = root === 'form' ? ctx.form?.table && rt.table(ctx.form.table) : root === 'item' ? ctx.source : root === 'record' ? rt.recordRow(ctx)?.source : null; return s ? fieldOf(s, k) : null; } catch { return null; } }

// ---------- 清單 ----------
const samples = new WeakMap();
// 編輯時還沒有資料，用假的一筆頂著，才看得到樣子
function sampleSource(rt, table) { let db = samples.get(rt); if (!db || db.spec !== rt.spec) samples.set(rt, db = { spec: rt.spec, db: new MemoryDB(rt.spec, { rows: fakeRows(rt.spec, 3), kindSource: rt.kinds }) }); return db.db.source(table); }
export function rowsOf(rt, n, ctx, d, design) {
  const q = n.data || {}; try {
    if (q.table) { const s = rt.table(q.table); if (!s) return { entries: [], total: 0, missing: true }; const r = queryRows(s, q, (v) => rt.resolve(v, ctx)); if (!r.items.length && design && !s.items.length) { const fake = sampleSource(rt, q.table); if (fake) return { source: fake, entries: fake.items.map((item) => ({ key: item.id, item, source: fake })), total: fake.items.length, sample: true }; } return { source: s, entries: r.items.map((item) => ({ key: item.id, item, source: s })), total: r.total }; }
    if (q.list !== undefined) { const v = rt.resolve(q.list, ctx), l = Array.isArray(v) ? v : Array.isArray(v?.rows) ? v.rows : list(v); return { entries: l.map((x, i) => { const r = rowInfo(x); return r ? { key: r.item.id, item: r.item, source: r.source } : { key: x?.id ?? 'i' + i, item: x }; }), total: l.length }; }
  } catch (e) { rt.problem(e, ctx); return { entries: [], total: 0, error: e.message }; }
  return { entries: [], total: 0, none: true };
}
const children = new WeakMap();
/** 清單裡第 i 筆的 ctx。同一筆用同一個物件，畫面才不會每次都重算 */
export function itemCtx(ctx, nodeId, e, i) { let m = children.get(ctx); if (!m) children.set(ctx, m = new Map()); const k = nodeId + e.key, hit = m.get(k); if (hit && hit.item === e.item && hit.source === e.source && hit.index === i) return hit; const c = { ...ctx, item: e.item, source: e.source, index: i, node: nodeId }; if (m.size > 5000) m.clear(); m.set(k, c); return c; }
function perRow(rt, n, d, all, p, ctx, e, i) { const c = itemCtx(ctx, n.id, e, i), out = { ...p }; if (d.item) for (const [k, v] of Object.entries(all)) if (perItem(v)) out[k] = rt.soft(v, c); return { p: out, ctx: c, item: e.source ? rowView(e.source, e.item) : e.item, raw: e.item, key: e.key, source: e.source }; }

/** 選了資料來算一個數字（統計、進度、儀表） */
export function valueOf(rt, n, ctx, given) { const q = n.data; if (!q?.table) return given; try { const s = rt.table(q.table); if (!s) return null; const f = (v) => rt.resolve(v, ctx); return calcOf(s, queryRows(s, q, f).items, { calc: q.calc || 'count', field: q.field, where: q.where }, f); } catch (e) { rt.problem(e, ctx); return null; } }
/** 圖表要的 [{ name, value, date?, tone? }] */
export function chartRows(rt, n, ctx) {
  const q = n.data || {}; try { const f = (v) => rt.resolve(v, ctx); if (q.table) { const s = rt.table(q.table); return s ? groupRows(s, queryRows(s, q, f).items, { group: q.group, bucket: q.bucket, calc: q.calc || 'count', field: q.field, where: q.where }, f) : []; }
    if (q.list !== undefined) { const v = f(q.list), l = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.entries(v).map(([name, value]) => ({ name, value })) : [], x = n.props?.x, y = n.props?.y; return l.map((r, i) => (r && typeof r === 'object' ? { name: String(r[x] ?? r.name ?? r.title ?? i + 1), value: Number(r[y] ?? r.value ?? r.count ?? 0), ...(r.date ? { date: r.date } : null) } : { name: String(i + 1), value: Number(r) || 0 })); }
  } catch (e) { rt.problem(e, ctx); } return [];
}
