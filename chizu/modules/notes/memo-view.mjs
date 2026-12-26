// 筆記左邊的「備忘錄」：餘溫備忘錄的清單。點一則到備忘錄那一頁寫，回來還在這裡
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Page, IconBtn, Icon, Btn, Input, Search, Empty, List, toast, menu, usePress } from '../../core/ui.mjs';
import { fmtRelDay, ymd } from '../../core/time.mjs';
import { memos, readMemos, addMemo, binMemo, openMemo, copyMemo } from './memo.mjs';

const safe = (fn) => { try { return fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
const bin = (n) => safe(() => { binMemo(n.id); toast(`「${n.title}」移到備忘錄的垃圾桶`, { action: { label: '復原', run: () => safe(() => binMemo(n.id, false)) } }); });

function Memo({ n, open }) {
  const copy = () => safe(() => { const r = copyMemo(n.id); toast(r.left ? `存成筆記了，${r.left} 個附件留在備忘錄` : '存成筆記了', { action: { label: '打開', run: () => open(r.o) } }); });
  const press = usePress((e) => menu(e, [{ label: '打開', icon: 'square-pen', run: () => openMemo(n.id) }, { label: '存成筆記', icon: 'note', run: copy }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => bin(n) }], { title: n.title }), () => openMemo(n.id));
  return html`<div class="nt-row" role="button" tabindex="0" ...${press} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); openMemo(n.id); } }}>
    <div class="nt-tx"><b>${n.pin && html`<${Icon} n="pin" />`}<span>${n.title}</span></b><p>${n.at > 0 && html`<time>${fmtRelDay(ymd(new Date(n.at)))}</time>`}${n.todo > 0 && html`<i>${n.done}/${n.todo}</i>`}${n.text}</p></div></div>`;
}

export function MemoPage({ open, tabs, end }) {
  const { list, lock, bad } = memos.value, [q, setQ] = useState(''), [t, setT] = useState(''), hit = q.trim() ? list.filter((n) => n.all.includes(q.trim().toLowerCase())) : list;
  useEffect(readMemos, []);
  const add = (e) => { e.preventDefault(); if (t.trim() && safe(() => addMemo(t))) setT(''); };
  return html`<${Page} class="nt" title="備忘錄" tabs=${tabs} end=${end} actions=${html`<${IconBtn} n="square-pen" label="打開備忘錄" onClick=${() => openMemo()} />`}>
    <div class="nt-list">
      ${bad ? html`<${Empty} small icon="notepad" title="備忘錄要先整理一次" text="打開備忘錄後，再回來就看得到。" action=${html`<${Btn} onClick=${() => openMemo()}>打開備忘錄</${Btn}>`} />` : html`
      <form class="nt-memo" onSubmit=${add}><${Input} value=${t} onInput=${setT} placeholder="記一則備忘…" aria-label="記一則備忘" enterkeyhint="done" maxlength="2000" /><${Btn} type="submit" disabled=${!t.trim()}>記下</${Btn}></form>
      ${list.length > 5 && html`<${Search} class="nt-find" value=${q} onInput=${setQ} placeholder="在備忘錄裡找" />`}
      ${hit.length ? html`<${List}>${hit.map((n) => html`<${Memo} key=${n.id} n=${n} open=${open} />`)}</${List}>` : q ? html`<${Empty} small icon="magnifying-glass" title="沒有符合的備忘" />` : html`<${Empty} small icon="notepad" scene="blank" title="還沒有備忘" text="想到什麼，先記一句。" />`}
      ${lock > 0 && html`<button type="button" class="nt-lock" onClick=${() => openMemo()}><${Icon} n="lock" />${lock} 則上鎖，到備忘錄解鎖</button>`}`}
    </div></${Page}>`;
}
