// 1-3-5：今天只排一件大事、三件中的、五件小的。像寫一張今天的紙條，空格點一下就能挑。
import { html, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { Btn, menu, toast, prompt, useSort, moveIn, IconBtn } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import * as P from './plan.mjs';
import { MiniRow, short } from './list.mjs';
import { saveTasks } from './add.mjs';
import { parseLine } from './quick.mjs';

export async function pickFor(anchor, size) {
  const list = P.candidates().slice(0, 9), add = async () => { const v = (await prompt({ title: P.SIZES.find((s) => s.id === size).name, placeholder: '要做什麼', ok: '加入' }))?.trim(); if (!v) return; const p = parseLine(v), [id] = saveTasks([{ title: p.title, data: { ...p.data, start: p.data.start || (p.data.due ? null : today()) } }]); P.putSlot(id, size); };
  if (!list.length) { add(); return; } menu(anchor, [...list.map((t) => ({ label: short(t.title, 26), hint: L.dueText(t)?.text, run: () => P.putSlot(t.id, size) })), '-', { label: '寫一件新的', icon: 'plus', run: add }], { title: P.SIZES.find((s) => s.id === size).name });
}
export function autoFill() { const picks = P.suggest135(); if (!picks.length) { toast('沒有可以再排進來的了'); return; } P.applySlots(picks); toast(`排好 ${picks.length} 件，不順的可以換`, { undo: true, icon: 'list-numbers' }); }
export function Paper({ onOpen, box }) {
  const slots = P.slotsOf(), all = Object.values(slots).flat(), done = all.filter((t) => P.doneFor(t)).length, move = (t) => [...P.SIZES.filter((s) => s.id !== t.slot.size).map((s) => ({ label: s.name, run: () => P.putSlot(t.id, s.id) })), { label: '今天先不排', run: () => P.dropSlot(t.id) }];
  return html`<div class="tk-paper" ref=${box}>${P.SIZES.map((s) => html`<section key=${s.id} class=${s.id === 'big' ? 'is-bigslot' : ''}><h2>${s.name}${s.id === 'big' && !slots.big.length && html`<small>${s.hint}</small>`}</h2><div class="tk-drop" data-list=${s.id}>${slots[s.id].map((t) => html`<${MiniRow} key=${t.id} t=${t} done=${P.doneFor(t)} big=${s.id} onOpen=${onOpen} move=${move(t)} meta=${s.id === 'small' ? [] : undefined} />`)}${Array.from({ length: Math.max(0, s.max - slots[s.id].length) }, (_, i) => html`<button type="button" class="tk-slot" key=${'e' + i} data-nodrag onClick=${(e) => pickFor(e.currentTarget, s.id)}><i />${i ? '' : '挑一件'}</button>`)}</div></section>`)}
    <footer><span>${all.length ? (done === all.length ? '今天排的都做完了' : `做完 ${done}／${all.length}`) : ''}</span><${Btn} size="s" icon="magic-wand" onClick=${autoFill}>幫我排</${Btn}></footer></div>`;
}
export default function Five({ onOpen }) {
  const box = useRef(), pool = P.candidates();
  useSort(box, { skip: 'input,textarea,[data-nodrag]', onSort: ({ id, from, to, index }) => {
    if (to === 'pool') { if (from !== 'pool') P.dropSlot(id); return; } const max = P.SIZES.find((s) => s.id === to).max, now = P.slotsOf()[to];
    if (from === to) { store.tx('調整順序', () => moveIn(now, id, index).forEach((t, i) => store.update(t.id, { slot: { ...t.slot, order: i } }))); return; }
    // 滿了就跟原本那件交換，不會愈塞愈多
    if (now.length >= max) { const out = now[Math.min(index, now.length - 1)]; store.tx('換一件', () => { if (from === 'pool') store.update(out.id, { slot: null }); else store.update(out.id, { slot: { ...out.slot, size: from } }); P.putSlot(id, to, today(), out.slot.order); }); toast(from === 'pool' ? `換下「${short(out.title)}」` : '交換了', { undo: true }); return; }
    P.putSlot(id, to, today(), index);
  } });
  return html`<div class="tk-five" ref=${box}><${Paper} onOpen=${onOpen} />${html`<aside class="tk-pool"><header><h2>可以挑的</h2></header><div class="tk-drop" data-list="pool">${pool.slice(0, 14).map((t) => html`<${MiniRow} key=${t.id} t=${t} onOpen=${onOpen} hideTick move=${P.SIZES.map((s) => ({ label: s.name, run: () => P.putSlot(t.id, s.id) }))} end=${html`<${IconBtn} n="plus" size="s" label=${`把「${short(t.title)}」排進今天`} onClick=${(e) => { const at = e.currentTarget; menu(at, P.SIZES.map((s) => { const full = P.slotsOf()[s.id].length >= s.max; return { label: s.name, hint: full ? '滿了' : '', disabled: full, run: () => P.putSlot(t.id, s.id) }; }), { title: '排成' }); }} />`} />`)}${!pool.length && html`<p class="tk-none">沒有還沒排的了。</p>`}</div></aside>`}</div>`;
}
