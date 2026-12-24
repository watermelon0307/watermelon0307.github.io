import { html, useAsync, useState } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { db } from '../../core/db.mjs';
import { Page, Section, List, Row, Btn, Icon, Input, Field, sheet, useNow, toast, cx } from '../../core/ui.mjs';
import { places, running, nameOf, groups, deviceName, setDeviceName, sizeText } from '../../sync/index.mjs';
import { overview, stateOfPlace, facts, HOWS, ago } from './look.mjs';
import { Now, PlaceMark, Going } from './bits.mjs';
import { pressBackup } from './tools.mjs';

function Rename({ close }) { const [v, set] = useState(deviceName()), save = () => { setDeviceName(v); toast('改好了'); close(); }; return html`<div class="cz-form"><${Field} label="這台裝置叫什麼" hint="在別台看得到，才知道是哪一台改的"><${Input} value=${v} onInput=${set} onEnter=${save} maxlength="30" auto aria-label="這台裝置叫什麼" /></${Field}><${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div>`; }
// 登入和同步是兩回事，很多人以為登入就會上傳，要在同一頁講明白
const TRUTH = '登入帳號只會用到官方 AI 和虹幣，筆記、日程不會自動上傳。';
export const renameDevice = () => sheet(({ close }) => html`<${Rename} close=${close} />`, { title: '這台裝置', size: 's' });

function One({ p }) {
  const run = running.value[p.id], s = stateOfPlace(p, run), how = p.how === 'sync' ? (p.sealed ? '有加密' : '') : HOWS[p.how].name;
  return html`<a class=${cx('sy-place', 't-' + s.tone)} href=${'#/sync/place/' + p.id}><${PlaceMark} p=${p} /><span class="sy-place-t"><b>${nameOf(p)}</b><small class="sy-state"><${Icon} n=${s.icon} />${s.text}</small></span><span class="sy-place-f"><span>${facts(p) || '\u00a0'}${how && html`<i>${facts(p) ? '・' : ''}${how}</i>`}</span><span>${s.next}</span></span><${Icon} n="caret-right" class="sy-go" /></a>`;
}
function Space() {
  const [e] = useAsync(() => db.estimate(), []); if (!e?.quota) return html`<${Row} icon="hard-drive" title="這台的空間" sub=${e ? `用了 ${sizeText(e.used || 0)}` : '計算中'} href="#/settings/data" />`;
  const part = e.used / e.quota; return html`<${Row} icon="hard-drive" tone=${part > 0.85 ? 'bad' : undefined} title="這台的空間" sub=${`用了 ${sizeText(e.used)}，還可以放大約 ${sizeText(Math.max(0, e.quota - e.used))}`} href="#/settings/data" />`;
}
export function Home() {
  const pane = usePane(), list = places.value, o = overview(list, running.value), clash = groups(), checked = list.map((p) => p.status?.checked).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1))[0]; useNow(30000);
  return html`<${Page} title="同步與備份" class="sy sy-home" more=${[{ label: '這台裝置叫什麼', icon: 'pencil-simple', run: renameDevice }, { label: '應用連接', icon: 'plug', run: () => pane.go('#/flow/connect') }]}>
    <${Now} o=${o}>${!o.busy && html`<${Btn} kind="primary" size="l" icon=${o.empty ? 'plus' : 'cloud-arrow-up'} onClick=${() => (o.empty ? pane.go('#/sync/add') : pressBackup())}>${o.empty ? '選一個地方放' : '現在備份'}</${Btn}>`}</${Now}>
    ${o.empty && html`<p class="sy-quiet sy-truth">${TRUTH}要換裝置，接一個自己的地方。</p>`}
    ${o.busy && html`<${Going} id=${o.run.id} run=${running.value[o.run.id]} />`}
    ${clash.length > 0 && html`<a class="sy-clash" href=${clash.length === 1 ? '#/sync/conflict/' + clash[0].id : '#/sync/conflicts'}><${Icon} n="git-compare" size=${20} /><span><b>${clash.length} 則兩邊都改過</b><small>${clash.slice(0, 3).map((g) => g.title).join('、')}${clash.length > 3 ? '…' : ''}</small></span><em>決定</em></a>`}
    ${list.length > 0 && html`<${Section} title="放在哪裡" action=${html`<${Btn} kind="plain" icon="plus" onClick=${() => pane.go('#/sync/add')}>加一個地方</${Btn}>`}><div class="sy-places">${list.map((p) => html`<${One} key=${p.id} p=${p} />`)}</div><p class="sy-quiet">芝芝開著的時候才會自動備份：打開時、改完停 30 秒、連回網路時。${TRUTH}</p></${Section}>`}
    <div class="sy-cols"><${Section} title="這台裝置"><${List}><${Space} /><${Row} icon="download" title="存成一個檔" sub="全部內容、Markdown、行事曆或表格" href="#/sync/export" /><${Row} icon="smartphone" title="直接傳到另一台" sub="兩台在同一個 Wi‑Fi，不經過雲端" href="#/sync/peer" /></${List}></${Section}>
      <${Section} title="搬家與找回"><${List}><${Row} icon="import" title="搬進來" sub="Notion、Obsidian、flomo、行事曆、餘溫…" href="#/sync/import" /><${Row} icon="history" title="回到以前" sub="找回刪掉的，或改壞的" href="#/sync/restore" />${list.length > 0 && html`<${Row} icon="shield-check" title="檢查備份能不能還原" sub=${checked ? `${ago(checked.at)}檢查過，${checked.ok ? '都讀得回來' : `有 ${checked.bad.length} 個讀不回來`}` : '真的下載回來核對一次'} href="#/sync/check" />`}</${List}></${Section}></div>
  </${Page}>`;
}
