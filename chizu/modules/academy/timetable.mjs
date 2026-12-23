// 課表：一週的格子。一堂課就是日曆上的一個重複日程，這裡改了日曆也會跟著變。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Empty, IconBtn, Section, List, Row, Dot, cx, download, sheet, toast, confirm } from './kit.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { addDays, dateOf, fmtDate, mins, startOfWeek, timeOf, today, weekday } from '../../core/time.mjs';
import { Frame } from './bits.mjs';
import { cancelClass, classEvents, classNote, classesBetween, courseOf, courses, gradeOf, isMoved, isOff, restoreClass } from './data.mjs';
import { periodText, periods, periodsOf, weekLabel } from './terms.mjs';
import { classForm, courseForm, moveForm, periodsForm, termForm } from './forms.mjs';
import { store } from '../../core/store.mjs';

const ZH = '一二三四五六日';
/** 不在任何一節裡的課（社團、晚上的課）自己成為一列，照時間插進節次之間 */
function rowsOf(list, ps) { const extra = new Map(); for (const c of list) if (!periodsOf(c.from, c.to, ps)) extra.set(c.from + c.to, { n: '', from: c.from, to: c.to }); return [...ps, ...extra.values()].sort((a, b) => mins(a.from) - mins(b.from)); }
/** 同一天撞在一起的課，並排各佔一半，不會互相蓋住 */
function lanes(list) { for (const a of list) { const hit = list.filter((b) => b.day === a.day && b.top <= a.bottom && b.bottom >= a.top); a.of = hit.length; a.at = hit.indexOf(a); } return list; }

function ClassSheet(o) {
  return sheet(({ close }) => {
    const pane = usePane(), c = courseOf(o.event), off = isOff(o), d = dateOf(o.startAt), then = (f) => () => { close(); f(); };
    return html`<div class="ac-one"><p><b class="num">${fmtDate(d)} ${timeOf(o.startAt)}–${timeOf(o.endAt)}</b><span>${[periodText(timeOf(o.startAt), timeOf(o.endAt)), o.event.location, c?.teacher].filter(Boolean).join('・')}</span>${off ? html`<em>這一堂停課</em>` : isMoved(o) && html`<em>這一堂調過課</em>`}</p>
      <${List}>${c && !off && html`<${Row} icon="notebook-pen" title="寫這一堂的筆記" onClick=${then(() => pane.go('#/notes/' + classNote(c, o).id))} />`}${off ? html`<${Row} icon="rotate-ccw" title="恢復上課" onClick=${then(() => { restoreClass(o); toast('已恢復這一堂', { undo: true }); })} />` : html`<${Row} icon="calendar-clock" title="這一堂改時間或教室" onClick=${then(() => moveForm(o))} /><${Row} icon="calendar-x" title="這一堂停課" onClick=${then(() => { cancelClass(o); toast('只有這一堂停課', { undo: true }); })} />`}
        <${Row} icon="repeat" title="修改每週的時間" onClick=${then(() => classForm({ event: store.peek(o.event.id) }))} /><${Row} icon="trash" title="從課表拿掉" onClick=${then(async () => { if (await confirm({ title: `把「${o.event.title}」的這個時段拿掉？`, text: '每週這個時間的課都會從課表和日曆消失，科目和作業還在。', ok: '拿掉', danger: true })) { store.remove(o.event.id, { label: '從課表拿掉一堂課' }); toast('已從課表拿掉', { undo: true }); } })} /></${List}>
      ${c && html`<${Btn} block size="l" iconEnd="caret-right" onClick=${then(() => pane.go('#/academy/course/' + c.id))}>看「${c.title}」</${Btn}>`}</div>`;
  }, { title: o.event.title, size: 's' });
}
async function exportICS() { const { toICS } = await import('../../cal/index.mjs'); download(toICS(classEvents().map((e) => store.peek(e.id)), { name: '課表' }), '課表.ics', 'text/calendar'); }

export default function Timetable({ query }) {
  const pane = usePane(), [day, setDay] = useState(query?.d || today()), from = startOfWeek(day, 1), to = addDays(from, 6), all = classesBetween(from, to), ps = periods(), any = classEvents().length > 0, narrow = pane.size === 'narrow';
  const weekend = settings.get('academy.weekend', false) || all.some((o) => weekday(dateOf(o.startAt)) > 5), days = weekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const { rows, cells } = useMemo(() => { const base = all.map((o) => ({ o, day: weekday(dateOf(o.startAt)), from: timeOf(o.startAt), to: timeOf(o.endAt) })), rs = rowsOf(base, ps); return { rows: rs, cells: lanes(base.map((c) => { const r = periodsOf(c.from, c.to, rs); return { ...c, top: r?.[0] ?? 0, bottom: r?.[1] ?? 0 }; })) }; }, [all, ps]);
  const importIt = () => import('./import.mjs').then((m) => m.importForm()), more = [{ label: '匯入課表', icon: 'file-down', run: importIt }, any && { label: '匯出 .ics', icon: 'share', run: exportICS }, { label: '新增科目', icon: 'graduation-cap', run: () => courseForm() }, '-', { label: '學期', icon: 'calendar', run: termForm }, { label: '節次時間', icon: 'clock', run: periodsForm }, { label: '顯示週末', checked: weekend, run: () => settings.toggle('academy.weekend') }];
  if (!any) return html`<${Frame} tab="timetable" title="課表" more=${more}><${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} title="還沒有課表" text="把學校的課表貼上或拍照，會排成每週固定的日程，日曆也看得到。" action=${html`<div class="ac-two"><${Btn} kind="primary" size="l" onClick=${importIt}>匯入課表</${Btn}><${Btn} size="l" onClick=${() => classForm()}>自己加一堂</${Btn}></div>`} />${courses().length > 0 && html`<${CourseList} />`}</${Frame}>`;
  return html`<${Frame} tab="timetable" title="課表" wide more=${more} actions=${html`<${Btn} icon="plus" onClick=${() => classForm()}>${narrow ? '' : '加一堂課'}</${Btn}>`}>
    <div class="ac-week"><${IconBtn} n="caret-left" label="上一週" onClick=${() => setDay(addDays(from, -7))} /><b class="num">${fmtDate(from, { week: false })} – ${fmtDate(addDays(from, days.length - 1), { week: false })}</b><${IconBtn} n="caret-right" label="下一週" onClick=${() => setDay(addDays(from, 7))} />${weekLabel(from) && html`<span class="cz-side">${weekLabel(from)}</span>`}<span class="sp" />${startOfWeek(today(), 1) !== from && html`<${Btn} size="s" onClick=${() => setDay(today())}>回到本週</${Btn}>`}</div>
    <div class="ac-tt" style=${{ '--n': days.length, '--r': rows.length }}>
      ${days.map((d, i) => { const date = addDays(from, d - 1); return html`<div key=${'h' + d} class=${cx('ac-th', date === today() && 'is-today')} style=${{ gridColumn: i + 2, gridRow: 1 }}><b>${narrow ? ZH[d - 1] : '週' + ZH[d - 1]}</b><small class="num">${+date.slice(8)}</small></div>`; })}
      ${rows.map((p, r) => html`<div key=${'p' + r} class="ac-tp num" style=${{ gridColumn: 1, gridRow: r + 2 }}><b>${p.n || '・'}</b><small>${p.from}</small></div>`)}
      ${rows.map((p, r) => days.map((d, i) => html`<button type="button" key=${r + '-' + d} class="ac-td" style=${{ gridColumn: i + 2, gridRow: r + 2 }} aria-label=${`週${ZH[d - 1]} ${p.from} 加一堂課`} onClick=${() => classForm({ day: d, from: p.from, to: p.to })}></button>`))}
      ${cells.map((c) => html`<button type="button" key=${c.o.key} class=${cx('ac-tc', isOff(c.o) && 'is-off', isMoved(c.o) && 'is-moved', c.bottom === c.top && 'is-short')} style=${{ '--c': c.o.event.color || courseOf(c.o.event)?.color, gridColumn: days.indexOf(c.day) + 2, gridRow: `${c.top + 2} / ${c.bottom + 3}`, '--of': c.of, '--at': c.at }} onClick=${() => ClassSheet(c.o)}><b>${c.o.event.title}</b><small>${isOff(c.o) ? '停課' : c.o.event.location}</small>${!narrow && c.bottom > c.top && html`<small class="num">${c.from}–${c.to}</small>`}</button>`)}
    </div>
    <${CourseList} />
  </${Frame}>`;
}
function CourseList() {
  const list = courses(); if (!list.length) return null;
  return html`<${Section} title="科目" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => courseForm()}>新增科目</${Btn}>`}><${List} class="ac-cos">${list.map((c) => { const g = gradeOf(c); return html`<${Row} key=${c.id} lead=${html`<${Dot} color=${c.color} />`} title=${c.title} sub=${[c.teacher, c.room].filter(Boolean).join('・') || c.goal} meta=${g != null && html`<span class="num">平均 ${g}</span>`} href=${'#/academy/course/' + c.id} />`; })}</${List}></${Section}>`;
}
