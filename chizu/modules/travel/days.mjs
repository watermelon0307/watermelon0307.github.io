// 行程：上面一排日子，下面是那天的路線。號碼跟地圖上的對得起來；有寫時間的照時間排，沒寫的可以拖。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, today, weekday } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Input, cx, menu, toast, useSort } from '../../core/ui.mjs';
import { hasSpot } from '../../views/more-geo.mjs';
import { attempt } from '../home/life/kit.mjs';
import { WeatherAsk, isWet, useWeather } from '../home/life/weather.mjs';
import { doneStop, dropStops, linkTo, moveStop, portName, saveStop, sortStops, stopsOf, stopsOn, ticketsOf, typeOf } from './data.mjs';
import { daysOfTrip, km, kmText, mapURL, readStop, routeURL } from './facts.mjs';
import { openStop, openTrip } from './forms.mjs';
import { MapView } from './map.mjs';

const WD = '一二三四五六日', POOL = 'pool';
const out = (url) => window.open(url, '_blank', 'noopener');
export function Days({ t, on, day }) {
  const pane = usePane(), days = daysOfTrip(t), all = stopsOf(t.id), free = all.filter((s) => !s.date || !days.includes(s.date)), at = day === POOL || days.includes(day) ? day : !days.length ? POOL : on === 'now' ? today() : days[0], w = useWeather(on === 'past' || !t.start ? null : t.spots?.[0] || null, { from: t.start || undefined, to: t.end || undefined }), sky = new Map(w.days.map((d) => [d.date, d]));
  const go = (d) => pane.go(linkTo(t.id, d), { replace: true }), list = at === POOL ? free : stopsOn(t.id, at), mine = ticketsOf(t.id), pins = list.map((s, i) => ({ ...s.spot, id: s.id, n: i + 1, title: s.title, dim: s.done })).filter(hasSpot);
  return html`<div class=${cx('tv-days', !w.days.length && 'no-sky')} role="group" aria-label="哪一天">${days.map((d, i) => { const x = sky.get(d); return html`<button type="button" key=${d} aria-pressed=${at === d} class=${cx(at === d && 'is-on', d === today() && 'is-today')} aria-label=${`第 ${i + 1} 天，${fmtDate(d)}`} onClick=${() => go(d)}><small>${WD[weekday(d) - 1]}</small><b>${+d.slice(8)}</b>${x?.icon ? html`<${Icon} n=${x.icon} label=${x.text} /><em>${x.high ?? ''}${x.high !== null && x.high !== undefined ? '°' : ''}</em>` : w.days.length > 0 && html`<i></i>`}</button>`; })}<button type="button" aria-pressed=${at === POOL} class=${cx('is-pool', at === POOL && 'is-on')} onClick=${() => go(POOL)}><${Icon} n="heart" /><small>想去${free.length ? ` ${free.length}` : ''}</small></button></div>
    <${WeatherAsk} w=${w} />${w.state === 'bad' && html`<p class="tv-sky">現在查不到天氣。<button type="button" onClick=${w.again}>再試一次</button></p>`}${w.days[0]?.past && html`<p class="tv-sky">天氣是去年這幾天的，出發前兩週會換成預報。</p>`}
    <div class=${cx('tv-day', pins.length > 0 && 'has-map')}><div class="tv-plan"><${Plan} key=${at} t=${t} date=${at === POOL ? null : at} list=${list} days=${days} tickets=${at === POOL ? [] : mine} wet=${isWet(sky.get(at))} /></div>${pins.length > 0 && html`<aside><${MapView} spots=${pins} route=${at !== POOL} named alone=${42000} onSpot=${(id) => openStop({ id, tripId: t.id })} label="這天的路線" />${at !== POOL && pins.length > 1 && html`<p><span>直線 ${kmText(pins.reduce((n, p, i) => n + (i ? km(pins[i - 1], p) : 0), 0))}</span><a href=${routeURL(pins)} target="_blank" rel="noopener noreferrer">用 Google 地圖走</a></p>`}</aside>`}</div>`;
}
function Plan({ t, date, list, days, tickets, wet }) {
  const ref = useRef(null), here = tickets.filter((k) => k.type !== 'stay' && k.date === date), sleep = tickets.filter((k) => k.type === 'stay' && k.date <= date && date < (k.toDate || k.date)), leave = tickets.filter((k) => k.type === 'stay' && k.toDate === date), rows = useMemo(() => mix(list, here), [list, here]);
  useSort(ref, { handle: '.tv-n', onSort: ({ id, index }) => { const ids = list.map((s) => s.id).filter((x) => x !== id); ids.splice(index, 0, id); sortStops(ids); if (list.find((s) => s.id === id)?.at) toast('有寫時間的會照時間排'); } });
  const add = (v) => { const r = readStop(v); if (r.short && !r.title) { toast('短網址讀不到位置，寫上地名再加', { tone: 'warn' }); return false; } if (!r.title) return false; attempt(() => saveStop(t.id, null, { title: r.title, date, at: date ? r.at : null, spot: r.spot }), null); return true; };
  const act = (s) => (e) => menu(e.currentTarget, [{ label: s.done ? '還沒去' : '去過了', icon: 'check', run: () => doneStop(s.id, !s.done) }, { label: '記一筆花費', icon: 'wallet', run: () => import('./spend.mjs').then((m) => m.openSpend(t, { title: s.title, date: s.date })) }, { label: '在 Google 地圖打開', icon: 'map-pin', run: () => out(mapURL(s.spot, `${s.title} ${t.place || ''}`)) }, '-', ...days.filter((d) => d !== s.date).slice(0, 14).map((d) => ({ label: `排到第 ${days.indexOf(d) + 1} 天`, hint: fmtDate(d), icon: 'calendar-days', run: () => attempt(() => moveStop(s.id, d), `「${s.title}」排到第 ${days.indexOf(d) + 1} 天`) })), s.date && { label: '先不排，放回想去的', icon: 'heart', run: () => attempt(() => moveStop(s.id, null), '放回想去的') }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => attempt(() => dropStops(s.id), `拿掉「${s.title}」了`) }].filter(Boolean), { title: s.title });
  let n = 0, last = null;
  return html`${wet && html`<p class="tv-sky"><${Icon} n="umbrella" />這天可能會下雨</p>`}${leave.map((k) => html`<${Stay} key=${'x' + k.id} t=${t} k=${k} text=${`${k.toAt || ''} 退房`} />`)}
    ${rows.length > 0 && html`<ol class="tv-line" ref=${ref} data-list="stops">${rows.map((x) => { if (x.ticket) { last = null; return html`<${Ride} key=${x.ticket.id} t=${t} k=${x.ticket} />`; } const s = x.stop, gap = last && s.spot && hasSpot(last) ? km(last, s.spot) : null, from = last; last = hasSpot(s.spot) ? s.spot : null; n++;
      return html`<li key=${s.id} data-id=${s.id} class=${cx('tv-stop', s.done && 'is-done', gap > 0.05 && 'has-leg')}>${gap > 0.05 && html`<a class="tv-leg" href=${`${routeURL([from, s.spot])}`} target="_blank" rel="noopener noreferrer"><${Icon} n="footprints" />直線 ${kmText(gap)}・怎麼走</a>`}<time>${s.at || ''}</time><button type="button" class="tv-n" aria-label=${s.done ? `${s.title}，去過了` : `${s.title}，點一下記成去過了，按住可以拖`} onClick=${() => doneStop(s.id, !s.done)}>${s.done ? html`<${Icon} n="check" />` : n}</button><button type="button" class="tv-what" onClick=${() => openStop({ id: s.id, tripId: t.id })}><b>${s.title}</b>${(s.note || s.stay) && html`<small>${[s.stay && s.at && stayText(s.stay), s.note].filter(Boolean).join('・')}</small>`}</button><${IconBtn} n="ellipsis" label=${`${s.title}：更多`} onClick=${act(s)} /></li>`; })}</ol>`}
    ${sleep.map((k) => html`<${Stay} key=${k.id} t=${t} k=${k} text=${k.date === date ? `${k.at || ''} 入住` : '晚上住這裡'} />`)}
    ${!rows.length && !sleep.length && !leave.length && html`<${Empty} small icon=${date ? 'map' : 'heart'} title=${date ? '這天還沒有安排' : '想去的先放這裡'} text=${date ? '想到什麼寫什麼，像「10:00 清水寺」，或貼上 Google 地圖的連結。' : '看到不錯的店、景點就丟進來，之後再排到哪一天。'} />`}<${Quick} onAdd=${add} date=${date} />${!days.length && html`<p class="lf-note">決定日期後，就能一天一天排。<${Btn} size="s" onClick=${() => openTrip({ id: t.id })}>選日期</${Btn}></p>`}`;
}
const stayText = (n) => (n < 60 ? `${n} 分鐘` : `${+(n / 60).toFixed(1)} 小時`);
/** 票插進當天的時間裡 */
function mix(stops, rides) {
  const out = stops.map((stop) => ({ stop })); for (const ticket of rides) { let i = ticket.at ? out.findIndex((x) => x.stop?.at && x.stop.at > ticket.at) : 0; if (i < 0) i = ticket.at < '12:00' && !out.some((x) => x.stop?.at) ? 0 : out.length; out.splice(i, 0, { ticket }); } return out;
}
const Ride = ({ t, k }) => html`<li class="tv-ride" data-nodrag><time>${k.at || ''}</time><a href=${linkTo(t.id, 'tickets', k.id)}><${Icon} n=${typeOf(k.type).icon} /><span><b>${k.title}</b><small>${[k.to && `${portName(k.from)} → ${portName(k.to)}`, k.toAt && `${k.toAt} 到`, k.seat].filter(Boolean).join('・')}</small></span></a></li>`;
const Stay = ({ t, k, text }) => html`<a class="tv-stay" href=${linkTo(t.id, 'tickets', k.id)}><${Icon} n="bed-double" /><b>${k.title}</b><small>${text}</small></a>`;
function Quick({ onAdd, date }) { const [v, set] = useState(''), go = () => { if (v.trim() && onAdd(v)) set(''); }; return html`<div class="tv-quick"><${Input} value=${v} icon="plus" placeholder=${date ? '10:00 清水寺' : '想去的店、景點'} aria-label="加一個地方" onInput=${set} onEnter=${go} end=${v.trim() && html`<${Btn} size="s" onClick=${go}>加入</${Btn}>`} /></div>`; }
