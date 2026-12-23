// 一張剪貼長什麼樣子：連結看網域、顏色就是顏色、程式碼用等寬字，不用讀就分得出來。
import { html } from '../../core/lib.mjs';
import { Icon, Img, cx } from '../../core/ui.mjs';
import { toHex, inkOn } from '../../core/color.mjs';
import { linkParts, typeInfo } from './sense.mjs';

const CARD = 420, LINE = 120;
const oneLine = (t) => t.trim().replace(/\s+/g, ' ').slice(0, LINE);
const inkFor = (t) => { const hex = toHex(t); return hex ? inkOn(hex) : 'var(--ink)'; };

/** 卡片裡的內容 */
export function Face({ c }) {
  if (c.type === 'image') return html`<span class="cb-f is-image"><${Img} id=${c.blobId} alt="複製過的圖片" /></span>`;
  if (c.type === 'color') return html`<span class="cb-f is-color" style=${{ backgroundColor: c.text.trim() }}><b style=${{ color: inkFor(c.text) }}>${c.text.trim()}</b></span>`;
  if (c.type === 'link') { const [host, rest] = linkParts(c.text); return html`<span class="cb-f is-link"><b>${host}</b>${rest && html`<small>${rest}</small>`}</span>`; }
  const t = c.text.replace(/^\s*\n/, '').slice(0, CARD); if (c.type === 'code') return html`<span class="cb-f is-code">${t}</span>`;
  return html`<span class=${cx('cb-f', (c.type === 'number' || c.type === 'phone') && 'is-big')}>${t.trim()}</span>`;
}
/** 一行版本：前面一格是種類、顏色或縮圖，後面是內容。面板、手機、小工具用 */
export function Mark({ c }) {
  const t = typeInfo(c.type); if (c.type === 'image') return html`<span class="cb-t"><${Img} id=${c.blobId} alt="" /></span>`;
  if (c.type === 'color') return html`<span class="cb-t is-color" style=${{ backgroundColor: c.text.trim() }} />`;
  return html`<span class=${'cb-t t-' + t.tone}><${Icon} n=${t.icon} /></span>`;
}
export const lineOf = (c) => (c.type === 'image' ? '圖片' : c.type === 'link' ? linkParts(c.text).join('').slice(0, LINE) : oneLine(c.text));
