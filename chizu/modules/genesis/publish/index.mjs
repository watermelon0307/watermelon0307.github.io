// 分享：把應用變成檔案或網頁帶出去。沒有商店伺服器，所以不假裝有上架、下載量或收益。
import { html, useMemo, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { me } from '../../../core/account.mjs';
import { Page, Section, List, Row, Btn, Icon, Input, Field, Toggle, Note, Empty, Spinner, download, sheet, toast, useAsync } from '../../../core/ui.mjs';
import { specOf, appTables, needsOf } from '../../../genesis/install.mjs';
import { AppIcon } from '../home/icon.mjs';
import { sizeText, syncedTo } from '../apps/data.mjs';
import { build, personalIn, publicOf } from './pack.mjs';

const WAYS = {
  file: { icon: 'file-down', title: '應用檔案', sub: '對方也用芝芝，匯入就能用', data: true, next: '把檔案傳給朋友，請他在造物的「更多」選「匯入應用」。裝之前他會先看到裡面有什麼。' },
  public: { icon: 'copy', title: '公開模板', sub: '拿掉資料和個人內容，誰都能拿去改', next: '放在自己的網站、雲端硬碟或群組都可以。別人匯入之後就是他自己的一份，和你的互不影響。' },
  html: { icon: 'file-code', title: '一個網頁檔', sub: '電腦上點兩下就開，不用裝芝芝', data: true, web: true, next: '用電腦的瀏覽器打開這個檔案就能用。iPhone 和 iPad 的檔案預覽不會執行網頁，手機要用請選「網頁資料夾」。' },
  pwa: { icon: 'smartphone', title: '網頁資料夾', sub: '放上網站，手機可以加到主畫面、離線用', data: true, web: true, next: '解壓縮後放到任何 https 的網站空間，用手機打開網址，選「加到主畫面」。資料夾裡的「先看這裡.txt」有步驟。' },
  spec: { icon: 'braces', title: '原始規格', sub: '整個應用的 JSON，給會寫程式的人', next: '這一份就是應用的全部：頁面、欄位、按鈕做的事。改完可以再匯入。' }
};
function Give({ id, as }) {
  const w = WAYS[as], app = store.get(id), spec = specOf(app), rows = appTables(app).filter((t) => !t.kind).reduce((n, t) => n + t.count, 0), [data, setData] = useState(false), [author, setAuthor] = useState(spec.author || ''), [prompt, setPrompt] = useState(false), [busy, setBusy] = useState(false), [made, setMade] = useState(null), [lost, setLost] = useState(null);
  const own = useMemo(() => (as === 'public' ? personalIn(publicOf(id, { author, prompt })) : []), [author, prompt]); useMemo(() => { if (w.web) import('./solo.mjs').then((m) => setLost(m.lossesOf(spec))); }, []);
  const run = async () => { setBusy(true); try { const r = await build(id, as, { data, author: author.trim(), prompt }); setMade(r); download(r.blob, r.name); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } }, file = made && new File([made.blob], made.name, { type: made.blob.type }), can = file && navigator.canShare?.({ files: [file] });
  if (made) return html`<div class="ge-give"><div class="ge-ok"><${Icon} n="circle-check" /><h2>存好了</h2><p class="ge-file">${made.name}<small>${sizeText(made.blob.size)}</small></p><p>${w.next}</p><footer>${can && html`<${Btn} kind="primary" icon="share" onClick=${() => navigator.share({ files: [file], title: app.title }).catch(() => {})}>直接傳出去</${Btn}>`}<${Btn} icon="download" onClick=${() => download(made.blob, made.name)}>再存一次</${Btn}></footer></div></div>`;
  return html`<div class="ge-give">
    <ul class="ge-in"><li><${Icon} n="check" />${spec.pages.length} 頁的畫面${spec.tables.length ? `、${spec.tables.map((t) => t.name).join('、')}的欄位` : ''}</li>${w.data && rows > 0 && html`<li class=${data ? '' : 'is-no'}><${Icon} n=${data ? 'check' : 'x'} />${data ? `${rows} 筆資料和裡面的圖片` : '你記的資料'}</li>`}${!w.data && rows > 0 && html`<li class="is-no"><${Icon} n="x" />你記的資料</li>`}<li class="is-no"><${Icon} n="x" />金鑰、連線、助手的對話</li>${lost?.map((x) => html`<li key=${x} class="is-no"><${Icon} n="x" />${x}</li>`)}</ul>
    ${w.data && rows > 0 && html`<${Field} row label="連資料一起" hint=${`${rows} 筆，拿到的人都看得到`}><${Toggle} label="連資料一起" on=${data} onChange=${setData} /></${Field}>`}
    ${as === 'public' && html`<${Field} label="作者"><${Input} value=${author} onInput=${setAuthor} maxlength=${30} placeholder=${me.value.name ? `例如 ${me.value.name}，不填就不顯示` : '不填就不顯示'} /></${Field}>${spec.assistant?.prompt && html`<${Field} row label="帶著助手的交代" hint="你寫給助手的那段話"><${Toggle} label="帶著助手的交代" on=${prompt} onChange=${setPrompt} /></${Field}>`}${own.length ? html`<${Note} tone="warn" icon="triangle-alert">畫面上有像個人資料的字：${own.slice(0, 4).map((x) => `${x.what}「${x.text}」`).join('、')}。確定要公開嗎？</${Note}>` : html`<p class="ge-safe"><${Icon} n="shield-check" />看過一遍，沒有 Email、電話或金鑰</p>`}`}
    ${w.web && html`<p class="ge-hmm">資料會存在打開它的那台裝置，你看不到，換一台也不會跟著走。</p>`}
    <${Btn} kind="primary" class="is-wide" disabled=${busy} onClick=${run}>${busy ? html`<${Spinner} size=${16} />${w.web ? '正在打包，大約幾秒' : '正在存'}` : '存成檔案'}</${Btn}></div>`;
}
/** 有接同步的話，不能說只存在這台 */
function Where({ app }) { const [to] = useAsync(() => syncedTo(app.id), [app.id, app.onlyHere]); return html`<p>現在只有你看得到，存在這台裝置${to?.length ? `，也同步到${to.map((x) => `「${x}」`).join('、')}` : ''}。</p>`; }
export default function Publish({ id }) {
  const pane = usePane(), app = store.get(id), spec = app && !app.deletedAt ? specOf(app) : null; if (!spec) return html`<${Page} title="分享" back><${Empty} icon="app-window" title="找不到這個應用" action=${html`<${Btn} onClick=${() => pane.go('#/genesis/apps')}>回到我的應用</${Btn}>`} /></${Page}>`;
  const needs = needsOf(spec), way = (k) => html`<${Row} key=${k} icon=${WAYS[k].icon} title=${WAYS[k].title} sub=${WAYS[k].sub} onClick=${() => sheet(() => html`<${Give} id=${id} as=${k} />`, { title: WAYS[k].title, size: 's' })} />`;
  return html`<${Page} class="ge-info ge-pub" title="分享" back=${() => pane.go('#/genesis/apps/' + id)}><header class="ge-of is-big"><${AppIcon} icon=${app.icon} color=${app.color} size=${64} /><div><b>${app.title}</b><${Where} app=${app} /></div></header>
    <${Section} title="給也用芝芝的人"><${List}>${way('file')}${way('public')}</${List}></${Section}><${Section} title="不用裝芝芝也能用"><${List}>${way('html')}${way('pwa')}</${List}></${Section}><${Section} title="給會寫程式的人"><${List}>${way('spec')}</${List}></${Section}>
    ${needs.length > 0 && html`<${Section} title="對方會看到的權限"><ul class="ge-list">${needs.map((n) => html`<li key=${n.id}><${Icon} n="shield" /><span><b>${n.name}</b><small>${n.why}</small></span></li>`)}</ul></${Section}>`}
    <p class="ge-hmm">芝芝沒有自己的商店，也不會有下載次數或收益。想讓更多人用，就把檔案放到你自己的網站、雲端硬碟或群組。</p></${Page}>`;
}
