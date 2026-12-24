// UI-028 自動化設定。設定頁裡是一個區塊（default），工作室裡是一整頁（SettingsPage），內容同一份。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, Field, Toggle, Seg, Select, Btn, Note, Row, List, toast } from '../../core/ui.mjs';
import { push, whyNot, enablePush, disablePush } from '../../core/notify.mjs';
import { stopAll } from '../../flow/index.mjs';
import { Title } from './studio.mjs';
import { start, working } from './live.mjs';
import { masterOn, setMaster } from './master.mjs';

const Pick = ({ k, def, label, hint, options }) => html`<${Field} label=${label} hint=${hint} row><${Select} label=${label} value=${settings.get(k, def)} options=${options} onChange=${(v) => settings.set(k, typeof def === 'number' ? +v : v)} /></${Field}>`;
function Push() {
  const [busy, set] = useState(false), why = whyNot(), on = push.value.on, flip = async (v) => { set(true); try { await (v ? enablePush() : disablePush()); toast(v ? '到點時會推播提醒你' : '不再推播了'); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  return html`<${Field} label="關著的時候推播提醒" hint=${why && !on ? why : '只提醒你時間到了，要打開芝芝才會真的執行。'} row><${Toggle} on=${on} disabled=${busy || (!!why && !on)} label="關著的時候推播提醒" onChange=${flip} /></${Field}>`;
}
export function Panel() {
  const pane = usePane(), on = masterOn(); useEffect(() => { start().catch(() => {}); }, []);
  return html`<${Section} title="自動執行"><div class="cz-form fs-set">
      <${Field} label="自動化總開關" hint=${on ? '關掉之後，排程和事件都不會自己觸發。' : '現在都不會自己觸發，只能手動執行。'} row><${Toggle} on=${on} label="自動化總開關" onChange=${setMaster} /></${Field}>
      <${Note} icon="info">芝芝開著的時候才會自動執行。關著時錯過的，照下面的設定處理。</${Note}>
      <${Field} label="錯過的排程" hint="芝芝關著、或電腦睡著時沒跑到的。"><${Seg} block label="錯過的排程" value=${settings.get('flow.late', 'ask')} options=${[{ v: 'ask', label: '先問我' }, { v: 'run', label: '打開就補做' }, { v: 'skip', label: '直接略過' }]} onChange=${(v) => settings.set('flow.late', v)} /></${Field}>
      <${Push} />
      <${Pick} k="flow.maxRuns" def=${3} label="同時最多跑幾條" options=${[1, 2, 3, 5, 8].map((v) => ({ v, label: `${v} 條` }))} />
    </div></${Section}>
    <${Section} title="通知與紀錄"><div class="cz-form fs-set">
      <${Pick} k="flow.notify" def="app" label="流程沒指定時，怎麼通知" options=${[{ v: 'app', label: '芝芝裡的提醒' }, { v: 'system', label: '系統通知' }, { v: 'pet', label: '桌寵說' }, { v: 'voice', label: '念出來' }]} />
      <${Field} label="桌面浮動控制器" hint="正在執行、或等你確認時，角落會出現一個小控制器。" row><${Toggle} on=${settings.get('flow.float', true)} label="桌面浮動控制器" onChange=${(v) => settings.set('flow.float', v)} /></${Field}>
      <${Pick} k="flow.keepDays" def=${90} label="執行紀錄留多久" hint="超過就自動清掉，做出來的東西不受影響。" options=${[7, 30, 90, 180, 365].map((v) => ({ v, label: `${v} 天` }))} />
    </div></${Section}>
    <${Section} title="其他"><${List}><${Row} icon="layout-grid" title="快捷面板" sub="選常用的幾條，一按就跑" onClick=${() => pane.go('#/flow/quick')} /><${Row} icon="coins" title="費用與預算" sub="每條流程的上限和花費" onClick=${() => pane.go('#/flow/budget')} /><${Row} icon="shield-check" title="權限" sub="看每條流程允許做什麼，可以收回" onClick=${() => pane.go('#/flow/perms')} /></${List}>
      <div class="fs-stop"><${Btn} icon="octagon-x" onClick=${async () => { const n = working.peek(); await stopAll(); toast(n ? `停下了 ${n} 個正在跑的` : '現在沒有正在跑的'); }}>緊急停止全部</${Btn}></div></${Section}>`;
}
export default Panel;
export const SettingsPage = () => html`<${Page} title=${html`<${Title}>自動化設定</${Title}>`}><${Panel} /></${Page}>`;
