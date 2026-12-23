// 選一個題目，把剪藏、書或筆記加進去。別的模組只要叫 pickRoom(物件)。
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Icon, sheet, toast } from '../../core/ui.mjs';
import { rooms, takeObject, statOf } from './data.mjs';
import { openRoom } from './home.mjs';

/** → 題目或 null */
export async function chooseRoom() { const list = rooms(); const r = list.length ? await sheet(({ close }) => html`<div class="rs-choose">${list.map((x) => html`<button type="button" key=${x.id} onClick=${() => close(x)}><span><b>${x.title}</b><small>${statOf(x).sources} 個來源</small></span></button>`)}<button type="button" onClick=${() => close('new')}><${Icon} n="plus" /><span><b>開一個新的題目</b></span></button></div>`, { title: '加到哪個題目', size: 's' }).done : 'new'; return r === 'new' ? (await openRoom({ stay: true })) || null : r || null; }
export async function pickRoom(o) { const { loadCSS } = await import('../../core/ui.mjs'); loadCSS(new URL('./style.css', import.meta.url).href); const r = await chooseRoom(); if (!r) return null; const x = takeObject(o, r.id); toast(x.quotes ? `加進去了，帶了 ${x.quotes} 句畫線` : x.again ? '本來就有這一份，放進題目了' : '加進去了', { undo: true, icon: 'flask', action: { label: '打開', run: () => go(`#/research/${r.id}/sources`) } }); return x.source; }
