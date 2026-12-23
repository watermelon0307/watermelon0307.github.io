// 睡眠：一週的作息排在同一條時間軸，點一列就能改那一晚；下面是夢和午睡。
import { html, useState } from '../../core/lib.mjs';
import { addDays, daysOf, fmtDate, fmtDuration, fmtShort, timeOf, today, weekday } from '../../core/time.mjs';
import { LineChart } from '../../charts/line.mjs';
import { Btn, Card, Clamp, IconBtn, List, Row, Section, Seg } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { onDay, prefs, listOf } from './data.mjs';
import { asleep, averages, qualityName } from './night.mjs';
import { nights, usualTimes, span } from './summary.mjs';
import { Frame } from './parts.mjs';
import { Rhythm, napLine, napMenu, openNap, openNight } from './sleep.mjs';

export default function SleepPage() {
  const [to, setTo] = useState(today()), [days, setDays] = useState(30), pane = usePane(), from = addDays(to, -6), a = averages(nights(from, to)), dates = daysOf(from, to), naps = napLine(dates), list = nights(...span(days)), long = averages(list), p = prefs();
  const byDay = new Map(list.map((r) => [r.date, r])), chart = daysOf(...span(days)).map((date) => ({ date, value: byDay.has(date) ? asleep(byDay.get(date)) : null })), wrote = [...listOf('sleep')].reverse().filter((r) => r.dream || r.note).slice(0, 12), wknd = averages(list.filter((r) => weekday(r.date) > 5)), wkdy = averages(list.filter((r) => weekday(r.date) < 6)), apart = wknd && wkdy && wknd.n > 1 && wkdy.n > 2 ? Math.round((wknd.end - wkdy.end) / 5) * 5 : 0;
  return html`<${Frame} title="睡眠" class="hl-n2" actions=${html`<${Btn} size="s" icon="sun" onClick=${() => openNap()}>午睡</${Btn}>`}>
    <${Card}><div class="hl-day"><${IconBtn} n="chevron-left" label="前一週" onClick=${() => setTo(addDays(to, -7))} /><button type="button" onClick=${() => setTo(today())}>${to === today() ? '最近七天' : `${fmtShort(from)} – ${fmtShort(to)}`}</button><${IconBtn} n="chevron-right" label="後一週" disabled=${to >= today()} onClick=${() => setTo(addDays(to, 7) > today() ? today() : addDays(to, 7))} /></div>
      <${Rhythm} to=${to} onPick=${openNight} /><p class="hl-say">${a ? html`平均睡 <b>${fmtDuration(a.sleep)}</b>，${usualTimes(a)}` : '這幾天還沒有記'}${naps && html`<br />${naps}`}</p>${dates.some((d) => onDay('nap', d).length) && html`<div class="hl-chips">${dates.filter((d) => onDay('nap', d).length).map((d) => html`<${Btn} key=${d} size="s" kind="plain" onClick=${(e) => napMenu(e, d)}>改 ${fmtShort(d)} 的午睡</${Btn}>`)}</div>`}</${Card}>
    ${list.length > 2 && html`<${Section} title="睡多久" action=${html`<${Seg} size="s" label="期間" value=${days} options=${[{ v: 30, label: '一個月' }, { v: 90, label: '三個月' }, { v: 365, label: '一年' }]} onChange=${setDays} />`}><${Card}><${LineChart} bare data=${chart} format="duration" x="date" series=${[{ key: 'value', name: '睡眠', color: 'sea' }]} every="day" zero=${false} smooth=${false} height=${200} /><p class="hl-say">記了 ${long.n} 晚，平均 <b>${fmtDuration(long.sleep)}</b>${apart > 45 ? `。假日比平日晚 ${fmtDuration(apart)}醒` : ''}</p></${Card}></${Section}>`}
    ${wrote.length > 0 && html`<${Section} title="夢與備註"><${Card} class="hl-books"><${List}>${wrote.map((r) => html`<button type="button" key=${r.id} class="hl-note" onClick=${() => openNight(r.date)}><small>${fmtDate(r.date)}　${timeOf(r.start)}–${timeOf(r.end)}${r.quality ? '　睡得' + qualityName(r.quality) : ''}</small><${Clamp} lines=${3}>${[r.dream, r.note].filter(Boolean).join('\n')}</${Clamp}></button>`)}</${List}></${Card}></${Section}>`}
    <${Section}><${Card} class="hl-books"><${List}><${Row} icon="bell" title="睡前提醒" meta=${p.remind.bed.on ? p.remind.bed.at : '關'} onClick=${() => pane.go('#/health/setup/remind')} /></${List}></${Card}></${Section}></${Frame}>`;
}
