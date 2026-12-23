// 時區：拉一下時間，每個城市現在幾點一次看到。適合約國外的人開會。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Slider, DateField, TimeField, sheet, Search, useNow, toast, copyText } from '../../core/ui.mjs';
import { localTz, minsToTime, mins, fmtDate } from '../../core/time.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { CITIES, cityOf, offsetText, shiftZone } from './cities.mjs';
import { has as found } from '../../core/find.mjs';

const DAY_WORD = { '-1': '前一天', 0: '', 1: '隔天' };
const partOf = (time) => { const h = Number(time.slice(0, 2)); return h >= 9 && h < 18 ? 'work' : h >= 7 && h < 22 ? 'awake' : 'sleep'; };

function CityPicker({ has, close }) {
  const [q, setQ] = useState(''), w = q.trim().toLowerCase(), list = CITIES.filter((c) => !has.includes(c.tz) && (!w || found([c.name, c.also, c.tz], w)));
  return html`<div class="calc-pick"><${Search} value=${q} onInput=${setQ} placeholder="城市或國家" auto /><ul>${list.map((c) => html`<li key=${c.tz}><button type="button" onClick=${() => close(c.tz)}><span>${c.name}</span><small>${c.also}</small></button></li>`)}</ul>${!list.length && html`<p>找不到「${q}」，換個附近的大城市試試。</p>`}</div>`;
}

export default function Zones() {
  const now = useNow(60000), here = localTz(), [cities, setCities] = settings.use('calc.cities', ['Asia/Tokyo', 'Europe/London', 'America/New_York', 'America/Los_Angeles'].filter((z) => z !== here)), [home, setHome] = settings.use('calc.home', here);
  const live = isoToZoned(now.toISOString(), home), [pick, setPick] = useState(null), at = pick || { date: live.date, time: live.time.slice(0, 5) }, move = (patch) => setPick({ ...at, ...patch });
  const add = async () => { const tz = await sheet(({ close }) => html`<${CityPicker} close=${close} has=${[home, ...cities]} />`, { title: '加城市', size: 's' }).done; if (tz) setCities([...cities, tz]); };
  const rows = cities.map((tz) => ({ ...cityOf(tz), ...shiftZone(at.date, at.time, home, tz) })), copy = async () => { const lines = [{ name: cityOf(home).name, ...at }, ...rows].map((r) => `${r.name} ${fmtDate(r.date, { week: false })} ${r.time}`); if (await copyText(lines.join('\n'))) toast('複製好了，可以貼給對方', { ms: 1800 }); };
  return html`<div class="calc-zone"><header><div><b>${cityOf(home).name}</b>${pick ? html`<button type="button" onClick=${() => setPick(null)}>回到現在</button>` : html`<small>現在</small>`}</div><div class="calc-zone-t"><${TimeField} value=${at.time} onChange=${(time) => time && move({ time })} /><${DateField} value=${at.date} onChange=${(date) => date && move({ date })} /></div>
      <${Slider} label="拉動時間" min=${0} max=${1425} step=${15} value=${mins(at.time)} onChange=${(v) => move({ time: minsToTime(v) })} /></header>
    <ul>${rows.map((r) => html`<li key=${r.tz} class=${'is-' + partOf(r.time)}><${Icon} n=${partOf(r.time) === 'sleep' ? 'moon' : 'sun'} /><span><b>${r.name}</b><small>${offsetText(r.diff)}</small></span><em>${DAY_WORD[r.days] ?? `${r.days > 0 ? '+' : ''}${r.days} 天`}</em><strong>${r.time}</strong><${IconBtn} n="x" size="s" label=${'拿掉' + r.name} onClick=${() => setCities(cities.filter((c) => c !== r.tz))} /></li>`)}</ul>
    <footer><${Btn} icon="plus" onClick=${add}>加城市</${Btn}><${Btn} kind="plain" icon="copy" onClick=${copy}>複製這幾個時間</${Btn}></footer></div>`;
}
