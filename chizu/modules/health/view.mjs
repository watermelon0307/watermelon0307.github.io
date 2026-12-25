// 健康管理。#/health 今天、#/health/2026-12-20 補記某一天、#/health/trend 趨勢、#/health/visits 看診
import { html, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { areaOf, readState } from '../../core/privacy.mjs';
import { today, addDays, weekOf, weekday, fmtDate, WEEK } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, Icon, IconBtn, Btn, pickDate, toast, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as H from './data.mjs';
import { BLOCK, Body } from './parts.mjs';
import { openItems, openLog, openVisit, openMed } from './forms.mjs';
import { Trend, Span } from './trend.mjs';
import { Visits } from './visits.mjs';

const TABS = [{ v: 'day', label: '每天' }, { v: 'trend', label: '趨勢' }, { v: 'visits', label: '看診' }], isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
// 資料在哪裡、AI 讀不讀得到，照現在的設定說
export const Lock = () => { const pane = usePane(), r = readState(areaOf('health')); return html`<button type="button" class="he-lock" onClick=${() => pane.go('#/settings/privacy')}><${Icon} n="lock" />${settings.get('sync.to') ? '會跟著同步' : '只存在這台裝置'}・${r === 'off' ? 'AI 讀不到' : 'AI 會先問你'}</button>`; };

export default function Health({ path, query }) {
  const pane = usePane(), T = today(), tab = ['trend', 'visits'].includes(path[0]) ? path[0] : 'day', d = isDay(path[0]) && path[0] <= T ? path[0] : T, goDay = (x) => pane.go(x >= T ? '#/health' : '#/health/' + x, { replace: true });
  useEffect(() => { if (query.log != null) { pane.go('#/health', { replace: true }); openLog({ type: query.log }); } if (query.med != null) { pane.go('#/health', { replace: true }); openMed(); } if (query.visit != null) { pane.go('#/health/visits', { replace: true }); openVisit(); } }, [query.log, query.med, query.visit]);
  usePlace({ title: '健康管理', ids: [] });
  const more = () => [{ label: '追蹤哪些', icon: 'list-checks', run: openItems }, { label: '補記別天', icon: 'calendar', run: async () => { const v = await pickDate(null, d, { clear: false, max: T }); if (v) goDay(v); } }, { label: '健康提醒', icon: 'bell', run: () => pane.go('#/settings/alerts') }, '-', { label: '匯出成表格', icon: 'download', run: async () => { const n = await (await import('./forms.mjs')).exportCSV(); toast(n ? `匯出 ${n} 筆` : '還沒有紀錄可以匯出'); } }];
  return html`<${Page} class="he" title="健康管理" sub=${html`<${Lock} />`} more=${more} actions=${tab === 'visits' && html`<${Btn} kind="primary" icon="plus" onClick=${() => openVisit()}>加看診</${Btn}>`} tabs=${html`<${Seg} label="健康管理" value=${tab} options=${TABS} onChange=${(v) => pane.go(v === 'day' ? '#/health' : '#/health/' + v, { replace: true })} />${tab === 'trend' && html`<${Span} />`}`}>
    ${tab === 'trend' ? html`<${Trend} />` : tab === 'visits' ? html`<${Visits} />` : html`<${Day} d=${d} go=${goDay} />`}</${Page}>`;
}

function Day({ d, go }) {
  const T = today(), on = H.tracked(), body = H.BODY.filter((x) => on.includes(x)), order = ['water', 'sleep', 'mood', 'med', 'cycle', 'ache'].filter((x) => on.includes(x));
  return html`<${Week} d=${d} go=${go} />${d !== T && html`<p class="he-when"><b>${fmtDate(d)}</b><${Btn} size="s" kind="plain" onClick=${() => go(T)}>回到今天</${Btn}></p>`}
    <div class="he-day">${order.map((id) => { const B = BLOCK[id]; return html`<${B} key=${id} d=${d} />`; })}${body.length > 0 && html`<${Body} key="body" d=${d} list=${body} />`}</div>
    <footer class="he-foot"><${Btn} kind="plain" size="s" icon="list-checks" onClick=${openItems}>追蹤哪些</${Btn}></footer>`;
}
// 一週的天氣：有心情的那天放天氣，只記了別的放一個點
function Week({ d, go }) {
  const T = today(), days = weekOf(d, settings.get('week.first', 1)), last = days[6] >= T;
  return html`<nav class="he-week" aria-label="這一週"><${IconBtn} n="caret-left" size="s" label="上一週" onClick=${() => go(addDays(d, -7))} />${days.map((x) => { const m = H.moodOf(H.lastMood(x)?.value), any = !m && !H.isEmptyDay(x); return html`<button type="button" key=${x} disabled=${x > T} class=${cx(x === d && 'is-on', x === T && 'is-today')} aria-current=${x === d ? 'date' : undefined} aria-label=${`${fmtDate(x)}${m ? `，心情${m.say}` : any ? '，有紀錄' : ''}`} onClick=${() => go(x)}><span>${WEEK[weekday(x) % 7]}</span><b>${+x.slice(8)}</b>${m ? html`<${Icon} n=${m.icon} class=${'t-' + m.tint} />` : html`<i class=${any ? 'is-any' : ''} />`}</button>`; })}<${IconBtn} n="caret-right" size="s" label="下一週" disabled=${last} onClick=${() => go(addDays(d, 7))} /></nav>`;
}
