// 隱私與匯出：給不給芝芝看、帶走全部、全部刪除。
import { html, useState } from '../../core/lib.mjs';

import { tools } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { isLocal, localOnly, pickProvider } from '../../ai/providers.mjs';
import { Btn, Card, Chip, Field, Icon, List, Row, Section, Toggle, Check, dialog, sheet, toast } from '../../core/ui.mjs';
import { AREAS, aiOn, listOf, prefs, savePrefs, setAI, wipe } from './data.mjs';
import { Frame, say } from './parts.mjs';

// 內容會送到哪裡，照現在選的連線講清楚
function where() { const p = pickProvider('chat'); if (!p) return { local: true, text: localOnly() ? '現在是純本機模式，內容不會離開這台裝置。' : '現在沒有連上模型，芝芝在這台裝置上回答。之後連上，內容就會送到你選的那一家。' }; if (isLocal(p)) return { local: true, text: `現在用的是「${p.name}」，在你自己的電腦上跑，內容不會送到外面。` }; return { local: false, text: `會送到「${p.name}」${p.type === 'warmth' ? '，也就是餘溫的伺服器和它用的模型' : p.base ? `（${new URL(p.base).hostname}）` : ''}。` }; }
const Picks = () => { const s = prefs().share; return html`<div class="hl-chips">${AREAS.map((a) => html`<${Chip} key=${a.v} on=${!!s[a.v]} icon=${a.icon} onClick=${() => savePrefs({ share: { [a.v]: !s[a.v] } })}>${a.label}</${Chip}>`)}</div>`; };
export function AISwitch() {
  const on = aiOn(), flip = (v) => { if (!v) { setAI(false); toast('關掉了，芝芝讀不到健康紀錄'); return; } sheet(({ close }) => html`<${Ask} close=${close} />`, { title: '讓芝芝看健康紀錄？', size: 's' }); };
  return html`<${Field} label="讓芝芝看健康紀錄" hint=${on ? where().text : '現在讀不到。你請芝芝記一杯水，它只會知道你說的那一杯。'} row><${Toggle} on=${on} label="讓芝芝看健康紀錄" onChange=${flip} /></${Field}>${on && html`<div class="hl-sub"><${Field} label="可以看哪些"><${Picks} /></${Field}></div>`}`;
}
function Ask({ close }) {
  return html`<div class="cz-form"><ul class="hl-ask"><li><${Icon} n="file-text" /><span><b>送什麼</b>你問到健康、或請芝芝整理看診重點時，才送相關的那幾筆紀錄。照片和附件不送。</span></li><li><${Icon} n="send" /><span><b>送給誰</b>${where().text}</span></li><li><${Icon} n="undo-2" /><span><b>可以反悔</b>隨時能關掉。關掉前已經聊過的內容，還留在那段對話裡。</span></li></ul><${Field} label="可以看哪些"><${Picks} /></${Field}><${Btn} kind="primary" block onClick=${() => { setAI(true); close(); toast('打開了', { icon: 'eye' }); }}>讓芝芝看</${Btn}><${Btn} kind="plain" block onClick=${() => close()}>先不要</${Btn}></div>`;
}
export default function Privacy() {
  const pane = usePane(), [busy, set] = useState(''), run = (k, fn) => async () => { set(k); try { await fn(); } catch (e) { say(e); } finally { set(''); } }, out = () => import('./export.mjs');
  return html`<${Frame} title="隱私與匯出" class="hl-n2"><p class="hl-say hl-top0">紀錄只存在這台裝置。不會出現在搜尋和分享裡，同步與備份預設也不包含。</p><${Card} class="hl-rm"><${AISwitch} /></${Card}>
    <${Section} title="帶走"><${Card} class="hl-books"><${List}><${Row} icon="printer" title="給醫生看的一頁" sub="列印，或在列印視窗存成 PDF" onClick=${async () => (await import('./report.mjs')).openReport()} /><${Row} icon="file-spreadsheet" title="試算表（CSV）" sub="全部紀錄一張表" onClick=${run('csv', async () => (await out()).saveCSV())} /><${Row} icon="file-archive" title="備份檔" sub=${busy === 'zip' ? '正在打包…' : '含照片和附件，換裝置時可以放回來'} onClick=${run('zip', async () => (await out()).saveZip())} /><${Row} icon="download" title="匯入紀錄" sub="餘溫的月汐、Apple 健康、CSV、備份檔" onClick=${() => pane.go('#/health/import')} /></${List}></${Card}></${Section}>
    <${Section} title="刪除"><${Card} class="hl-books"><${List}><${Row} icon="trash-2" title="全部刪除" sub="紀錄、附件、提醒設定都刪掉，不能復原" onClick=${openWipe} /></${List}></${Card}></${Section}></${Frame}>`;
}
export function openWipe() { return dialog(({ close }) => html`<${WipeForm} close=${close} />`, { title: '全部刪除' }); }
function WipeForm({ close }) {
  const has = listOf('visit').some((v) => v.eventId), [ev, setEv] = useState(false), [sure, setSure] = useState(false), [busy, set] = useState(false), n = ['water', 'sleep', 'nap', 'period', 'cycle', 'visit', 'med', 'dose', 'weight', 'temp', 'bp', 'pulse', 'steps', 'mood', 'sport', 'allergy', 'illness', 'vaccine', 'report'].reduce((s, t) => s + listOf(t).length, 0);
  const go = async () => { set(true); try { await wipe({ events: ev, tools: [...tools.values()].filter((t) => t.module === 'health').map((t) => t.name) }); close(true); toast('全部刪掉了'); } catch (e) { say(e); set(false); } };
  return html`<div class="cz-form"><p class="hl-say hl-top0">${n ? `${n.toLocaleString('en-US')} 筆紀錄、附件和設定都會刪掉，垃圾桶和還原點裡的也是，不能復原。和芝芝聊過的、已經存到別處的，不會一起刪。` : '沒有紀錄，會把設定還原成一開始的樣子。'}</p>${n > 0 && html`<${Btn} icon="file-archive" block onClick=${async () => { try { await (await import('./export.mjs')).saveZip(); } catch (e) { say(e); } }}>先存一份備份</${Btn}>`}${has && html`<label class="hl-ck"><${Check} on=${ev} onChange=${setEv} label="日程上的回診也刪掉" /><span>日程上的回診也刪掉</span></label>`}<label class="hl-ck"><${Check} on=${sure} onChange=${setSure} label="我確定要全部刪除" /><span>我確定要全部刪除</span></label><${Btn} kind="danger" icon="trash-2" block disabled=${!sure} busy=${busy} onClick=${go}>全部刪除</${Btn}></div>`;
}
