// 照好幾欄排序：先比第一個，一樣再比下一個。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Field, Select, Seg, Toggle } from '../../../core/ui.mjs';
import { colName } from '../../../calc/sheet.mjs';
import { dataBox } from '../ops.mjs';
import { nameOf } from '../session.mjs';
import { headsOf, RangeField } from './parts.mjs';

export default function Sort({ s }) {
  const [box, setBox] = useState(() => dataBox(s)), [header, setHeader] = useState(() => !!s.sheet.filtering || s.sheet.guessHeader(nameOf(dataBox(s)))), cols = useMemo(() => headsOf(s.sheet, box, header), [box, header]), [by, setBy] = useState(() => [{ col: Math.max(box.c1, Math.min(box.c2, s.sel.peek().col)), desc: false }]), edit = (i, p) => setBy(by.map((b, k) => (k === i ? { ...b, ...p } : b)));
  const run = () => s.do('排序', (x) => x.sort(nameOf(box), by.map((b) => ({ col: colName(b.col), desc: b.desc })), { header }));
  return html`<div class="ss-p"><section><${RangeField} s=${s} value=${nameOf(box)} onChange=${(_, p) => { const b = s.sheet.clip(nameOf(p.box)); setBox(b); setBy([{ col: b.c1, desc: false }]); }} /><div class="ss-p-r"><span>第一列是標題</span><${Toggle} on=${header} label="第一列是標題" onChange=${setHeader} /></div></section><section>${by.map((b, i) => html`<${Field} key=${i} label=${i ? '一樣的話，再照' : '先照'}><div class="ss-by"><${Select} label="欄位" value=${b.col} onChange=${(col) => edit(i, { col })} options=${cols.map((c) => ({ v: c.col, label: c.name }))} /><${Seg} size="s" label="方向" value=${b.desc} onChange=${(desc) => edit(i, { desc })} options=${[{ v: false, label: '小到大' }, { v: true, label: '大到小' }]} />${by.length > 1 && html`<${IconBtn} n="x" size="s" label="拿掉" onClick=${() => setBy(by.filter((_, k) => k !== i))} />`}</div></${Field}>`)}${by.length < Math.min(5, cols.length) && html`<${Btn} kind="plain" icon="plus" size="s" onClick=${() => setBy([...by, { col: (cols.find((c) => !by.some((b) => b.col === c.col)) || cols[0]).col, desc: false }])}>再加一欄</${Btn}>`}</section><section class="ss-p-f"><${Btn} kind="primary" onClick=${run}>排序</${Btn}></section></div>`;
}
