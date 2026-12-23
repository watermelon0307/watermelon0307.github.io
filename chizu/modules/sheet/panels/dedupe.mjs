// 刪除重複的列：挑哪幾欄一樣才算重複，先看到會刪幾列再動手。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, Check, Toggle } from '../../../core/ui.mjs';
import { dataBox, dedupe } from '../ops.mjs';
import { nameOf } from '../session.mjs';
import { headsOf } from './parts.mjs';

export default function Dedupe({ s }) {
  const rev = s.doc.rev.value, box = useMemo(() => dataBox(s), [rev]), [header, setHeader] = useState(() => !!s.sheet.filtering || s.sheet.guessHeader(nameOf(dataBox(s)))), cols = headsOf(s.sheet, box, header), [on, set] = useState(() => new Set(cols.map((c) => c.col)));
  const n = useMemo(() => { const seen = new Set(); let dup = 0; for (let r = box.r1 + (header ? 1 : 0); r <= box.r2; r++) { const k = cols.filter((c) => on.has(c.col)).map((c) => s.sheet.textAt(r, c.col)).join('\u0001'); if (!k.replace(/\u0001/g, '')) continue; if (seen.has(k)) dup++; else seen.add(k); } return dup; }, [box, on, header, rev]), flip = (c) => { const k = new Set(on); if (k.has(c)) k.delete(c); else k.add(c); set(k); };
  return html`<div class="ss-p"><section><p class="ss-p-n">${nameOf(box)}，勾起來的欄都一樣就算重複，留下第一列。</p><div class="ss-checks">${cols.map((c) => html`<button type="button" class="ss-ck" key=${c.col} role="checkbox" aria-checked=${on.has(c.col)} onClick=${() => flip(c.col)}><${Check} on=${on.has(c.col)} /><span>${c.name}</span></button>`)}</div><div class="ss-p-r"><span>第一列是標題</span><${Toggle} on=${header} label="第一列是標題" onChange=${setHeader} /></div></section><section class="ss-p-f"><${Btn} kind="primary" disabled=${!n || !on.size} onClick=${() => { dedupe(s, [...on], header); s.closePanel(); }}>${n ? `刪掉 ${n} 列` : '沒有重複的列'}</${Btn}></section></div>`;
}
