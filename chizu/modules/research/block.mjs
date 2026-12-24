// 筆記裡的「參考書目」：這則筆記引用了哪些來源，就自動排成書目，改格式、加引用都會跟著變。
import { html } from '../../core/lib.mjs';
import { defineBlock } from '../../editor/registry.mjs';
import { Btn, IconBtn, loadCSS, pickObject, menu, copyText, toast } from '../../core/ui.mjs';
import { makeCiter, asText, STYLES } from './cite/cite.mjs';
import { citedIn, citeMd } from './insert.mjs';
import { style, zhEmph } from './data.mjs';
import { Ref } from './parts.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const citer = (block, blocks) => makeCiter(citedIn(blocks), { style: block.style || style(), zhEmph: zhEmph() });
function Refs({ block, update, api, readOnly }) {
  const blocks = api.blocks(), c = citer(block, blocks), list = c.list(), now = block.style || style();
  const add = async (e) => { const s = await pickObject(e.currentTarget, { kinds: ['source'], title: '引用哪一份' }); if (!s) return; const { newBlock } = await import('../../fmt/blocks.mjs'), i = blocks.findIndex((b) => b.id === block.id); api.insert([newBlock('paragraph', { content: citeMd(s, { before: citedIn(blocks), style: now }) })], blocks[i - 1]?.id || null); };
  return html`<div class="rs-refs"><header><b>參考書目</b>${!readOnly && html`<button type="button" class="cz-link" onClick=${(e) => menu(e.currentTarget, Object.entries(STYLES).map(([v, label]) => ({ label, checked: v === now, run: () => update({ style: v }, { label: '引用格式' }) })))}>${STYLES[now]}</button><span class="sp" /><${Btn} size="s" kind="plain" icon="plus" onClick=${add}>引用一份</${Btn}>${list.length > 0 && html`<${IconBtn} n="copy" size="s" label="複製書目" onClick=${async () => { if (await copyText(list.map((r) => asText(r.parts)).join('\n'))) toast('複製好了', { icon: 'check' }); }} />`}`}</header>${list.length ? list.map((r) => html`<${Ref} key=${r.id} parts=${r.parts} bold=${r.bold} />`) : html`<p class="rs-dim">這則筆記引用來源之後，書目會自動排在這裡。</p>`}</div>`;
}
defineBlock({ type: 'refs', name: '參考書目', group: 'relate', icon: 'book-marked', keywords: '引用 文獻 書目 APA MLA cite bibliography references', text: false, make: () => ({ style: '' }), View: Refs, toText: () => '',
  still: (b, blocks) => { const list = citer(b, blocks).list(); return list.length ? [{ type: 'heading', level: 2, content: '參考書目' }, ...list.map((r) => ({ type: 'numbered', content: asText(r.parts) }))] : []; } });
