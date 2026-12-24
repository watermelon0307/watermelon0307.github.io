// 匿名提問：不存名字、不存時間，清單的順序也打散，所以看不出是誰寫的。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store, flush } from '../../core/store.mjs';
import { Btn, IconBtn, Icon, Area, Check, Empty, Note, menu, sheet, toast, takeOut } from './kit.mjs';
import { shortId } from '../../core/id.mjs';
import { addEntry, change, edit, newAgenda } from './data.mjs';
import { agendaOf, asksOf, shuffled } from './logic.mjs';

export const addAsk = (id, text) => { const t = String(text || '').trim().slice(0, 300); if (t) edit(id, (m) => ({ asks: [...asksOf(m), { id: shortId(8), text: t, done: false }] }), '收到一個問題', { undo: false }); return !!t; };
export function Asks({ m }) {
  const list = shuffled(asksOf(m)); if (!list.length) return html`<${Empty} icon="message-circle-question" title="想問又不好開口的" text="寫在這裡。不記名字，也看不出是誰寫的。" action=${html`<${Btn} icon="pencil" onClick=${() => passAsk(m.id)}>寫一個問題</${Btn}>`} />`;
  const more = (e, a) => menu(e.currentTarget, [{ label: '排進議程', icon: 'list-plus', run: () => { edit(m.id, (x) => ({ agenda: [...agendaOf(x), ...newAgenda([{ title: a.text, minutes: 5 }])] }), '排進議程'); toast('排進議程了', { undo: true }); } }, { label: '記進紀錄', icon: 'notebook-pen', run: () => { addEntry(m.id, { type: 'note', text: `有人問：${a.text}` }); toast('記下了', { undo: true }); } }, '-', { label: '刪掉', icon: 'trash', danger: true, run: () => takeOut(m.id, 'asks', a.id, '刪掉問題') }]);
  return html`<div class="mt-asks"><${Btn} icon="pencil" onClick=${() => passAsk(m.id)}>寫一個問題</${Btn}><div class="mt-prep">${list.map((a) => html`<div key=${a.id} class=${a.done ? 'is-done' : ''}><${Check} on=${a.done} label=${`回答了：${a.text}`} onChange=${(done) => change(m.id, 'asks', a.id, { done }, done ? '回答了' : '還沒回答')} /><span>${a.text}</span><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => more(e, a)} /></div>`)}</div></div>`;
}
const passAsk = (id) => sheet(({ close }) => html`<${Pass} id=${id} close=${close} />`, { size: 'full', title: '匿名提問' });
function Pass({ id, close }) {
  // 寫進資料庫了才說「收到了」：空間不夠時 flush() 回 false，這時留在輸入畫面、照實說還沒存好。
  // held 記「已經加進會議、還沒存好」的那一題：再按送出只是再存一次，字改過就改那一題，不會變成兩題
  const [t, set] = useState(''), [sent, setSent] = useState(false), [bad, setBad] = useState(false), held = useRef(null);
  const send = async () => {
    const text = t.trim().slice(0, 300), h = held.current; if (!text) return;
    if (!h) { addAsk(id, text); held.current = { id: asksOf(store.peek(id)).at(-1)?.id, text }; } else if (h.text !== text) { change(id, 'asks', h.id, { text }, '改問題', { undo: false }); h.text = text; }
    if (await flush()) { held.current = null; setBad(false); set(''); setSent(true); } else setBad(true);
  };
  if (sent) return html`<div class="mt-pass"><span class="mt-pass-i"><${Icon} n="check" /></span><h2>收到了</h2><p>沒有留下名字。</p><${Btn} kind="primary" size="l" block onClick=${() => setSent(false)}>交給下一位</${Btn}><${Btn} block onClick=${() => close()}>寫完了</${Btn}></div>`;
  return html`<div class="mt-pass is-ask"><h2>想問什麼</h2><${Area} auto value=${t} onInput=${set} rows=${4} placeholder="直接寫，不會有名字" aria-label="想問什麼" maxlength="300" />${bad && html`<${Note} tone="bad">還沒存好，可能是這台裝置的空間不夠。問題還留在這裡，清出一點空間後再按一次「送出」。</${Note}>`}<${Btn} kind="primary" size="l" block disabled=${!t.trim()} onClick=${send}>送出</${Btn}></div>`;
}
