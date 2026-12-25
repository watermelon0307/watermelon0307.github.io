// 設定 → 通知與提醒 → 寵物提醒
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Section, Field, List, Toggle } from '../../core/ui.mjs';
import { remindOf } from './tools.mjs';
const put = (k, v) => settings.set('pets.remind', (o = {}) => ({ ...o, [k]: v }));
export default function PetRemind() { return html`<${Section} title="Mofutopia"><${List}>${[['daily', '餵食、換水、用藥'], ['care', '疫苗、驅蟲、美容'], ['food', '食品快吃完或到期'], ['day', '生日與到家日']].map(([k, n]) => html`<${Field} key=${k} row label=${n}><${Toggle} on=${remindOf(k, settings.get)} label=${n} onChange=${(on) => put(k, on)} /></${Field}>`)}<${Field} row label="通知裡寫出名稱" hint="關著時不顯示藥名與醫院。"><${Toggle} on=${settings.get('pets.names', false)} label="通知裡寫出名稱" onChange=${() => settings.toggle('pets.names')} /></${Field}></${List}></${Section}>`; }
