// 設定頁裡的「日程與提醒」
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { calTz, protects, DEFAULT_PROTECT } from '../../core/agenda.mjs';
import { localTz, WEEK, fmtDuration } from '../../core/time.mjs';
import { tzLabel } from '../../cal/tz.mjs';
import { Field, Select, Toggle, List, Btn, IconBtn, TimeField, Input, ReminderField, Section, popover, toast } from '../../core/ui.mjs';
import { pickZone } from './editor.mjs';
import { active } from '../../core/lang.mjs';

const S = (k, d) => settings.get(k, d), set = (k) => (v) => settings.set(k, v), HOURS = Array.from({ length: 25 }, (_, i) => ({ v: `${String(i).padStart(2, '0')}:00`, label: `${i}:00` }));
export default function CalendarSettings() {
  const hours = S('cal.hours', { start: '08:00', end: '21:00' }), quiet = S('remind.quiet', { on: true, from: '23:00', to: '07:30' }), prefs = S('nl.prefs', {}), keep = protects(), save = (l) => settings.set('cal.protect', l);
  const edit = (a, p) => popover(a, ({ close }) => html`<${Keep} p=${p} close=${close} />`, { width: 300 }).done.then((v) => { if (v === null) save(keep.filter((x) => x.id !== p.id)); else if (v) save(keep.some((x) => x.id === v.id) ? keep.map((x) => (x.id === v.id ? v : x)) : [...keep, v]); });
  return html`<${Section} title="行事曆"><${List}>
    <${Field} row label="一週從哪天開始"><${Select} size="s" value=${S('week.first', 1)} label="一週從哪天開始" options=${[{ v: 1, label: '星期一' }, { v: 7, label: '星期日' }, { v: 6, label: '星期六' }]} onChange=${set('week.first')} /></${Field}>
    <${Field} row label="日期旁邊顯示農曆和節氣"><${Toggle} on=${S('cal.lunar', !active)} label="顯示農曆和節氣" onChange=${set('cal.lunar')} /></${Field}>
    <${Field} row label="拖動時對齊" hint="搬日程、拉長短時，一次動多少。"><${Select} size="s" value=${S('cal.step', 15)} label="拖動時對齊" options=${[5, 10, 15, 30].map((v) => ({ v, label: `${v} 分鐘` }))} onChange=${set('cal.step')} /></${Field}>
    <${Field} row label="沒說多久時，預設"><${Select} size="s" value=${prefs.defaultDuration || 60} label="預設長度" options=${[15, 30, 45, 60, 90, 120].map((v) => ({ v, label: fmtDuration(v) }))} onChange=${(v) => settings.set('nl.prefs', { ...prefs, defaultDuration: v })} /></${Field}>
    <${Field} row label="時區" hint=${S('cal.tz') ? '不管人在哪裡，都用這個時區顯示。' : '跟著裝置走，出國時會自己變。'}><button type="button" class="cz-sel sz-s" onClick=${async (e) => { const z = await pickZone(e.currentTarget, calTz()); if (z) settings.set('cal.tz', z === localTz() ? undefined : z); }}><span>${S('cal.tz') ? tzLabel(calTz()) : '跟著裝置'}</span></button></${Field}>
  </${List}></${Section}>
  <${Section} title="找空檔、安排時間"><${List}>
    <${Field} row label="可以排事情的時間"><span class="ca-set-h"><${Select} size="s" value=${hours.start} label="從" options=${HOURS.slice(0, 24)} onChange=${(start) => settings.set('cal.hours', { ...hours, start })} /><span>到</span><${Select} size="s" value=${hours.end} label="到" options=${HOURS.slice(1).filter((h) => h.v > hours.start)} onChange=${(end) => settings.set('cal.hours', { ...hours, end })} /></span></${Field}>
    <${Field} row label="兩件事之間至少留" hint="移動、喘口氣的時間。"><${Select} size="s" value=${S('cal.buffer', 0)} label="兩件事之間至少留" options=${[0, 5, 10, 15, 20, 30].map((v) => ({ v, label: v ? `${v} 分鐘` : '不用' }))} onChange=${set('cal.buffer')} /></${Field}>
    <div class="ca-keep"><h4>留給自己的時間</h4><p>找空檔和自動安排都會避開，格線上也會淡淡標出來。</p><ul>${keep.map((p) => html`<li key=${p.id}><button type="button" onClick=${(e) => edit(e.currentTarget, p)}><b>${p.label}</b><span>${p.start} – ${p.end}${p.weekdays?.length && p.weekdays.length < 7 ? `　週${p.weekdays.map((d) => WEEK[d % 7]).join('、')}` : ''}</span></button><${IconBtn} n="x" size="s" label=${`拿掉「${p.label}」`} onClick=${() => { save(keep.filter((x) => x.id !== p.id)); toast(`拿掉「${p.label}」`, { action: { label: '放回來', run: () => save(keep) } }); }} /></li>`)}</ul><${Btn} size="s" kind="plain" icon="plus" onClick=${(e) => edit(e.currentTarget, { id: 'p' + Date.now().toString(36), label: '', start: '15:00', end: '15:30' })}>加一段</${Btn}>${JSON.stringify(keep) !== JSON.stringify(DEFAULT_PROTECT) && html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('cal.protect', undefined)}>用原本的三段</${Btn}>`}</div>
  </${List}></${Section}>
  <${Section} title="提醒"><${List}>
    <${Field} label="新的日程預設提醒"><${ReminderField} value=${S('cal.remind', []).map((offsetMinutes) => ({ offsetMinutes }))} onChange=${(l) => settings.set('cal.remind', l.map((x) => x.offsetMinutes))} /></${Field}>
    <${Field} row label="安靜時段" hint="這段時間的提醒等到結束才出現，重要的除外。"><${Toggle} on=${quiet.on} label="安靜時段" onChange=${(on) => settings.set('remind.quiet', { ...quiet, on })} /></${Field}>
    ${quiet.on && html`<${Field} row label="從幾點到幾點"><span class="ca-set-h"><${TimeField} size="s" clear=${false} value=${quiet.from} onChange=${(from) => settings.set('remind.quiet', { ...quiet, from })} /><span>到</span><${TimeField} size="s" clear=${false} value=${quiet.to} onChange=${(to) => settings.set('remind.quiet', { ...quiet, to })} /></span></${Field}>`}
    <${Field} row label="提醒時有聲音"><${Toggle} on=${S('remind.sound', true)} label="提醒時有聲音" onChange=${set('remind.sound')} /></${Field}>
    <${Field} row label="也跳系統通知" hint="芝芝開著或在背景時才收得到；完全關掉就不會響。"><${Toggle} on=${S('remind.system', false)} label="也跳系統通知" onChange=${async (on) => { if (on && typeof Notification !== 'undefined' && Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') { toast('瀏覽器沒有允許通知，要到瀏覽器的網站設定打開', { tone: 'bad' }); return; } settings.set('remind.system', on); }} /></${Field}>
  </${List}></${Section}>`;
}
function Keep({ p, close }) {
  const fresh = !p.label, [s, setS] = useState({ label: p.label, start: p.start, end: p.end, days: new Set(p.weekdays?.length ? p.weekdays : [1, 2, 3, 4, 5, 6, 7]) }), save = () => close({ ...p, label: s.label.trim(), start: s.start, end: s.end, weekdays: s.days.size === 7 ? undefined : [...s.days].sort() }), up = (p) => setS({ ...s, ...p });
  return html`<div class="cz-pick ca-kf"><${Input} auto value=${s.label} placeholder="例如：運動、午睡" aria-label="名稱" onInput=${(label) => up({ label })} /><div class="ca-two"><${TimeField} value=${s.start} clear=${false} onChange=${(start) => up({ start })} /><span>到</span><${TimeField} value=${s.end} clear=${false} onChange=${(end) => up({ end })} /></div><div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${s.days.has(d) ? 'is-on' : ''} aria-pressed=${s.days.has(d)} aria-label=${'星期' + WEEK[d % 7]} onClick=${() => { const n = new Set(s.days); if (n.has(d)) n.delete(d); else n.add(d); if (n.size) up({ days: n }); }}>${WEEK[d % 7]}</button>`)}</div><footer>${!fresh && html`<${Btn} size="s" kind="plain" onClick=${() => close(null)}>拿掉</${Btn}>`}<span class="sp" /><${Btn} size="s" kind="primary" disabled=${!s.label.trim()} onClick=${save}>${fresh ? '加入' : '儲存'}</${Btn}></footer></div>`;
}
