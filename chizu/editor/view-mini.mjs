// 卡片預覽裡的特殊區塊：一張小圖、前幾行、或一行名稱。不載入圖表、公式、3D 這些重的程式。
import { html, useEffect, useState } from '../core/lib.mjs';
import { Icon, Img } from '../core/ui/base.mjs';
import { store } from '../core/store.mjs';
import { titleOf, iconOf, kindInfo } from '../core/registry.mjs';
import { inlineText, blocksToText } from '../fmt/blocks.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import { fmtClock } from '../core/time.mjs';
import { useBlobUrl } from '../core/blobs.mjs';

const Line = ({ n, text, sub }) => html`<div class="bv-l"><${Icon} n=${n} /><span>${text}</span>${sub && html`<small>${sub}</small>`}</div>`;
const src = (x) => x.blobId || x.url, host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }, head = (t, n = 4) => String(t || '').split('\n').filter((l) => l.trim()).slice(0, n).join('\n').slice(0, 400);
const named = (id) => { const o = id && store.peek(id); return o && !o.deletedAt ? o : null; };
const Photo = ({ x }) => { const u = useBlobUrl(src(x)); return u ? html`<img src=${u} alt=${x.alt || ''} loading="lazy" decoding="async" referrerpolicy="no-referrer" />` : html`<span class="cz-img-wait" />`; };
function Ink({ b }) {                                                          // 手寫的外框用到才算
  const [pic, set] = useState(null);
  useEffect(() => { let live = true; if (b.strokes?.length) import('./blocks/ink.mjs').then((m) => live && set(m.inkSvg(b))).catch(() => {}); return () => { live = false; }; }, [b.strokes]);
  return pic ? html`<svg class="bv-ink" viewBox=${`0 0 ${pic.w} ${pic.h}`} aria-label="手寫內容" dangerouslySetInnerHTML=${{ __html: pic.body }} />` : html`<${Line} n="pen-tool" text="手寫" />`;
}
const DRAW = {
  divider: () => html`<hr class="ed-hr" />`,
  image: (b) => (src(b) ? html`<div class="bv-pic"><${Photo} x=${b} /></div>` : null),
  gallery: (b) => (b.items?.length ? html`<div class="bv-pics">${b.items.slice(0, 4).map((x, i) => html`<span key=${i}><${Photo} x=${x} />${i === 3 && b.items.length > 4 && html`<b>+${b.items.length - 4}</b>`}</span>`)}</div>` : null),
  audio: (b) => (src(b) ? html`<${Line} n="music" text=${b.title || '音訊'} />` : null), video: (b) => (src(b) ? html`<${Line} n="video" text=${b.title || (b.url && host(b.url)) || '影片'} />` : null),
  file: (b) => (b.name ? html`<${Line} n="paperclip" text=${b.name} />` : null), embed: (b) => (b.url ? html`<${Line} n="link" text=${b.title || host(b.url)} />` : null),
  code: (b) => (b.content?.trim() ? html`<pre class="bv-code">${head(b.content)}</pre>` : null), math: (b) => { if (!b.content?.trim()) return null; try { return html`<div class="bv-tex" dangerouslySetInnerHTML=${{ __html: texToMathML(b.content, { display: true }) }} />`; } catch { return html`<pre class="bv-code">${head(b.content, 2)}</pre>`; } },
  table: (b) => { const rows = (b.rows || []).filter((r) => r.some(Boolean)).slice(0, 4); return rows.length ? html`<table class=${b.header ? 'bv-tb has-head' : 'bv-tb'}><tbody>${rows.map((r, i) => html`<tr key=${i}>${r.slice(0, 3).map((c, j) => html`<td key=${j}>${inlineText(c)}</td>`)}</tr>`)}</tbody></table>` : null; },
  ref: (b) => { const o = named(b.to); return o ? html`<${Line} n=${iconOf(o)} text=${titleOf(o)} />` : null; }, synced: (b) => { const o = named(b.to), i = (o?.blocks || []).findIndex((x) => x.id === b.blockId); return i >= 0 ? html`<p class="bv-t">${blocksToText([{ ...o.blocks[i], indent: 0 }]).slice(0, 200)}</p>` : null; },
  dataview: (b) => { const s = b.source || {}, c = named(s.collectionId); return c || s.kind ? html`<${Line} n="table-2" text=${c ? titleOf(c) : kindInfo(s.kind).name} />` : null; }, chart: (b) => (b.data && (b.data.length || !Array.isArray(b.data)) ? html`<${Line} n="chart-column" text=${b.title || '圖表'} />` : null),
  mindmap: (b) => (b.content?.trim() ? html`<${Line} n="network" text=${head(b.content, 1).replace(/^[\s\-*+]+/, '')} sub=${head(b.content, 5).split('\n').slice(1).map((x) => x.replace(/^[\s\-*+]+/, '')).join('、')} />` : null),
  diagram: (b) => (b.content?.trim() ? html`<${Line} n="workflow" text=${head(b.content, 3).replace(/\n/g, '　').replace(/\s*--+>\s*/g, ' → ')} />` : null),
  button: (b) => (b.label ? html`<${Line} n="mouse-pointer-click" text=${b.label} />` : null), poll: (b) => (b.question ? html`<${Line} n="vote" text=${b.question} sub=${`${(b.options || []).length} 個選項`} />` : null), form: (b) => { const o = named(b.formId); return o ? html`<${Line} n="clipboard-list" text=${titleOf(o)} />` : null; },
  timer: (b) => html`<${Line} n="timer" text=${b.label || '計時'} sub=${fmtClock(b.seconds || 300)} />`, ai: (b) => (b.result ? html`<p class="bv-t">${inlineText(head(b.result, 4).replace(/^[#>\-*\s]+/gm, '')).slice(0, 200)}</p>` : null),
  ink: (b) => html`<${Ink} b=${b} />`, model3d: (b) => (b.poster ? html`<div class="bv-pic is-3d"><${Img} id=${b.poster} /></div>` : src(b) ? html`<${Line} n="box" text=${b.name || '3D 模型'} />` : null),
  columns: (b) => html`<div class="bv-co">${(b.cols || []).map((c, i) => html`<p class="bv-t" key=${i}>${blocksToText(c.blocks || []).slice(0, 160)}</p>`)}</div>`
};
for (const t of ['terminal', 'json', 'raw', 'calc']) DRAW[t] = DRAW.code;
export const Mini = ({ b }) => DRAW[b.type]?.(b) || null;
