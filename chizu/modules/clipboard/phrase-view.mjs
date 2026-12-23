// 常用片語那一頁：點一下就複製，要填的欄位會先問。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Page, Btn, IconBtn, Icon, Search, Empty, menu, toast, copyText, usePress, cx } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { phrases } from './data.mjs';
import { openPhrase, fillPhrase } from './phrase-edit.mjs';

const START = [
  { icon: 'mail', title: '回信', text: '{對方稱呼} 您好，\n謝謝您的來信。{游標}\n\n{姓名} 敬上' },
  { icon: 'calendar', title: '約時間', text: '{對方稱呼} 您好，\n想跟您約{哪一天}，這個時間方便嗎？' },
  { icon: 'map-pin', title: '我的地址', text: '' }
];
/** 變數用淡底標出來，看得出哪裡會自己換 */
const Marked = ({ text }) => text.split(/(\{[^{}\n]{1,16}\})/).map((t, i) => (i % 2 ? html`<mark key=${i}>${t.slice(1, -1)}</mark>` : t));

function One({ p, done, onCopy }) {
  const more = (at) => menu(at, [{ label: '複製', icon: 'copy', run: () => onCopy(p) }, { label: '修改', icon: 'pencil-simple', run: () => openPhrase(p) }, { label: '照這個再做一個', icon: 'copy-plus', run: () => openPhrase({ title: p.title, text: p.text }) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove(p.id, { label: '刪除片語' }); toast('刪掉了', { icon: 'trash', undo: true }); } }], { title: p.title });
  const press = usePress(more, () => onCopy(p)); return html`<div class=${cx('cb-p', done && 'is-done')}><button type="button" class="cb-pb" ...${press}><b>${p.title}</b><span><${Marked} text=${p.text} /></span></button><div>${done ? html`<span class="cb-ok"><${Icon} n="check" />複製好了</span>` : html`<${IconBtn} n="pencil-simple" size="s" label=${`修改「${p.title}」`} onClick=${() => openPhrase(p)} /><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => more(e.currentTarget)} />`}</div></div>`;
}
export function Phrases({ pane, seg }) {
  const [q, setQ] = useState(''), [done, setDone] = useState(''), all = phrases(), list = q.trim() ? all.filter((p) => has([p.title, p.text], q)) : all;
  const copy = async (p) => { const r = await fillPhrase(p); if (!r) return; if (await copyText(r.text)) { setDone(p.id); setTimeout(() => setDone(''), 1500); } else toast('瀏覽器不讓複製，請自己選起來複製', { tone: 'warn' }); };
  return html`<${Page} class="cb" wide=${pane.size !== 'narrow'} title="剪貼簿" note=${all.length ? `${all.length} 個片語` : ''} actions=${all.length > 0 && html`<${Btn} kind="primary" icon="plus" onClick=${() => openPhrase()}>新的片語</${Btn}>`} tabs=${html`${seg}${all.length > 3 && html`<${Search} value=${q} onInput=${setQ} placeholder="找片語" />`}`}>
    ${list.length ? html`<div class="cb-ps">${list.map((p) => html`<${One} key=${p.id} p=${p} done=${done === p.id} onCopy=${copy} />`)}</div>` : all.length ? html`<${Empty} icon="magnifying-glass" title="沒有找到" action=${html`<${Btn} onClick=${() => setQ('')}>清掉</${Btn}>`} />`
    : html`<${Empty} icon="message-square-text" title="常打的句子存在這裡" text="日期、對方的稱呼這些會變的字，貼上時會自己換掉。" action=${html`${START.map((s) => html`<${Btn} key=${s.title} icon=${s.icon} onClick=${() => openPhrase({ title: s.title, text: s.text })}>${s.title}</${Btn}>`)}<${Btn} kind="primary" icon="plus" onClick=${() => openPhrase()}>自己寫一個</${Btn}>`} />`}</${Page}>`;
}
