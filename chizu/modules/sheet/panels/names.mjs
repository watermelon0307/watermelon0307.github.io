// 名稱：幫一塊範圍取名字，算式裡就能寫 =SUM(收入)。
import { html, useState } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Field, Input, toast } from '../../../core/ui.mjs';
import { RangeField, picked } from './parts.mjs';
import { boxText } from '../fx.mjs';

export default function Names({ s }) {
  s.doc.rev.value; s.doc.geo.value; s.cur.value; const list = [...s.book.names.values()], [name, setName] = useState(''), [range, setRange] = useState(() => picked(s)), [place, setPlace] = useState(() => ({ sheet: s.sheet, box: s.sheet.clip(s.range) })), drop = (n) => s.do('刪除名稱', (_, b) => b.setName(n, null), { whole: true });
  const add = () => { const n = name.trim(); if (!n) return void toast('先寫一個名字。', { tone: 'warn' }); if (s.do('取名字', (_, b) => b.setName(n, `='${place.sheet.name.replace(/'/g, "''")}'!${boxText(place.box, { abs: true })}`, s.sheet), { whole: true })) { setName(''); toast(`可以寫 =SUM(${n}) 了`); } };
  return html`<div class="ss-p">${list.length > 0 && html`<section><div class="ss-rows">${list.map((n) => html`<div class="ss-row" key=${n.name}><button type="button" onClick=${() => s.goTo(n.name)}><${Icon} n="tag" /><span><b>${n.name}</b><small>${n.raw.slice(1).replace(/\$/g, '')}</small></span></button>${!s.locked && html`<${IconBtn} n="trash-2" size="s" label=${`刪除「${n.name}」`} onClick=${() => drop(n.name)} />`}</div>`)}</div></section>`}${!s.locked && html`<section>${!list.length && html`<p class="ss-p-n">幫一塊範圍取名字，算式裡就能直接寫，例如 =SUM(收入)。</p>`}<${Field} label="名字"><${Input} value=${name} onInput=${setName} onEnter=${add} aria-label="名字" placeholder="收入" /></${Field}><${RangeField} s=${s} value=${range} onChange=${(t, p) => { setRange(t); setPlace(p); }} /><div class="ss-p-f"><${Btn} kind="primary" onClick=${add}>加上</${Btn}></div></section>`}</div>`;
}
