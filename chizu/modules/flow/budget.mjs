// UI-019 費用與預算：這個月花了多少、哪條流程花的、到多少就停，以及先算一算再決定要不要這樣跑。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, toDate, startOfMonth, endOfMonth, WEEK } from '../../core/time.mjs';
import { Page, Btn, Icon, Select, Slider, Empty, prompt, toast, menu, cx } from '../../core/ui.mjs';
import { estimate, monthlyRuns, COINS_PER_YUAN, LIMITS } from '../../flow/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { flows, FlowIcon, coinText, yuan, useRuns, whole } from './parts.mjs';

const num = (n) => Math.round(n).toLocaleString('zh-TW');
const SPANS = [{ v: 'month', label: '這個月' }, { v: 'last', label: '上個月' }, { v: 'days', label: '最近 90 天' }];
function spanOf(v) {
  const first = startOfMonth(today()); if (v === 'last') { const to = addDays(first, -1); return { from: startOfMonth(to), to, name: '上個月' }; }
  return v === 'days' ? { from: addDays(today(), -89), to: today(), name: '最近 90 天' } : { from: first, to: today(), end: endOfMonth(today()), name: '這個月' };
}
// 日帳：{ 日期: { 流程代號: 虹幣 } }。刪掉執行紀錄不會讓這裡少掉
function useSpent({ from, to }) {
  const book = settings.get('flow.spent', {});
  return useMemo(() => { const byDay = {}, byFlow = {}; let total = 0; for (const [d, row] of Object.entries(book || {})) if (d >= from && d <= to) for (const [id, c] of Object.entries(row)) { byDay[d] = (byDay[d] || 0) + c; byFlow[id] = (byFlow[id] || 0) + c; total += c; } return { byDay, byFlow, total }; }, [book, from, to]);
}

// ---------- 花了多少 ----------
function Days({ byDay, from, to, cap }) {
  const [at, set] = useState(-1), list = []; for (let d = from; d <= to; d = addDays(d, 1)) list.push([d, byDay[d] || 0]);
  const max = Math.max(1, ...list.map(([, n]) => n)), hot = list[at], day = (d) => `${toDate(d).getMonth() + 1}月${toDate(d).getDate()}日（${WEEK[toDate(d).getDay()]}）`, n = list.length, tick = (i) => (n <= 8 || i === n - 1 || (n - 1 - i) % Math.ceil(n / 6) === 0);
  return html`<div class="fs-coinbars" onPointerLeave=${() => set(-1)}><p>${hot ? html`<b>${day(hot[0])}</b>${hot[1] ? coinText(hot[1]) : '沒有花費'}` : '每天花的虹幣'}</p><div role="group" aria-label="每天花的虹幣">${list.map(([d, c], i) => html`<span key=${d} tabindex=${c ? 0 : undefined} aria-label=${c ? `${day(d)} ${coinText(c)}` : undefined} onPointerEnter=${() => set(i)} onFocus=${() => set(i)} onBlur=${() => set(-1)}><i class=${cx(cap > 0 && c >= cap && 'is-full')} style=${{ height: (c ? Math.max(3, Math.round((c / max) * 64)) : 0) + 'px' }} /><small>${tick(i) ? (d === today() ? '今天' : `${toDate(d).getMonth() + 1}/${toDate(d).getDate()}`) : ''}</small></span>`)}</div></div>`;
}
function Spent({ span, spent, cap }) {
  const month = span.end && cap > 0, used = month ? Math.min(1, spent.total / cap) : 0;
  return html`<section class="fs-spent"><div><span>${span.name}花了</span><strong>${num(spent.total)}<small>虹幣</small></strong><em>約 ${yuan(spent.total)}</em>
    ${month ? html`<div class=${cx('fs-meter', used >= 1 ? 'is-full' : used >= 0.8 && 'is-near')} role="meter" aria-label="這個月用掉上限的多少" aria-valuemin="0" aria-valuemax=${cap} aria-valuenow=${Math.round(spent.total)}><i style=${{ width: used * 100 + '%' }} /></div><p>${used >= 1 ? `已經到這個月的上限 ${num(cap)}，會花虹幣的步驟先停著。` : `這個月最多 ${num(cap)}，還可以用 ${num(cap - spent.total)}。`}</p>` : span.end && html`<p>沒有設每月上限。</p>`}</div>
    <${Days} byDay=${spent.byDay} from=${span.from} to=${span.to} cap=${settings.get('flow.caps', {})?.day} /></section>`;
}
function ByFlow({ span, spent, pane }) {
  const [runs] = useRuns({ days: 92, limit: 3000 }, [span.from]), rows = Object.entries(spent.byFlow).filter(([, c]) => c >= 0.5).sort((a, b) => b[1] - a[1]), max = rows[0]?.[1] || 1;
  const times = useMemo(() => { const m = {}; for (const r of runs || []) if (r.mode === 'live' && r.cost > 0 && r.startedAt.slice(0, 10) >= addDays(span.from, -1)) m[r.flowId] = (m[r.flowId] || 0) + 1; return m; }, [runs, span.from]);
  return html`<section class="fs-by"><h2>花在哪裡</h2>${rows.length ? html`<ul>${rows.map(([id, c]) => { const f = store.get(id); return html`<li key=${id}><button type="button" disabled=${!f} onClick=${() => pane.go('#/flow/runs?flow=' + id)}><${FlowIcon} flow=${f || { trigger: {} }} size=${32} /><span><b>${f?.title || '已刪除的流程'}</b><small>${times[id] ? `${times[id]} 次，平均一次 ${num(c / times[id])}` : '執行紀錄已經清掉'}</small></span><i><u style=${{ width: Math.max(1.5, (c / max) * 100) + '%' }} /></i><strong>${num(c)}</strong></button></li>`; })}</ul>`
    : html`<p class="fs-hint">${span.name}還沒有自動化花到虹幣。在這台裝置上做的步驟，例如讀行程、整理文字、建立筆記，都不花虹幣。</p>`}</section>`;
}

// ---------- 上限 ----------
const CAPS = [{ id: 'run', name: '每次執行', hint: '跑到一半超過就停在那一步' }, { id: 'day', name: '每天', hint: '全部自動化加起來，隔天重新算' }, { id: 'month', name: '每個月', hint: '全部自動化加起來，下個月 1 號重新算' }];
const QUICK = { run: [100, 300, 1000], day: [500, 1000, 3000], month: [5000, 10000, 30000] };
export async function askCap(title, value, text) {
  const v = await prompt({ title, text: text || `輸入虹幣數，${COINS_PER_YUAN} 虹幣約 ¥1。`, value: value ? String(value) : '', placeholder: '例如 1000', ok: '設定' });
  if (v == null) return undefined; const n = Math.round(+String(v).replace(/[,\s]/g, '')); if (!String(v).trim()) return null; if (!(n >= 0) || !Number.isFinite(n)) { toast('請輸入數字，例如 1000', { tone: 'warn' }); return undefined; } return n;
}
export function Caps() {
  const caps = { run: null, day: null, month: null, ...settings.get('flow.caps', {}) }, set = (id, v) => { settings.set('flow.caps', { ...caps, [id]: v }); toast(v == null ? '已拿掉這個上限' : `最多 ${coinText(v)}，超過就停`, { tone: 'ok' }); };
  const pick = (c, e) => menu(e.currentTarget, [...QUICK[c.id].map((n) => ({ label: coinText(n), hint: yuan(n), checked: caps[c.id] === n, run: () => set(c.id, n) })), { label: '自己輸入…', icon: 'pencil', run: async () => { const v = await askCap(`${c.name}最多花多少`, caps[c.id]); if (v !== undefined) set(c.id, v); } }, '-', { label: '不設上限', checked: caps[c.id] == null, run: () => set(c.id, null) }], { title: `${c.name}最多` });
  return html`<div class="fs-caps">${CAPS.map((c) => html`<button type="button" key=${c.id} onClick=${(e) => pick(c, e)}><span><b>${c.name}</b><small>${c.hint}</small></span><strong class=${caps[c.id] == null ? 'is-none' : ''}>${caps[c.id] == null ? '不設' : num(caps[c.id])}</strong><${Icon} n="caret-right" /></button>`)}</div>`;
}
function Limits({ list, pane }) {
  const own = list.filter((f) => ['maxCostRainbowCoins', 'maxCostPerDay', 'maxCostPerMonth'].some((k) => f.limits?.[k] != null && f.limits[k] !== LIMITS[k]));
  return html`<section class="fs-lim"><h2>花到多少就停</h2><${Caps} /><p class="fs-hint">每條流程自己也有上限，預設一次 ${num(LIMITS.maxCostRainbowCoins)}、一天 ${num(LIMITS.maxCostPerDay)}、一個月 ${num(LIMITS.maxCostPerMonth)}，兩邊先到的算。${own.length ? '改過的有：' : '在流程的設定裡可以各自改。'}${own.map((f, i) => html`${i > 0 && '、'}<button type="button" class="fs-lk" key=${f.id} onClick=${() => pane.go('#/flow/edit/' + f.id)}>${f.title}</button>`)}</p></section>`;
}

// ---------- 試算 ----------
function Calc({ list }) {
  const [id, setId] = useState(''), [v, setV] = useState({ runs: 30, steps: 2, each: 50 }), flow = list.find((f) => f.id === id), base = useMemo(() => { if (!flow) return null; try { return estimate(whole(flow), { runsPerMonth: v.runs }); } catch { return null; } }, [flow, v.runs]);
  const put = (k) => (n) => setV((o) => ({ ...o, [k]: n })), choose = (x) => { setId(x); const f = list.find((y) => y.id === x); if (f) put('runs')(Math.min(3000, monthlyRuns(f))); };
  const paid = base?.nodes.filter((n) => !n.local) || [], free = base ? base.nodes.length - paid.length : 0, per = base ? base.perRun : [v.steps * v.each, v.steps * v.each], total = base ? base.perMonth : v.runs * v.steps * v.each, range = per[0] === per[1] ? num(per[1]) : `${num(per[0])} 到 ${num(per[1])}`;
  return html`<section class="fs-calc"><header><h2>先算算看</h2><${Select} size="s" label="算哪一條" value=${id} options=${[{ v: '', label: '自己填' }, ...list.map((f) => ({ v: f.id, label: f.title }))]} onChange=${choose} /></header>
    <div class="fs-knobs"><div><span>每個月跑幾次</span><${Slider} value=${v.runs} min=${1} max=${flow && v.runs > 300 ? 3000 : 300} onChange=${put('runs')} label="每個月跑幾次" format=${(n) => `${num(n)} 次`} /></div>
      ${!flow && html`<div><span>一次有幾個 AI 步驟</span><${Slider} value=${v.steps} min=${0} max=${12} onChange=${put('steps')} label="一次有幾個 AI 步驟" format=${(n) => `${n} 個`} /></div><div><span>每個步驟大約</span><${Slider} value=${v.each} min=${5} max=${500} step=${5} onChange=${put('each')} label="每個步驟大約幾個虹幣" format=${(n) => `${n} 虹幣`} /></div>`}</div>
    ${flow && html`<ul class="fs-paid">${paid.map((n) => html`<li key=${n.id}><span>${n.name}</span><b>${num(n.coins)}</b></li>`)}<li class="is-free"><span>${paid.length ? `其他 ${free} 個步驟在這台裝置上做` : '每一步都在這台裝置上做'}</span><b>0</b></li></ul>`}
    <output class="fs-sumup"><span>${flow ? `${num(v.runs)} 次 × 每次 ${range}` : `${num(v.runs)} 次 × ${v.steps} 個 × ${v.each}`}</span><strong>${num(total)}<small>虹幣</small></strong><em>一個月約 ${yuan(total)}</em></output></section>`;
}

// ---------- 整頁 ----------
export default function BudgetPage() {
  const pane = usePane(), [v, setV] = useState('month'), span = spanOf(v), spent = useSpent(span), cap = settings.get('flow.caps', {})?.month, list = flows();
  usePlace({ title: '費用與預算', ids: [], text: () => `${span.name}花了 ${num(spent.total)} 虹幣。\n${Object.entries(spent.byFlow).map(([id, c]) => `${store.peek(id)?.title || '已刪除的流程'}：${num(c)}`).join('\n')}` });
  return html`<${Page} class="fs-budget" title="費用與預算" back=${pane.size === 'narrow' ? () => pane.go('#/flow/settings') : undefined} actions=${html`<${Select} size="s" label="範圍" value=${v} options=${SPANS} onChange=${setV} />`}>
    <${Spent} span=${span} spent=${spent} cap=${cap} />
    <div class="fs-bcols"><div><${ByFlow} span=${span} spent=${spent} pane=${pane} /><${Limits} list=${list} pane=${pane} /></div>
      <div>${list.length || spent.total ? html`<${Calc} list=${list} />` : html`<${Calc} list=${[]} />`}<section class="fs-which"><h2>哪些會花虹幣</h2><dl><div><dt><${Icon} n="smartphone" />不花</dt><dd>排程、整理文字、讀寫筆記和待辦、條件判斷、提醒，全部在這台裝置上做。</dd></div><div><dt><${Icon} n="sparkles" />會花</dt><dd>用官方模型的 AI 步驟，依實際用量計算，上面的數字是估計。</dd></div><div><dt><${Icon} n="key" />另外算</dt><dd>用你自己的模型金鑰時，費用由對方直接向你收，不會出現在這裡。</dd></div></dl></section></div></div>
  </${Page}>`;
}
