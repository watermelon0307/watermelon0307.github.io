// UI-011 執行紀錄：最近跑得順不順、哪一天出過錯，再往下是每一次的時間、耗時與結果。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, dateOf } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Select, Check, Empty, Note, Skeleton, confirm, download, menu, toast, usePress, isTouch, useHotkey, cx } from '../../core/ui.mjs';
import { live, listRuns, dropRuns, exportRuns, runStats, stateInfo } from '../../flow/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Title } from './studio.mjs';
import { ended } from './live.mjs';
import { flows, flowOf, FlowIcon, State, SOURCES, fmtMs, clock, dayTitle, launch, useSoon } from './parts.mjs';
import { DayBars, totalsOf, firstDay } from './daybars.mjs';
import { doingNow } from './timeline.mjs';

const RANGES = [{ v: 1, label: '今天' }, { v: 7, label: '最近 7 天' }, { v: 30, label: '最近 30 天' }, { v: 90, label: '最近 90 天' }, { v: 3650, label: '全部' }], SHORT = RANGES.map((r) => ({ ...r, label: r.label.replace('最近 ', '') }));
const RESULTS = [
  { id: 'ok', key: 'ok', name: '成功', icon: 'circle-check', tone: 'ok', status: ['completed', 'partial'] },
  { id: 'bad', key: 'failed', name: '失敗', icon: 'circle-alert', tone: 'bad', status: ['failed', 'timed_out'] },
  { id: 'off', key: 'cancelled', name: '取消', icon: 'circle-slash', tone: 'gray', status: ['cancelled', 'rolled_back'] }
];
const KEEP = [[7, '7 天'], [30, '30 天'], [90, '90 天'], [180, '半年'], [365, '一年'], [0, '一直留著']];
const PAGE = 60;

// ---------- 讀紀錄 ----------
const fits = (r, w) => (w.trial ? r.mode !== 'live' : r.mode === 'live') && dateOf(r.startedAt) >= w.from && (!w.day || (dateOf(r.startedAt) >= w.day.from && dateOf(r.startedAt) <= w.day.to));
// 讀到湊滿一批或讀完為止。同一秒可能有好幾次，所以下一批從同一秒開始讀、再去掉重複的
async function readMore(want, had = [], size = PAGE) {
  const rows = had.slice(), seen = new Set(had.map((r) => r.id)); let at = had.length ? had.at(-1).startedAt + '~' : want.day ? want.day.to + '~' : undefined, end = false;
  while (rows.length < had.length + size && !end) {
    const list = await listRuns({ flowId: want.flowId, status: want.status, before: at, limit: 120 }), fresh = list.filter((r) => !seen.has(r.id));
    for (const r of fresh) { seen.add(r.id); if (dateOf(r.startedAt) < (want.day?.from || want.from)) { end = true; break; } if (fits(r, want)) rows.push(r); }
    if (list.length < 120 || !fresh.length) end = true; else at = list.at(-1).startedAt + '~';
  }
  return { rows, end };
}
// 篩選變了就從頭讀；有新的執行就重讀目前這幾批，畫面不閃
function useRows(want) {
  const key = JSON.stringify(want), soon = useSoon(), [s, set] = useState({ rows: null, end: false, error: null }), n = useRef(PAGE), was = useRef(key), busy = useRef(false);
  useEffect(() => {
    let on = true; if (was.current !== key) { was.current = key; n.current = PAGE; }
    readMore(want, [], n.current).then((r) => on && set({ ...r, error: null }), (error) => on && set((o) => ({ ...o, rows: o.rows || [], error })));
    return () => { on = false; };
  }, [key, soon]);
  const more = async () => { if (busy.current || s.end || !s.rows) return; busy.current = true; try { const r = await readMore(want, s.rows); n.current = r.rows.length; set({ ...r, error: null }); } catch (error) { set((o) => ({ ...o, error })); } busy.current = false; };
  return { ...s, more };
}

// ---------- 最上面：三個數字和每天的長條 ----------
function Summary({ days, flowId, result, setResult, day, setDay }) {
  const soon = useSoon(), [stats, set] = useState(null);
  useEffect(() => { let on = true; runStats({ flowId, days: days === 1 ? 2 : days + 1 }).then((v) => on && set(v), (e) => console.warn('統計讀不到', e)); return () => { on = false; }; }, [flowId, days, soon]);
  const sum = totalsOf(stats, days);
  return html`<section class="fs-sum" aria-label="這段時間的結果"><div class="fs-kinds" role="group" aria-label="只看哪種結果">${RESULTS.map((k) => html`<button type="button" key=${k.id} class=${cx('t-' + k.tone, result === k.id && 'is-on')} aria-pressed=${result === k.id} onClick=${() => setResult(result === k.id ? '' : k.id)}><span><${Icon} n=${k.icon} />${k.name}</span><b>${stats ? sum[k.key].toLocaleString('zh-TW') : '–'}</b></button>`)}</div>
    ${days > 1 && html`<${DayBars} stats=${stats} days=${days} value=${day} onPick=${setDay} />`}</section>`;
}

// ---------- 正在跑的 ----------
function Going({ flowId, pane }) {
  const runs = [...live.value.values()].map((s) => s.value).filter((r) => !ended(r) && (!flowId || r.flowId === flowId)); if (!runs.length) return null;
  return html`<section class="fs-going"><h2>正在跑</h2>${runs.map((r) => html`<button type="button" key=${r.id} class=${r.status === 'approval' ? 'is-ask' : ''} onClick=${() => pane.go('#/flow/run/' + r.id)}><${FlowIcon} flow=${flowOf(r)} size=${36} /><span><b>${r.name}</b><small>${doingNow(r)}</small></span><${State} s=${r.status} /><${Icon} n="caret-right" /></button>`)}</section>`;
}

// ---------- 一列 ----------
const rowMenu = (r, pane) => {
  const flow = flows().find((f) => f.id === r.flowId), bad = r.status === 'failed' || r.status === 'timed_out';
  return [{ label: '看執行過程', icon: 'list-tree', run: () => pane.go('#/flow/run/' + r.id) }, bad && { label: '看原因和修法', icon: 'stethoscope', run: () => pane.go('#/flow/doctor/' + r.id) }, flow && { label: '再執行一次', icon: 'rotate-cw', run: () => launch(flow, pane, { mode: r.mode === 'live' ? 'live' : 'draft', like: r }) }, flow && { label: '只看這條流程', icon: 'filter', run: () => pane.go('#/flow/runs?flow=' + r.flowId) }, '-',
    { label: '下載這次的紀錄', icon: 'download', hint: '不含金鑰', run: () => saveJson([r.id], r.name) }, { label: '刪除這筆', icon: 'trash-2', danger: true, run: () => dropSome([r.id]) }].filter(Boolean);
};
function RunRow({ r, on, picking, pick, pane }) {
  const bad = r.status === 'failed' || r.status === 'timed_out', href = '#/flow/run/' + r.id, by = SOURCES[r.source]?.[0] || '手動', trial = r.mode === 'test' ? '試跑一步' : '預覽';
  const open = (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (picking) pick(r.id, e.shiftKey); else pane.go(href); };
  const press = usePress((e) => (isTouch.peek() ? pick(r.id) : menu(e, rowMenu(r, pane), { title: `${r.name} ${clock(r.startedAt)}` })), open);
  return html`<li class=${cx('fs-run1', on && 'is-on', bad && 'is-bad')}><${Check} size="s" on=${on} label=${`選取 ${clock(r.startedAt)} 的「${r.name}」`} class="fs-run1-ck" onChange=${() => pick(r.id)} />
    <a href=${href} ...${press}><time>${clock(r.startedAt)}</time><${FlowIcon} flow=${flowOf(r)} size=${32} /><span class="fs-run1-n"><b>${r.name}</b>${bad && html`<small>${r.error?.message || '沒有留下原因'}</small>`}</span><span class="fs-run1-by">${r.mode === 'live' ? by : trial}</span><span class="fs-run1-ms">${fmtMs(r.ms)}</span><${State} s=${r.status} /></a></li>`;
}
function Days({ rows, ...p }) {
  const by = new Map(); for (const r of rows) { const d = dateOf(r.startedAt); if (!by.has(d)) by.set(d, []); by.get(d).push(r); }
  return [...by].map(([d, list]) => { const [big, small] = dayTitle(d); return html`<section class="fs-dayg" key=${d}><header><h2>${big}</h2>${small && html`<span>${small}</span>`}<em>${list.length} 次</em></header><ul>${list.map((r) => html`<${RunRow} key=${r.id} ...${p} r=${r} on=${p.on.has(r.id)} />`)}</ul></section>`; });
}

// ---------- 匯出與刪除 ----------
const saveJson = async (ids, name) => { try { download(await exportRuns(ids), `${name || '芝芝執行紀錄'} ${today()}.json`, 'application/json'); } catch (e) { toast('匯出沒有成功：' + e.message, { tone: 'bad' }); } };
async function saveTable(rows) {
  const { jsonToCsv } = await import('../../calc/data.mjs');
  const list = rows.map((r) => ({ 日期: dateOf(r.startedAt), 時間: clock(r.startedAt), 名稱: r.name, 結果: stateInfo(r.status).name, 耗時秒: Math.round((r.ms || 0) / 100) / 10, 怎麼開始: SOURCES[r.source]?.[0] || '', 虹幣: Math.round(r.cost || 0), 錯誤: r.error?.message || '' }));
  download(jsonToCsv(list, { bom: true, guard: true }), `芝芝執行紀錄 ${today()}.csv`, 'text/csv'); toast(`已匯出 ${list.length} 筆`, { tone: 'ok' });
}
async function dropSome(ids, { text, title } = {}) {
  if (!ids.length) return void toast('沒有可以刪的紀錄');
  if (!(await confirm({ title: title || (ids.length === 1 ? '刪除這筆紀錄？' : `刪除 ${ids.length} 筆紀錄？`), text: text || '紀錄刪掉就找不回來了，做出來的筆記、待辦不會動。', ok: '刪除', danger: true, icon: 'trash-2' }))) return false;
  await dropRuns(ids); toast(`刪掉了 ${ids.length} 筆紀錄`); return true;
}
const everyId = async (want) => (await readMore(want, [], 20000)).rows.map((r) => r.id);

function Batch({ rows, ids, clear, all }) {
  const n = ids.length, chosen = () => rows.filter((r) => ids.includes(r.id));
  return html`<div class="fs-batch" role="toolbar" aria-label="處理選取的紀錄"><${IconBtn} n="x" label="結束選取" onClick=${clear} /><b>${n ? `已選 ${n} 筆` : '選幾筆'}</b><button type="button" class="fs-all" onClick=${all}>全選</button><span class="sp" />
    <button type="button" class="fs-act" disabled=${!n} onClick=${(e) => menu(e.currentTarget, [{ label: '表格（CSV）', icon: 'file-spreadsheet', hint: '用試算表打開', run: () => saveTable(chosen()) }, { label: '完整紀錄（JSON）', icon: 'braces', hint: '每一步都在，不含金鑰', run: () => saveJson(ids) }], { title: '匯出' })}><${Icon} n="download" /><span>匯出</span></button>
    <button type="button" class="fs-act t-bad" disabled=${!n} onClick=${async () => { if (await dropSome(ids)) clear(); }}><${Icon} n="trash-2" /><span>刪除</span></button></div>`;
}
function Keep() {
  const days = settings.get('flow.keepDays', 90), name = KEEP.find(([d]) => d === days)?.[1] || `${days} 天`;
  const pick = (e) => menu(e.currentTarget, KEEP.map(([d, label]) => ({ label, checked: d === days, run: () => { settings.set('flow.keepDays', d); toast(d ? `紀錄會留 ${label}` : '紀錄會一直留著，要自己清'); } })), { title: '紀錄留多久' });
  return html`<p class="fs-keep">${days ? `紀錄留 ${name}，更早的會自動清掉。` : '紀錄會一直留著。'}只存在這台裝置。<button type="button" onClick=${pick}>更改</button></p>`;
}

// ---------- 整頁 ----------
export default function RunsPage({ route }) {
  const pane = usePane(), q = route.query, flowId = q.flow || '', [result, setResult] = useState(q.status || ''), [day, setDay] = useState(null), [trial, setTrial] = useState(false), [picked, setPicked] = useState(null), last = useRef(null), mark = useRef();
  const days = +q.days || settings.get('flow.runs.days', 7), from = firstDay(days), kind = RESULTS.find((k) => k.id === result);
  const want = { flowId: flowId || undefined, status: kind?.status, from, day: day && { from: day.from, to: day.to }, trial }, { rows, end, error, more } = useRows(want), done = (rows || []).filter((r) => ended(r) || !live.value.has(r.id));
  const to = (patch) => { const p = new URLSearchParams(Object.entries({ ...q, ...patch }).filter(([, v]) => v)); pane.go('#/flow/runs' + (p.size || [...p].length ? '?' + p : ''), { replace: true }); };
  const setDays = (v) => { settings.set('flow.runs.days', v); setDay(null); to({ days: '' }); }, clear = () => setPicked(null), on = new Set(picked || []);
  const pick = (id, range) => setPicked((cur) => { const s = new Set(cur || []), a = done.findIndex((r) => r.id === last.current), b = done.findIndex((r) => r.id === id); if (range && a >= 0) for (const r of done.slice(Math.min(a, b), Math.max(a, b) + 1)) s.add(r.id); else if (s.has(id)) s.delete(id); else s.add(id); last.current = id; return s.size ? [...s] : null; });
  useEffect(() => { const el = mark.current; if (!el || end || !rows) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) more(); }, { rootMargin: '600px' }); io.observe(el); return () => io.disconnect(); }, [rows, end]);
  useHotkey('esc', () => picked && clear());
  usePlace({ title: '執行紀錄', ids: flowId ? [flowId] : [], text: () => done.slice(0, 40).map((r) => `${dateOf(r.startedAt)} ${clock(r.startedAt)} ${r.name} ${stateInfo(r.status).name}${r.error ? '：' + r.error.message : ''}（編號 ${r.id}）`).join('\n') });
  const all = async () => { try { setPicked(await everyId(want)); } catch (e) { toast(e.message, { tone: 'bad' }); } }, list = flows(), filtered = !!(flowId || result || day || trial);
  const menuItems = () => [{ label: '選取', icon: 'square-check', disabled: !done.length, run: () => setPicked([]) }, { label: '匯出成表格', icon: 'file-spreadsheet', disabled: !done.length, hint: '目前篩選到的', run: async () => saveTable((await readMore(want, [], 20000)).rows) }, { label: '費用與預算', icon: 'coins', run: () => pane.go('#/flow/budget') }, '-', { label: '清空篩選到的紀錄', icon: 'trash-2', danger: true, disabled: !done.length, run: async () => dropSome(await everyId(want)) }];
  const none = filtered ? html`<${Empty} small icon="search" title=${trial ? '沒有預覽或試跑的紀錄' : '沒有符合的紀錄'} text=${flowId && !list.some((f) => f.id === flowId) ? '這條流程已經刪掉了，它的紀錄也可能已經清掉。' : '換一個範圍或篩選看看。'} action=${html`<${Btn} size="s" onClick=${() => { setResult(''); setDay(null); setTrial(false); to({ flow: '', status: '', days: '' }); }}>清除篩選</${Btn}>`} />`
    : html`<${Empty} icon="history" title=${days === 1 ? '今天還沒有跑過' : '這段時間沒有執行紀錄'} text="自動化跑過之後，每一次的時間、結果和做了什麼都會留在這裡。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/quick')} icon="play">挑一條來跑</${Btn}>`} />`;
  return html`<${Page} class=${cx('fs-runs', picked && 'is-picking')} title=${html`<${Title}>執行紀錄</${Title}>`} actions=${html`<${Select} size="s" label="範圍" value=${days} options=${pane.size === 'narrow' ? SHORT : RANGES} onChange=${setDays} />`} more=${menuItems} foot=${picked && html`<${Batch} rows=${done} ids=${picked} clear=${clear} all=${all} />`}>
    <${Summary} days=${days} flowId=${flowId || undefined} result=${result} setResult=${setResult} day=${day} setDay=${setDay} />
    <div class="fs-filt"><${Select} size="s" label="哪一條流程" value=${flowId} options=${[{ v: '', label: '全部流程' }, ...list.map((f) => ({ v: f.id, label: f.title }))]} onChange=${(v) => to({ flow: v })} /><${Select} size="s" label="哪一種" value=${trial} options=${[{ v: false, label: '正式執行' }, { v: true, label: '預覽與試跑' }]} onChange=${setTrial} />
      ${kind && html`<button type="button" class="fs-pill" onClick=${() => setResult('')}>只看${kind.name}<${Icon} n="x" /></button>`}${day && html`<button type="button" class="fs-pill" onClick=${() => setDay(null)}>${day.name}<${Icon} n="x" /></button>`}</div>
    ${error && html`<${Note} tone="warn">紀錄暫時讀不到：${error.message}</${Note}>`}
    <${Going} flowId=${flowId} pane=${pane} />
    ${rows === null ? html`<${Skeleton} lines=${6} />` : done.length ? html`<${Days} rows=${done} on=${on} picking=${!!picked} pick=${pick} pane=${pane} />` : !error && none}
    <i ref=${mark} class="cz-more-mark" />${rows !== null && end && done.length > 0 && html`<${Keep} />`}
  </${Page}>`;
}
