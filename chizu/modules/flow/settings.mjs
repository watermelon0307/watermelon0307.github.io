// UI-028 自動化的全局設定。工作室裡是一整頁，全站設定頁也用同一份（default）。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Page, Btn, Icon, Toggle, Select, Seg, Stepper, Radio, TimeField, Note, confirm, toast, copyText, loadCSS, cx } from '../../core/ui.mjs';
import { permission, askPermission, whyNot, push, enablePush, disablePush } from '../../core/notify.mjs';
import { me, openWarmth } from '../../core/account.mjs';
import { phone } from '../../shell/state.mjs';
import { MODES, dropRuns, listRuns } from '../../flow/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Title } from './studio.mjs';
import { working } from './live.mjs';
import { masterOn, setMaster, stopEverything } from './master.mjs';
import { Caps } from './budget.mjs';
import { FLOAT } from './float.mjs';
import { Face } from '../../core/ui/face.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                               // 全站設定頁不會幫忙載入工作室的樣式
const patch = (key, base) => (p) => settings.set(key, { ...base, ...settings.peek(key, {}), ...p });
const Line = ({ title, sub, children, class: c }) => html`<div class=${cx('fs-set', c)}><span><b>${title}</b>${sub && html`<small>${sub}</small>`}</span><div>${children}</div></div>`;
const Group = ({ title, note, children, id }) => html`<section class="fs-grp" id=${id}><h2>${title}</h2>${note && html`<p class="fs-hint">${note}</p>`}${children}</section>`;

// ---------- 總開關 ----------
export async function askStop() {
  const n = working.peek();
  if (!(await confirm({ title: '停下全部的自動化？', text: `${n ? `正在跑的 ${n} 個會馬上停在目前這一步，` : ''}排程和事件也先不再開始，直到你把總開關打開。已經寄出或送出去的東西收不回來。`, ok: '全部停下', danger: true, icon: 'octagon-x' }))) return;
  try { const k = await stopEverything(); toast(k ? `停下了 ${k} 個，總開關也關了` : '總開關關了', { icon: 'octagon-x', action: { label: '重新打開', run: () => setMaster(true) } }); } catch (e) { toast(e.message, { tone: 'bad' }); }
}
function Master() {
  const on = masterOn(), n = working.value;
  return html`<section class=${cx('fs-master', !on && 'is-off')}><${Face} mood=${on ? (n ? 'busy' : 'idle') : 'sleep'} size=${44} /><div><h2>${on ? '自動執行開著' : '自動執行關著'}</h2><p>${on ? `時間到了或事情發生時，已啟用的流程會自己跑。${n ? `現在有 ${n} 個正在跑。` : ''}` : '排程和事件都先停著。手動按的還是可以跑。'}</p></div><${Toggle} on=${on} label="自動執行的總開關" onChange=${(v) => setMaster(v).then(() => toast(v ? '自動執行打開了' : '自動執行關掉了'), (e) => toast(e.message, { tone: 'bad' }))} />
    <footer><${Btn} size="s" kind="danger" icon="octagon-x" onClick=${askStop}>緊急停止</${Btn}><small>馬上停下正在跑的，並關掉總開關。</small></footer></section>`;
}

// ---------- 怎麼跑 ----------
function Running() {
  // 沒挑過（空的）就是看步驟決定：flow/mode.mjs 的 startMode() 讀的是同一個值
  const mine = settings.get('flow.defaults', {})?.executionMode || '';
  return html`<${Group} title="怎麼執行"><h3>新流程預設</h3><${Radio} label="新流程預設的執行方式" value=${mine} options=${[{ v: '', label: '看步驟決定', sub: '只是讀、整理、通知你或新增內容就直接做；會花虹幣、改到既有的東西或送到外面，就先給你看' }, ...MODES.map((m) => ({ v: m.id, label: m.name, sub: m.desc }))]} onChange=${(v) => patch('flow.defaults', { limits: {} })({ executionMode: v })} />
    <${Line} title="同時最多跑幾個" sub="超過的會排隊，前面的做完才輪到"><${Stepper} label="同時最多跑幾個" value=${settings.get('flow.maxRuns', 3)} min=${1} max=${8} onChange=${(v) => settings.set('flow.maxRuns', v)} /></${Line}>
    <${Line} title="錯過的時候" sub="芝芝關著的時候沒跑到的，下次打開會知道"><${Select} label="錯過的時候" value=${settings.get('flow.missed', 'ask')} options=${[{ v: 'ask', label: '列出來問我' }, { v: 'run', label: '補跑最近一次' }, { v: 'skip', label: '略過' }]} onChange=${(v) => settings.set('flow.missed', v)} /></${Line}></${Group}>`;
}
function Awake() {
  const p = push.value, [busy, set] = useState(false), why = whyNot(), signed = me.value.signedIn;
  const flip = async (on) => { set(true); try { if (on) { await enablePush(); toast('推播打開了', { tone: 'ok' }); } else { await disablePush(); toast('推播關掉了'); } } catch (e) { toast(e.code === 'login' ? '要先登入餘溫帳號才能用推播。' : e.message, { tone: 'warn', action: e.code === 'login' ? { label: '去登入', run: () => openWarmth() } : undefined }); } set(false); };
  return html`<${Group} title="芝芝沒開著的時候" note="自動執行在這個瀏覽器裡進行，所以芝芝開著時才會跑，放在背景的分頁也算。關著時錯過的，下次打開會列出來。"><${Line} title="關著也提醒我" sub=${why || (signed ? '時間到了送一則通知，點開就會接著跑。只送時間，不送流程內容。' : '要登入餘溫帳號，才有人能在芝芝關著時送通知。')}><${Toggle} on=${p.on} disabled=${busy || (!!why && !p.on)} label="關著也提醒我" onChange=${flip} /></${Line}></${Group}>`;
}

// ---------- 安靜時段與通知 ----------
function Quiet() {
  const q = { on: false, mode: 'mute', ...settings.get('flow.quiet', {}) }, t = { from: '23:00', to: '07:30', ...settings.get('remind.quiet', {}) }, put = patch('flow.quiet', { on: false, mode: 'mute' }), time = (k) => (v) => v && settings.set('remind.quiet', { on: false, ...t, [k]: v });
  return html`<${Group} title="安靜時段"><${Line} title="安靜時段裡不要打擾" sub=${q.on ? '時間和「提醒」用的是同一段' : ''}><${Toggle} on=${q.on} label="安靜時段裡不要打擾" onChange=${(v) => put({ on: v })} /></${Line}>
    ${q.on && html`<${Line} title="從幾點到幾點"><span class="fs-span"><${TimeField} size="s" label="安靜時段開始" clear=${false} value=${t.from} onChange=${time('from')} /><i>到</i><${TimeField} size="s" label="安靜時段結束" clear=${false} value=${t.to} onChange=${time('to')} /></span></${Line}><${Line} title="這段時間到了的流程"><${Select} label="這段時間到了的流程" value=${q.mode} options=${[{ v: 'mute', label: '照跑，不出聲' }, { v: 'hold', label: '等結束再跑' }]} onChange=${(v) => put({ mode: v })} /></${Line}>`}</${Group}>`;
}
const HOW = [{ v: 'none', label: '不用' }, { v: 'app', label: '芝芝裡' }, { v: 'system', label: '系統通知' }], TELL = [['ok', '做好了'], ['bad', '沒有成功'], ['ask', '等我確認']];
function Notify() {
  const n = { ok: 'none', bad: 'system', ask: 'system', ...settings.get('flow.notify', {}) }, put = patch('flow.notify', { ok: 'none', bad: 'system', ask: 'system' }), need = Object.values(n).includes('system') && permission.value !== 'granted', why = whyNot();
  return html`<${Group} title="什麼時候告訴你">${TELL.map(([id, name]) => html`<${Line} key=${id} title=${name}><${Seg} size="s" label=${`${name}的時候`} value=${n[id]} options=${HOW} onChange=${(v) => put({ [id]: v })} /></${Line}>`)}
    ${need && html`<${Note} tone="warn" action=${!why && html`<${Btn} size="s" onClick=${async () => { const r = await askPermission(); toast(r === 'granted' ? '可以收到通知了' : '沒有打開通知，之後可以在瀏覽器的網站設定改', { tone: r === 'granted' ? 'ok' : 'warn' }); }}>允許通知</${Btn}>`}>${why || '選了系統通知，但瀏覽器還沒有允許。'}</${Note}>`}</${Group}>`;
}

// ---------- 紀錄 ----------
const KEEP = [[7, '7 天'], [30, '30 天'], [90, '90 天'], [180, '半年'], [365, '一年'], [0, '一直留著']];
async function clearRuns() {
  if (!(await confirm({ title: '清掉全部執行紀錄？', text: '每一次的過程與結果都會刪掉，找不回來。流程本身、做出來的筆記和待辦、費用統計都不會動。', ok: '全部清掉', danger: true, icon: 'trash-2' }))) return;
  let n = 0; for (;;) { const ids = (await listRuns({ limit: 500 })).map((r) => r.id); if (!ids.length) break; await dropRuns(ids); n += ids.length; if (ids.length < 500) break; } toast(n ? `清掉了 ${n} 筆` : '沒有紀錄可以清');
}
function Records() {
  const days = settings.get('flow.keepDays', 90);
  return html`<${Group} title="執行紀錄"><${Line} title="留多久" sub="只存在這台裝置，不會同步出去"><${Select} label="執行紀錄留多久" value=${days} options=${KEEP.map(([v, label]) => ({ v, label }))} onChange=${(v) => settings.set('flow.keepDays', v)} /></${Line}><${Line} title="清掉全部紀錄"><${Btn} size="s" icon="trash-2" onClick=${clearRuns}>清掉</${Btn}></${Line}></${Group}>`;
}

// ---------- 從外面叫芝芝做事 ----------
const code = () => 'chizu-' + [...crypto.getRandomValues(new Uint8Array(10))].map((n) => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31]).join('');
function Hook({ pane }) {
  const [topic, set] = useState(''), url = topic && `https://ntfy.sh/${topic}`, line = topic && `curl -d "想傳給芝芝的內容" ${url}`;
  const copy = async (t) => toast(await copyText(t) ? '複製好了' : '複製沒有成功，請長按選取');
  return html`<${Group} title="從別的服務觸發（Webhook）" note="網頁沒辦法自己接收外面送來的東西，所以借 ntfy 這個公開的轉送站：別的服務把資料送到一個主題，芝芝開著時就會去收。"><ol class="fs-hook"><li><i>1</i><div><b>取一個猜不到的主題名稱</b><small>知道名稱的人都能送、也都看得到內容，等於是一組密碼。</small>${topic ? html`<p><code>${url}</code><${Btn} size="s" kind="plain" icon="copy" onClick=${() => copy(url)}>複製</${Btn}></p>` : html`<p><${Btn} size="s" icon="shuffle" onClick=${() => set(code())}>產生一個</${Btn}></p>`}</div></li>
    <li><i>2</i><div><b>在流程裡選「收到外部資料」</b><small>把主題名稱貼進去，再決定收到之後要做什麼。</small><p><${Btn} size="s" onClick=${() => pane.go('#/flow/new')}>建立流程</${Btn}></p></div></li>
    <li><i>3</i><div><b>讓別的服務把資料送到這個網址</b><small>用 POST 送，內容可以是文字或 JSON。可以先在電腦上試：</small>${topic && html`<p><code>${line}</code><${Btn} size="s" kind="plain" icon="copy" onClick=${() => copy(line)}>複製</${Btn}></p>`}</div></li></ol><p class="fs-hint">不要用它送密碼或私人資料。想完全自己掌握，可以自己架一台 ntfy，在觸發器的進階設定換成自己的網址。</p></${Group}>`;
}

// ---------- 兩種擺法 ----------
function Groups({ pane, page }) {
  return html`<${Master} /><${Awake} /><${Running} /><${Quiet} /><${Notify} />
    <${Group} title="花費上限" note="本機的步驟不花虹幣，只有用官方模型的 AI 步驟會。超過就停下來，不會偷偷繼續。"><${Caps} />${page && html`<button type="button" class="fs-lk" onClick=${() => pane.go('#/flow/budget')}>看這個月花了多少</button>`}</${Group}>
    <${Records} />${!phone.value && html`<${Group} title="浮動控制器" note="在別的頁面時，角落會有一個小窗告訴你正在跑什麼、有沒有等你確認的。"><${Line} title="什麼時候出現"><${Seg} size="s" label="浮窗什麼時候出現" value=${settings.get('flow.float', 'auto')} options=${FLOAT} onChange=${(v) => settings.set('flow.float', v)} /></${Line}></${Group}>`}
    <${Hook} pane=${pane} />`;
}
const LINKS = [['connect', '應用連接', 'plug'], ['mcp', 'MCP 工具', 'blocks'], ['skills', '技能', 'graduation-cap'], ['models', '模型', 'brain'], ['keys', '憑證', 'key'], ['perms', '權限', 'shield-check'], ['budget', '費用與預算', 'coins'], ['nodes', '自訂節點', 'package'], ['quick', '快捷執行', 'layout-grid']];
export function SettingsPage() {
  const pane = usePane(), small = pane.size === 'narrow'; usePlace({ title: '自動化設定', ids: [], text: () => '' });
  return html`<${Page} class="fs-setting" title=${html`<${Title}>設定</${Title}>`}><div class="fs-sets">${small && html`<nav class="fs-links" aria-label="其他頁面">${LINKS.map(([id, name, icon]) => html`<button type="button" key=${id} onClick=${() => pane.go('#/flow/' + id)}><${Icon} n=${icon} /><span>${name}</span></button>`)}</nav>`}<${Groups} pane=${pane} page />${!small && html`<p class="fs-hint">連線、模型、憑證和權限在左邊各自的頁面裡。</p>`}</div></${Page}>`;
}
export default function FlowSettings() { const pane = usePane(); return html`<div class="fs-sets is-in"><${Groups} pane=${pane?.go ? pane : { go }} /></div>`; }
