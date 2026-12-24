// UI-011 執行紀錄：依日期排，看得出哪些成功、哪些卡住；可以篩選、匯出、清掉。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, timeOf } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Seg, Select, Empty, Note, Skeleton, menu, confirm, toast, download, cx } from '../../core/ui.mjs';
import { dropRuns, exportRuns, runStats, runsSig, live, resumeRun, stopAll } from '../../flow/index.mjs';
import { keepDays } from '../../flow/runs.mjs';
import { Title } from './studio.mjs';
import { ended, working } from './live.mjs';
import { flowOf, FlowIcon, State, SOURCES, useRuns, useLater, dayTitle, fmtMs, coinText, flows, triggerText } from './parts.mjs';

const SHOW = { all: null, bad: ['failed', 'timed_out', 'partial'], ok: ['completed'], wait: ['approval', 'waiting', 'paused', 'queued', 'running', 'retrying'] };
function Line({ r, pane }) {
  const f = flowOf(r), bad = ['failed', 'timed_out'].includes(r.status), to = '#/flow/run/' + r.id, step = r.error?.node && r.flow?.nodes?.find((n) => n.id === String(r.error.node).split('.').pop())?.name;
  const more = (e) => menu(e.currentTarget, [{ label: '看過程', icon: 'eye', run: () => pane.go(to) }, bad && { label: '看怎麼修', icon: 'circle-alert', run: () => pane.go('#/flow/doctor/' + r.id) }, bad && { label: '接著做', icon: 'play', run: async () => { try { const x = await resumeRun(r.id); pane.go('#/flow/run/' + x.id); } catch (err) { toast(err.message, { tone: 'warn', action: { label: '去看看', run: () => pane.go('#/flow/doctor/' + r.id) } }); } } }, '-', { label: '匯出這一筆', icon: 'download', run: async () => download(await exportRuns([r.id]), `${r.name} 執行紀錄.json`, 'application/json') }, { label: '刪掉紀錄', icon: 'trash-2', danger: true, run: async () => { await dropRuns([r.id]); toast('這筆紀錄刪掉了'); } }].filter(Boolean));
  return html`<li class=${cx('fs-rr', 's-' + r.status)}><a href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(bad ? '#/flow/doctor/' + r.id : to); }}><time>${timeOf(r.startedAt)}</time><${FlowIcon} flow=${f} size=${36} /><span><b>${r.name || f.title}</b><small>${bad ? [step && `「${step}」`, r.error?.message].filter(Boolean).join('') : `${(SOURCES[r.source] || SOURCES.manual)[0]}${r.mode === 'live' ? '' : r.mode === 'test' ? '・測試一步' : '・試跑'}${r.cost > 0 ? '・' + coinText(r.cost) : ''}`}</small></span></a><${State} s=${r.status} /><span class="fs-rr-ms">${ended(r) ? fmtMs(r.ms) : ''}</span><${IconBtn} n="ellipsis" size="s" label=${`「${r.name}」${timeOf(r.startedAt)} 的更多`} onClick=${more} /></li>`;
}
export default function Runs({ route }) {
  const pane = usePane(), q = route.query, [show, setShow] = useState(q.show || 'all'), [days, setDays] = useState(+q.days || 7), [max, setMax] = useState(80), flowId = q.flow || '', [runs, error] = useRuns({ flowId: flowId || undefined, days, status: SHOW[show] || undefined, limit: max }, [flowId, days, show, max]);
  const n = runsSig.value, stats = useLater(() => runStats({ flowId: flowId || undefined, days }), [n, flowId, days]), now = [...live.value.values()].map((s) => s.value).filter((r) => !ended(r) && r.mode !== 'test' && (!flowId || r.flowId === flowId) && (!SHOW[show] || SHOW[show].includes(r.status))), ids = new Set(now.map((r) => r.id)), list = [...now, ...(runs || []).filter((r) => !ids.has(r.id) && r.mode !== 'test')];
  const by = new Map(); for (const r of list) { const d = dateOf(r.startedAt); if (!by.has(d)) by.set(d, []); by.get(d).push(r); }
  const pick = (v) => pane.go('#/flow/runs' + (v ? '?flow=' + v : ''), { replace: true }), one = flowId && store.get(flowId);
  const more = (e) => menu(e.currentTarget, [{ label: '匯出這些紀錄', icon: 'download', disabled: !list.length, run: async () => download(await exportRuns(list.map((r) => r.id)), '自動化執行紀錄.json', 'application/json') }, { label: '清掉這些紀錄', icon: 'trash-2', danger: true, disabled: !list.length, run: async () => { const l = list.filter(ended); if (await confirm({ title: `清掉 ${l.length} 筆紀錄？`, text: '只刪紀錄，做出來的筆記和待辦都還在。清掉後就不能撤銷那幾次了。', ok: '清掉', danger: true })) { await dropRuns(l.map((r) => r.id)); toast(`清掉了 ${l.length} 筆`); } } }, '-', { label: '保留天數', icon: 'settings', hint: `現在 ${keepDays()} 天`, run: () => pane.go('#/flow/settings') }]);
  return html`<${Page} class="fs-runs" title=${html`<${Title}>執行紀錄</${Title}>`} actions=${html`${working.value > 0 && html`<${Btn} size="s" icon="octagon-x" onClick=${() => { stopAll(); toast('都停下來了'); }}>全部停止</${Btn}>`}<${IconBtn} n="ellipsis" label="更多" onClick=${more} />`}>
    <div class="fs-bar"><${Select} label="哪一條流程" value=${flowId} options=${[{ v: '', label: '全部流程' }, ...flows().map((f) => ({ v: f.id, label: f.title })), ...(flowId && !one ? [{ v: flowId, label: '已刪掉的流程' }] : [])]} onChange=${pick} /><${Seg} size="s" label="結果" value=${show} onChange=${setShow} options=${[{ v: 'all', label: '全部' }, { v: 'bad', label: '有問題' }, { v: 'wait', label: '進行中' }, { v: 'ok', label: '成功' }]} /><${Seg} size="s" label="多久以內" value=${days} onChange=${setDays} options=${[{ v: 1, label: '今天' }, { v: 7, label: '7 天' }, { v: 30, label: '30 天' }]} /></div>
    ${stats?.total > 0 && html`<p class="fs-sum">共 ${stats.total} 次，成功 ${stats.ok} 次${stats.failed ? html`，<b>失敗 ${stats.failed} 次</b>` : ''}${stats.cost > 0 ? `，用了 ${coinText(stats.cost)}` : ''}</p>`}
    ${error && html`<${Note} tone="warn">執行紀錄暫時讀不到：${error.message}</${Note}>`}
    ${runs === null && !list.length ? html`<${Skeleton} lines=${5} />` : !list.length ? html`<${Empty} icon="history" title=${show === 'all' ? '這段時間沒有執行紀錄' : '沒有符合的紀錄'} text=${one ? `「${one.title}」：${triggerText(one)}` : '自動化跑過之後，過程會留在這裡。'} action=${html`<${Btn} onClick=${() => pane.go(one ? '#/flow/edit/' + one.id : '#/flow/list')}>${one ? '打開這條流程' : '看我的工作流'}</${Btn}>`} />`
      : [...by].map(([d, l]) => { const [a, b] = dayTitle(d); return html`<section class="fs-rd" key=${d}><h2>${a}${b && html`<small>${b}</small>`}</h2><ul>${l.map((r) => html`<${Line} key=${r.id} r=${r} pane=${pane} />`)}</ul></section>`; })}
    ${runs?.length >= max && html`<button type="button" class="cz-more" onClick=${() => setMax(max + 80)}>再看更早的</button>`}</${Page}>`;
}
