// 新會議：一張表單，只問開會前一定要知道的事
import { html, useMemo, useState } from '../../core/lib.mjs';
import { Page, Card, Field, Input, Options, DateField, TimeField, DurationField, Toggle, Btn, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { isDate, isTime } from '../../core/time.mjs';
import { PeopleInput } from './people.mjs';
import { createMeeting, nextSlot, span, startMeeting, toCalendar } from './data.mjs';
import { SHAPES } from './logic.mjs';
import { warm } from './bell.mjs';

export function New({ query = {} }) {
  const pane = usePane(), slot = useMemo(nextSlot, []), [f, setF] = useState(() => ({ title: query.title || '', date: isDate(query.date) ? query.date : slot.date, start: isTime(query.start) ? query.start : slot.start, minutes: +query.minutes || 60, place: '', people: [], shape: SHAPES.some((s) => s.id === query.shape) ? query.shape : '', cal: true })), set = (p) => setF((x) => ({ ...x, ...p }));
  const make = (now) => {
    const m = store.tx('新增會議', () => { const o = createMeeting({ title: f.title.trim(), ...(now ? {} : span(f.date, f.start, f.minutes)), place: f.place.trim(), people: f.people, shape: f.shape }); if (!now && f.cal) toCalendar(o); return o; });
    if (now) { warm(); startMeeting(m.id); } pane.go('#/meeting/' + m.id, { replace: true }); if (!now) toast(f.cal ? '建好了，也放進日曆了' : '建好了', { undo: true });
  };
  return html`<${Page} title="新會議" class="mt" back=${() => pane.go('#/meeting')}><${Card} class="mt-form cz-form">
    <${Field} label="名稱"><${Input} auto value=${f.title} onInput=${(title) => set({ title })} placeholder="這場要談什麼" aria-label="名稱" maxlength="120" /></${Field}>
    <${Field} label="什麼時候"><div class="mt-when"><${DateField} value=${f.date} clear=${false} onChange=${(date) => set({ date })} /><${TimeField} value=${f.start} clear=${false} onChange=${(start) => set({ start })} /><${DurationField} value=${f.minutes} onChange=${(minutes) => set({ minutes })} /></div></${Field}>
    <${Field} label="地點或連結"><${Input} value=${f.place} onInput=${(place) => set({ place })} placeholder="三樓會議室" aria-label="地點或連結" /></${Field}>
    <${Field} label="參加的人"><${PeopleInput} value=${f.people} onChange=${(people) => set({ people })} /></${Field}>
    <${Field} label="議程"><${Options} label="議程" value=${f.shape} onChange=${(shape) => set({ shape })} options=${[{ v: '', label: '自己寫', icon: 'file' }, ...SHAPES.map((s) => ({ v: s.id, label: s.name, icon: s.icon }))]} /></${Field}>
    <${Field} row label="放進日曆"><${Toggle} label="放進日曆" on=${f.cal} onChange=${(cal) => set({ cal })} /></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${() => make(false)}>建立</${Btn}><${Btn} kind="plain" block icon="play" onClick=${() => make(true)}>不排了，現在就開</${Btn}></${Card}></${Page}>`;
}
