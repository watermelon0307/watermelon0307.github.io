// 唯讀的 Markdown 顯示：芝芝的回覆、說明、預覽用。文字還在一段段進來也能顯示。編輯內容請用區塊編輯器。
import { html, useState } from '../lib.mjs';
import { Icon } from './base.mjs';
import { cx, copyText } from './hooks.mjs';
import { store } from '../store.mjs';
import { titleOf, iconOf, routeOf } from '../registry.mjs';
import { usePane } from '../router.mjs';

const TOK = /(`+)([\s\S]+?)\1|\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]|!?\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(https?:\/\/[^\s<>（）「」【】，。、；]+)|\*\*([\s\S]+?)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|==([^=\n]+)==|\$([^$\n]+)\$|\*([^*\s][^*\n]*)\*|\\([!-/:-@[-`{-~])|\[([^\]\n]+)\]\{((?:u|c=\w+|bg=\w+)(?: (?:u|c=\w+|bg=\w+))*)\}|\(\((b_\w+)\)\)/;
// 編輯器存的寫法：[文字]{u c=顏色 bg=底色}（完整規則在 fmt/inline.mjs）
const span = (k, text, how, depth) => { const c = /(?:^| )c=(\w+)/.exec(how)?.[1], bg = /bg=(\w+)/.exec(how)?.[1], out = html`<span key=${k} class=${cx(c && 'cz-c t-' + c)} style=${/(?:^| )u(?: |$)/.test(how) ? 'text-decoration:underline' : undefined}>${inline(text, depth + 1)}</span>`; return bg ? html`<span key=${k} class=${'cz-bg t-' + bg}>${out}</span>` : out; };
const okHref = (u) => (/^(https?:|mailto:|tel:|#\/)/i.test(u) ? u : null);
// 用標題找物件（[[標題]]）；同名時取最近改過的
export function byTitle(t) { const s = t.split('#')[0].trim().toLowerCase(); let hit = null; for (const o of store.everything()) if ((o.title || '').trim().toLowerCase() === s && (!hit || o.updatedAt > hit.updatedAt)) hit = o; return hit; }
export function WikiLink({ to, text }) { const o = byTitle(to), pane = usePane(); return o ? html`<a class="cz-wl" href=${routeOf(o)} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(routeOf(o)); }}><${Icon} n=${iconOf(o)} />${text || titleOf(o)}</a>` : html`<span class="cz-wl is-none" title="還沒有這一篇">${text || to}</span>`; }
export function inline(s, depth = 0) {
  const out = []; let i = 0;
  while (s) {
    const m = depth < 5 ? TOK.exec(s) : null; if (!m) { out.push(s); break; } if (m.index) out.push(s.slice(0, m.index)); const k = i++;
    if (m[1]) out.push(html`<code key=${k}>${m[2]}</code>`);
    else if (m[3]) out.push(html`<${WikiLink} key=${k} to=${m[3]} text=${m[4]} />`);
    else if (m[6] !== undefined) { const u = okHref(m[6]); out.push(u ? html`<a key=${k} href=${u} target=${u[0] === '#' ? undefined : '_blank'} rel="noopener noreferrer">${inline(m[5] || u, depth + 1)}</a>` : m[5]); }
    else if (m[7]) out.push(html`<a key=${k} href=${m[7]} target="_blank" rel="noopener noreferrer">${m[7].replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>`);
    else if (m[8]) out.push(html`<strong key=${k}>${inline(m[8], depth + 1)}</strong>`); else if (m[9]) out.push(html`<strong key=${k}>${inline(m[9], depth + 1)}</strong>`);
    else if (m[10]) out.push(html`<s key=${k}>${inline(m[10], depth + 1)}</s>`); else if (m[11]) out.push(html`<mark key=${k}>${inline(m[11], depth + 1)}</mark>`);
    else if (m[12]) out.push(html`<code key=${k} class="is-math">${m[12]}</code>`); else if (m[14]) out.push(m[14]);
    else if (m[15]) out.push(span(k, m[15], m[16], depth)); else if (m[17]) out.push(html`<span key=${k} class="cz-wl is-none">引用的內容</span>`); else out.push(html`<em key=${k}>${inline(m[13], depth + 1)}</em>`);
    s = s.slice(m.index + m[0].length);
  }
  return out;
}
const cells = (l) => l.trim().replace(/\\\|/g, '\u0001').replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim().replace(/\u0001/g, '|'));
export function parse(text) {
  const L = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = /^\s*(```|~~~)\s*([\w+#.-]*)/.exec(l))) { const b = []; for (i++; i < L.length && !L[i].trim().startsWith(m[1]); i++) b.push(L[i]); i++; out.push({ t: 'code', lang: m[2], text: b.join('\n') }); continue; }
    if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { out.push({ t: 'h', n: m[1].length, text: m[2] }); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push({ t: 'hr' }); i++; continue; }
    if (/^\s*>/.test(l)) { const b = []; for (; i < L.length && /^\s*>/.test(L[i]); i++) b.push(L[i].replace(/^\s*>\s?/, '')); out.push({ t: 'q', list: parse(b.join('\n')) }); continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1] || '')) { const head = cells(l), rows = []; for (i += 2; i < L.length && L[i].includes('|') && L[i].trim(); i++) rows.push(cells(L[i])); out.push({ t: 'tb', head, rows }); continue; }
    if (/^\s*(?:[-*+•]|\d+[.)、])\s+/.test(l)) { const items = []; for (; i < L.length; i++) { const k = /^(\s*)([-*+•]|\d+[.)、])\s+(.*)$/.exec(L[i]); if (k) items.push({ in: Math.min(4, Math.floor(k[1].replace(/\t/g, '  ').length / 2)), num: /\d/.test(k[2]) ? parseInt(k[2], 10) : 0, text: k[3] }); else if (L[i].trim() && /^\s{2,}/.test(L[i]) && items.length) items.at(-1).text += '\n' + L[i].trim(); else break; } out.push({ t: 'ul', items }); continue; }
    const b = [l]; for (i++; i < L.length && L[i].trim() && !/^\s*(```|~~~|#{1,6}\s|>|[-*+•]\s|\d+[.)、]\s)/.test(L[i]); i++) b.push(L[i]); out.push({ t: 'p', text: b.join('\n') });
  }
  return out;
}
const br = (s) => s.split('\n').flatMap((x, i) => (i ? [html`<br />`, ...inline(x)] : inline(x)));
function Code({ lang, text }) { const [ok, set] = useState(false); return html`<div class="cz-code"><header><span>${lang || '文字'}</span><button type="button" onClick=${async () => { if (await copyText(text)) { set(true); setTimeout(() => set(false), 1500); } }}><${Icon} n=${ok ? 'check' : 'copy'} />${ok ? '已複製' : '複製'}</button></header><pre><code>${text}</code></pre></div>`; }
const Node = ({ n }) => {
  switch (n.t) {
    case 'h': { const H = 'h' + Math.min(6, n.n + 1); return html`<${H}>${inline(n.text)}</${H}>`; }
    case 'hr': return html`<hr />`;
    case 'q': return html`<blockquote>${n.list.map((x, i) => html`<${Node} key=${i} n=${x} />`)}</blockquote>`;
    case 'code': return html`<${Code} ...${n} />`;
    case 'tb': return html`<div class="cz-md-tb"><table><thead><tr>${n.head.map((c, i) => html`<th key=${i}>${inline(c)}</th>`)}</tr></thead><tbody>${n.rows.map((r, i) => html`<tr key=${i}>${n.head.map((_, k) => html`<td key=${k}>${inline(r[k] || '')}</td>`)}</tr>`)}</tbody></table></div>`;
    case 'ul': return html`<ul>${n.items.map((x, i) => { const c = /^\[( |x|X)\]\s+/.exec(x.text); return html`<li key=${i} style=${{ '--in': x.in }} class=${cx(x.num && 'is-num', c && 'is-ck', c && c[1] !== ' ' && 'is-done')}><i>${!c && x.num ? x.num + '.' : ''}</i><span>${br(c ? x.text.slice(c[0].length) : x.text)}</span></li>`; })}</ul>`;
    default: return html`<p>${br(n.text)}</p>`;
  }
};
export const Md = ({ text, live, class: c }) => html`<div class=${cx('cz-md', live && 'is-live', c)}>${parse(text).map((n, i) => html`<${Node} key=${i} n=${n} />`)}</div>`;
