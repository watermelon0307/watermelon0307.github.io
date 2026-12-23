// 行內內容的唯讀畫面（卡片、預覽、分享、說明文字）。長相和編輯時一樣，連結點得下去。
import { html, useMemo } from '../core/lib.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { Icon } from '../core/ui/base.mjs';
import { store } from '../core/store.mjs';
import { titleOf, iconOf } from '../core/registry.mjs';
import { usePane } from '../core/router.mjs';
import { inlineTokens } from '../fmt/blocks.mjs';
import { wikiLabel } from '../fmt/inline.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import { findByTitle, routeFor } from './links.mjs';

const TAG = { bold: 'strong', italic: 'em', strike: 's', mark: 'mark', underline: 'u', sub: 'sub', sup: 'sup', kbd: 'kbd' };
export const MathView = ({ tex, display }) => { const h = useMemo(() => ({ __html: texToMathML(tex, { display }) }), [tex, display]); return html`<span class=${cx('ed-x-math', display && 'is-block')} title=${tex} dangerouslySetInnerHTML=${h} />`; };
function Wiki({ k }) {
  const o = findByTitle(k.target), pane = usePane(), live = o && store.get(o.id), to = routeFor(k), text = k.alias || (k.heading || k.block ? wikiLabel(k) : live ? titleOf(live) : k.target);
  return to ? html`<a class="ed-x ed-x-wiki" href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); pane.go(to); }}><${Icon} n=${iconOf(live || o)} />${text}</a>` : html`<span class="ed-x ed-x-wiki is-none" title="還沒有這一篇"><${Icon} n="file-text" />${text}</span>`;
}
function Tag({ k }) { const pane = usePane(), to = '#/notes?tag=' + encodeURIComponent(k.target); return html`<a class="ed-tag" href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); pane.go(to); }}>#${k.target}</a>`; }
export function draw(tokens) {
  return tokens.map((k, i) => {
    switch (k.t) {
      case 'text': return k.text;
      case 'br': return html`<br key=${i} />`;
      case 'code': return html`<code key=${i}>${k.text}</code>`;
      case 'tag': return html`<${Tag} key=${i} k=${k} />`;
      case 'math': return html`<${MathView} key=${i} tex=${k.text} display=${!!k.display} />`;
      case 'wiki': case 'embed': return html`<${Wiki} key=${i} k=${k} />`;
      case 'link': return html`<a key=${i} class="ed-a" href=${k.href} title=${k.title} target=${k.href[0] === '#' ? undefined : '_blank'} rel="noopener noreferrer" onClick=${(e) => e.stopPropagation()}>${draw(k.children)}</a>`;
      case 'color': return html`<span key=${i} class=${'ed-c c-' + k.color}>${draw(k.children)}</span>`;
      case 'bg': return html`<span key=${i} class=${'ed-bg c-' + k.color}>${draw(k.children)}</span>`;
      case 'footnote': return html`<sup key=${i} class="ed-x-footnote" title=${k.inline ? k.text : ''}>${k.inline ? '註' : k.target}</sup>`;
      case 'image': return html`<img key=${i} class="ed-x-image" src=${k.src} alt=${k.text || ''} width=${k.w} loading="lazy" />`;
      case 'blockref': return html`<span key=${i} class="ed-x ed-x-blockref"><${Icon} n="corner-down-right" />引用的段落</span>`;
      case 'comment': return null;
      case 'html': return html`<span key=${i}>${draw(k.children)}</span>`;
      default: { const T = TAG[k.t] || 'span'; return html`<${T} key=${i}>${draw(k.children || [])}</${T}>`; }
    }
  });
}
export const Inline = ({ content }) => useMemo(() => draw(inlineTokens(content)), [content]);
