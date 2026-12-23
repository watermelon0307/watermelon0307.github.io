// 時間帳本。#/time 今天　#/time/2026-12-20 某一天　#/time/report?by=week|month&at=日期　#/time/budget
import { html, useLayoutEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { isDate, today, fmtDuration } from '../../core/time.mjs';
import { Page, Seg } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { check } from '../focus/engine.mjs';
import * as L from './logic.mjs';
import { Day } from './day.mjs';
import { Report, rangeOf } from './report.mjs';
import { Budget } from './budget.mjs';
import { openSheet } from './export.mjs';

const TABS = [{ v: '', label: '每天' }, { v: 'report', label: '報告' }, { v: 'budget', label: '時數' }];
export default function Time({ path, query, pane }) {
  const p = path[0] || '', tab = ['report', 'budget'].includes(p) ? p : '', date = isDate(p) && p <= today() ? p : today(), events = settings.get('time.events', true); useLayoutEffect(() => { check(); }, []);
  usePlace({ title: tab === 'report' ? '時間報告' : '時間帳本', kinds: ['session'], text: () => { if (tab !== 'report') { const d = L.dayLedger(date); return `${date}：記下 ${fmtDuration(d.minutes)}\n${d.rows.filter((r) => r.type !== 'gap').map((r) => `${r.title} ${fmtDuration(r.minutes)}`).join('\n')}`; } const [a, b] = rangeOf(query.by, query.at || today()), r = L.report(a, b); return `${a} 到 ${b}：記下 ${fmtDuration(r.minutes)}，專注 ${fmtDuration(r.focus)}`; } });
  return html`<${Page} title="時間帳本" class="tml" tabs=${html`<${Seg} label="時間帳本" value=${tab} onChange=${(v) => pane.go('#/time' + (v ? '/' + v : ''), { replace: true })} options=${TABS} />`} more=${[{ label: '工時單', icon: 'receipt', run: () => openSheet({}) }, { label: '日程也算進去', hint: '過去的日程當作做過的事', icon: 'calendar-blank', checked: events, run: () => settings.set('time.events', !events) }]}>${tab === 'report' ? html`<${Report} query=${query} />` : tab === 'budget' ? html`<${Budget} />` : html`<${Day} key=${date} date=${date} />`}</${Page}>`;
}
