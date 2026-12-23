// 旅行模式：看日程改用當地的時間，回來再切回去。可以先設好哪幾天，到了會自己切。
// cal.travel = { on, home, away, from, to }；cal.tz 是現在用來看日程的時區
import { html, useState } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, occurrences } from '../../../core/agenda.mjs';
import { today, addDays, nowISO, localTz } from '../../../core/time.mjs';
import { sheet, Btn, Field, Select, DateField, Toggle, toast, useNow, loadCSS } from '../../../core/ui.mjs';
import { ZONES, zoneName, allZones } from '../create/zones.mjs';
import { localTime, localDay, md, weekName } from '../create/words.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
export const placeName = zoneName, travel_ = () => settings.get('cal.travel', { on: false });
export function startTravel(away, { from = null, to = null } = {}) { const old = settings.peek('cal.travel', {}), home = old.on ? old.home : calTz(); settings.set('cal.travel', { on: true, home, away, from, to }); settings.set('cal.tz', away); }
export function endTravel() { const t = settings.peek('cal.travel', {}); settings.set('cal.travel', { ...t, on: false, from: null, to: null }); settings.set('cal.tz', t.home && t.home !== localTz() ? t.home : null); }
// 開機和每 15 分鐘看一次：到了出發那天就切，過了回來那天就切回來
export function checkTravel() { const t = settings.peek('cal.travel', {}); if (!t.away) return; if (!t.on && t.from && today() >= t.from && (!t.to || today() <= t.to)) { startTravel(t.away, t); toast(`旅行開始了，日程改用${zoneName(t.away)}的時間`, { icon: 'plane' }); } else if (t.on && t.to && today() > t.to) { endTravel(); toast('旅行結束，日程回到平常的時區', { icon: 'house' }); } }

export const travel = () => sheet(({ close }) => html`<${Travel} close=${close} />`, { title: '旅行模式', sub: '日程改用當地的時間顯示', size: 's' }).done;
function Travel({ close }) {
  useNow(30000); const t = travel_(), home = t.on ? t.home : calTz(), [away, setAway] = useState(t.away && t.away !== home ? t.away : ZONES.find(([z]) => z !== home)[0]), [plan, setPlan] = useState(!!t.from), [from, setFrom] = useState(t.from || today()), [to, setTo] = useState(t.to || addDays(today(), 4)), [all, setAll] = useState(false), now = nowISO();
  const known = ZONES.some(([z]) => z === away), opts = all ? allZones().map((z) => ({ v: z, label: ZONES.find(([k]) => k === z)?.[1] || z.replace(/_/g, ' ') })) : [...ZONES.filter(([z]) => z !== home).map(([v, label]) => ({ v, label })), ...(known ? [] : [{ v: away, label: zoneName(away) }])], next = occurrences(today(), addDays(today(), 7)).filter((o) => !o.allDay && Date.parse(o.endAt) > Date.now()).slice(0, 4);
  const go = () => { const later = plan && from > today(); if (later) settings.set('cal.travel', { on: false, home, away, from, to }); else startTravel(away, plan ? { from, to } : {}); toast(later ? `${md(from)} 會自動切到${zoneName(away)}的時間` : `日程改用${zoneName(away)}的時間`, { icon: 'plane' }); close(true); };
  return html`<div class="cm-panel"><div class="cm-clocks">${[[home, '平常'], [away, '當地']].map(([z, l]) => html`<div key=${l}><small>${zoneName(z)}</small><b>${localTime(now, z)}</b><small>${localDay(now, z) === localDay(now, home) ? l : `${l}・${md(localDay(now, z))}`}</small></div>`)}</div>
    ${!t.on && html`<${Field} label="去哪裡"><${Select} label="去哪裡" value=${away} options=${opts} onChange=${setAway} />${!all && html`<button type="button" class="cm-mini" onClick=${() => setAll(true)}>沒有找到，看全部的時區</button>`}</${Field}><${Field} row label="設定哪幾天，到了自動切"><${Toggle} on=${plan} label="設定哪幾天" onChange=${setPlan} /></${Field}>${plan && html`<div class="cm-three is-2"><${DateField} value=${from} min=${today()} clear=${false} label="出發" onChange=${(d) => { setFrom(d); if (to < d) setTo(addDays(d, 4)); }} /><${DateField} value=${to} min=${from} clear=${false} label="回來" onChange=${setTo} /></div>`}`}
    ${next.length > 0 && html`<section class="cm-sec"><h4>接下來的日程，當地是</h4><div class="cm-plan-d">${next.map((o) => { const d = localDay(o.startAt, away); return html`<p key=${o.key}><span class="is-w">${weekName(d)} ${localTime(o.startAt, away)}</span>${titleOf(o.event)}</p>`; })}</div></section>`}
    <footer class="cm-foot">${t.on ? html`<${Btn} kind="primary" size="l" block icon="house" onClick=${() => { endTravel(); toast('日程回到平常的時區', { icon: 'house' }); close(true); }}>結束旅行，回到${zoneName(t.home)}</${Btn}>` : html`<${Btn} kind="primary" size="l" block icon="plane" onClick=${go}>${plan && from > today() ? `${md(from)} 自動開始` : `改用${zoneName(away)}的時間`}</${Btn}>`}</footer></div>`;
}
