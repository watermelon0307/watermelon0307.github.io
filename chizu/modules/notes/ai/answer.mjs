// 一題的回答：文字裡的 [3] 變成可以點的小標，下面列出處的原文。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { Btn, Icon, cx } from '../../../core/ui.mjs';
import { nameOf } from '../data.mjs';
export function Answer({ q, r, open, more, single }) {
  const [all, setAll] = useState(false), by = new Map(r.sources.map((s) => [s.n, s])), shown = all ? r.sources : r.sources.slice(0, r.by === 'local' ? 6 : 3);
  return html`<section class="ntai-qa"><h3>${q}</h3><div class=${cx('ntai-a', r.by === 'model' && 'is-ai')}>${r.text.split(/\n+/).filter(Boolean).map((line, i) => html`<p key=${i}>${line.split(/(\[\d+\])/).map((t, k) => { const n = /^\[(\d+)\]$/.exec(t)?.[1]; return n ? by.has(+n) ? html`<button type="button" key=${k} class="ntai-cite" aria-label=${`看第 ${n} 段`} onClick=${() => open(by.get(+n))}>${r.sources.indexOf(by.get(+n)) + 1}</button>` : null : t; })}</p>`)}</div>
    ${shown.length > 0 && html`<div class="ntai-src">${r.by === 'model' && html`<small>${shown[0].guess ? '最接近的段落' : '出處'}</small>`}${shown.map((s, i) => html`<button type="button" key=${i} onClick=${() => open(s)}><i>${i + 1}</i><span>${!single && html`<b>${s.title || nameOf(store.peek(s.noteId))}</b>`}<q>${s.text.slice(0, 160)}</q></span><${Icon} n="arrow-up-right" /></button>`)}</div>`}
    ${(more || r.sources.length > shown.length) && html`<footer>${r.sources.length > shown.length && html`<${Btn} size="s" kind="plain" onClick=${() => setAll(true)}>再看 ${r.sources.length - shown.length} 段</${Btn}>`}${more}</footer>`}</section>`;
}
