// Cron：點選就好，不用背五個欄位。下面馬上看到接下來五次是什麼時候。
import { html, useMemo } from '../../../core/lib.mjs';
import { Btn, Seg, Input, Select, Stepper, Options, Field, TimeField, useNow, toast } from '../../../core/ui.mjs';
import { buildCron, checkCron, readCron } from '../../../calc/cron.mjs';
import { fmtDate, timeOf, localTz } from '../../../core/time.mjs';
import { agoText } from '../logic/time.mjs';
import { Bad, CopyBtn, useKept, copy } from '../parts.mjs';

const KINDS = [{ v: 'minutes', label: '每幾分鐘' }, { v: 'hourly', label: '每小時' }, { v: 'daily', label: '每天' }, { v: 'weekly', label: '每週' }, { v: 'monthly', label: '每月' }, { v: 'custom', label: '自己寫' }];
const DAYS = ['一', '二', '三', '四', '五', '六', '日'].map((label, i) => ({ v: i + 1, label }));
const START = { minutes: { kind: 'minutes', every: 15 }, hourly: { kind: 'hourly', minute: 0, every: 1 }, daily: { kind: 'daily', time: '09:00' }, weekly: { kind: 'weekly', days: [1, 2, 3, 4, 5], time: '09:00' }, monthly: { kind: 'monthly', day: 1, time: '09:00' }, custom: { kind: 'custom', cron: '0 9 * * *' } };
export function Cron() {
  const [form, setForm] = useKept('cron.form', START.weekly), now = useNow(60000), cron = useMemo(() => { try { return buildCron(form); } catch { return ''; } }, [form]), put = (p) => setForm({ ...form, ...p });
  const check = useMemo(() => checkCron(cron || (form.kind === 'custom' ? form.cron : ''), { from: now.toISOString(), tz: localTz(), count: 5 }), [cron, form, Math.floor(+now / 60000)]);
  // 貼進來的 cron 看得懂就換成點選的樣子
  const kind = (v) => { if (v === 'custom') return setForm({ kind: 'custom', cron: cron || '0 9 * * *' }); if (form.kind === 'custom') { const f = (() => { try { return readCron(form.cron); } catch { return null; } })(); if (f?.kind === v) return setForm(f); } setForm({ ...START[v], ...(form.time && START[v].time ? { time: form.time } : {}) }); };
  return html`<div class="tb-cron"><div class="tb-form"><${Options} cols=${3} label="多久一次" value=${KINDS.some((k) => k.v === form.kind) ? form.kind : 'custom'} options=${KINDS} onChange=${kind} />
      ${form.kind === 'minutes' && html`<${Field} label="隔幾分鐘"><${Select} label="隔幾分鐘" value=${form.every} options=${[1, 2, 5, 10, 15, 20, 30].map((v) => ({ v, label: `${v} 分鐘` }))} onChange=${(every) => put({ every })} /></${Field}>`}
      ${form.kind === 'hourly' && html`<div class="cz-form-2"><${Field} label="隔幾小時"><${Select} label="隔幾小時" value=${form.every || 1} options=${[1, 2, 3, 4, 6, 8, 12].map((v) => ({ v, label: `${v} 小時` }))} onChange=${(every) => put({ every })} /></${Field}><${Field} label="第幾分"><${Stepper} label="第幾分" value=${form.minute || 0} min=${0} max=${59} step=${5} unit="分" onChange=${(minute) => put({ minute })} /></${Field}></div>`}
      ${form.kind === 'weekly' && html`<${Field} label="星期幾"><div class="tb-days" role="group" aria-label="星期幾">${DAYS.map((d) => { const on = form.days?.includes(d.v); return html`<button type="button" key=${d.v} class=${on ? 'is-on' : ''} aria-pressed=${on} onClick=${() => { const days = on ? form.days.filter((x) => x !== d.v) : [...(form.days || []), d.v].sort(); if (days.length) put({ days }); }}>${d.label}</button>`; })}</div></${Field}>`}
      ${form.kind === 'monthly' && html`<${Field} label="幾號"><${Select} label="幾號" value=${form.day} options=${[...Array.from({ length: 31 }, (_, i) => ({ v: i + 1, label: `${i + 1} 號` })), { v: 'last', label: '最後一天' }]} onChange=${(day) => put({ day })} /></${Field}>`}
      ${form.time && form.kind !== 'custom' && html`<${Field} label="幾點"><${TimeField} value=${form.time} clear=${false} onChange=${(time) => time && put({ time })} /></${Field}>`}
      ${form.kind === 'custom' && html`<${Field} label="分　時　日　月　週" error=${check.ok ? '' : check.error}><${Input} class="tb-mono" value=${form.cron} onInput=${(c) => put({ cron: c })} placeholder="0 9 * * 1-5" spellcheck="false" /></${Field}>`}</div>
    <section class="tb-cron-o"><button type="button" class="tb-big" title="複製" onClick=${() => copy(cron)} disabled=${!check.ok}><code>${cron || '—'}</code></button><${CopyBtn} text=${cron} disabled=${!check.ok} />
      ${check.ok ? html`<p>${check.description}</p><h3>接下來五次</h3><ol>${check.next.map((d) => html`<li key=${d}><b>${fmtDate(d)}</b><span>${timeOf(d)}</span><small>${agoText(Date.parse(d), +now)}</small></li>`)}</ol>${!check.next.length && html`<p class="tb-hint">這個日子不會出現，例如 2 月 30 日。</p>`}` : form.kind !== 'custom' && html`<${Bad}>${check.error}</${Bad}>`}</section></div>`;
}
