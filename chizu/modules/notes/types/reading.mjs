// 閱讀筆記：哪本書、看到哪裡、摘下來的句子。
import { html, useState } from '../../../core/lib.mjs';
import { Btn, Seg, sheet, Area, Input, Field, Img, pickFiles, toast } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { today } from '../../../core/time.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { infoOf, blank } from './kit.mjs';

const STATE = [{ v: 'want', label: '想看' }, { v: 'reading', label: '在看' }, { v: 'done', label: '看完了' }], int = (v) => { const n = parseInt(String(v).replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? n : null; };
/** 一段摘錄：引用＋頁碼，想法放下面 */
export const excerptBlocks = ({ text, page, think }) => [newBlock('quote', { content: text.trim() + (page ? `（第 ${page} 頁）` : '') }), ...(think?.trim() ? [newBlock('paragraph', { content: think.trim() })] : [])];
function Excerpt({ page, close }) {
  const [v, set] = useState({ text: '', page: page || '', think: '' }), put = (p) => set((o) => ({ ...o, ...p }));
  return html`<div class="ntty-form"><${Field} label="書裡的話"><${Area} rows=${4} auto value=${v.text} onInput=${(text) => put({ text })} aria-label="書裡的話" /></${Field}><${Field} label="第幾頁"><${Input} value=${String(v.page)} inputmode="numeric" onInput=${(x) => put({ page: int(x) ?? '' })} aria-label="第幾頁" /></${Field}><${Field} label="我的想法"><${Area} rows=${2} value=${v.think} onInput=${(think) => put({ think })} placeholder="可以不寫" aria-label="我的想法" /></${Field}><${Btn} kind="primary" block disabled=${!v.text.trim()} onClick=${() => close(v)}>加進筆記</${Btn}></div>`;
}
export default function Reading({ note, save, api }) {
  const [info, set] = infoOf(note, save, '改書的資料'), at = info.page || 0, all = info.pages || 0, p = all ? Math.min(1, at / all) : 0;
  const cover = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) set({ cover: await blobs.put(f, { name: f.name }) }); };
  const move = (page) => { const done = all && page >= all; set({ page, ...(done && info.status !== 'done' && { status: 'done', ended: today() }), ...(!info.began && page && { began: today() }) }); if (done && info.status !== 'done') toast('看完了，記下一句最想記得的吧'); };
  const add = async () => { const v = await sheet(({ close }) => html`<${Excerpt} page=${at} close=${close} />`, { title: '加一段摘錄', size: 's' }).done; if (!v) return; const made = excerptBlocks(v), old = (note.blocks || []).filter((b, i, l) => !(blank(b) && i === l.length - 1)); save({ blocks: [...old, ...made, newBlock('paragraph')] }, { label: '加摘錄' }); if (v.page && v.page > at) move(v.page); setTimeout(() => api?.scrollTo?.(made[0].id), 120); };
  return html`<div class="ntty-book"><button type="button" class="ntty-cover" aria-label=${info.cover ? '換封面' : '放封面'} onClick=${cover}>${info.cover ? html`<${Img} id=${info.cover} alt="" />` : html`<span>${(info.book || note.title || '書').slice(0, 12)}</span>`}</button>
    <div class="ntty-book-m"><input class="is-t" value=${info.book || ''} placeholder="書名" aria-label="書名" onInput=${(e) => set({ book: e.target.value })} /><input value=${info.author || ''} placeholder="作者" aria-label="作者" onInput=${(e) => set({ author: e.target.value })} />
      <${Seg} size="s" value=${info.status || 'reading'} onChange=${(status) => set({ status, ...(status === 'done' && { ended: today(), ...(all && { page: all }) }) })} label="進度" options=${STATE} />
      <div class="ntty-pages"><span>第</span><input inputmode="numeric" value=${at || ''} placeholder="0" aria-label="看到第幾頁" onChange=${(e) => move(Math.min(all || 1e5, int(e.target.value) ?? 0))} /><span>頁，共</span><input inputmode="numeric" value=${all || ''} placeholder="幾" aria-label="一共幾頁" onChange=${(e) => set({ pages: int(e.target.value) || 0 })} /><span>頁</span>${all > 0 && html`<i style=${{ '--p': p }} aria-hidden="true" /><b>${Math.round(p * 100)}%</b>`}</div></div>
    <${Btn} size="s" icon="quote" class="ntty-book-a" onClick=${add}>加摘錄</${Btn}></div>`;
}
