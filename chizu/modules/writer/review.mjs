// 審閱：先在另一份上改，原稿不動；改完一處一處看差異，決定要不要收。留言記在那一段旁邊。
import { store } from '../../core/store.mjs';
import { toast, confirm, prompt } from '../../core/ui.mjs';
import { snapshot } from '../../core/versions.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { isLine } from './script/format.mjs';
import { countBlocks, plainOf } from './count.mjs';

/** 差異預覽看不懂劇本自己的格式：先當一般文字比，收回來再換回去 */
export async function reviewBlocks({ title, before, after, ok }) {
  const { reviewEdit } = await import('../../editor/index.mjs'), kind = new Map([...before, ...after].filter((b) => isLine(b.type)).map((b) => [b.id, b.type])), soft = (l) => (kind.size ? l.map((b) => (isLine(b.type) ? { ...b, type: 'paragraph', _s: b.type } : b)) : l);
  const got = await reviewEdit({ title, before: soft(before), after: soft(after), ok }); if (!got) return null;
  return kind.size ? got.map(({ _s, ...b }) => (_s || kind.has(b.id) ? { ...b, type: _s || kind.get(b.id) } : b)) : got;
}
export const startReview = (id) => { const p = store.peek(id); store.update(id, { review: { blocks: p.blocks, at: nowISO() } }, { label: '開始審閱' }); toast('現在改的都會變成建議，原稿不會動'); };
export async function finishReview(id) {
  const p = store.peek(id); if (!p?.review) return; const got = await reviewBlocks({ title: '建議修改', before: p.blocks, after: p.review.blocks, ok: '收下選的' });
  if (got) { await snapshot(id, '審閱前', { force: true }); store.update(id, { blocks: got, words: countBlocks(got).all, review: null }, { label: '收下建議' }); toast('改好了', { undo: true }); }
  else if (JSON.stringify(p.blocks) === JSON.stringify(p.review.blocks)) store.update(id, { review: null }, { label: '結束審閱' });
}
export async function dropReview(id) { if (await confirm({ title: '放棄這次的建議？', text: '原稿不會受影響。', ok: '放棄', danger: true })) store.update(id, { review: null }, { label: '放棄建議' }); }

/** 在選到的字旁邊留言。surface 是正在寫的那一段的編輯面 */
export async function addComment(id, surface) {
  const sel = surface?.sel, b = sel && surface.block(sel.focus.id); if (!b) { toast('先把游標放在要留言的那一段'); return null; }
  const same = sel.anchor.id === sel.focus.id, text = plainOf(b), [a, z] = [sel.anchor.off, sel.focus.off].sort((x, y) => x - y), quote = same && a !== z ? text.slice(a, z) : text.slice(0, 40), say = await prompt({ title: '留言', text: `「${quote.slice(0, 60)}」`, multiline: true, placeholder: '想問什麼、想改什麼', ok: '留言' });
  if (!say?.trim()) return null; const p = store.peek(id); store.update(id, { comments: [...(p.comments || []), { id: shortId(8), b: b.id, quote, text: say.trim(), at: nowISO(), done: false }] }, { label: '留言' }); return true;
}
export const saveComment = (id, cid, patch) => store.update(id, { comments: (store.peek(id).comments || []).map((c) => (c.id === cid ? { ...c, ...patch } : c)) }, { label: '修改留言' });
export const dropComment = (id, cid) => { store.update(id, { comments: (store.peek(id).comments || []).filter((c) => c.id !== cid) }, { label: '刪除留言' }); toast('刪掉了', { undo: true }); };
