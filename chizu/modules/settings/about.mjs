// 關於芝芝：版本、更新、用到的開放原始碼，還有回報問題時可以複製的診斷資訊（不含任何內容）。
import { html, useState, useAsync } from './use.mjs';
import { modules, isOn } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { db, isTemporary } from '../../core/db.mjs';
import { permission, push } from '../../core/notify.mjs';
import { inShell, me } from '../../core/account.mjs';
import { update, online } from '../../shell/state.mjs';
import { Btn, List, Row, Skeleton, sheet, copyText, toast, loadCSS } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { Group, Jump, sizeText } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const at = (p) => new URL('../../' + p, import.meta.url).href;
export const versionNow = async () => { const t = await fetch(at('files.js')).then((r) => (r.ok ? r.text() : '')).catch(() => ''); return /"v":"([0-9a-f]+)"/.exec(t)?.[1]?.slice(0, 7) || ''; };
const LICENSES = [['Preact', 'MIT', 'preact-LICENSE.txt'], ['Preact Signals', 'MIT', 'preact-signals-LICENSE.txt'], ['htm', 'Apache 2.0', 'htm-LICENSE.txt'], ['KaTeX 公式排版', 'MIT', 'katex-LICENSE.txt'], ['pdf-lib', 'MIT', 'pdf-lib-LICENSE.txt'], ['Tesseract 文字辨識', 'Apache 2.0', 'tesseract-LICENSE.txt'], ['jsQR', 'Apache 2.0', 'jsqr-LICENSE.txt'], ['fzstd', 'MIT', 'fzstd-LICENSE.txt'], ['Lucide 圖示', 'ISC', 'lucide-LICENSE.txt'], ['Simple Icons 品牌圖示', 'CC0 1.0', 'simple-icons-CC0.txt'], ['Inter 字體', 'SIL OFL 1.1', 'inter-OFL.txt'], ['Noto Sans TC 字體', 'SIL OFL 1.1', 'noto-sans-tc-OFL.txt'], ['JetBrains Mono 字體', 'SIL OFL 1.1', 'jetbrains-mono-OFL.txt'], ['粉圓字體', 'SIL OFL 1.1', 'huninn-OFL.txt'], ['芫荽字體', 'SIL OFL 1.1', 'iansui-OFL.txt'], ['Nunito 字體', 'SIL OFL 1.1', 'nunito-OFL.txt'], ['手帳的英文字體：Jost、Quicksand、Cormorant、Caveat、DM Mono、Special Elite', 'SIL OFL 1.1、Apache 2.0', '../../modules/journal/fonts/LICENSE.txt']];
function Text({ url }) { const [t, bad] = useAsync(() => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }), [url]); return bad ? html`<p class="st-say">現在讀不到這份文件，連上網再試一次。</p>` : t == null ? html`<${Skeleton} lines=${6} />` : html`<pre class="st-pre" tabindex="0">${t}</pre>`; }
const read = (title, url) => sheet(() => html`<${Text} url=${url} />`, { title });
const licenses = () => sheet(() => html`<${List}>${LICENSES.map(([name, kind, file]) => html`<${Row} key=${file} title=${name} meta=${kind} onClick=${() => read(name, at('vendor/licenses/' + file))} />`)}<${Row} title="網站其他部分用到的" sub="餘溫一起使用的元件與字體" onClick=${() => read('第三方授權', at('../THIRD_PARTY_NOTICES.md'))} /></${List}>`, { title: '開放原始碼授權', size: 's' });

// 只有數量、開關和環境：不放標題、名字、帳號、網址裡的編號
export async function diagnostics() {
  const { runChecks, browserName } = await import('./able.mjs'), checks = await runChecks(), est = await db.estimate(), count = {}; for (const o of store.everything()) count[o.kind] = (count[o.kind] || 0) + 1;
  const s = settings.dump(), d = document.documentElement.dataset, own = Object.keys(s).filter((k) => /^(theme\.(id|mode|glass|round|dense|scale|motion)|week\.first|cal\.lunar|remind\.(system|sound)|ai\.localOnly|nav\.full|voice\.lang|trash\.days|history\.daily)$/.test(k)).map((k) => `${k}=${JSON.stringify(s[k])}`);
  return [`芝芝 ${(await versionNow()) || '未知版本'}${inShell() ? '（在餘溫裡打開）' : ''}`, `時間：${new Date().toISOString()}`, `瀏覽器：${browserName()}`, `UA：${navigator.userAgent}`, `畫面：${innerWidth}×${innerHeight}，${devicePixelRatio} 倍，${matchMedia('(pointer: coarse)').matches ? '觸控' : '滑鼠'}`, `外觀：${d.theme}，${d.mode}`, `語言：${navigator.language}，時區 ${Intl.DateTimeFormat().resolvedOptions().timeZone}`, `網路：${online.peek() ? '連線' : '離線'}，登入：${me.peek().signedIn ? '有' : '沒有'}`,
    `空間：${sizeText(est.used)} / ${sizeText(est.quota)}，${est.persisted ? '保留' : '可能被清'}${isTemporary() ? '，資料庫打不開（暫存）' : ''}`, `通知：${permission.peek()}，推播：${push.peek().on ? '開' : '關'}`, `數量：${Object.entries(count).map(([k, n]) => `${k} ${n}`).join('、') || '沒有'}`, `設定：${own.join('、') || '都是預設'}`, `關掉的功能：${[...modules.keys()].filter((id) => !isOn(id)).join('、') || '沒有'}`, `做不到的：${checks.filter((c) => !c.ok).map((c) => c.name).join('、') || '沒有'}`].join('\n');
}
function Diag({ close }) {
  const [t] = useAsync(diagnostics, []); return html`<div class="cz-form"><p class="st-say">回報問題時貼上這段就好。裡面只有數量、開關和瀏覽器版本，沒有你寫的內容。</p>${t ? html`<pre class="st-pre" tabindex="0">${t}</pre>` : html`<${Skeleton} lines=${8} />`}<${Btn} kind="primary" block icon="copy" disabled=${!t} onClick=${async () => { toast((await copyText(t)) ? '複製好了' : '沒有複製成功，可以自己選取文字。'); close(); }}>複製</${Btn}></div>`;
}
const openDiag = () => sheet(({ close }) => html`<${Diag} close=${close} />`, { title: '診斷資訊', size: 's' });

export default function About() {
  const [v] = useAsync(versionNow, []), [say, setSay] = useState(''), [busy, set] = useState(false), fresh = update.value;
  const look = async () => {
    set(true); setSay(''); const r = await navigator.serviceWorker?.getRegistration().catch(() => null);
    if (!r) { set(false); return setSay(online.peek() ? '這裡沒有裝離線功能，重新整理就是最新的。' : '現在沒有網路，連上再檢查。'); }
    try { await r.update(); await new Promise((ok) => { const w = r.installing; if (!w) return ok(); const t = setTimeout(ok, 20000); w.addEventListener('statechange', () => { if (w.state !== 'installing') { clearTimeout(t); ok(); } }); }); setSay(update.peek() ? '' : '已經是最新的了。'); } catch { setSay('現在連不上，晚一點再檢查。'); } set(false);
  };
  return html`<div class="st-app" data-set="version"><${Face} size=${76} /><h2>芝芝 CHIZU</h2><p>把零碎的生活，整理成一塊完整的起司。</p><p class="cz-dim">起司 CHEESE 工作室・《餘溫》旗下的獨立工具</p><p>${v ? `版本 ${v}` : ' '}${say ? `・${say}` : ''}</p>${fresh ? html`<${Btn} kind="primary" icon="refresh-cw" onClick=${() => fresh()}>更新到新版本</${Btn}>` : html`<${Btn} size="s" busy=${busy} onClick=${look}>檢查更新</${Btn}>`}</div>
    <${Group}><${Jump} id="licenses" icon="scale" title="開放原始碼授權" onClick=${licenses} /><${Jump} id="diag" icon="stethoscope" title="複製診斷資訊" sub="回報問題時用，沒有你寫的內容" onClick=${openDiag} /></${Group}>
    <p class="st-say">你的內容存在這台裝置的瀏覽器裡。芝芝不放追蹤，也不會自己把內容傳出去；只有你接上的服務，才會收到你要它處理的東西。</p>`;
}
