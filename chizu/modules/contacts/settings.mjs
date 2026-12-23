// 設定頁的「名片夾」：生日提醒、好久沒聯絡要不要提。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Card, Field, List, Row, Section, Select, Toggle } from '../../core/ui.mjs';
import { people } from './data.mjs';

const LEAD = [[-1, '不提醒'], [0, '當天早上'], [1, '前一天和當天'], [3, '三天前和當天'], [7, '一週前和當天']];
export default function ContactSettings() {
  const hush = people().filter((p) => p.quiet);
  return html`<${Card}><div class="cz-form"><${Field} label="生日提醒" row><${Select} value=${settings.get('contacts.bday', 1)} label="生日提醒" options=${LEAD.map(([v, label]) => ({ v, label }))} onChange=${(v) => settings.set('contacts.bday', v)} /></${Field}><${Field} label="提起好久沒聯絡的人" hint="常往來的人三個月沒消息，或超過你設定的間隔" row><${Toggle} on=${settings.get('contacts.nudge', true)} label="提起好久沒聯絡的人" onChange=${(v) => settings.set('contacts.nudge', v)} /></${Field}></div></${Card}>
    ${hush.length > 0 && html`<${Section} title="不再提起的人"><${List}>${hush.map((p) => html`<${Row} key=${p.id} title=${titleOf(p)} end=${html`<${Btn} size="s" kind="plain" onClick=${() => store.update(p.id, { quiet: false }, { label: '恢復提起' })}>恢復</${Btn}>`} />`)}</${List}></${Section}>`}`;
}
