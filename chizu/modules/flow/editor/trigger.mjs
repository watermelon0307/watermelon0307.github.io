// 觸發器設定：用按鈕選時間、想寫 Cron 也可以切過去，順便看接下來五次。限制與例外（有效期間、例外日期、頻率）放在下面。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { fmtRelDay, timeOf, fmtDate } from '../../../core/time.mjs';
import { Icon, Field, Toggle, DateField, Search, popover, toast, cx, isPhone } from '../../../core/ui.mjs';
import { TRIGGER, triggerList, triggerType, resolveFields, nextRuns } from '../../../flow/index.mjs';
import { buildCron, readCron } from '../../../calc/cron.mjs';
import { nodeInfo } from '../node-card.mjs';
import { FieldRow } from './fields.mjs';
import { findSteps } from './library.mjs';
import { Json } from './json.mjs';
import { Head, Fold } from './props.mjs';

const TIME = ['manual', 'repeat', 'once', 'schedule'], INSIDE = /^(note|task|event|file|record|app|flow|habit|card)\./;
const PARTS = [{ id: 'time', name: '按一下，或時間到', has: (d) => TIME.includes(d.type) }, { id: 'in', name: '芝芝裡發生的事', has: (d) => INSIDE.test(d.type) }, { id: 'out', name: '外面發生的事', has: () => true }];
function Picker({ now, onPick }) {
  const [q, set] = useState(''), all = triggerList(), list = q.trim() ? findSteps(all, q) : all, left = new Set(list), parts = q.trim() ? [{ id: 'q', items: list }] : PARTS.map((p) => { const items = [...left].filter(p.has); items.forEach((d) => left.delete(d)); return { ...p, items: p.id === 'time' ? items.sort((a, b) => TIME.indexOf(a.type) - TIME.indexOf(b.type)) : items }; });
  return html`<div class="fe-pick"><header><b>什麼時候開始？</b></header><div class="fe-lib-b"><${Search} placeholder="找觸發方式" value=${q} onInput=${set} auto=${!isPhone.peek()} /><div class="fe-lib-l" role="listbox" aria-label="觸發方式">${parts.filter((p) => p.items.length).map((p) => html`<div key=${p.id} class="fe-lib-s">${p.name && html`<h4 class="fe-lib-h">${p.name}</h4>`}${p.items.map((d) => html`<button type="button" key=${d.type} role="option" aria-selected=${d.type === now} class=${cx('fe-row t-cheese', d.type === now && 'is-on')} onClick=${() => onPick(d.type)}><span class="fe-ic"><${Icon} n=${d.icon} /></span><span class="fe-row-t"><b>${d.name}</b><small>${d.desc}</small></span>${d.type === now && html`<${Icon} n="check" />`}</button>`)}</div>`)}${!list.length && html`<p class="fe-none">找不到「${q}」</p>`}</div></div></div>`;
}
export const pickTrigger = (anchor, s) => popover(anchor, ({ close }) => html`<${Picker} now=${s.flow.peek().trigger.type} onPick=${(t) => { close(); s.setTrigger(t); }} />`, { width: 332, cls: 'fe-pick-pop' });

// 固定重複 ↔ Cron
const toCron = (t) => buildCron(t.every === 'week' ? { kind: 'weekly', days: t.days, time: t.time } : t.every === 'month' ? { kind: 'monthly', day: Number(t.monthDay) === -1 ? 'last' : Number(t.monthDay) || 1, time: t.time } : { kind: 'daily', time: t.time || '07:00' });
function fromCron(cron) {
  const f = readCron(cron); if (!f.time || f.months) return null;
  return f.kind === 'daily' ? { every: 'day', time: f.time } : f.kind === 'weekdays' ? { every: 'week', days: [1, 2, 3, 4, 5], time: f.time } : f.kind === 'weekends' ? { every: 'week', days: [6, 7], time: f.time } : f.kind === 'weekly' ? { every: 'week', days: f.days, time: f.time } : f.kind === 'monthly' && f.nth === undefined && !Array.isArray(f.day) ? { every: 'month', monthDay: f.day === 'last' ? -1 : f.day, time: f.time } : null;
}
function Swap({ s, t }) {
  const go = (type, patch, label) => s.edit(label, (f) => { const { every, days, monthDay, time, interval, cron, ...keep } = f.trigger; return { ...f, trigger: { ...keep, type, ...patch } }; });
  if (t.type === 'repeat') return html`<div class="fe-links"><button type="button" onClick=${() => { if ((t.interval || 1) > 1) { toast('「隔幾次執行一次」沒辦法用 Cron 表示，請先改回 1', { tone: 'warn' }); return; } try { go('schedule', { cron: toCron(t) }, '改用 Cron'); } catch (e) { toast(e.message, { tone: 'warn' }); } }}><${Icon} n="terminal" />改用 Cron 寫</button></div>`;
  if (t.type === 'schedule') return html`<div class="fe-links"><button type="button" onClick=${() => { let f = null; try { f = fromCron(t.cron); } catch { /* 寫錯的就當作換不回去 */ } if (f) go('repeat', { interval: 1, ...f }, '改用按鈕選時間'); else toast('這個排程比較細，按鈕選不出來，先留著 Cron 的寫法', { tone: 'warn' }); }}><${Icon} n="mouse-pointer-2" />改用按鈕選</button></div>`;
  return null;
}
function Next({ flow }) {
  const list = useMemo(() => { try { return nextRuns(flow, { count: 5 }) || []; } catch { return []; } }, [flow.trigger, Math.floor(Date.now() / 60000)]); if (!['repeat', 'once', 'schedule'].includes(flow.trigger.type)) return null;
  return html`<section class="fe-next"><h4>接下來五次</h4>${list.length ? html`<ol>${list.map((x) => html`<li key=${x}><b>${timeOf(x)}</b><span>${fmtRelDay(x)}</span><small>${/天$/.test(fmtRelDay(x)) ? fmtDate(x) : ''}</small></li>`)}</ol>` : html`<p class="fe-hint">照現在的設定，之後不會再執行。看一下時間、有效期間和例外日期。</p>`}</section>`;
}
function Guard({ s, g, timed }) {
  const set = (patch, label = '修改觸發限制') => s.edit(label, (f) => ({ ...f, trigger: { ...f.trigger, guard: { ...f.trigger.guard, ...patch } } }), { merge: 'guard.' + Object.keys(patch)[0] });
  const row = (id, label, type, hint, more) => html`<${FieldRow} s=${s} id=${TRIGGER} f=${{ id, label, type, hint, ...more }} params=${g} onChange=${(v) => set({ [id]: v })} />`, dates = [...(g.exceptDates || [])].sort();
  return html`<div class="fe-f"><${Field} label="有效期間" hint=${g.from && g.until && g.from > g.until ? '結束比開始還早，這樣不會執行' : '不填就是一直有效'} error=${g.from && g.until && g.from > g.until ? '結束比開始還早，這樣不會執行' : ''}><div class="fe-pair"><${DateField} value=${g.from} placeholder="從現在起" label="開始日期" onChange=${(from) => set({ from })} /><${DateField} value=${g.until} placeholder="沒有期限" label="結束日期" onChange=${(until) => set({ until })} /></div></${Field}></div>
    <div class="fe-f"><${Field} label="這幾天不要執行"><div class="fe-chips">${dates.map((d) => html`<span key=${d} class="cz-chip"><span>${fmtDate(d)}</span><button type="button" class="cz-chip-x" aria-label=${`拿掉 ${fmtDate(d)}`} onClick=${() => set({ exceptDates: dates.filter((x) => x !== d) })}><${Icon} n="x" /></button></span>`)}<${DateField} value=${null} placeholder="加一天" icon="plus" clear=${false} label="加一個例外日期" onChange=${(d) => d && set({ exceptDates: [...new Set([...dates, d])] })} /></div></${Field}></div>
    ${row('perDay', '一天最多幾次', 'number', '填 0 是不限', { min: 0, max: 1000, default: 0 })}${!timed && row('minGapMinutes', '兩次至少隔多久', 'duration', '太常發生的事，隔一段時間才再跑一次', { default: 0 })}
    <div class="fe-f"><${Field} label="同一件事只跑一次" row hint="例如同一則筆記、同一封信"><${Toggle} on=${g.dedupe !== false} label="同一件事只跑一次" onChange=${(dedupe) => set({ dedupe })} /></${Field}></div>`;
}
export function TriggerProps({ s, onClose }) {
  const flow = s.flow.value, t = flow.trigger, d = triggerType(t.type), g = t.guard || {}, errs = new Map(s.issues.value.filter((x) => x.node === TRIGGER && x.field).map((x) => [x.field, x.text])), fields = d ? resolveFields(d, t) : [], basic = fields.filter((f) => !f.advanced), more = fields.filter((f) => f.advanced), timed = ['repeat', 'once', 'schedule'].includes(t.type);
  const row = (f) => html`<${FieldRow} key=${t.type + f.id} s=${s} id=${TRIGGER} f=${f} params=${t} error=${errs.get(f.id)} onChange=${(v) => s.setParam(TRIGGER, f.id, v)} />`, limits = [g.from && `${fmtDate(g.from)} 起`, g.until && `到 ${fmtDate(g.until)}`, g.exceptDates?.length && `${g.exceptDates.length} 天例外`, g.perDay > 0 && `一天最多 ${g.perDay} 次`].filter(Boolean);
  return html`<${Head} s=${s} node=${TRIGGER} info=${nodeInfo(flow, TRIGGER)} onClose=${onClose} /><div class="fe-pn-b">
    <div class="fe-f"><${Field} label="什麼時候開始"><button type="button" class="fe-what" onClick=${(e) => pickTrigger(e.currentTarget, s)}><span class="fe-ic t-cheese"><${Icon} n=${d?.icon || 'zap'} /></span><span><b>${d?.name || '還沒選'}</b><small>${d?.desc || '選一種開始的方式'}</small></span><${Icon} n="chevrons-up-down" /></button></${Field}></div>
    ${basic.map(row)}<${Swap} s=${s} t=${t} />${t.type === 'manual' && html`<p class="fe-hint">按上面的「執行」就會開始。也可以放進快捷面板，手機上一按就跑。</p>`}
    ${flow.enabled === false && t.type !== 'manual' && html`<p class="fe-is t-warn"><${Icon} n="pause" /><span>這條流程還沒啟用，時間到了也不會跑。</span></p>`}<${Next} flow=${flow} />
    <${Fold} title="限制與例外" id="guard" note=${limits.join('、')}>${more.map(row)}<${Guard} s=${s} g=${g} timed=${timed} /></${Fold}>
    ${d?.outputs?.length > 0 && html`<${Fold} title="會給後面用的資料" id="tdata" note=${d.outputs.map((o) => o.name).slice(0, 3).join('、')}><${Json} value=${s.run.value?.trigger?.data && Object.keys(s.run.value.trigger.data).length ? s.run.value.trigger.data : Object.fromEntries(d.outputs.map((o) => [o.id, o.sample ?? null]))} names=${Object.fromEntries(d.outputs.map((o) => [o.id, o.name]))} path="trigger" title=${s.run.value?.trigger?.data && Object.keys(s.run.value.trigger.data).length ? '這次的資料' : '示範資料'} /></${Fold}>`}</div>`;
}
