// 心智圖筆記：整塊都是圖。也能切到大綱用打字的，兩邊是同一份。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Seg, IconBtn, menu, toast, useAsync, Skeleton } from '../../../core/ui.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { nameOf } from '../data.mjs';
import { useGroups, useWide, useFill, Text, blank } from './kit.mjs';

export default function Mind({ note, save, apiRef, readOnly, narrow }) {
  const box = useRef(), handle = useRef(), ta = useRef(), h = useFill(box, { min: narrow ? 420 : 460 }), [mode, setMode] = useState('map'), [G, bad, again] = useAsync(() => import('../../../graph/mind.mjs'), []); useWide(box);
  const main = (note.blocks || []).find((b) => b.type === 'mindmap'), first = useRef(null), b = main || (first.current ||= newBlock('mindmap', { content: nameOf(note) === '未命名' ? '中心主題' : nameOf(note) })), [of, put] = useGroups(note, save, ['main', 'text'], (x) => (x.id === b.id ? 'main' : 'text')), rest = of('text').filter((x) => !blank(x));
  const patch = (p, info) => put('main', [{ ...b, ...p }], info);
  useEffect(() => { apiRef.current = { focus: () => (handle.current?.focus ? handle.current.focus() : ta.current?.focus()) }; return () => { handle.current?.commit?.(); apiRef.current = null; }; }, []);
  const swap = (v) => { handle.current?.commit?.(); setMode(v); }, saveAs = (kind) => Promise.resolve(handle.current?.save?.(kind)).catch(() => toast('沒有存成功，再試一次', { tone: 'bad' }));
  return html`<div class="ntty-mind"><header><${Seg} size="s" value=${mode} onChange=${swap} label="看法" options=${[{ v: 'map', label: '圖' }, { v: 'text', label: '大綱' }]} /><span />${mode === 'map' && G && html`<${IconBtn} n="download" label="存成圖片" onClick=${(e) => menu(e.currentTarget, [{ label: 'PNG 圖片', run: () => saveAs('png') }, { label: 'SVG 向量圖', run: () => saveAs('svg') }])} />`}</header>
    <div ref=${box} class="ntty-full" style=${{ height: h + 'px' }}>${mode === 'text' ? html`<textarea ref=${ta} class="ntty-outline" readonly=${readOnly} aria-label="大綱" value=${b.content || ''} placeholder=${'中心主題\n  第一個分支\n    再往下一層'} spellcheck=${false} onKeyDown=${indent} onInput=${(e) => patch({ content: e.target.value }, { label: '改大綱', merge: 'mind' })} />`
      : bad ? html`<p class="is-dim">心智圖還沒下載到，連上網路後<button type="button" class="ntty-link" onClick=${again}>再試一次</button></p>` : !G ? html`<${Skeleton} />` : html`<${G.MindMap} value=${b.content || ''} readOnly=${readOnly} handle=${handle} title=${nameOf(note)} label="心智圖" options=${{ structure: b.structure || 'both', look: b.look || 'soft', tones: b.tones, spacing: b.spacing, textScale: b.textScale }} onOptions=${(p) => patch(p, { label: '心智圖的樣子' })} onChange=${(content) => patch({ content }, { label: '改心智圖', merge: 'mind' })} />`}</div>
    ${rest.length > 0 && html`<div class="ntty-more"><${Text} note=${note} blocks=${of('text')} readOnly=${readOnly} onChange=${(l, i) => put('text', l, i)} /></div>`}</div>`;
}
/** Tab 縮排、Shift+Tab 退回，Enter 接著同一層 */
export function indent(e) {
  const el = e.target, s = el.value, a = el.selectionStart, line = s.lastIndexOf('\n', a - 1) + 1; if (e.isComposing) return;
  const type = (t) => document.execCommand('insertText', false, t);
  if (e.key === 'Tab') { e.preventDefault(); if (!e.shiftKey) { el.setSelectionRange(line, line); type('  '); el.setSelectionRange(a + 2, a + 2); } else if (/^ {1,2}/.test(s.slice(line))) { const n = /^ {1,2}/.exec(s.slice(line))[0].length; el.setSelectionRange(line, line + n); document.execCommand('delete'); el.setSelectionRange(Math.max(line, a - n), Math.max(line, a - n)); } }
  else if (e.key === 'Enter') { const pad = /^\s*/.exec(s.slice(line, a))[0]; if (pad) { e.preventDefault(); type('\n' + pad); } }
}
