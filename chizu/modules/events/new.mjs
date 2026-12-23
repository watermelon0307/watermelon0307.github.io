// 約一場、改基本資料
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Field, Input, Area, Options, Seg, DateField, TimeField, sheet, loadCSS } from '../../core/ui.mjs';
import { addDays, addMinutes, atISO, today } from '../../core/time.mjs';
import { TYPES, typeOf, createGathering, setTime, saveInfo, titleFor } from './model.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const kinds = TYPES.map((t) => ({ v: t.id, label: t.name, icon: t.icon })), HINT = { dinner: '週末火鍋', trip: '陽明山一日', club: '期初社大', reunion: '高中同學會', party: '小安生日', other: '看展' };
export const splitNames = (s) => String(s || '').split(/[、，,;；\n\t]|\s{2,}|和|跟/).map((x) => x.trim()).filter(Boolean);
export const openNew = (seed = {}) => sheet(({ close }) => html`<${New} close=${close} seed=${seed} />`, { title: '約一場', size: 'm' }).done;
function New({ close, seed }) {
  const [d, set] = useState({ type: 'dinner', title: '', how: seed.date ? 'set' : 'vote', date: addDays(today(), 7), time: '', place: '', names: '', ...seed }), put = (p) => set((x) => ({ ...x, ...p })), t = typeOf(d.type), time = d.time || t.at;
  const make = () => { const g = store.tx(`新增活動「${d.title.trim() || t.name}」`, () => { const g = createGathering({ title: d.title.trim(), type: d.type, place: d.place.trim(), guests: splitNames(d.names) }); if (d.how === 'set' && d.date) { const at = atISO(d.date, time); setTime(g, { startAt: at, endAt: addMinutes(at, t.min) }); } return g; }); close(g); go(`#/events/${g.id}${d.how === 'vote' ? '/time' : ''}`); };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); make(); }}><${Field} label="名稱"><${Input} value=${d.title} onInput=${(title) => put({ title })} auto placeholder=${'例如 ' + HINT[d.type]} maxlength="60" /></${Field}><${Field} label="類型"><${Options} label="類型" cols=${3} value=${d.type} options=${kinds} onChange=${(type) => put({ type })} /></${Field}>
    <${Field} label="時間"><${Seg} block value=${d.how} onChange=${(how) => put({ how })} options=${[{ v: 'vote', label: '讓大家投票' }, { v: 'set', label: '已經決定了' }]} /></${Field}>${d.how === 'set' && html`<div class="ev-two"><${Field} label="哪一天"><${DateField} value=${d.date} clear=${false} onChange=${(date) => put({ date })} /></${Field}><${Field} label="幾點"><${TimeField} value=${time} clear=${false} onChange=${(v) => put({ time: v })} /></${Field}></div>`}
    <${Field} label="地點"><${Input} value=${d.place} onInput=${(place) => put({ place })} placeholder="可以晚點再填" maxlength="80" /></${Field}><${Field} label="找誰"><${Input} value=${d.names} onInput=${(names) => put({ names })} placeholder="小安、阿哲、Mina" /></${Field}><${Btn} type="submit" kind="primary" block>${d.how === 'vote' ? '建立，接著挑時間' : '建立'}</${Btn}></form>`;
}
export const openInfo = (id) => sheet(() => html`<${Info} id=${id} />`, { title: '基本資料', size: 's' });
function Info({ id }) {
  const g = store.get(id), save = (p) => saveInfo(store.peek(id), p, { label: '修改活動', merge: 'info:' + id + Object.keys(p)[0] });
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${g.title} placeholder=${titleFor(g)} maxlength="60" onInput=${(title) => save({ title })} /></${Field}><${Field} label="類型"><${Options} label="類型" cols=${3} value=${g.type} options=${kinds} onChange=${(type) => save({ type, cover: null, color: null })} /></${Field}><${Field} label="地點"><${Input} value=${g.place} maxlength="80" onInput=${(place) => save({ place })} /></${Field}><${Field} label="要跟大家說的"><${Area} rows=${3} value=${g.desc} onInput=${(desc) => save({ desc })} placeholder="穿著、停車、注意事項" /></${Field}></div>`;
}
