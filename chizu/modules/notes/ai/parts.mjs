// 助手面板各頁共用的零件：跑一件工作、說明現在為什麼不行、把改好的內容給人看過再換上去。
import { html, useState, useRef, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { go } from '../../../core/router.mjs';
import { Btn, Icon, Spinner, toast, loadCSS } from '../../../core/ui.mjs';
import { applyBlocks } from './extract.mjs';
import { plainError } from './engine.mjs';
import { changed } from './jobs.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 跑一件會等的事：可以停、離開畫面自動停、錯誤留在畫面上 */
export function useJob() {
  const [s, set] = useState({ state: 'idle' }), ctl = useRef();
  useEffect(() => () => ctl.current?.abort(), []);
  const run = async (fn) => {
    ctl.current?.abort(); const c = ctl.current = new AbortController(); set({ state: 'busy', text: '' });
    try { const value = await fn({ signal: c.signal, onText: (text) => !c.signal.aborted && set((o) => ({ ...o, text })), onStep: (n, all) => set((o) => ({ ...o, step: [n, all] })) }); if (c.signal.aborted) return; set({ state: 'done', value }); return value; } catch (e) { if (c.signal.aborted) return; if (e.code !== 'none') console.warn(e); set({ state: 'bad', error: plainError(e) || '停下來了' }); }
  };
  return [s, run, () => { ctl.current?.abort(); set({ state: 'idle' }); }];
}
// 「想要重新寫過的摘要，」這種半句放前面，接起來才是一句完整的話
export const Need = ({ why, children }) => why && html`<p class="ntai-need"><${Icon} n="info" /><span>${((say) => (say.endsWith('，') ? say + why.text : why.text + say))([].concat(children ?? []).join(''))}${why.to && html` <a href=${why.to} onClick=${(e) => { e.preventDefault(); go(why.to); }}>${why.go}</a>`}</span></p>`;
export const Busy = ({ s, stop, text = '芝芝在看…' }) => html`<div class="ntai-busy"><p><${Spinner} />${s.step ? `${text.replace(/…$/, '')} ${Math.min(...s.step)} / ${s.step[1]}` : text}<span class="sp" /><${Btn} kind="plain" size="s" onClick=${stop}>停</${Btn}></p>${s.text && html`<div class="ntai-stream">${s.text.slice(-1200)}</div>`}</div>`;
export const Bad = ({ s, again }) => s.state === 'bad' && html`<div class="ntai-bad" role="alert"><${Icon} n="triangle-alert" /><span>${s.error}</span>${again && html`<${Btn} size="s" onClick=${again}>再試一次</${Btn}>`}</div>`;
/** 選起來的那幾塊；沒選就是整則 */
export function scopeOf(id, api) {
  const all = store.peek(id)?.blocks || [], sel = api?.getSelection?.(), ids = sel?.text?.trim() ? sel.ids.filter((i) => all.some((b) => b.id === i)) : [];
  return ids.length && ids.length < all.length ? { ids, blocks: all.filter((b) => ids.includes(b.id)) } : { ids: null, blocks: all };
}
/** 改好的內容先給差異預覽，接受的才換上去；換之前留一個版本 */
export async function review(id, { label, ids, before, after, add }) {
  if (!add && !changed(before, after)) { toast('看過了，沒有需要改的地方。', { icon: 'circle-check-big' }); return false; }
  const { reviewEdit } = await import('../../../editor/index.mjs'), got = await reviewEdit({ title: label, before: add ? [] : before, after }); if (!got) return false;
  const all = store.peek(id).blocks || [], last = ids ? all.findIndex((b) => b.id === ids.at(-1)) : all.length - 1, first = ids ? all.findIndex((b) => b.id === ids[0]) : 0;
  const blocks = add ? [...all.slice(0, last + 1), ...got, ...all.slice(last + 1)] : [...all.slice(0, Math.max(0, first)), ...got, ...all.slice(last + 1)];
  await applyBlocks(id, blocks, label); toast(`${label}好了`, { undo: true }); return true;
}
export const jump = (id, blockId, api) => { if (api?.scrollTo && blockId) api.scrollTo(blockId); else go(`#/notes/${id}${blockId ? '?b=' + blockId : ''}`); };
