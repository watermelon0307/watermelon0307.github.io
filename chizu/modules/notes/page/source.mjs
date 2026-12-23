// Markdown 原始碼：同一則筆記，換成純文字改。內容一樣的區塊會沿用原本的編號，別則引用它的地方不會斷。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { mdToBlocks, blocksToMd } from '../../../fmt/md.mjs';
import { Btn, Area } from '../../../core/ui.mjs';
import { keepIds } from '../ops.mjs';

export function Source({ note, save, onDone }) {
  const [text, set] = useState(() => blocksToMd({ title: '', blocks: note.blocks || [] })), before = useRef(note.blocks || []), timer = useRef(0), last = useRef(text);
  const flush = () => { clearTimeout(timer.current); if (last.current === null) return; const next = keepIds(before.current, mdToBlocks(last.current, { keepTitle: true }).blocks); before.current = next; last.current = null; save({ blocks: next }, { merge: 'src:' + note.id, label: '修改原始碼' }); };
  useEffect(() => { last.current = null; return flush; }, []);
  const type = (v) => { set(v); last.current = v; clearTimeout(timer.current); timer.current = setTimeout(flush, 400); };
  return html`<div class="nt-src"><${Area} auto rows=${16} max=${100000} value=${text} onInput=${type} spellcheck=${false} aria-label="Markdown 原始碼" onKeyDown=${(e) => { if (e.key === 'Tab') { e.preventDefault(); e.target.setRangeText('  ', e.target.selectionStart, e.target.selectionEnd, 'end'); type(e.target.value); } }} /><${Btn} onClick=${() => { flush(); onDone(); }}>回到一般編輯</${Btn}></div>`;
}
