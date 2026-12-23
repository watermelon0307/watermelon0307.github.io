// 密碼箱設定：什麼時候上鎖、指紋、主密碼、復原碼。動到鑰匙的都要再輸入一次主密碼。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { Page, Btn, Field, Toggle, Select, Note, Icon, confirm, prompt, toast, useAsync, loadCSS } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { canUse, enroll } from './device.mjs';
import { openSheet, tried } from './parts.mjs';
import { PassInput, NewPass, CodeCard, paper } from './gate.mjs';
import { openImport, openExport } from './io-sheet.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function PassStep({ text, ok, danger, work, close }) {
  const [v, set] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { if (!v || busy) return; setBusy(true); setErr(''); try { close({ got: await work(v) }); } catch (e) { setBusy(false); if (e.code === 'wrong') set(''); setErr(e.code === 'wrong' ? '主密碼不對' : e.message); } };
  return html`<div class="cz-form">${text && html`<p class="vt-hint">${text}</p>`}<${Field} error=${err}><${PassInput} value=${v} onInput=${(x) => { set(x); setErr(''); }} onEnter=${go} label="主密碼" auto /></${Field}><${Btn} kind=${danger ? 'danger' : 'primary'} size="l" block busy=${busy} disabled=${!v} onClick=${go}>${ok}</${Btn}></div>`;
}
// 問一次主密碼再做 work(主密碼) → { got } 或 undefined（取消）
const withPass = ({ title, ...rest }, work) => openSheet(({ close }) => html`<${PassStep} ...${rest} work=${work} close=${close} />`, { title, size: 's', center: true }).done;

async function changePass() {
  let old; if (!(await withPass({ title: '改主密碼', text: '先輸入現在的主密碼。', ok: '下一步' }, async (p) => { await safe.check(p); old = p; }))) return;
  const put = async (password, close) => { try { await safe.changePassword({ password: old }, password); toast('主密碼改好了', { tone: 'ok', icon: 'check' }); close(); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  openSheet(({ close }) => html`<${NewPass} label="新的主密碼" ok="改好了" onDone=${(p) => put(p, close)} />`, { title: '新的主密碼', size: 's', center: true });
}
async function newCode() {
  const r = await withPass({ title: '產生新的復原碼', text: '舊的那一組會失效。', ok: '產生' }, (password) => safe.renewCode({ password })); if (r) paper.value = r.got;
}
async function addDevice() {
  const r = await withPass({ title: '用指紋或臉部打開', text: '這台裝置會記住一把鑰匙，驗過你本人才拿得出來。', ok: '繼續' }, async (password) => { await safe.check(password); const device = await enroll(); await safe.addDevice({ password }, { ...device, name: today() }); });
  if (r) toast('下次可以用指紋或臉部打開', { tone: 'ok', icon: 'fingerprint' });
}
async function wipe() {
  if (!(await confirm({ title: '清空密碼箱？', text: `裡面 ${safe.live.value.length} 筆會永久刪除，沒有辦法救回來。先匯出一份加密檔比較保險。`, ok: '繼續', danger: true }))) return;
  if (await withPass({ title: '清空密碼箱', text: '輸入主密碼就會馬上清空。', ok: '全部刪掉', danger: true }, async (p) => { await safe.check(p); await safe.destroy(); })) toast('密碼箱清空了');
}
const list = (o) => o.map(([v, label]) => ({ v, label }));
const IDLE = list([[1, '1 分鐘'], [5, '5 分鐘'], [15, '15 分鐘'], [30, '30 分鐘']]), AWAY = list([[0, '馬上'], [1, '1 分鐘'], [2, '2 分鐘'], [5, '5 分鐘']]), OLD = list([[180, '半年'], [365, '一年'], [730, '兩年'], [0, '不檢查']]);
// 上鎖時間不是祕密，鎖著的時候在 App 的設定頁也能改
export const LockRows = () => html`<${Field} row label="沒有動作多久就上鎖"><${Select} size="s" label="沒有動作多久就上鎖" value=${settings.get('vault.idle', 5)} options=${IDLE} onChange=${(v) => settings.set('vault.idle', v)} /></${Field}><${Field} row label="切到別的 App 多久就上鎖"><${Select} size="s" label="切到別的 App 多久就上鎖" value=${settings.get('vault.away', 2)} options=${AWAY} onChange=${(v) => settings.set('vault.away', v)} /></${Field}><${Field} row label="離開密碼箱就上鎖"><${Toggle} on=${settings.get('vault.leave', true)} label="離開密碼箱就上鎖" onChange=${(v) => settings.set('vault.leave', v)} /></${Field}>`;
const Line = ({ label, hint, children }) => html`<div class="cz-field is-row"><span class="cz-field-l">${label}</span>${hint && html`<small>${hint}</small>`}<div class="cz-field-c">${children}</div></div>`;

export function Prefs() {
  const pane = usePane(), [able] = useAsync(canUse, []), { devices, codeSeen } = safe.facts.value;
  return html`<${Page} title="密碼箱設定" back=${pane.size === 'narrow' && (() => pane.go('#/vault'))} class="vt-pf"><div>
    <section><h2>上鎖</h2><${LockRows} /></section>
    <section><h2>打開的方法</h2><${Line} label="主密碼" hint="改了之後，裡面的內容不受影響"><${Btn} size="s" onClick=${changePass}>更改</${Btn}></${Line}>
      <${Line} label="復原碼" hint=${codeSeen ? '忘記主密碼時用' : '還沒有抄下來'}><${Btn} size="s" onClick=${newCode}>產生新的</${Btn}></${Line}>
      ${devices.map((d, i) => html`<${Line} key=${i} label="指紋或臉部" hint=${d.name ? `${fmtDate(d.name)}加的` : ''}><${Btn} size="s" onClick=${() => tried(async () => { await safe.dropDevice(d); toast('拿掉了。通行金鑰可以到系統設定裡刪除'); })}>拿掉</${Btn}></${Line}>`)}
      ${!devices.length && able && html`<${Line} label="指紋或臉部" hint="不用每次都打主密碼"><${Btn} size="s" onClick=${addDevice}>打開</${Btn}></${Line}>`}</section>
    <section><h2>檢查與提醒</h2><${Field} row label="密碼用多久算太舊"><${Select} size="s" label="密碼用多久算太舊" value=${settings.get('vault.old', 365)} options=${OLD} onChange=${(v) => settings.set('vault.old', v)} /></${Field}>
      <${Field} row label="證件快到期時提醒" hint="通知不會寫是哪一張"><${Toggle} on=${settings.get('vault.remind', true)} label="證件快到期時提醒" onChange=${(v) => { settings.set('vault.remind', v); safe.saveDue(); }} /></${Field}></section>
    <section><h2>搬家與備份</h2><p class="vt-hint">密碼箱不會跟著同步或一般備份走，換裝置前要自己匯出。</p><div class="vt-two"><${Btn} icon="download" onClick=${() => openImport()}>匯入</${Btn}><${Btn} icon="upload" onClick=${openExport}>匯出</${Btn}></div>
      <${Line} label="自動化用的金鑰" hint="API 金鑰、Token 放在「憑證」，流程才用得到"><${Btn} size="s" onClick=${() => pane.go('#/agents/keys')}>去看看</${Btn}></${Line}></section>
    <section><${Line} label="清空密碼箱" hint="永久刪除裡面的全部東西"><${Btn} size="s" kind="danger" onClick=${wipe}>清空</${Btn}></${Line}></section></div></${Page}>`;
}
