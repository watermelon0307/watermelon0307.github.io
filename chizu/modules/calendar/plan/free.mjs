// 找空檔：要多久、哪幾天、什麼時段。先列最適合的幾個，下面是每天的空檔圖，點白色的地方就能排。
// 有 args.event 就是「重新安排」這一件；args.share 是把有空的時間寫成文字給別人。
import { ZONES } from '../create/zones.mjs';
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, scheduleOpts, workHours } from '../../../core/agenda.mjs';
import { today, addDays, nowISO, mins, minsToTime, addMinutes, diffMinutes, fmtDuration, weekday } from '../../../core/time.mjs';
import { sheet, Btn, Select, Field, Toggle, copyText, toast, cx } from '../../../core/ui.mjs';
import { freeSlots, freeGaps, availability } from '../../../cal/index.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { occOf, openCreate, moveEvent } from '../open.mjs';
import { busyList } from './check.mjs';
import { sayRange } from './range.mjs';
import { sayDay, sayStart, localDay, localTime, md, weekName, daysBetween } from '../create/words.mjs';

const SPAN = [[0, '這一天'], [2, '3 天內'], [6, '7 天內'], [13, '兩週內'], [29, '一個月內']], PART = { any: ['都可以', {}], am: ['早上', { notAfter: '12:00' }], pm: ['下午', { notBefore: '12:00', notAfter: '18:00' }], night: ['晚上', { notBefore: '18:00' }] };
const LONG = [15, 30, 45, 60, 90, 120, 180, 240, 360];
export function free(args = {}) {
  if (args.share) return sheet(({ close }) => html`<${Share} date=${args.date} close=${close} />`, { title: '分享我的空檔', sub: '只寫時間，不會寫你在忙什麼', size: 'm' }).done;
  const o = args.event ? occOf(args.event) : null; return sheet(({ close }) => html`<${Free} o=${o} date=${args.date} close=${close} />`, { title: o ? '重新安排' : '找空檔', sub: o ? `${titleOf(o.event)}・原本 ${sayStart(o.startAt)}` : undefined, size: 'm' }).done;
}

const why = (s) => (s.reasons.some((r) => /就是你想要的/.test(r)) ? '和原本同一個時刻' : s.reasons[0] || '這段時間是空的');
// 每天一列：灰的是有事或休息，白的是空的
export function Radar({ from, to, min = 30, list, onPick, now = nowISO(), limits }) {
  const w = workHours(), a = Math.floor(mins(w.start) / 60) * 60, b = Math.ceil(mins(w.end) / 60) * 60, all = b - a, gaps = freeGaps(list, scheduleOpts({ from, to, minMinutes: min, now, constraints: limits })), at = (t) => Math.max(0, Math.min(1, (mins(t) - a) / all)), end = (g) => (localTime(g.endAt) === '00:00' ? 1440 : mins(localTime(g.endAt)));
  const pick = (g) => (e) => { const box = e.currentTarget.getBoundingClientRect(), x = e.clientX && box.width ? (e.clientX - box.left) / box.width : 0, room = g.minutes - min, off = Math.max(0, Math.min(room, Math.floor((x * g.minutes) / 30) * 30)); onPick({ date: g.date, start: minsToTime(mins(localTime(g.startAt)) + off) }); };
  const marks = []; for (let h = a; h <= b; h += all > 600 ? 180 : 120) marks.push(h);
  return html`<div class="cm-radar"><div class="cm-radar-h" aria-hidden="true"><span /><div>${marks.map((m) => html`<i key=${m} style=${{ left: ((m - a) / all) * 100 + '%' }}>${m / 60}</i>`)}</div></div>${daysBetween(from, to).map((d) => { const day = gaps.filter((g) => g.date === d); return html`<div key=${d}><b class=${cx(weekday(d) > 5 && 'is-end')}>${d === today() ? '今天' : weekName(d)}<small>${md(d)}</small></b><div>${day.map((g) => html`<button type="button" key=${g.startAt} style=${{ left: at(localTime(g.startAt)) * 100 + '%', width: Math.max(1, ((Math.min(b, end(g)) - Math.max(a, mins(localTime(g.startAt)))) / all) * 100) + '%' }} aria-label=${`${sayDay(d)} ${localTime(g.startAt)} 到 ${localTime(g.endAt)} 有空`} title=${`${localTime(g.startAt)} – ${localTime(g.endAt)}`} onClick=${pick(g)} />`)}${!day.length && html`<span>沒有空檔</span>`}</div></div>`; })}</div>`;
}

function Free({ o, date, close }) {
  const own = o && !o.allDay ? diffMinutes(o.startAt, o.endAt) : null, [min, setMin] = useState(own || settings.peek('nl.prefs', {}).defaultDuration || 60), [span, setSpan] = useState(6), [part, setPart] = useState('any'), [week, setWeek] = useState(true), room = o ? sayRange(o.event.constraints) : '', [inside, setInside] = useState(!!room);
  const from = date && date > today() ? date : today(), to = addDays(from, span), limits = { ...(inside && o.event.constraints), ...PART[part][1], ...(week ? null : { avoidWeekdays: [6, 7] }) };
  const { list, slots } = useMemo(() => { const list = busyList(from, to, o?.key), now = nowISO(); return { list, slots: freeSlots(list, scheduleOpts({ now, from, to, durationMin: min, limit: 6, constraints: limits, ...(o && !o.allDay ? { prefer: [localTime(o.startAt)] } : null) })).filter((s) => s.startAt !== o?.startAt).slice(0, 5) }; }, [min, span, part, week, inside]);
  const use = async (s) => { if (o) { const r = await moveEvent(o, { startAt: s.startAt, endAt: s.endAt }, { label: `重新安排「${titleOf(o.event)}」` }); if (r) close(r); return; } close(); openCreate({ date: localDay(s.startAt), start: localTime(s.startAt), end: localTime(s.endAt) }); };
  const fromRadar = ({ date: d, start }) => { const startAt = zonedToISO(d, start, calTz()); use({ startAt, endAt: addMinutes(startAt, min) }); };
  return html`<div class="cm-panel"><div class="cm-three"><${Field} label="要多久"><${Select} label="要多久" value=${min} options=${[...new Set([...LONG, min])].sort((x, y) => x - y).map((v) => ({ v, label: fmtDuration(v) }))} onChange=${setMin} /></${Field}><${Field} label="哪幾天"><${Select} label="哪幾天" value=${span} options=${SPAN.map(([v, label]) => ({ v, label: v === 0 ? sayDay(from).split(' ')[0] : label }))} onChange=${setSpan} /></${Field}><${Field} label="什麼時段"><${Select} label="什麼時段" value=${part} options=${Object.entries(PART).map(([v, [label]]) => ({ v, label }))} onChange=${setPart} /></${Field}></div>
    ${room && html`<${Field} row label="只在可以挪動的範圍裡找" hint=${room}><${Toggle} on=${inside} label="只在可以挪動的範圍裡找" onChange=${setInside} /></${Field}>`}
    ${span > 1 && html`<${Field} row label="週末也可以"><${Toggle} on=${week} label="週末也可以" onChange=${setWeek} /></${Field}>`}
    <section class="cm-sec"><h4>${o ? '可以改到' : '最適合的時間'}</h4>${slots.length ? html`<div class="cm-pick">${slots.map((s) => html`<button type="button" key=${s.startAt} onClick=${() => use(s)}><b>${sayDay(localDay(s.startAt))}<i>${localTime(s.startAt)} – ${localTime(s.endAt)}</i></b><small>${why(s)}</small></button>`)}</div>` : html`<p class="cm-none">這段期間沒有 ${fmtDuration(min)} 的空檔。縮短一點，或多看幾天。</p>`}</section>
    <section class="cm-sec"><h4>每天的空檔<small>白色是空的，點一下就能排</small></h4><${Radar} from=${from} to=${span > 13 ? addDays(from, 13) : to} min=${Math.min(min, 60)} list=${list} limits=${limits} onPick=${fromRadar} /></section></div>`;
}

function Share({ date, close }) {
  const from = date && date > today() ? date : today(), [span, setSpan] = useState(6), [min, setMin] = useState(60), [zone, setZone] = useState(''), [week, setWeek] = useState(false), to = addDays(from, span);
  const text = useMemo(() => availability(busyList(from, to), scheduleOpts({ now: nowISO(), from, to, minMinutes: min, alsoTz: zone || undefined, constraints: week ? undefined : { avoidWeekdays: [6, 7] } })), [span, min, zone, week]);
  const send = async () => { try { await navigator.share({ text }); close(); } catch (e) { if (e.name !== 'AbortError') toast('這個瀏覽器不能直接分享，先用複製。', { tone: 'warn' }); } };
  return html`<div class="cm-panel"><div class="cm-three"><${Field} label="哪幾天"><${Select} label="哪幾天" value=${span} options=${SPAN.slice(1).map(([v, label]) => ({ v, label }))} onChange=${setSpan} /></${Field}><${Field} label="至少多長"><${Select} label="至少多長" value=${min} options=${[30, 60, 90, 120, 180].map((v) => ({ v, label: fmtDuration(v) }))} onChange=${setMin} /></${Field}><${Field} label="對方在哪"><${Select} label="對方的時區" value=${zone} options=${[{ v: '', label: '和我一樣' }, ...ZONES.map(([v, label]) => ({ v, label }))]} onChange=${setZone} /></${Field}></div><${Field} row label="週末也寫進去"><${Toggle} on=${week} label="週末也寫進去" onChange=${setWeek} /></${Field}>
    <pre class="cm-text">${text}</pre><footer class="cm-foot">${navigator.share && html`<${Btn} icon="share-2" onClick=${send}>分享</${Btn}>`}<${Btn} kind="primary" size="l" block icon="clipboard" onClick=${async () => { await copyText(text); toast('已複製，貼給對方就好'); close(); }}>複製文字</${Btn}></footer></div>`;
}
