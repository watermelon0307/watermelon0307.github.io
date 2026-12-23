// 從截止日往回排：先選是哪一種事，各階段要幾小時都能改，下面直接看到會排在哪。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { scheduleOpts } from '../../../core/agenda.mjs';
import { today, addDays, nowISO } from '../../../core/time.mjs';
import { backward as plan } from '../../../cal/index.mjs';
import { sheet, Btn, Icon, IconBtn, Input, Field, DateField, Chip, Stepper, Toggle } from '../../../core/ui.mjs';
import { createForms, blankForm } from '../create/draft.mjs';
import { occOf } from '../open.mjs';
import { busyList } from './check.mjs';
import { sayDay, localDay, localTime } from '../create/words.mjs';

export const STAGES = { exam: ['考試', [['讀第一輪', 6], ['讀第二輪', 4], ['做考古題', 3], ['看重點', 1]]], report: ['報告', [['找資料', 3], ['寫初稿', 5], ['修改', 2]]], video: ['影片', [['寫腳本', 3], ['拍攝', 4], ['剪輯', 6], ['看最後一次', 1]]], event: ['活動', [['確認名單和場地', 2], ['採買', 2], ['布置和彩排', 3]]], trip: ['旅行', [['排路線', 2], ['訂票訂房', 2], ['打包', 1]]] };
export function planBackward({ title, deadline, stages, bufferDays = 0 }) { const to = localDay(deadline); return plan({ title, deadline, stages }, busyList(today(), to), scheduleOpts({ now: nowISO(), bufferDays })); }
export async function createBackward(list, { title, deadline, final, link }) {
  const forms = list.filter((x) => x.startAt).map((x) => ({ ...blankForm({ title: `${title}：${x.title}${x.parts > 1 ? `（${x.part}/${x.parts}）` : ''}`, date: localDay(x.startAt), endDate: localDay(x.endAt), start: x.allDay ? undefined : localTime(x.startAt), end: x.allDay ? undefined : localTime(x.endAt), allDay: x.allDay }), flexibility: 'flexible', conflict: 'keep', category: 'study', links: link ? [{ to: link, rel: '屬於' }] : [] }));
  if (final) forms.push({ ...blankForm({ title: `${title}截止`, date: localDay(deadline), allDay: true }), priority: 'high', conflict: 'keep' }); return createForms(forms, { label: `從截止日往回排「${title}」` });
}
export function backward(args = {}) { const o = args.event ? occOf(args.event) : null; return sheet(({ close }) => html`<${Back} o=${o} title=${args.title} project=${args.project} close=${close} />`, { title: '從截止日往回排', size: 'm' }).done; }
function Back({ o, title: t0, project, close }) {
  const first = o?.event.template === 'exam' ? 'exam' : 'report', [title, setTitle] = useState(o ? titleOf(o.event) : t0 || ''), [day, setDay] = useState(o ? localDay(o.startAt) : addDays(today(), 7)), [kind, setKind] = useState(first), [stages, setStages] = useState(STAGES[first][1].map(([a, h]) => ({ title: a, hours: h }))), [final, setFinal] = useState(!o), [busy, setBusy] = useState(false);
  const deadline = o && !o.allDay && day === localDay(o.startAt) ? o.startAt : o ? addDays(day, -1) : day, list = useMemo(() => { try { return planBackward({ title: title || '這件事', deadline, stages: stages.filter((s) => s.title.trim() && s.hours > 0) }); } catch { return []; } }, [deadline, stages]), ok = list.filter((x) => x.startAt), warn = [...new Set(list.map((x) => x.warning).filter(Boolean))], days = [...new Set(ok.map((x) => localDay(x.startAt)))];
  const change = (i, p) => setStages(stages.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const save = async () => { setBusy(true); const ids = await createBackward(list, { title: title.trim(), deadline: day, final, link: o?.event.id || project }); setBusy(false); if (ids.length) close(ids); };
  return html`<div class="cm-panel"><div class="cm-three is-2"><${Field} label="什麼事"><${Input} auto=${!title} value=${title} placeholder="例如：期末報告" onInput=${setTitle} /></${Field}><${Field} label="什麼時候要好"><${DateField} value=${day} clear=${false} min=${today()} label="截止日" onChange=${setDay} /></${Field}></div>
    <${Field} label="要做哪些"><div class="cz-chips">${Object.entries(STAGES).map(([k, [l, s]]) => html`<${Chip} key=${k} on=${kind === k} onClick=${() => { setKind(k); setStages(s.map(([a, h]) => ({ title: a, hours: h }))); }}>${l}</${Chip}>`)}</div><div class="cm-items is-stage">${stages.map((s, i) => html`<div key=${i}><input value=${s.title} aria-label="階段名稱" placeholder="這一步做什麼" onInput=${(e) => change(i, { title: e.target.value })} /><${Stepper} label=${`${s.title}要幾小時`} value=${s.hours} min=${0.5} max=${80} step=${0.5} unit="小時" onChange=${(hours) => change(i, { hours })} /><${IconBtn} n="x" size="s" label=${`拿掉「${s.title}」`} onClick=${() => setStages(stages.filter((_, k) => k !== i))} /></div>`)}<button type="button" class="cm-more" onClick=${() => setStages([...stages, { title: '', hours: 2 }])}><${Icon} n="plus" />加一步</button></div></${Field}>
    <section class="cm-sec"><h4>會排成這樣</h4>${warn.map((w) => html`<p key=${w} class="cm-ok is-full"><${Icon} n="triangle-alert" />${w}</p>`)}${days.map((d) => html`<div key=${d} class="cm-plan-d"><h5>${sayDay(d)}</h5>${ok.filter((x) => localDay(x.startAt) === d).map((x, i) => html`<p key=${i}><span>${x.allDay ? '整天' : localTime(x.startAt)}</span>${x.title}${x.parts > 1 ? html`<small>${x.part}/${x.parts}</small>` : ''}</p>`)}</div>`)}${!ok.length && html`<p class="cm-none">到那天之前排不進去。把時數改少，或把日期往後一點。</p>`}<div class="cm-plan-d is-last"><h5>${sayDay(day)}</h5><p><${Icon} n="flag" />${title.trim() || '截止日'}</p></div></section>
    ${!o && html`<${Field} row label="截止日也放進日程"><${Toggle} on=${final} label="截止日也放進日程" onChange=${setFinal} /></${Field}>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!ok.length || !title.trim()} onClick=${save}>${title.trim() ? `排進 ${ok.length} 個時間塊` : '先寫是什麼事'}</${Btn}></footer></div>`;
}
