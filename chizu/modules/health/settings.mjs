// 設定 → 通知與提醒 → 健康提醒
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Section, Field, List, Toggle, TimeField, Select } from '../../core/ui.mjs';
import { remindOf } from './tools.mjs';

const get = (k) => remindOf(k, settings.get), put = (k, p) => settings.set('health.remind', (o = {}) => ({ ...o, [k]: { ...o[k], ...p } }));
export default function HealthRemind() {
  const w = get('water'), s = get('sleep'), m = get('mood');
  return html`<${Section} title="健康"><${List}><${Field} row label="用藥時間到"><${Toggle} on=${get('med').on} label="用藥時間到" onChange=${(on) => put('med', { on })} /></${Field}><${Field} row label="看診前" hint="前一天晚上和兩小時前"><${Toggle} on=${get('visit').on} label="看診前" onChange=${(on) => put('visit', { on })} /></${Field}>
    <${Field} row label="通知裡寫出名稱" hint="關著時只說「該用藥了」"><${Toggle} on=${settings.get('health.names', false)} label="通知裡寫出名稱" onChange=${() => settings.toggle('health.names')} /></${Field}>
    <${Field} row label="喝水"><${Toggle} on=${w.on} label="提醒喝水" onChange=${(on) => put('water', { on })} /></${Field}>${w.on && html`<${Field} row label="時間"><span class="he-line"><${TimeField} size="s" clear=${false} value=${w.from} label="從" onChange=${(from) => put('water', { from })} />到<${TimeField} size="s" clear=${false} value=${w.to} label="到" onChange=${(to) => put('water', { to })} /></span></${Field}><${Field} row label="間隔"><${Select} value=${w.every} label="間隔" options=${[60, 90, 120, 180].map((v) => ({ v, label: v % 60 ? `${v} 分鐘` : `${v / 60} 小時` }))} onChange=${(every) => put('water', { every })} /></${Field}>`}
    <${Field} row label="該睡了"><span class="he-line">${s.on && html`<${TimeField} size="s" clear=${false} value=${s.at} onChange=${(at) => put('sleep', { at })} />`}<${Toggle} on=${s.on} label="該睡了" onChange=${(on) => put('sleep', { on })} /></span></${Field}><${Field} row label="記心情"><span class="he-line">${m.on && html`<${TimeField} size="s" clear=${false} value=${m.at} onChange=${(at) => put('mood', { at })} />`}<${Toggle} on=${m.on} label="記心情" onChange=${(on) => put('mood', { on })} /></span></${Field}></${List}></${Section}>`;
}
