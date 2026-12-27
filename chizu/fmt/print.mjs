// 列印筆記，或在列印視窗裡存成 PDF。fmt/ 裡只有 printHTML 需要瀏覽器，printDocument 是純字串。
//
//   printHTML(html, title, opts) → Promise<void>
//     放進看不見的 iframe，等圖片載完，叫出瀏覽器的列印視窗。不能列印時丟 PrintError，訊息可以直接給使用者看。
//     要在使用者按下按鈕的當下呼叫；有些手機瀏覽器不讓網頁自己跳出列印視窗。
//   printDocument(html, title, opts) → 加好紙張設定的完整網頁（預覽、開新分頁、測試都用這個）
//
//   html   一段內容或整份網頁。筆記請用 blocksToHtml(note, { standalone:true, theme:'light', print:true, asset })
//   title  「另存為 PDF」的預設檔名，也是頁首頁尾 {title} 的內容
//   opts.paper      'A4'（預設）| 'Letter' | 'A5'
//   opts.landscape  true：橫式
//   opts.margin     'normal'（預設）| 'narrow' | 'wide' | 毫米數 | [上, 右, 下, 左] 毫米
//   opts.header     false（預設）| '文字'（置中）| { left, center, right }；第一頁有大標題，預設不印頁首，要印給 firstHeader:true
//   opts.footer     同上，預設 '{page} / {pages}'；false：不要
//                   文字裡可以放 {page} 第幾頁、{pages} 共幾頁、{title} 標題
//   opts.verify    個人資料列印前再檢查一次存取範圍，失效時拋出錯誤
//   opts.urls       true：連結後面印出網址（印成紙本才需要）
import { PAGE_STYLE } from './html-style.mjs';
import { escapeText } from './chars.mjs';

export class PrintError extends Error { constructor(message) { super(message); this.name = 'PrintError'; } }

export const PAPERS = { A4: [210, 297], Letter: [215.9, 279.4], A5: [148, 210] };      // 毫米：寬、高
const MARGINS = { narrow: [11, 11, 14, 11], normal: [18, 17, 20, 17], wide: [25, 30, 27, 30] };
const FONT = '-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';

// ── 組出要列印的網頁 ──

export function printDocument(html, title = '', opts = {}) {
  const body = String(html ?? ''), name = String(title ?? '').trim(), css = `<style data-print>${printStyle(name, opts)}</style>`;
  if (!/<(?:!doctype|html|body)\b/i.test(body)) return `<!DOCTYPE html>\n<html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>${escapeText(name || '未命名')}</title><style>${PAGE_STYLE('light')}</style>${css}</head><body><div class="page"><main>\n${body}\n</main></div></body></html>`;
  const titled = !name ? body : /<title\b[^>]*>[\s\S]*?<\/title>/i.test(body) ? body.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => `<title>${escapeText(name)}</title>`) : null;
  const doc = titled ?? body, add = (titled === null ? `<title>${escapeText(name)}</title>` : '') + css;
  // 樣式要排在原本的後面才蓋得過去
  for (const [re, after] of [[/<\/head\s*>/i, false], [/<body\b/i, false], [/<html\b[^>]*>/i, true], [/<!doctype[^>]*>/i, true]]) { const m = re.exec(doc); if (m) { const at = m.index + (after ? m[0].length : 0); return doc.slice(0, at) + add + doc.slice(at); } }
  return add + doc;
}

function printStyle(title, { paper, landscape, margin, header = false, footer = '{page} / {pages}', firstHeader = false, urls = false } = {}) {
  const [w, h] = PAPERS[Object.keys(PAPERS).find((k) => k.toLowerCase() === String(paper || '').toLowerCase()) || 'A4'], head = slots(header), foot = slots(footer), m = marginOf(margin);
  // 有頁首頁尾時，留白至少要放得下一行小字
  if (head) m[0] = Math.max(m[0], 14);
  if (foot) m[2] = Math.max(m[2], 14);
  const boxes = (side, list) => (list ? Object.entries(list).map(([where, text]) => `@${side}-${where}{content:${content(text, title)};font:8.5pt/1.3 ${FONT};color:#6b6055;white-space:pre}`).join('') : '');
  return `@page{size:${landscape ? `${h}mm ${w}mm` : `${w}mm ${h}mm`};margin:${m.map((x) => x + 'mm').join(' ')};${boxes('top', head)}${boxes('bottom', foot)}}`
    + (head && !firstHeader ? `@page:first{${Object.keys(head).map((k) => `@top-${k}{content:none}`).join('')}}` : '')
    + `:root{color-scheme:light}html,body{background:#fff}`
    + `@media print{body{margin:0}h1,h2,h3,h4,h5,h6{break-after:avoid}img,svg,video,canvas{max-width:100%}p,li{orphans:2;widows:2}thead{display:table-header-group}tr{break-inside:avoid}${urls ? 'a[href^="http"]::after{content:" （" attr(href) "）";font-size:.85em;overflow-wrap:anywhere}' : ''}}`
    + REPEAT_STYLE;
}
const marginOf = (v) => {
  const n = (x, d) => (Number.isFinite(+x) && x !== null && x !== '' ? Math.min(60, Math.max(0, +x)) : d), base = MARGINS[v] || MARGINS.normal;
  return Array.isArray(v) ? base.map((d, i) => n(v[i], d)) : Number.isFinite(v) ? base.map(() => n(v, 0)) : [...base];
};
// 頁首頁尾 → { left?, center?, right? }；什麼都沒有回 null
function slots(v) {
  const all = typeof v === 'string' ? { center: v } : v && typeof v === 'object' ? { left: v.left, center: v.center, right: v.right } : {};
  const out = Object.fromEntries(Object.entries(all).filter(([, t]) => typeof t === 'string' && t.trim()).map(([k, t]) => [k, t.trim()]));
  return Object.keys(out).length ? out : null;
}
const TOKEN = /\{(page|pages|title)\}/;
function content(text, title) {
  const parts = text.split(new RegExp(TOKEN.source, 'g')).map((p, i) => (i % 2 ? (p === 'title' ? cssString(shorten(title)) : `counter(${p})`) : p && cssString(p))).filter(Boolean);
  return parts.length ? parts.join(' ') : '""';
}
// 放進 <style> 裡的字串：引號、反斜線之外，角括號也要換掉，標題裡的 </style> 才不會把樣式切斷
const cssString = (s) => '"' + s.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/["\\<>]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') + '"';
const shorten = (s) => { const all = [...s]; return all.length > 40 ? all.slice(0, 39).join('') + '…' : s; };

// ── 舊瀏覽器：@page 裡不能放頁首頁尾，改用每頁會重複的表頭表尾 ──

const REPEAT_STYLE = '.print-frame{display:none}@media print{table.print-frame{display:table;width:100%;border-collapse:collapse;table-layout:fixed;margin:0;font:inherit}.print-frame>*>tr{break-inside:auto}.print-frame>*>tr>td{border:0;padding:0;background:none}.print-frame>thead{display:table-header-group}.print-frame>tfoot{display:table-footer-group}'
  + `.print-bar{display:flex;gap:1em;font:8.5pt/1.3 ${FONT};color:#6b6055}.print-bar>span{flex:1;overflow:hidden;white-space:nowrap}.print-bar>:nth-child(2){text-align:center}.print-bar>:nth-child(3){text-align:right}thead .print-bar{padding-bottom:5mm}tfoot .print-bar{padding-top:4mm}}`;
export function hasMarginBoxes() {
  try { const sheet = new CSSStyleSheet(); sheet.replaceSync('@page{@top-left{content:"x"}}'); return (sheet.cssRules[0]?.cssRules?.length || 0) > 0; } catch { return false; }
}
function repeatBars(doc, title, { header = false, footer } = {}) {
  // 頁碼只有 @page 算得出來，含頁碼的就不印（瀏覽器的列印視窗自己有頁碼可以勾）
  const bar = (v) => { const list = slots(v); if (!list) return null; const texts = ['left', 'center', 'right'].map((k) => (/\{pages?\}/.test(list[k] || '') ? '' : (list[k] || '').replace(/\{title\}/g, shorten(title)))); return texts.some(Boolean) ? texts : null; };
  const head = bar(header), foot = bar(footer);
  if (!head && !foot) return;
  const make = (tag, ...kids) => { const el = doc.createElement(tag); el.append(...kids); return el; }, row = (texts) => { const box = make('div', ...texts.map((t) => make('span', t))); box.className = 'print-bar'; return make('tr', make('td', box)); };
  const cell = make('td', ...doc.body.childNodes), table = make('table', ...(head ? [make('thead', row(head))] : []), make('tbody', make('tr', cell)), ...(foot ? [make('tfoot', row(foot))] : []));
  table.className = 'print-frame';
  doc.body.append(table);
}

// ── 叫出列印視窗 ──

const IN_APP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|; wv\)/i, WAIT_LOAD = 15000, WAIT_IMAGES = 12000;
let busy = null, frame = null;

export function printHTML(html, title = '', opts = {}) {
  return (busy ||= run(html, String(title ?? '').trim(), opts).finally(() => { busy = null; }));      // 連按兩下只印一次
}
async function run(html, title, opts) {
  const agent = navigator.userAgent;
  if (IN_APP.test(agent)) throw new PrintError('這個 App 裡的瀏覽器不能列印。請從右上角選單選「用瀏覽器開啟」，再列印一次');
  if (typeof window.print !== 'function') throw new PrintError('這個瀏覽器沒有列印功能，請改用 Chrome、Safari 或 Firefox');
  opts.verify?.();
  const page = printDocument(html, title, opts);
  if (/Android.*Firefox\//.test(agent)) return openTab(page);                        // 這個瀏覽器印不了 iframe
  const box = await load(page), win = box.contentWindow, doc = box.contentDocument;
  if (!win || !doc?.body) throw new PrintError('列印的內容沒有準備好，請再試一次');
  for (const d of doc.querySelectorAll('details')) d.open = true;                    // 收起來的也要印出來
  if (!hasMarginBoxes()) repeatBars(doc, title, opts);
  await settle(doc);
  try { opts.verify?.(); } catch(e) { box.remove(); throw e; }
  // 存成 PDF 的檔名，有的瀏覽器看外面這一頁的標題
  const was = document.title, name = title || doc.title;
  if (name) document.title = name;
  try { win.focus(); win.print(); } catch { throw new PrintError('列印視窗打不開，請再試一次'); }
  finally { setTimeout(() => { if (document.title === name) document.title = was; }, 3000); }         // 手機上 print() 不會等人按完就回來，太早換回去檔名會不對
}
// iframe 不能馬上拿掉：手機會等使用者看完預覽才開始讀內容。留到下一次列印再換掉
function load(page) {
  frame?.remove();
  const box = frame = document.createElement('iframe');
  box.setAttribute('sandbox', 'allow-same-origin allow-modals');                     // 裡面的程式一律不能跑
  box.setAttribute('aria-hidden', 'true'); box.tabIndex = -1; box.title = '列印用';
  box.style.cssText = 'position:fixed;left:-12000px;top:0;width:1000px;height:1200px;border:0;opacity:0;pointer-events:none';
  return new Promise((ok, no) => {
    const late = setTimeout(() => no(new PrintError('列印的內容太久沒有準備好，請再試一次')), WAIT_LOAD);
    box.addEventListener('load', () => { clearTimeout(late); ok(box); }, { once: true });
    box.srcdoc = page;
    document.body.append(box);
  });
}
// 等圖片與字型。iframe 不能跑程式時，有的瀏覽器連外面掛上去的事件也不觸發，所以用看的
async function settle(doc) {
  const images = [...doc.images], end = performance.now() + WAIT_IMAGES;
  for (const img of images) if (img.loading === 'lazy') img.loading = 'eager';       // 看不見的 iframe 不會載入 lazy 的圖
  while (images.some((img) => img.getAttribute('src') && !img.complete) && performance.now() < end) await new Promise((r) => setTimeout(r, 60));
  await Promise.race([doc.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
}
function openTab(page) {
  const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
  setTimeout(() => URL.revokeObjectURL(url), 600000);
  if (!window.open(url, '_blank')) throw new PrintError('新分頁被瀏覽器擋住了。請允許這個網站開新分頁，再列印一次');
}
