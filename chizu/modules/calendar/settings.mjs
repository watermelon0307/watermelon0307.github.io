// 設定頁的「日程」一節。常改的放前面；同步、模板這些有自己的面板，從這裡打開。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { Field, Select, Toggle, Stepper, TimeField, Chip, List, Row } from '../../core/ui.mjs';
import { ON_CLASH } from './create/draft.mjs';
import { sayRemind } from './create/words.mjs';
import { calendarList } from './sync/ics.mjs';
import { openExtra } from './open.mjs';

const get = (k, d) => settings.get(k, d), set = (k) => (v) => settings.set(k, v), opt = (l) => l.map(([v, label]) => ({ v, label }));
const Group = ({ title, children }) => html`<section class="cm-set"><h3>${title}</h3>${children}</section>`, Line = (p) => html`<${Field} row ...${p} />`;
const Bells = ({ k, first, list, label }) => { const on = get(k, first); return html`<${Field} label=${label}><div class="cz-chips">${list.map((m) => html`<${Chip} key=${m} on=${on.includes(m)} onClick=${() => settings.set(k, on.includes(m) ? on.filter((x) => x !== m) : [...on, m].sort((a, b) => b - a))}>${sayRemind(m)}</${Chip}>`)}</div></${Field}>`; };

export default function CalendarSettings() {
  const nl = get('nl.prefs', {}), max = get('cal.dayLimit', { count: 0, minutes: 0 }), cals = calendarList({ write: true });
  const hour = (k, label, d) => html`<${TimeField} value=${nl[k] || d} clear=${false} label=${label} onChange=${(v) => settings.set('nl.prefs', { ...nl, [k]: v })} />`;
  return html`<div class="cm-sets"><${Group} title="新增的時候"><${Line} label="預設多久"><${Select} label="預設多久" value=${nl.defaultDuration || 60} options=${[15, 30, 45, 50, 60, 90, 120].map((v) => ({ v, label: fmtDuration(v) }))} onChange=${(v) => settings.set('nl.prefs', { ...nl, defaultDuration: v })} /></${Line}>${cals.length > 1 && html`<${Line} label="放進哪個行事曆"><${Select} label="預設行事曆" value=${get('cal.main', 'main')} options=${cals} onChange=${set('cal.main')} /></${Line}>`}
      <${Line} label="撞到其他日程"><${Select} label="撞到其他日程" value=${get('cal.onConflict', 'ask')} options=${opt(Object.entries(ON_CLASH).filter(([k]) => k === 'ask' || k === 'keep'))} onChange=${set('cal.onConflict')} /></${Line}><${Line} label="一天最多排" hint="0 是不限。超過時會提醒，不會擋"><${Stepper} label="一天最多排幾小時" value=${max.minutes / 60} min=${0} max=${16} step=${0.5} unit="小時" onChange=${(h) => settings.set('cal.dayLimit', { ...max, minutes: h * 60 })} /></${Line}>
      <${Line} label="路上的時間" hint="前後兩件在不同地點時留這麼久，來不及會說一聲。0 是不算"><${Stepper} label="路上的時間" value=${get('cal.road', 30)} min=${0} max=${180} step=${5} unit="分" onChange=${set('cal.road')} /></${Line}>
      <${Field} label="說「早上、下午、晚上」時，先建議幾點" hint="只是建議，不會自己幫你決定"><div class="cm-parts">${[['morning', '早上', '09:00'], ['noon', '中午', '12:00'], ['afternoon', '下午', '14:00'], ['evening', '晚上', '19:00']].map(([k, l, d]) => html`<label key=${k}><span>${l}</span>${hour(k, l, d)}</label>`)}</div></${Field}></${Group}>
    <${Group} title="提醒"><${Bells} k="cal.remind" first=${[15]} list=${[0, 5, 10, 15, 30, 60, 1440]} label="有時刻的日程" /><${Bells} k="cal.remindDay" first=${[]} list=${[0, 1440, 2880, 10080]} label="整天的日程" /><${Line} label="整天的在幾點提醒"><${TimeField} value=${get('cal.allDayAt', '09:00')} clear=${false} label="整天的在幾點提醒" onChange=${set('cal.allDayAt')} /></${Line}><${Line} label="新的日程都開追蹤" hint="開始時問一聲、沒回再問，最多兩次"><${Toggle} on=${get('cal.follow', false)} label="新的日程都開追蹤" onChange=${set('cal.follow')} /></${Line}>
      <${List}><${Row} icon="bell" title="安靜時段、聲音、系統通知" href="#/settings/remind" /><${Row} icon="file-down" title="加進手機行事曆" sub="芝芝關著時不一定能通知；匯出成 .ics 加進手機，就一定會響" onClick=${() => openExtra('export', { full: true })} /></${List}></${Group}>
    <${Group} title="其他"><${List}><${Row} icon="clock" title="時間與日曆" sub="時區、農曆、可以排事情的時段、留給自己的時間" href="#/settings/time" /><${Row} icon="refresh-cw" title="日曆的匯入與同步" sub="訂閱網址、Google 日曆、CalDAV、.ics 檔" onClick=${() => openExtra('sync')} /><${Row} icon="layout-template" title="日程模板" onClick=${() => openExtra('workshop')} /><${Row} icon="plane" title="旅行模式" meta=${get('cal.travel', {}).on ? '開著' : ''} onClick=${() => openExtra('travel')} /></${List}><${Line} label="打開芝芝時自動同步"><${Toggle} on=${get('cal.autoSync', true)} label="自動同步" onChange=${set('cal.autoSync')} /></${Line}></${Group}></div>`;
}
