// 怎麼把網頁剪進來：照裝置分開說，只列真的做得到的。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Seg, Note, toast, copyText, download, cx } from '../../core/ui.mjs';
import { bookmarklet, homeUrl } from './bookmarklet.mjs';
import { buildZip, waitingCount, askExt, knownExt } from './ext.mjs';
import { TakeBar } from './add.mjs';
import { STEPS } from './steps.mjs';

const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
const Way = ({ icon, title, sub, children }) => html`<section class="cw-way"><header><${Icon} n=${icon} /><div><h2>${title}</h2>${sub && html`<p>${sub}</p>`}</div></header>${children}</section>`, Ol = ({ list }) => html`<ol>${list.map((t, i) => html`<li key=${i}>${t}</li>`)}</ol>`;

export function Ways({ back, first }) {
  const pane = usePane(), [tab, set] = useState(ios ? 'ios' : android ? 'android' : 'pc'), code = bookmarklet(homeUrl()), [zip, setZip] = useState(''), [relay, setRelay] = useState(null), [wait, setWait] = useState(0);
  useEffect(() => { import('../../connect/index.mjs').then((m) => setRelay(m.relayUrl() ? m.relayHost?.() || '已經設定好' : '')); waitingCount().then(setWait); }, []);
  const get = async () => { setZip('busy'); try { download(await buildZip(homeUrl()), '芝芝剪藏.zip', 'application/zip'); setZip('done'); } catch (e) { toast(e.message, { tone: 'bad' }); setZip(''); } };
  const copy = async () => { if (await copyText(code)) toast('複製好了', { icon: 'check' }); };
  const pull = async () => { try { const { takeQueue } = await import('./queue.mjs'), n = await takeQueue(); setWait(0); toast(`收進 ${n} 頁`, { undo: true, icon: 'scissors' }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  return html`<${Page} title=${first ? '把網頁剪下來' : '更快的剪法'} back=${back} class="cw-ways">
    ${wait > 0 && html`<${Note} icon="scissors" action=${html`<${Btn} size="s" onClick=${pull}>收進來</${Btn}>`}>擴充功能裡有 ${wait} 頁等著收進來。</${Note}>`}
    <${Seg} block label="裝置" value=${tab} onChange=${set} options=${[{ v: 'pc', label: '電腦' }, { v: 'ios', label: 'iPhone、iPad' }, { v: 'android', label: 'Android' }]} />
    ${tab === 'pc' && html`<${Way} icon="bookmark" title="書籤列上的一顆按鈕" sub="每一種瀏覽器都能用。整篇、選取的部分、圖片、作者和日期會一起帶過來。"><p class="cw-bmk"><a class="cz-btn is-soft" href=${code} draggable="true" onClick=${(e) => { e.preventDefault(); toast('用拖的：拖到書籤列上放開'); }}><${Icon} n="scissors" /><span>剪進芝芝</span></a><span>把它拖到書籤列。看不到書籤列就按 <kbd class="cz-kbd">${/Mac/.test(navigator.platform) ? '⌘⇧B' : 'Ctrl+Shift+B'}</kbd></span></p><button type="button" class="cz-link" onClick=${copy}>拖不過去？複製下來，自己新增一個書籤貼在網址那一欄</button></${Way}>
      <${Way} icon="puzzle" title="擴充功能" sub="適合 Chrome、Edge 這類瀏覽器。多了在原本的網頁上畫線、截圖、一按就放進稍後讀、存下整個視窗的分頁。"><${Ol} list=${STEPS} /><${Btn} icon="download" busy=${zip === 'busy'} onClick=${get}>${zip === 'done' ? '再下載一次' : '下載擴充功能'}</${Btn}><p class="cw-fine">沒有放在商店，是自己安裝的，更新時也要自己換。只在你按下去的那一頁動作，平常看不到你在看什麼。Firefox、Safari 請用上面那顆按鈕。</p></${Way}>`}
    ${tab === 'ios' && html`<${Way} icon="bookmark" title="Safari 的書籤按鈕" sub="整篇和選取的部分都帶得過來。"><${Ol} list=${[html`<${Btn} size="s" icon="copy" onClick=${copy}>先複製這段程式</${Btn}>`, '隨便打開一個網頁，按分享，選「加入書籤」並儲存', '打開書籤，按「編輯」，點剛剛那一個', '名稱改成「剪進芝芝」，網址整段刪掉，貼上剛剛複製的', '以後看到想留的文章，打開書籤點它']} /></${Way}><${Way} icon="clipboard-paste" title="拷貝，再貼過來" sub="長按文章選「全選」，按「拷貝」，回到這裡貼上。"><${TakeBar} /></${Way}>`}
    ${tab === 'android' && html`<${Way} icon="share-2" title="用分享的" sub="先把芝芝安裝到桌面，分享選單裡就會有它。"><${Ol} list=${['在 Chrome 打開想留的網頁，按「分享」', '選「芝芝」，會先放進收件箱', '在收件箱按「剪下來」或「存書籤」']} /></${Way}><${Way} icon="clipboard-paste" title="複製，再貼過來" sub="長按文章選「全選」，按「複製」，回到這裡貼上。"><${TakeBar} /></${Way}>`}
    <${Way} icon="route" title="直接貼網址就抓得到內容" sub=${relay ? `正在用你自己的轉接：${relay}` : '瀏覽器不准一個網站去讀另一個網站，所以只貼網址，多半只存得到網址。設定自己的轉接之後，貼網址就會連內容一起抓。'}>${relay ? html`<p class="cw-fine">要抓的網站要先在轉接裡放行。</p>` : relay === '' && html`<${Btn} icon="route" onClick=${() => pane.go('#/agents/connect/relay')}>設定自己的轉接</${Btn}>`}</${Way}>
  </${Page}>`;
}
