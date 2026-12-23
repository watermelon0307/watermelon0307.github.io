// 無限畫布筆記：畫布本身是「畫布」模組的東西，這裡直接用它的編輯畫面；上面的字會抄一份在筆記裡，搜尋、匯出、芝芝都讀得到。
import { html, useEffect, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { loadCSS, IconBtn } from '../../../core/ui.mjs';
import { go } from '../../../core/router.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { Board } from '../../canvas/board.mjs';
import { docText } from '../../canvas/doc.mjs';
import { useWide, useFill } from './kit.mjs';
loadCSS(new URL('../../../canvas/canvas.css', import.meta.url).href); loadCSS(new URL('../../canvas/style.css', import.meta.url).href);

/** 畫布上的字 → 筆記的段落；只有圖和筆跡時也留一句，清單上才看得出裡面有東西 */
export const mirror = (doc) => { const l = docText(doc).split('\n').map((s) => s.trim()).filter(Boolean); return l.length ? l.map((content) => newBlock('paragraph', { content, from: 'canvas' })) : doc?.nodes?.length ? [newBlock('paragraph', { content: `畫布上有 ${doc.nodes.length} 個東西`, from: 'canvas' })] : [newBlock('paragraph')]; };
const words = (blocks) => (blocks || []).map((b) => b.content || '').join('\n');
export default function CanvasNote({ note, save, apiRef, readOnly, narrow }) {
  const box = useRef(), h = useFill(box, { min: narrow ? 440 : 480 }), made = useRef(null); useWide(box, 1600);
  // 第一次打開才建畫布；換過來的內容（note.canvas）就放上去
  const id = store.peek(note.canvasId)?.kind === 'canvas' ? note.canvasId : (made.current ||= store.create('canvas', { title: note.title || '', doc: { nodes: [], edges: [], ...(note.canvas || {}) }, mode: 'embed', count: note.canvas?.nodes?.length || 0, source: 'note', noteId: note.id }, { undo: false }).id);
  useEffect(() => { if (id !== note.canvasId) save({ canvasId: id, canvas: null }, { undo: false }); apiRef.current = { focus: () => box.current?.querySelector('.cv-surface')?.focus() }; return () => { apiRef.current = null; const c = store.peek(id); if (c && !c.doc?.nodes?.length && !store.has(note.id)) store.destroy([id]); }; }, [id]);
  const doc = store.get(id)?.doc, now = useRef(); now.current = { note, save };
  useEffect(() => { const t = setTimeout(() => { const { note: n, save: put } = now.current, blocks = mirror(doc); if (words(blocks) !== words(n.blocks)) put({ blocks }, { undo: false, label: '畫布上的字' }); }, 900); return () => clearTimeout(t); }, [doc]);
  useEffect(() => { const c = store.peek(id); if (c && note.title && c.title !== note.title) store.update(id, { title: note.title }, { undo: false }); }, [note.title]);
  return html`<div class="ntty-canvas"><div ref=${box} class="ntty-full" style=${{ height: h + 'px' }}><${Board} id=${id} embed readOnly=${readOnly} /><${IconBtn} n="maximize-2" label="用整個畫面打開" kind="soft" class="ntty-max" onClick=${() => go('#/canvas/' + id)} /></div></div>`;
}
