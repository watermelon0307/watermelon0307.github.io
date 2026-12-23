// 閱讀紀錄：什麼時候讀、每本花多久、讀完的那一句心得。目標是自己看的，不提醒也不催。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, weekOf, weekday, WEEK, fmtDate, fmtDuration, fmtRelDay, fmtRange, timeOf, dateOf, startOfMonth } from '../../core/time.mjs';
import { Page, Section, Empty, IconBtn, Toggle, Stepper, Row, List, Btn, sheet, menu, toast, useMore, cx } from '../../core/ui.mjs';
import { readings, byDay, byBook, secondsOf } from './session.mjs';
import { Cover, hashOf, openBook } from './shelf.mjs';

const long = (m) => (m < 1 ? '0 分鐘' : fmtDuration(m));
export default function Log({ tabs }) {
  const list = readings(), [week, setWeek] = useState(0), day = byDay(), T = today(), first = settings.peek('week.start', 1), days = weekOf(addDays(T, week * 7), first), goal = settings.get('reader.goal', { on: false, minutes: 20 }), done = store.all('book').filter((b) => b.status === 'done').sort((a, b) => ((a.finishedAt || '') < (b.finishedAt || '') ? 1 : -1)), books = [...byBook()].map(([id, m]) => ({ b: store.peek(id), m })).filter((x) => x.b && !x.b.deletedAt).sort((a, b) => b.m - a.m), [n, mark] = useMore(books.length, 20);
  const now = day.get(T) || 0, sum = (l) => l.reduce((s, d) => s + (day.get(d) || 0), 0), month = [...day.keys()].filter((d) => d >= startOfMonth(T) && d <= T).length, max = Math.max(goal.on ? goal.minutes : 0, 10, ...days.map((d) => day.get(d) || 0));
  const set = () => sheet(() => html`<${Goal} />`, { title: '每天想讀多久', size: 's' });
  return html`<${Page} title="閱讀" tabs=${tabs} actions=${html`<${IconBtn} n="target" label="閱讀目標" on=${goal.on} onClick=${set} />`}>${!list.length && !done.length ? html`<${Empty} icon="book-open" title="還沒有閱讀紀錄" text="打開一本書讀一分鐘以上，就會自己記下來。" action=${html`<${Btn} kind="soft" onClick=${() => go('#/reader')}>去書架</${Btn}>`} />` : html`<div class="rlog">
    <div class="rlog-top"><div><span>今天</span><b>${long(now)}</b>${goal.on && html`<span>${now >= goal.minutes ? '達到了' : `目標 ${goal.minutes} 分鐘`}</span>`}</div><div><span>這一週</span><b>${long(sum(weekOf(T, first)))}</b></div><div><span>這個月</span><b>${month} 天</b></div></div>
    <section><div class="rlog-wh"><${IconBtn} n="chevron-left" label="前一週" onClick=${() => setWeek(week - 1)} /><b>${week === 0 ? '這一週' : week === -1 ? '上一週' : `${fmtDate(days[0], { week: false })} 到 ${fmtDate(days[6], { week: false })}`}</b><${IconBtn} n="chevron-right" label="後一週" disabled=${week >= 0} onClick=${() => setWeek(week + 1)} /></div>
      <div class="rlog-w" role="img" aria-label=${days.map((d) => `週${WEEK[weekday(d) % 7]} ${long(day.get(d) || 0)}`).join('，')}>${days.map((d) => { const m = day.get(d) || 0; return html`<div key=${d} class=${cx(m >= 1 && 'has', d === T && 'is-now')} title=${`${fmtDate(d)}：${long(m)}`}><span>${m >= 1 ? Math.round(m) : ''}</span><i style=${{ '--h': (m / max) * 100 + '%' }} /><small>${WEEK[weekday(d) % 7]}</small></div>`; })}</div></section>
    ${books.length > 0 && html`<${Section} title="每本花了多久">${books.slice(0, n).map(({ b, m }) => html`<button type="button" class="rlog-bk" key=${b.id} onClick=${() => openTimes(b)}><${Cover} b=${b} /><span><b>${titleOf(b)}</b><p>${b.status === 'done' ? '讀完' : `讀到 ${Math.round((b.pct || 0) * 100)}%`}</p></span><small>${long(m)}</small></button>`)}${mark}</${Section}>`}
    ${done.length > 0 && html`<${Section} title="讀完的書" note=${`${done.length} 本`}>${done.map((b) => html`<button type="button" class="rlog-bk" key=${b.id} onClick=${() => openBook(b.id)}><${Cover} b=${b} /><span><b>${titleOf(b)}</b><p>${b.review || '還沒寫心得'}</p></span><small>${b.finishedAt ? fmtDate(b.finishedAt, { week: false }) : ''}</small></button>`)}</${Section}>`}</div>`}</${Page}>`;
}
function Goal() {
  const g = settings.get('reader.goal', { on: false, minutes: 20 }), up = (p) => settings.set('reader.goal', { ...g, ...p });
  return html`<${List}><${Row} title="顯示目標" sub="只是給自己看的數字，不會提醒你" end=${html`<${Toggle} label="顯示目標" on=${g.on} onChange=${(on) => up({ on })} />`} />${g.on && html`<${Row} title="一天" end=${html`<${Stepper} value=${g.minutes} min=${5} max=${240} step=${5} unit=" 分鐘" label="一天幾分鐘" onChange=${(minutes) => up({ minutes })} />`} />`}</${List}>`;
}
const openTimes = (b) => sheet(({ close }) => html`<${Times} b=${b} close=${close} />`, { title: titleOf(b), size: 'm', side: true });
function Times({ b, close }) {
  const list = readings().filter((s) => s.bookId === b.id).sort((x, y) => (x.startAt < y.startAt ? 1 : -1)), [n, mark] = useMore(list.length, 40), drop = (s) => { const sec = secondsOf(s); store.tx('刪掉這段時間', () => { store.remove(s.id); store.update(b.id, { seconds: Math.max(0, (store.peek(b.id)?.seconds || 0) - sec) }); }); toast('刪掉了', { undo: true }); };
  return html`<div><${List}>${list.slice(0, n).map((s) => html`<${Row} key=${s.id} title=${fmtRelDay(s.startAt)} sub=${`${timeOf(s.startAt)}–${timeOf(s.endAt)}`} meta=${long(secondsOf(s) / 60)} end=${html`<${IconBtn} n="ellipsis" label="選項" onClick=${(e) => menu(e, [{ label: '刪掉這段時間', icon: 'trash-2', danger: true, run: () => drop(s) }])} />`} />`)}</${List}>${mark}<${Btn} block kind="soft" onClick=${() => { close(); go(hashOf(b)); }}>打開這本書</${Btn}></div>`;
}
