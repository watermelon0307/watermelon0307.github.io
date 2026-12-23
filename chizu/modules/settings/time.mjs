// 時間與日曆：時區、一週從哪天開始、農曆，還有哪些時間可以排事情。
import { html, useState, useMemo } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { DEFAULT_PROTECT, protects, workHours } from '../../core/agenda.mjs';
import { localTz } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { timeZones, tzLabel } from '../../cal/index.mjs';
import { zone, offsetName } from '../../cal/tz.mjs';
import { Seg, Select, TimeField, Field, Input, Btn, List, Row, Search, sheet, toast, cx, loadCSS } from '../../core/ui.mjs';
import { Group, Line, Switch } from './parts.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const utc = (tz) => { const m = zone(tz).offsetAt(Date.now()); return 'UTC' + offsetName(m).replace(/:00$/, '').replace(/([+-])0/, '$1'); };
const FIRST = ['Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Bangkok', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];
function Zones({ close, now }) {
  const [q, set] = useState(''), here = localTz(), all = useMemo(() => (q ? timeZones().map((id) => ({ id, name: tzLabel(id) })) : null), [!!q]), k = q.trim().toLowerCase().replace(/\s+/g, '_');
  const list = q.trim() ? all.filter((z) => has([z.name, z.id], q)).slice(0, 60) : FIRST.filter((id) => id !== here).map((id) => ({ id, name: tzLabel(id) }));
  const row = (id, name, sub) => html`<${Row} key=${id || 'auto'} title=${name} sub=${sub} on=${(now || '') === id} meta=${utc(id || here)} onClick=${() => close({ tz: id || undefined })} />`;
  return html`<div class="st-zones"><${Search} value=${q} onInput=${set} placeholder="找城市或地區" auto /><${List}>${!q.trim() && row('', '跟著這台裝置', `現在是${tzLabel(here)}`)}${list.map((z) => row(z.id, z.name, z.id.replace(/_/g, ' ')))}</${List}>${q.trim() && !list.length && html`<p class="st-say">找不到「${q}」。試試英文的城市名稱，例如 Tokyo。</p>`}</div>`;
}
const pickZone = async () => { const r = await sheet(({ close }) => html`<${Zones} close=${close} now=${settings.peek('cal.tz')} />`, { title: '時區', size: 's' }).done; if (r) settings.set('cal.tz', r.tz); };

// ---------- 留給自己的時間 ----------
const DAY = ['一', '二', '三', '四', '五', '六', '日'];
const daysText = (w) => (!w?.length || w.length === 7 ? '每天' : String(w) === '1,2,3,4,5' ? '平日' : String(w) === '6,7' ? '週末' : '週' + w.map((d) => DAY[d - 1]).join('、'));
function Rest({ close, item }) {
  const [v, set] = useState({ label: '', start: '12:00', end: '13:00', weekdays: [], ...item }), put = (p) => set((o) => ({ ...o, ...p })), days = v.weekdays?.length ? v.weekdays : [1, 2, 3, 4, 5, 6, 7];
  const flip = (d) => { const n = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort(); if (n.length) put({ weekdays: n.length === 7 ? [] : n }); };
  return html`<div class="cz-form"><${Field} label="這段時間用來"><${Input} value=${v.label} maxlength=${20} placeholder="午休、運動、陪家人" onInput=${(label) => put({ label })} auto=${!item} aria-label="名稱" /></${Field}>
    <${Field} label="時間" hint=${v.end <= v.start ? '會跨到隔天。' : ''}><span class="st-span"><${TimeField} value=${v.start} clear=${false} label="開始" onChange=${(start) => put({ start })} /><i>到</i><${TimeField} value=${v.end} clear=${false} label="結束" onChange=${(end) => put({ end })} /></span></${Field}>
    <${Field} label="哪幾天"><div class="st-days" role="group" aria-label="哪幾天">${DAY.map((n, i) => html`<button type="button" key=${n} aria-pressed=${days.includes(i + 1)} class=${cx(days.includes(i + 1) && 'is-on')} onClick=${() => flip(i + 1)}>${n}</button>`)}</div></${Field}>
    <${Btn} kind="primary" size="l" block disabled=${v.start === v.end} onClick=${() => close({ save: { ...v, id: v.id || shortId(6), label: v.label.trim() || '留給自己', weekdays: v.weekdays?.length ? v.weekdays : undefined } })}>儲存</${Btn}>${item && html`<${Btn} kind="plain" block icon="trash" onClick=${() => close({ drop: true })}>不再保留這段時間</${Btn}>`}</div>`;
}
async function editRest(item) {
  const r = await sheet(({ close }) => html`<${Rest} close=${close} item=${item} />`, { title: item ? '改這段時間' : '留一段時間給自己', size: 's' }).done; if (!r) return;
  const list = protects(), old = list.slice(), next = r.drop ? list.filter((x) => x.id !== item.id) : item ? list.map((x) => (x.id === item.id ? r.save : x)) : [...list, r.save]; settings.set('cal.protect', next);
  if (r.drop) toast(`「${item.label}」不再保留`, { action: { label: '放回來', run: () => settings.set('cal.protect', old) } });
}

export default function Time() {
  const tz = settings.get('cal.tz'), h = workHours(), rest = protects(), hours = (p) => settings.set('cal.hours', { ...h, ...p });
  return html`<${Group}>
      <${Line} id="tz" title="時區" sub=${tz ? (tz === localTz() ? '固定在這裡，換地方也不變' : `這台裝置在${tzLabel(localTz())}，日曆照你選的`) : '跟著這台裝置'}><${Btn} size="s" iconEnd="caret-down" onClick=${pickZone}>${tzLabel(tz || localTz())}</${Btn}></${Line}>
      <${Line} id="week" title="一週從哪天開始" wide><${Seg} label="一週從哪天開始" value=${settings.get('week.first', 1)} options=${[{ v: 1, label: '週一' }, { v: 7, label: '週日' }, { v: 6, label: '週六' }]} onChange=${(v) => settings.set('week.first', v)} /></${Line}>
      <${Switch} id="lunar" k="cal.lunar" def=${true} title="顯示農曆與節氣" /></${Group}>
    <${Group} title="安排事情">
      <${Line} id="hours" title="可以排事情的時間" sub="芝芝幫你找空檔時，只在這段時間裡找" wide><span class="st-span"><${TimeField} size="s" label="從幾點" clear=${false} value=${h.start} onChange=${(start) => start && start < h.end && hours({ start })} /><i>到</i><${TimeField} size="s" label="到幾點" clear=${false} value=${h.end} onChange=${(end) => end && end > h.start && hours({ end })} /></span></${Line}>
      <${Line} id="buffer" title="行程之間留空檔" sub="交通、喘口氣"><${Select} label="行程之間留空檔" value=${settings.get('cal.buffer', 0)} options=${[0, 5, 10, 15, 20, 30, 45, 60].map((v) => ({ v, label: v ? `${v} 分鐘` : '不留' }))} onChange=${(v) => settings.set('cal.buffer', v)} /></${Line}>
      <${Line} id="step" title="拖拉日程一次移多少"><${Select} label="拖拉日程一次移多少" value=${settings.get('cal.step', 15)} options=${[5, 10, 15, 30].map((v) => ({ v, label: `${v} 分鐘` }))} onChange=${(v) => settings.set('cal.step', v)} /></${Line}></${Group}>
    <${Group} title="留給自己的時間" action=${html`<${Btn} size="s" icon="plus" onClick=${() => editRest()}>加一段</${Btn}>`}>${rest.map((p, i) => html`<button type="button" key=${p.id} class="st-line is-tap" data-set=${i ? undefined : 'protect'} onClick=${() => editRest(p)}><span class="st-t"><b>${p.label}</b><small>${daysText(p.weekdays)}</small></span><span class="st-c"><em>${p.start} – ${p.end}</em></span></button>`)}${!rest.length && html`<p class="st-say" data-set="protect">沒有保留任何時間，芝芝排事情時整天都可以用。</p>`}</${Group}>
    ${JSON.stringify(rest) !== JSON.stringify(DEFAULT_PROTECT) && html`<div class="st-foot"><${Btn} size="s" kind="plain" onClick=${() => { const old = settings.peek('cal.protect'); settings.set('cal.protect', undefined); toast('換回預設的休息時間', { action: { label: '復原', run: () => settings.set('cal.protect', old) } }); }}>換回預設的三段</${Btn}></div>`}`;
}
