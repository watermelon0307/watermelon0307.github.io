// Markdown 筆記：左邊原始碼、右邊成品，捲動時兩邊對得上；窄的時候用上面的「編輯／預覽」切換，停在同一個地方。
// 原始碼照你打的存，區塊只是給搜尋、連結、匯出用的一份。
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Seg, Tools, useSize, pickFiles, cx } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { mdToBlocks, blocksToMd } from '../../../fmt/md.mjs';
import { BlockView } from '../../../editor/index.mjs';
import { CodeArea } from '../../../editor/blocks/code.mjs';
import { useWide, useFill } from './kit.mjs';
import { tiesOf, follow, keepSame } from './pair.mjs';

const mdOf = (blocks) => blocksToMd({ title: '', blocks: blocks || [] }).trim(), WAIT = 350, SPLIT = 592;       // 那一欄有 640 就左右對照；扣掉兩旁各 24 的留白
export default function Markdown({ note, save, apiRef, readOnly, narrow }) {
  const box = useRef(), ta = useRef(), left = useRef(), view = useRef(), dim = useSize(box), h = useFill(box, { min: 360 }), split = (dim?.width || dim?.w || 0) >= SPLIT, [mode, setMode] = useState(readOnly ? 'read' : 'write'), mine = useRef(null), timer = useRef(0); useWide(box, 1280);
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
  const last = useRef(null), doc = useMemo(() => (last.current = keepSame(mdToBlocks(src, { keepTitle: true, segments: true }), last.current)), [src]), ties = useMemo(() => tiesOf(doc, src), [doc]);
  // 手指或滑鼠在哪一邊，另一邊就跟著捲；被帶著捲的那一邊不會再反過來拉
  const lead = useRef(0), frame = useRef(0), pair = (side) => { if (left.current && view.current) follow(left.current, view.current, ties, side); };
  const side = (n) => { const on = () => { lead.current = n; }; return { onPointerEnter: on, onPointerDown: on, onWheel: on, onTouchStart: on, onFocusIn: on, onKeyDown: on, onScroll: () => { if (lead.current !== n || frame.current) return; frame.current = requestAnimationFrame(() => { frame.current = 0; pair(n); }); } }; };
  const show = (v) => { flush(); if (v === 'read') { lead.current = 0; ta.current?.blur(); } setMode(v); };
  // 表格、圖、公式捲到附近才畫出來，高度會再變一次：變了就重新對齊
  useLayoutEffect(() => { const body = view.current?.firstElementChild; if (!body) return undefined; const ro = new ResizeObserver(() => pair(lead.current)); ro.observe(body); pair(0); return () => ro.disconnect(); }, [mode, split]);
  if (readOnly) return html`<div ref=${box}><${BlockView} blocks=${doc.blocks} noteId=${note.id} /></div>`;
  const writing = split || mode === 'write';
  return html`<div class="ntty-md"><header>${writing && html`<${Tools} items=${items} label="Markdown 工具" />`}<span />${!split && html`<${Seg} size="s" value=${mode} onChange=${show} label="編輯或預覽" options=${[{ v: 'write', label: '編輯' }, { v: 'read', label: '預覽' }]} />`}</header>
    <div ref=${box} class=${cx('ntty-full ntty-md-b', split && 'is-split')} style=${{ height: h + 'px' }}><div class=${cx('ntty-md-s', !writing && 'is-away')} ref=${left} inert=${!writing} ...${side(0)}><${CodeArea} value=${src} lang="md" wrap enter=${false} areaRef=${ta} label="Markdown 原始碼" placeholder=${'# 標題\n\n直接打 Markdown'} onInput=${type} /></div>
      ${(split || mode === 'read') && html`<div class="ntty-md-v" ref=${view} ...${side(1)}><${BlockView} blocks=${doc.blocks} noteId=${note.id} /></div>`}</div></div>`;
}
/** 存著的原始碼還對得上區塊就用它，不然就從區塊重新寫一份 */
function source(note) { const md = note.markdown || '', bs = note.blocks || []; if (!bs.some((b) => b.type !== 'paragraph' || (b.content || '').trim())) return md; return md && mdOf(mdToBlocks(md, { keepTitle: true }).blocks) === mdOf(bs) ? md : mdOf(bs); }
