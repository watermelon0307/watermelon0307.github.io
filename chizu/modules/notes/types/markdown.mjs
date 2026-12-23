// Markdown 筆記：左邊原始碼、右邊成品（窄的時候切換）。原始碼照你打的存，區塊只是給搜尋、連結、匯出用的一份。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Seg, Tools, useSize, pickFiles, cx } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { mdToBlocks, blocksToMd } from '../../../fmt/md.mjs';
import { BlockView } from '../../../editor/index.mjs';
import { CodeArea } from '../../../editor/blocks/code.mjs';
import { useWide, useFill } from './kit.mjs';

const mdOf = (blocks) => blocksToMd({ title: '', blocks: blocks || [] }).trim(), WAIT = 350;
export default function Markdown({ note, save, apiRef, readOnly, narrow }) {
  const box = useRef(), ta = useRef(), view = useRef(), dim = useSize(box), h = useFill(box, { min: 360 }), split = (dim?.width || dim?.w || 0) >= 820, [mode, setMode] = useState(readOnly ? 'read' : 'write'), mine = useRef(null), timer = useRef(0); useWide(box, 1280);
  const [src, setSrc] = useState(() => source(note)), now = useRef(src); now.current = src;
  // 別的地方改了區塊（芝芝、工具、同步）：原始碼跟著換成新的
  useEffect(() => { if (note.blocks === mine.current) return; const next = source(note); if (next !== now.current) setSrc(next); mine.current = note.blocks; }, [note.blocks]);
  const flush = () => { clearTimeout(timer.current); if (!timer.current) return; timer.current = 0; const { blocks } = mdToBlocks(now.current, { keepTitle: true }); mine.current = blocks; save({ markdown: now.current, blocks }, { label: '打字', merge: 'md' + note.id }); };
  const type = (v) => { setSrc(v); now.current = v; clearTimeout(timer.current); timer.current = setTimeout(flush, WAIT); };
  useEffect(() => { apiRef.current = { focus: () => ta.current?.focus() }; return () => { flush(); apiRef.current = null; }; }, []);
  const wrap = (a, b = a, hint = '') => () => { const el = ta.current; if (!el) return; el.focus(); const s = el.selectionStart, e = el.selectionEnd, t = el.value.slice(s, e) || hint; document.execCommand('insertText', false, a + t + b); el.setSelectionRange(s + a.length, s + a.length + t.length); };
  const line = (mark) => () => { const el = ta.current; if (!el) return; el.focus(); const s = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1, had = el.value.slice(s).startsWith(mark), p = el.selectionStart; el.setSelectionRange(s, s + (had ? mark.length : 0)); if (had) document.execCommand('delete'); else document.execCommand('insertText', false, mark); const at = Math.max(s, p + (had ? -mark.length : mark.length)); el.setSelectionRange(at, at); };
  const photo = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) wrap(`![${f.name.replace(/\.[^.]+$/, '')}](blob:${await blobs.put(f, { name: f.name })})`, '')(); };
  const items = [{ icon: 'heading', label: '標題', run: line('## ') }, { icon: 'bold', label: '粗體', run: wrap('**', '**', '粗體') }, { icon: 'italic', label: '斜體', run: wrap('*', '*', '斜體') }, { icon: 'link', label: '連結', run: wrap('[', '](https://)', '文字') }, '|', { icon: 'list', label: '清單', run: line('- ') }, { icon: 'list-checks', label: '待辦', run: line('- [ ] ') }, { icon: 'quote', label: '引用', run: line('> ') }, { icon: 'code', label: '程式碼', run: wrap('```\n', '\n```', '') }, { icon: 'table', label: '表格', run: wrap('| 欄 | 欄 |\n| --- | --- |\n| ', ' |  |', '內容') }, { icon: 'image', label: '圖片', run: photo }];
  const blocks = useMemo(() => mdToBlocks(src, { keepTitle: true }).blocks, [src]), scroll = (e) => { const a = e.currentTarget, b = view.current; if (split && b && a.matches(':hover')) b.scrollTop = (a.scrollTop / Math.max(1, a.scrollHeight - a.clientHeight)) * (b.scrollHeight - b.clientHeight); };
  const out = html`<div class="ntty-md-v" ref=${view}><${BlockView} blocks=${blocks} noteId=${note.id} /></div>`;
  if (readOnly) return html`<div ref=${box}><${BlockView} blocks=${blocks} noteId=${note.id} /></div>`;
  return html`<div class="ntty-md"><header>${(split || mode === 'write') && html`<${Tools} items=${items} label="Markdown 工具" />`}<span />${!split && html`<${Seg} size="s" value=${mode} onChange=${(v) => { flush(); setMode(v); }} label="寫或看" options=${[{ v: 'write', label: '寫' }, { v: 'read', label: '看' }]} />`}</header>
    <div ref=${box} class=${cx('ntty-full ntty-md-b', split && 'is-split')} style=${{ height: h + 'px' }}>${(split || mode === 'write') && html`<div class="ntty-md-s" onScroll=${scroll}><${CodeArea} value=${src} lang="md" wrap enter=${false} areaRef=${ta} label="Markdown 原始碼" placeholder=${'# 標題\n\n直接打 Markdown'} onInput=${type} /></div>`}${(split || mode === 'read') && out}</div></div>`;
}
/** 存著的原始碼還對得上區塊就用它，不然就從區塊重新寫一份 */
function source(note) { const md = note.markdown || '', bs = note.blocks || []; if (!bs.some((b) => b.type !== 'paragraph' || (b.content || '').trim())) return md; return md && mdOf(mdToBlocks(md, { keepTitle: true }).blocks) === mdOf(bs) ? md : mdOf(bs); }
