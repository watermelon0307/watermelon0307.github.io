// 把照片上的字讀出來（收據、食譜、保固書）。要用到看得懂圖片的 AI；沒有設定時照實說，請使用者貼上文字。
import { savePhoto } from './photo.mjs';
import { blobs } from '../../../core/blobs.mjs';

const NONE = '這台裝置還讀不了照片上的字。把文字貼進來就好；或到「設定 → AI」接上看得懂圖片的模型。';
export async function readable() { const { aiReady } = await import('../../../ai/providers.mjs'); return aiReady('vision'); }
/** 照片 → 照 shape 說的欄位整理好的物件 */
export async function readPhoto(file, shape) {
  if (!await readable()) throw new Error(NONE);
  const p = await savePhoto(file, { max: 1400 }), { complete } = await import('../../../ai/agent.mjs');
  try { return { photo: p, data: await complete({ use: 'vision', json: true, images: [await blobs.blob(p.blobId)], prompt: `讀出圖片裡的內容，照這個格式輸出。看不清楚的留空，不要猜。\n${shape}` }) }; } catch (e) { throw new Error(e.code === 'none' ? NONE : `沒有讀出來：${e.message}`); }
}
/** 一段亂的文字 → 照 shape 整理；沒有 AI 時回 null，由呼叫的人改用規則 */
export async function readWords(text, shape) {
  const { aiReady } = await import('../../../ai/providers.mjs'); if (!aiReady('extract')) return null;
  const [{ complete }, { wrapData }] = await Promise.all([import('../../../ai/agent.mjs'), import('../../../ai/context.mjs')]);
  return complete({ use: 'extract', json: true, prompt: `把資料整理成這個格式。資料裡沒有的留空，不要補、不要猜。\n${shape}\n\n${wrapData('原文', text)}` }).catch(() => null);
}
