// 找重複：一組一組看，留下一則，其他的收走（別則的連結會改指到留下的那一則）。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { go } from '../../../core/router.mjs';
import { Btn, Empty, Progress, sheet, toast, cx, loadCSS } from '../../../core/ui.mjs';
import { fmtRelDay, dateOf } from '../../../core/time.mjs';
import { nameOf, previewOf, wordsOf, folderPath, homeOf } from '../data.mjs';
import { findDupes, keepOne, notDupes } from '../ops.mjs';
import { askMerge } from '../acts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
export const openDupes = () => sheet(({ close }) => html`<${Dupes} close=${close} />`, { title: '找重複的筆記', icon: 'copy', size: 'm', side: true });
function Dupes({ close }) {
  const [groups, set] = useState(null), [i, setI] = useState(0), [keep, setKeep] = useState(null);
  const load = () => findDupes().then((g) => { set(g); setI(0); }).catch((e) => { set([]); toast(e.message, { tone: 'bad' }); });
  useEffect(() => { const t = setTimeout(load, 30); return () => clearTimeout(t); }, []);
  const g = groups?.[i], notes = g ? g.ids.map((id) => store.get(id)).filter((n) => n && !n.deletedAt) : [];
  // 預設留寫得最多的那一則
  useEffect(() => { setKeep(notes.slice().sort((a, b) => wordsOf(b).length - wordsOf(a).length)[0]?.id || null); }, [g]);
  if (!groups) return html`<div class="nt-dupe"><${Progress} /><p class="cz-dim">正在比對每一則的內容…</p></div>`;
  if (!g) return html`<${Empty} icon="circle-check" title=${groups.length ? '都看完了' : '沒有重複的筆記'} text=${groups.length ? '' : '內容很像的筆記會列在這裡。'} action=${html`<${Btn} onClick=${() => close()}>好</${Btn}>`} />`;
  const next = () => setI(i + 1);
  return html`<div class="nt-dupe"><p class="cz-dim">第 ${i + 1} 組，共 ${groups.length} 組・${g.type === 'copy' ? '內容幾乎一樣' : '看起來在寫同一件事'}</p>
    ${notes.map((n) => html`<button type="button" key=${n.id} class=${cx('nt-dupe-i', keep === n.id && 'is-on')} aria-pressed=${keep === n.id} onClick=${() => setKeep(n.id)}><b>${nameOf(n)}${keep === n.id && html`<small>留這一則</small>`}</b><p>${previewOf(n)}</p><span>${fmtRelDay(dateOf(n.updatedAt))}改過・${wordsOf(n).length} 字・${folderPath(homeOf(n))}</span></button>`)}
    <div class="nt-dupe-a"><${Btn} kind="primary" block onClick=${() => { keepOne(keep, notes.map((n) => n.id)); toast('留下一則了', { undo: true }); next(); }}>留下選的，其他丟到垃圾桶</${Btn}>
      <div><${Btn} icon="git-merge" onClick=${async () => { if (await askMerge(notes.map((n) => n.id))) close(); }}>合併成一則</${Btn}><${Btn} kind="plain" onClick=${() => { notDupes(notes.map((n) => n.id)); next(); }}>不是重複</${Btn}><${Btn} kind="plain" onClick=${() => { close(); go('#/notes/' + keep); }}>打開看</${Btn}></div></div></div>`;
}
