// 一塊：一個問題、一句答案、一張圖
import { html, useRef, useState, useMemo, useEffect, computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Icon, IconBtn, Seg, menu, toast, useSort, moveIn, useNow, cx, loadCSS } from '../../core/ui.mjs';
import { today, fmtShort } from '../../core/time.mjs';
import { BarChart, LineChart, Heatmap, DonutChart } from '../../charts/index.mjs';
import { rangeOf } from './range.mjs';
import { metricOf } from './metrics.mjs';
import { gather, readHealth, healthOn, titleOf, result } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const CHART = { bar: BarChart, line: LineChart, heat: Heatmap, donut: DonutChart };
// 同一種紀錄永遠同一個顏色，換位置、換模板都不變
const TINT = { 待辦: 'cheese', 專注: 'taro', 記帳: 'matcha', 習慣: 'mint', 日程: 'sea', 筆記: 'caramel', 健康: 'strawberry' };
export const SIZES = [{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '整排' }];
export const put = (b, blocks, label) => store.update(b.id, { blocks }, { label });
export const drop = (b, x, name) => { put(b, b.blocks.filter((o) => o.id !== x.id), `拿掉「${name}」`); toast('拿掉了', { undo: true }); };
export const spanText = (r) => (r.from === r.to ? fmtShort(r.from) : `${fmtShort(r.from)} – ${fmtShort(r.to)}`);

/** 一塊板子需要的時間範圍和資料；別處改了待辦、記了帳，這裡會自己跟著變 */
export function useBoard(b) {
  useNow(60000); const now = today(), need = b.blocks.some((x) => metricOf(x.metric)?.private) && healthOn(), [h, setH] = useState(null); useEffect(() => { if (need && !h) import('../health/data.mjs').then(setH, (e) => console.error('健康紀錄讀不到', e)); }, [need]);
  const r = useMemo(() => rangeOf(b.range, b.custom, now), [b.range, b.custom?.from, b.custom?.to, now]), d = useMemo(() => computed(() => gather(r, need && h ? readHealth(h) : null)), [r, need, h]).value; return [r, d];
}
export function answer(b, r, d) { if (metricOf(b.metric)?.private && !healthOn()) return { locked: true }; try { return result(b, r, d); } catch (e) { console.error('這一塊算不出來', b.metric, e); return { broken: true }; } }
// 展示時高度固定，橫條放不下的：能加總的併成「其他」，百分比和堆疊的只留前幾個
function squeeze(p, height) { if (p.direction !== 'horizontal') return p; const n = Math.max(3, Math.floor((height - (p.stacked ? 40 : 6)) / 33)); return !(p.data?.length > n) ? p : p.format === 'percent' || p.stacked ? { ...p, data: p.data.slice(0, n) } : { ...p, limit: n - 1 }; }
export function Block({ b, r, d, more, arrange, table, height, big, onFix }) {
  const m = metricOf(b.metric), title = titleOf(b, d, r), x = answer(b, r, d), { type, props: raw = {} } = x.chart || {}, props = height ? squeeze(raw, height) : raw, C = CHART[type], one = props.y === 'value' && type !== 'donut', p = one ? { ...props, y: undefined, series: [{ key: 'value', name: x.unitName || m?.group || '數量', color: TINT[m?.group] || 'cheese' }] } : type === 'heat' ? { ...props, color: TINT[m?.group] } : props;
  return html`<article class=${cx('da-block', 'is-' + (b.size || 'm'), arrange && 'is-arr')} data-id=${b.id}><header>${arrange && html`<${Icon} n="grip-vertical" size=${16} />`}<h2>${title}${m?.still && html`<em>現在</em>`}</h2>${more && html`<span data-cht-skip><${IconBtn} n="dots-three" size="s" label=${`「${title}」的更多動作`} onClick=${more} /></span>`}</header>
    ${x.locked ? html`<p class="da-none">健康的數字要打開權限才看得到。${onFix && html`<button type="button" class="cz-link" onClick=${() => onFix(b, 'health')}>打開</button>`}</p>` : x.gone ? html`<p class="da-none">這個資料庫或欄位已經不在了。${onFix && html`<button type="button" class="cz-link" onClick=${() => onFix(b, 'table')}>換一個</button>`}</p>` : x.broken ? html`<p class="da-none">這一塊算不出來，可以拿掉再放一次。</p>` : x.blank || !C ? html`<p class="da-none">${m?.hint || '這段時間沒有資料'}</p>`
      : html`<p class="da-say"><b>${x.say[0]}</b>${x.say[1] && html`<span>${x.say[1]}</span>`}</p><div class="da-chart"><${C} key=${table ? 't' : 'c'} ...${p} title=${title} bare ...${table && { view: 'table' }} ...${height && { height }} ...${big && { textSize: 'l' }} /></div>`}</article>`;
}
export function Grid({ b, pane, r, d, arrange, edit, onFix, skip }) {
  const box = useRef(), [tables, setTables] = useState([]), narrow = pane.size === 'narrow'; useSort(box, { disabled: !arrange, onSort: ({ id, index }) => put(b, moveIn(b.blocks, id, index), '換位置') });
  const size = (x, v) => put(b, b.blocks.map((o) => (o.id === x.id ? { ...o, size: v } : o)), '改大小'), more = (x, i) => (e) => { const m = metricOf(x.metric), name = titleOf(x, d, r), on = tables.includes(x.id); menu(e.currentTarget, [{ label: '改這一塊', icon: 'pencil', run: () => edit(x) }, { label: on ? '看圖' : '看數字', icon: on ? 'chart-bar' : 'table', run: () => setTables(on ? tables.filter((k) => k !== x.id) : [...tables, x.id]) }, m?.link && { label: `打開${m.group}`, icon: 'arrow-up-right', run: () => pane.go(m.link) }, '-', ...(narrow ? [] : [...SIZES.map((s) => ({ label: s.label, checked: (x.size || 'm') === s.v, run: () => size(x, s.v) })), '-']), i > 0 && { label: '往前', icon: 'arrow-up', run: () => put(b, moveIn(b.blocks, x.id, i - 1), '換位置') }, i < b.blocks.length - 1 && { label: '往後', icon: 'arrow-down', run: () => put(b, moveIn(b.blocks, x.id, i + 1), '換位置') }, { label: '拿掉', icon: 'x', danger: true, run: () => drop(b, x, name) }].filter(Boolean), { title: name }); };
  return html`<div class=${cx('da-grid', arrange && 'is-arr')} ref=${box} data-list="blocks" data-axis="grid">${b.blocks.filter((x) => !(skip && metricOf(x.metric)?.private)).map((x, i) => (arrange ? html`<div key=${x.id} class=${'da-slot is-' + (x.size || 'm')} data-id=${x.id}><${Block} b=${{ ...x, size: 'l' }} r=${r} d=${d} arrange /><footer>${!narrow && html`<${Seg} size="s" label="大小" value=${x.size || 'm'} options=${SIZES} onChange=${(v) => size(x, v)} />`}<${IconBtn} n="x" size="s" label=${`拿掉「${titleOf(x, d, r)}」`} onClick=${() => drop(b, x, titleOf(x, d, r))} /></footer></div>` : html`<${Block} key=${x.id} b=${x} r=${r} d=${d} more=${more(x, i)} table=${tables.includes(x.id)} onFix=${onFix} />`))}</div>`;
}
