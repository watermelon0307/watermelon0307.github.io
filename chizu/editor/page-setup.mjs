// 頁面設定：紙張、方向、邊界、頁首頁尾、頁碼。筆記和寫作工作室匯出 PDF 用同一份，記得上次選的。
import { html } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { Field, Seg, Select, Input, Toggle, loadCSS } from '../core/ui.mjs';
import { PAPERS, sizeOf, marginOf } from '../fmt/paper.mjs';
import { hasMarginBoxes } from '../fmt/print.mjs';

loadCSS(new URL('./page-setup.css', import.meta.url).href);

export const PAGE = { paper: 'A4', w: 210, h: 297, wide: false, margin: 'normal', mm: 20, head: 'none', headText: '', foot: 'none', footText: '', num: true };
const KEY = 'print.page', NUMBER = '{page} / {pages}';
export const savedPage = () => ({ ...PAGE, ...settings.peek(KEY, {}) });
export const savePage = (p) => settings.set(KEY, p);

const paperOf = (p) => (p.paper === 'own' ? [p.w, p.h] : p.paper), edgeOf = (p) => (p.margin === 'own' ? +p.mm || 0 : p.margin), mine = (kind, text) => (kind === 'own' ? String(text || '').trim() : '');
/** → printHTML 的設定。number：頁碼怎麼寫 */
export function printOptions(p, { number = NUMBER } = {}) {
  const head = p.head === 'title' ? '{title}' : mine(p.head, p.headText), foot = mine(p.foot, p.footText), num = p.num ? number : '';
  return { paper: paperOf(p), landscape: p.wide, margin: edgeOf(p), header: head || false, firstHeader: p.head === 'own', footer: foot && num ? { left: foot, right: num } : foot || num || false };
}
/** → Word 檔的設定（fmt/docx-write 的 page、landscape、margin、footer；header 是頁首的字，true 代表標題） */
export const wordOptions = (p) => ({ page: paperOf(p), landscape: p.wide, margin: edgeOf(p), header: p.head === 'title' || mine(p.head, p.headText) || false, footer: { text: mine(p.foot, p.footText), num: p.num } });

const PAPER_LIST = [...Object.keys(PAPERS).map((v) => ({ v, label: v, sub: PAPERS[v].map((n) => Math.round(n)).join(' × ') + ' 公釐' })), { v: 'own', label: '自訂' }];
const MARGIN_LIST = [{ v: 'narrow', label: '窄' }, { v: 'normal', label: '一般' }, { v: 'wide', label: '寬' }, { v: 'own', label: '自訂' }];
const NONE = { v: 'none', label: '不放' }, OWN = { v: 'own', label: '自己打' };
const Mm = ({ label, value, onInput }) => html`<${Input} type="number" inputmode="decimal" min="0" value=${value} aria-label=${label} onInput=${(v) => onInput(v === '' ? '' : +v)} end=${html`<small>公釐</small>`} />`;

/** 設定的欄位，旁邊一張縮小的紙看得到結果。value 是整份設定，onChange 給改過的整份；title 用在預覽的頁首 */
export function PageSetup({ value, onChange, title = '', print = true }) {
  const p = { ...PAGE, ...value }, put = (patch) => onChange({ ...p, ...patch });
  return html`<div class="ed-pg"><${Paper} p=${p} title=${title} /><div class="ed-pg-f">
    <div class="ed-pg-2"><${Field} label="紙張"><${Select} label="紙張" value=${p.paper} options=${PAPER_LIST} onChange=${(paper) => put({ paper, ...(paper === 'own' && p.paper !== 'own' && { w: Math.round(PAPERS[p.paper][0]), h: Math.round(PAPERS[p.paper][1]) }) })} /></${Field}>
      <${Field} label="方向"><${Seg} block label="方向" value=${p.wide ? 'wide' : 'tall'} onChange=${(v) => put({ wide: v === 'wide' })} options=${[{ v: 'tall', label: '直的' }, { v: 'wide', label: '橫的' }]} /></${Field}></div>
    ${p.paper === 'own' && html`<div class="ed-pg-2"><${Field} label="寬"><${Mm} label="紙的寬度" value=${p.w} onInput=${(w) => put({ w })} /></${Field}><${Field} label="高"><${Mm} label="紙的高度" value=${p.h} onInput=${(h) => put({ h })} /></${Field}></div>`}
    <${Field} label="邊界"><${Seg} block label="邊界" value=${p.margin} onChange=${(margin) => put({ margin })} options=${MARGIN_LIST} />${p.margin === 'own' && html`<${Mm} label="四邊留多少" value=${p.mm} onInput=${(mm) => put({ mm })} />`}</${Field}>
    <${Field} label="頁首"><${Seg} block label="頁首" value=${p.head} onChange=${(head) => put({ head })} options=${[NONE, { v: 'title', label: '標題' }, OWN]} />${p.head === 'own' && html`<${Input} value=${p.headText} onInput=${(headText) => put({ headText })} placeholder="每一頁最上面的字" aria-label="頁首的字" />`}</${Field}>
    <${Field} label="頁尾"><${Seg} block label="頁尾" value=${p.foot} onChange=${(foot) => put({ foot })} options=${[NONE, OWN]} />${p.foot === 'own' && html`<${Input} value=${p.footText} onInput=${(footText) => put({ footText })} placeholder="每一頁最下面的字" aria-label="頁尾的字" />`}</${Field}>
    <${Field} label="頁碼" row><${Toggle} label="頁碼" on=${p.num} onChange=${(num) => put({ num })} /></${Field}>
    ${print && !canPage() && html`<p class="ed-pg-no">這個瀏覽器的紙張大小和頁碼，要在接下來的列印視窗裡選。</p>`}</div></div>`;
}
let able; const canPage = () => (able ??= hasMarginBoxes());

// 縮小的一張紙：比例、邊界、頁首頁尾照設定畫，內文用線代替
function Paper({ p, title }) {
  const [a, b] = sizeOf(paperOf(p)), [w, h] = p.wide ? [b, a] : [a, b], k = Math.min(116 / w, 150 / h), pad = marginOf(edgeOf(p)).map((m) => Math.max(3, m * k) + 'px').join(' '), head = p.head === 'title' ? title || '標題' : mine(p.head, p.headText), foot = mine(p.foot, p.footText);
  return html`<div class="ed-pg-v" aria-hidden="true"><i style=${{ width: w * k + 'px', height: h * k + 'px', padding: pad }}>
    ${head && html`<small class="is-head">${head}</small>`}<b />${(foot || p.num) && html`<small class="is-foot">${foot && html`<span>${foot}</span>`}${p.num && html`<span>1</span>`}</small>`}</i></div>`;
}
