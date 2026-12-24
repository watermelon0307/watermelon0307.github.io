// 挑問題、改一塊、從資料庫組、換時間、選模板
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { CATEGORIES } from '../../core/kinds.mjs';
import { today } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Icon, Seg, Select, Input, Field, DateField, Empty, sheet, confirm, cx, loadCSS } from '../../core/ui.mjs';
import { RANGES, rangeOf } from './range.mjs';
import { METRICS, TEMPLATES, AGG, askOf, metricOf } from './metrics.mjs';
import { gather, healthOn, setHealth, block, createBoard, titleOf, shapesOf, isDate, isNum, canSplit } from './data.mjs';
import { Block, SIZES, put, spanText, answer } from './board.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export async function askHealth() { if (healthOn()) return true; const ok = await confirm({ title: '讓儀表板讀健康紀錄？', text: '睡眠、喝水、步數、體重會變成圖放在儀表板上。別人看得到你的螢幕時也看得到，之後可以在「更多」裡關掉。', ok: '打開' }); if (ok) setHealth(true); return ok; }
const nowOf = (b) => { const r = rangeOf(b.range, b.custom, today()); return [r, gather(r)]; };

/* ---------- 時間範圍 ---------- */
function Custom({ b, close }) { const r = rangeOf(b.range, b.custom, today()), [from, setFrom] = useState(r.from), [to, setTo] = useState(r.until); return html`<div class="cz-form"><${Field} label="從"><${DateField} value=${from} onChange=${(v) => v && setFrom(v)} /></${Field}><${Field} label="到"><${DateField} value=${to} onChange=${(v) => v && setTo(v)} /></${Field}><${Btn} kind="primary" block onClick=${() => { store.update(b.id, { range: 'custom', custom: { from, to } }, { undo: false }); close(); }}>看這段時間</${Btn}></div>`; }
const openCustom = (b) => sheet(({ close }) => html`<${Custom} b=${b} close=${close} />`, { title: '看哪一段時間', size: 's' });
export function RangePick({ b, r, narrow }) { const set = (v) => (v === 'custom' ? openCustom(b) : store.update(b.id, { range: v }, { undo: false, label: '換時間範圍' })), p = { value: b.range || 'week', options: RANGES, label: '時間範圍', onChange: set }; return html`<div class="da-range">${narrow ? html`<${Select} size="s" ...${p} />` : html`<${Seg} ...${p} />`}${b.range === 'custom' ? html`<button type="button" class="cz-link" onClick=${() => openCustom(b)}>${spanText(r)}</button>` : html`<span>${spanText(r)}</span>`}</div>`; }

/* ---------- 模板 ---------- */
export async function make(t) { if (t?.private && !(await askHealth())) return; const b = createBoard(t?.id); go('#/dashboards/' + b.id); if (!t) openAdd(b.id); return b; }
export const Start = ({ onDone }) => html`<div class="da-start">${[...TEMPLATES, null].map((t) => html`<button type="button" key=${t?.id || 'blank'} onClick=${() => { onDone?.(); make(t); }}><${Icon} n=${t?.icon || 'plus'} size=${22} /><b>${t?.name || '空白的'}</b><small>${t?.desc || '自己挑想知道的'}</small></button>`)}</div>`;
export const openNew = () => sheet(({ close }) => html`<${Start} onDone=${close} />`, { title: '新的儀表板', size: 'm' });

/* ---------- 加一塊：勾想知道的問題 ---------- */
function Add({ id, close }) {
  const b = store.get(id), [r, d] = nowOf(b), plain = (m) => b.blocks.find((x) => x.metric === m.id && !x.cfg && !x.title), flip = (m) => { const x = plain(m); put(b, x ? b.blocks.filter((o) => o !== x) : [...b.blocks, block(m.id)], x ? '拿掉一塊' : '加一塊'); }, groups = new Map(); for (const m of METRICS) if (!m.private) groups.set(m.group, [...(groups.get(m.group) || []), m]);
  const line = (m) => { const on = !!plain(m), a = m.private ? {} : answer({ metric: m.id }, r, d); return html`<button type="button" key=${m.id} aria-pressed=${on} class=${cx(on && 'is-on')} onClick=${() => flip(m)}><${Icon} n=${on ? 'check' : m.icon} size=${18} /><span>${m.ask(null, d, r)}</span>${!a.blank && a.say?.[0] && html`<small>${a.say[0]}</small>`}</button>`; };
  return html`<div class="da-add">${[...groups].map(([g, l]) => html`<section key=${g}><h3>${g}</h3>${l.map(line)}</section>`)}<section><h3>健康</h3>${healthOn() ? METRICS.filter((m) => m.private).map(line) : html`<button type="button" onClick=${askHealth}><${Icon} n="lock" size=${18} /><span>讓儀表板讀健康紀錄</span></button>`}</section><section><h3>自己組</h3><button type="button" onClick=${() => { close(); openTable(id); }}><${Icon} n="database" size=${18} /><span>從資料庫或表單的回覆</span><${Icon} n="caret-right" size=${16} /></button></section></div>`;
}
export const openAdd = (id) => sheet(({ close }) => html`<${Add} id=${id} close=${close} />`, { title: '想知道什麼', size: 'm' });

/* ---------- 改一塊 ---------- */
function Edit({ id, blockId, close }) {
  const b = store.get(id), x = b.blocks.find((o) => o.id === blockId); if (!x) return null; const [r, d] = nowOf(b), m = metricOf(x.metric), set = (p, label = '改這一塊') => store.update(id, { blocks: b.blocks.map((o) => (o.id === blockId ? { ...o, ...p } : o)) }, { label, merge: 'da:' + blockId }), cfg = x.cfg || {}, shapes = shapesOf(answer({ ...x, cfg: { ...cfg, chart: undefined } }, r, d)), keep = cfg.chart && { chart: cfg.chart }, only = cfg.category ? 'c:' + cfg.category : cfg.projectId ? 'p:' + cfg.projectId : '';
  return html`<div class="cz-form"><${Field} label="問題"><${Input} value=${x.title || ''} maxlength="60" placeholder=${titleOf({ ...x, title: '' }, d, r)} onInput=${(title) => set({ title })} /></${Field}>${m?.filter && html`<${Field} label="只看"><${Select} label="只看" value=${only} options=${[{ v: '', label: '全部' }, ...CATEGORIES.map((c) => ({ v: 'c:' + c.id, label: c.name })), ...store.all('project', { archived: false }).map((p) => ({ v: 'p:' + p.id, label: p.title || '沒有名稱' }))]} onChange=${(v) => set({ cfg: !v ? keep || undefined : { ...keep, ...(v[0] === 'c' ? { category: v.slice(2) } : { projectId: v.slice(2) }) } })} /></${Field}>`}${shapes.length > 0 && html`<${Field} label="畫成"><${Seg} block label="畫成" value=${cfg.chart || 'bar'} options=${shapes} onChange=${(chart) => set({ cfg: { ...cfg, chart } })} /></${Field}>`}<${Field} label="大小"><${Seg} block value=${x.size || 'm'} options=${SIZES} onChange=${(size) => set({ size })} /></${Field}><${Btn} block onClick=${close}>好了</${Btn}></div>`;
}
export const openEdit = (id, x) => (x.metric === 'table' ? openTable(id, x) : sheet(({ close }) => html`<${Edit} id=${id} blockId=${x.id} close=${close} />`, { title: '改這一塊', size: 's' }));

/* ---------- 從資料庫組一張圖 ---------- */
function Table({ id, x, close }) {
  const b = store.get(id), cols = store.all('collection', { archived: false }), [c, setC] = useState(() => { const first = x?.cfg?.collectionId || cols[0]?.id; return { agg: 'count', chart: 'bar', when: '', ...start(first), ...x?.cfg }; }), [title, setTitle] = useState(x?.title || ''), [r, d] = nowOf(b), col = store.get(c.collectionId), fields = col?.fields || [], nums = fields.filter(isNum), dates = fields.filter(isDate), fx = fields.find((f) => f.id === c.x), draft = { id: 'draft', metric: 'table', size: 'l', title, cfg: c }, set = (p) => setC({ ...c, ...p });
  if (!cols.length) return html`<${Empty} small icon="database" text="還沒有資料庫。做一份表單或開一個資料庫，回來就能組圖。" action=${html`<${Btn} onClick=${() => { close(); go('#/databases'); }}>開資料庫</${Btn}>`} />`;
  const save = () => { const cfg = { ...c, chart: isDate(fx) ? 'line' : c.chart }, next = { ...(x || block('table')), title, cfg }; put(b, x ? b.blocks.map((o) => (o.id === x.id ? next : o)) : [...b.blocks, next], x ? '改這一塊' : '加一塊'); close(); };
  return html`<div class="da-make"><div class="cz-form"><${Field} label="哪個資料庫"><${Select} label="哪個資料庫" value=${c.collectionId} options=${cols.map((o) => ({ v: o.id, label: o.title || '沒有名稱' }))} onChange=${(v) => { setTitle(''); setC({ agg: 'count', chart: 'bar', when: '', ...start(v) }); }} /></${Field}><${Field} label="照什麼分"><${Select} label="照什麼分" value=${c.x} options=${[...fields.filter(canSplit).map((f) => ({ v: f.id, label: f.name })), { v: 'title', label: '每一筆的名稱' }]} onChange=${(v) => set({ x: v })} /></${Field}><${Field} label="看什麼"><${Seg} block value=${c.agg} options=${nums.length ? AGG : AGG.slice(0, 1)} onChange=${(agg) => set({ agg, y: agg === 'count' ? null : c.y || nums[0]?.id })} />${c.agg !== 'count' && html`<${Select} label="哪個數字" value=${c.y} options=${nums.map((f) => ({ v: f.id, label: f.name }))} onChange=${(y) => set({ y })} />`}</${Field}>
      <${Field} label="算哪些"><${Select} label="算哪些" value=${c.when} options=${[{ v: '', label: '全部' }, { v: 'created', label: '這段時間新增的' }, ...dates.map((f) => ({ v: f.id, label: `「${f.name}」在這段時間的` }))]} onChange=${(when) => set({ when })} /></${Field}>${!isDate(fx) && html`<${Field} label="畫成"><${Seg} block value=${c.chart} options=${[{ v: 'bar', label: '長條' }, ...(c.agg === 'avg' ? [] : [{ v: 'donut', label: '圓環' }])]} onChange=${(chart) => set({ chart })} /></${Field}>`}<${Field} label="問題"><${Input} value=${title} maxlength="60" placeholder=${askOf(c, col)} onInput=${setTitle} /></${Field}></div>
    <div class="da-pre"><${Block} b=${draft} r=${r} d=${d} /></div><${Btn} kind="primary" block onClick=${save}>${x ? '改好了' : '放上去'}</${Btn}></div>`;
}
// 一開始就挑最可能有意思的欄位：狀態、單選、分類
const start = (id) => { const f = store.peek(id)?.fields || []; return { collectionId: id, x: (f.find((y) => ['select', 'status'].includes(y.type)) || f.find((y) => ['multi', 'date', 'rating', 'check'].includes(y.type)))?.id || 'title', y: null }; };
export const openTable = (id, x) => sheet(({ close }) => html`<${Table} id=${id} x=${x} close=${close} />`, { title: x ? '改這一塊' : '從資料庫組一張圖', size: 'l' });
