// 把手寫與圖片裡的字讀出來，接在那一塊的後面。原本的圖和筆跡都留著。
// 先在這台裝置上讀；讀不了或字不對的時候，使用者自己按「請芝芝看圖」才會把圖送出去。
import { toast } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';
import { canAsk, readText as readPicture } from '../../../ocr/index.mjs';
import { unwrap } from '../../capture/unwrap.mjs';
import { inReadingOrder, readText as readInk } from '../../ink/read.mjs';

const isPic = (b) => b.type === 'image' && b.blobId, isInk = (b) => b.type === 'ink' && b.strokes?.length;
async function wordsIn(b, mode, onProgress) {
  if (isInk(b)) return readInk(inReadingOrder(b.strokes), mode === 'ai' ? { send: true } : {});
  const file = await blobs.blob(b.blobId); if (!file) throw new Error('有一張圖的檔案不見了，讀不到');
  const r = await readPicture(file, { mode, onProgress }); return r.by === 'ai' ? r.text : unwrap(r.text, r.lines);
}
/** mode 'auto' 在裝置上讀，'ai' 請芝芝看圖。only 只讀哪幾塊；old 上一次讀出來、要換掉的那幾塊 */
export async function readImages(note, api, { mode = 'auto', old = [], only } = {}) {
  const todo = (note.blocks || []).filter((b) => (isPic(b) || isInk(b)) && (!only || only.includes(b.id))); if (!todo.length) return toast('這則筆記裡沒有手寫或圖片');
  const stop = toast(todo.length > 1 ? `正在讀 ${todo.length} 張…` : '正在讀…', { ms: 180000 }), made = [], read = [], wait = [], bad = new Set(); let need = '';
  for (const b of todo) {
    try {
      const text = (await wordsIn(b, mode)).trim(); if (!text) continue; const { blocks } = mdToBlocks(text, { keepTitle: true });
      if (old.length) { api?.remove(old.splice(0)); } api?.insert(blocks, b.id); made.push(...blocks.map((x) => x.id)); read.push(b);
    } catch (e) { if (e.code === 'ask') { wait.push(b.id); need = e.message; } else bad.add(e.message); }
  }
  stop(); const pics = todo.filter(isPic).map((b) => b.id), ask = (label, o) => ({ label, run: () => readImages(note, api, { mode: 'ai', ...o }) });
  const again = mode !== 'auto' ? null : wait.length ? ask('請芝芝看圖', { only: wait }) : pics.length && (await canAsk()) ? ask(read.length ? '字不對，請芝芝看圖' : '請芝芝看圖', { only: pics, old: made }) : null;
  const why = [...(wait.length ? [read.length ? `還有 ${wait.length} 塊手寫，這台裝置不會認，要交給芝芝看圖` : need] : []), ...bad].map((t) => t.replace(/。$/, '')).join('。');
  if (read.length) return toast([todo.length > 1 ? `讀出 ${read.length} 張的文字，放在圖的下面` : '讀好了，放在圖的下面', why].filter(Boolean).join('。'), { undo: true, ms: 9000, ...(again && { action: again }) });
  return toast(why || '沒有讀到文字', { ...(bad.size && { tone: 'bad' }), ms: again ? 12000 : 7000, ...(again && { action: again }) });
}
