// UI-028 自動化設定。設定頁裡是一個區塊（default），工作室裡是一整頁（SettingsPage），內容同一份。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, Field, Toggle, Seg, Select, Btn, Row, List, toast } from '../../core/ui.mjs';
import { push, whyNot, enablePush, disablePush } from '../../core/notify.mjs';
import { stopAll } from '../../flow/index.mjs';
import { Title } from './studio.mjs';
import { start, working } from './live.mjs';
import { masterOn, setMaster } from './master.mjs';

const Pick = ({ k, def, label, hint, options }) => html`<${Field} label=${label} hint=${hint} row><${Select} label=${label} value=${settings.get(k, def)} options=${options} onChange=${(v) => settings.set(k, typeof def === 'number' ? +v : v)} /></${Field}>`;
function Push() {
  const [busy, set] = useState(false), why = whyNot(), on = push.value.on, flip = async (v) => { set(true); try { await (v ? enablePush() : disablePush()); toast(v ? '已開啟離線提醒' : '已關閉離線提醒'); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  return html`<${Field} label="離線提醒" hint=${why && !on ? why : '僅推播，不自動執行'} row><${Toggle} on=${on} disabled=${busy || (!!why && !on)} label="離線提醒" onChange=${flip} /></${Field}>`;
}
export function Panel() {
  const pane = usePane(), on = masterOn(); useEffect(() => { start().catch(() => {}); }, []);
  return html`<${Section} title="執行設定"><div class="cz-form fs-set">
      <${Field} label="啟用自動化" hint=${on ? '僅在芝芝開啟時自動執行' : '已停止自動觸發，仍可手動執行'} row><${Toggle} on=${on} label="啟用自動化" onChange=${setMaster} /></${Field}>
      <${Field} label="錯過排程"><${Seg} block label="錯過排程" value=${settings.get('flow.late', 'ask')} options=${[{ v: 'ask', label: '詢問' }, { v: 'run', label: '自動補跑' }, { v: 'skip', label: '略過' }]} onChange=${(v) => settings.set('flow.late', v)} /></${Field}>
      <${Push} />
      <${Pick} k="flow.maxRuns" def=${3} label="並行上限" options=${[1, 2, 3, 5, 8].map((v) => ({ v, label: `${v} 條` }))} />
    </div></${Section}>
    <${Section} title="通知與紀錄"><div class="cz-form fs-set">
      <${Pick} k="flow.notify" def="app" label="預設通知" options=${[{ v: 'app', label: '應用內通知' }, { v: 'system', label: '系統通知' }, { v: 'pet', label: '桌寵提醒' }, { v: 'voice', label: '語音播報' }]} />
      <${Field} label="浮動面板" hint="執行或待確認時顯示" row><${Toggle} on=${settings.get('flow.float', true)} label="浮動面板" onChange=${(v) => settings.set('flow.float', v)} /></${Field}>
      <${Pick} k="flow.keepDays" def=${90} label="紀錄保留" hint="到期清除，不影響執行成果" options=${[7, 30, 90, 180, 365].map((v) => ({ v, label: `${v} 天` }))} />
    </div></${Section}>
    <${Section} title="其他"><${List}><${Row} icon="layout-grid" title="快捷面板" sub="常用流程，一鍵執行" onClick=${() => pane.go('#/flow/quick')} /><${Row} icon="coins" title="用量與預算" sub="查看用量，設定上限" onClick=${() => pane.go('#/flow/budget')} /><${Row} icon="shield-check" title="權限" sub="查看與收回授權" onClick=${() => pane.go('#/agents/perms')} /></${List}>
      <div class="fs-stop"><${Btn} icon="octagon-x" onClick=${async () => { const n = working.peek(); await stopAll(); toast(n ? `已停止 ${n} 個執行` : '目前沒有執行中的流程'); }}>全部停止</${Btn}></div></${Section}>`;
}
export default Panel;
export const SettingsPage = () => html`<${Page} title=${html`<${Title}>自動化設定</${Title}>`}><${Panel} /></${Page}>`;
