// 匯入和匯出。檔案只在這台裝置上讀，不會傳出去。
import { html, signal, useState, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { Page, Btn, Icon, Field, Toggle, Note, Area, toast, pickFiles, download, useFileDrop, cx } from '../../core/ui.mjs';
import { urlKey } from '../clipper/url.mjs';
import { bookmarks, addMany } from './data.mjs';
import { readBookmarks, KIND, toNetscape, toCsv, toMarkdown } from './io.mjs';

const waiting = signal(null);
/** 別的頁面拖進來的檔案也交到這裡 */
export async function takeFiles(files) {
  const got = []; let bad = 0; const kinds = new Set(); for (const f of files) { if (f.size > 60e6) { toast(`「${f.name}」太大了，這不像書籤檔`, { tone: 'warn' }); continue; } const { decodeFeed } = await import('../../connect/feed.mjs'), r = readBookmarks(decodeFeed(new Uint8Array(await f.arrayBuffer()), '')); got.push(...r.items); bad += r.bad; if (r.items.length) kinds.add(r.kind); } show(got, bad, kinds);
}
function show(items, bad, kinds) { if (!items.length) { toast('裡面沒有找到網址', { tone: 'warn' }); return; } const have = new Set(bookmarks().map((b) => urlKey(b.url))), seen = new Set(), fresh = items.filter((b) => { const k = urlKey(b.url); if (have.has(k) || seen.has(k)) return false; seen.add(k); return true; }); waiting.value = { items, fresh, bad, name: [...kinds].map((k) => KIND[k]).join('、') }; }

const WAYS = [['Chrome、Edge', '右上角 ⋮ → 書籤 → 書籤管理員 → 右上角 ⋮ → 匯出書籤'], ['Safari（Mac）', '檔案 → 輸出 → 書籤'], ['Firefox', '書籤 → 管理書籤 → 匯入及備份 → 匯出書籤為 HTML'], ['Raindrop', '設定 → 匯出 → CSV 或 HTML'], ['Pocket', '服務已經停了。之前匯出的 CSV 或 HTML 檔都讀得到']];
export function Port() {
  const pane = usePane(), d = waiting.value, [keep, setKeep] = useState(true), [paste, setPaste] = useState(null), box = useRef(), all = bookmarks(); useFileDrop(box, (x) => { const f = [...(x.files || [])]; if (f.length) takeFiles(f); else if (x.text) { const r = readBookmarks(x.html || x.text); show(r.items, r.bad, new Set([r.kind])); } });
  const save = () => { const into = `匯入 ${fmtDate(today(), { week: false })}`, n = addMany(d.fresh.map((b) => (keep ? b : { ...b, folder: into })), { label: '匯入書籤' }); waiting.value = null; toast(`收進 ${n} 個書籤`, { undo: true, icon: 'bookmark-simple' }); pane.go(keep ? '#/bookmarks' : '#/bookmarks?in=' + encodeURIComponent('f:' + into)); };
  const out = (kind) => { const day = today(), f = { html: [toNetscape, 'html', 'text/html'], csv: [toCsv, 'csv', 'text/csv'], md: [toMarkdown, 'md', 'text/markdown'] }[kind]; download(f[0](all), `芝芝書籤 ${day}.${f[1]}`, f[2] + ';charset=utf-8'); toast('下載好了', { icon: 'download' }); };
  const folders = d ? new Set(d.items.map((b) => b.folder).filter(Boolean)).size : 0;
  return html`<${Page} title=${d ? '要收進來嗎' : '匯入和匯出'} back=${() => (d ? (waiting.value = null) : pane.go('#/bookmarks'))} class="bm-port" foot=${d && html`<${Btn} onClick=${() => { waiting.value = null; }}>不要了</${Btn}><span class="sp" /><${Btn} kind="primary" disabled=${!d.fresh.length} onClick=${save}>${d.fresh.length ? `收進 ${d.fresh.length} 個` : '都收藏過了'}</${Btn}>`}><div ref=${box} class="bm-port-b">${d ? html`
      <dl class="bm-sum"><div><dt>從哪裡來</dt><dd>${d.name}</dd></div><div><dt>讀到</dt><dd>${d.items.length} 個書籤${folders ? `、${folders} 個資料夾` : ''}</dd></div>${d.items.length > d.fresh.length && html`<div><dt>已經有了</dt><dd>${d.items.length - d.fresh.length} 個，會跳過</dd></div>`}${d.bad > 0 && html`<div><dt>不是網頁的</dt><dd>${d.bad} 個，不會收</dd></div>`}</dl>
      ${folders > 0 && html`<${Field} row label="保留原本的資料夾" hint=${keep ? '' : '會全部放進同一個新資料夾'}><${Toggle} label="保留原本的資料夾" on=${keep} onChange=${setKeep} /></${Field}>`}
      <ul class="bm-look">${d.fresh.slice(0, 8).map((b) => html`<li key=${b.url}><b>${b.title || b.url}</b><small>${[b.folder.replace(/\//g, ' › '), b.url.replace(/^https?:\/\/(www\.)?/, '')].filter(Boolean).join('・')}</small></li>`)}${d.fresh.length > 8 && html`<li><small>還有 ${d.fresh.length - 8} 個</small></li>`}</ul>`
      : html`<section><h2>匯入</h2><button type="button" class="bm-drop" onClick=${async () => takeFiles(await pickFiles({ accept: '.html,.htm,.csv,.txt,.json,.tsv,text/html,text/csv,text/plain', multiple: true }))}><${Icon} n="file-input" size=${24} /><b>選書籤檔</b><small>瀏覽器匯出的 HTML、Pocket、Raindrop、Instapaper 的 CSV，或一串網址</small></button>
        ${paste === null ? html`<button type="button" class="cz-link" onClick=${() => setPaste('')}>直接貼上網址</button>` : html`<${Field} label="一行一個網址"><${Area} auto rows=${4} value=${paste} onInput=${setPaste} /></${Field}><${Btn} disabled=${!paste.trim()} onClick=${() => { const r = readBookmarks(paste); show(r.items, r.bad, new Set([r.kind])); }}>看看有哪些</${Btn}>`}
        <details class="bm-how"><summary>檔案從哪裡來</summary><dl>${WAYS.map(([a, b]) => html`<div key=${a}><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></details></section>
      <section><h2>匯出</h2>${all.length ? html`<div class="bm-out">${[['html', '瀏覽器的書籤檔', '每一種瀏覽器都能匯入'], ['csv', '表格 CSV', '試算表、Raindrop 都能開'], ['md', 'Markdown', '依資料夾分段，貼進筆記很好讀']].map(([k, a, b]) => html`<button type="button" key=${k} onClick=${() => out(k)}><span><b>${a}</b><small>${b}</small></span><${Icon} n="download" /></button>`)}</div>` : html`<${Note}>還沒有書籤可以匯出。</${Note}>`}</section>`}</div></${Page}>`;
}
