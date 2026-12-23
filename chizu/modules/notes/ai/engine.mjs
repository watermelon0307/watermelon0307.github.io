// 把筆記交給模型之前先過這一關：上鎖的、設成不給看的、純本機模式都不送；沒有模型就說清楚怎麼打開。
import { complete, aiReady } from '../../../ai/agent.mjs';
import { wrapData } from '../../../ai/context.mjs';
import { localOnly } from '../../../ai/providers.mjs';
import { canShareWithAI } from '../../../core/registry.mjs';
import { blocksToMd, mdToBlocks } from '../../../fmt/md.mjs';
import { nameOf } from '../data.mjs';

export const MODELS = '#/agents/models', MAX = 24000;
/** 為什麼現在不能請模型幫忙；可以就回空字串。hard＝和接不接模型無關 */
export function whyNot(note, use = 'write') {
  if (note?.sealed) return { hard: true, text: '這則筆記上了鎖，芝芝看不到內容。' };
  if (note && !canShareWithAI(note)) return { hard: true, text: '這則筆記設成不給模型看。' };
  if (localOnly()) return { text: '現在是純本機模式，內容不會送出去。', to: MODELS, go: '看設定' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { text: '現在沒有網路，連上之後再試一次。' };
  if (!aiReady(use)) return { text: '要先接上一個模型。', to: MODELS, go: '去接上' };
  return null;
}
export const ready = (note, use) => !whyNot(note, use);
export const mdOf = (blocks, title = '') => blocksToMd({ title, blocks }).trim();
export const unwrap = (md) => String(md).trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1').trim();
export const toBlocksOf = (md) => mdToBlocks(unwrap(md), { keepTitle: true }).blocks;
const BASE = '你是筆記軟體裡的助手。用繁體中文（台灣用語）。只輸出要的內容，不要開場白、不要解釋。不要編造筆記裡沒有的事實、數字、引言。保留 [[筆記連結]]、#標籤、網址與原本的 Markdown 寫法。';
/** 對一則筆記做一件事。text 可以只給其中一段 */
export async function askModel(note, prompt, { blocks, text, system = '', json = false, use = 'write', onText, signal, images, provider } = {}) {
  const why = whyNot(note, use); if (why) { const e = new Error(why.text); e.code = 'none'; e.why = why; throw e; }
  const body = text ?? mdOf(blocks || note.blocks), cut = body.length > MAX;
  const data = wrapData(`筆記：${nameOf(note)}`, body.slice(0, MAX) + (cut ? '\n（後面太長，沒有放進來）' : ''));
  return complete({ use, json, signal, images, provider, onText, system: BASE + (system ? '\n' + system : ''), prompt: `${prompt}\n\n${data}` });
}
/** 很長的先分段整理，再合起來，後半段才不會被漏掉 */
export async function askLong(note, prompt, { blocks, onStep, ...opts } = {}) {
  const md = mdOf(blocks || note.blocks); if (md.length <= MAX) return askModel(note, prompt, { ...opts, text: md });
  const parts = []; for (let i = 0; i < md.length && parts.length < 8;) { let end = Math.min(md.length, i + MAX * .7); const nl = md.lastIndexOf('\n', end); if (nl > i + 4000 && end < md.length) end = nl; parts.push(md.slice(i, end)); i = end; }
  const got = []; for (const [i, p] of parts.entries()) { onStep?.(i + 1, parts.length + 1); got.push(await askModel(note, `這是一篇長筆記的第 ${i + 1} 段（共 ${parts.length} 段）。列出這一段的重點，每點一句。`, { ...opts, onText: undefined, json: false, text: p })); }
  return askModel(note, prompt, { ...opts, text: got.join('\n\n') });
}
export const plainError = (e) => (e?.name === 'AbortError' || e?.code === 'abort' ? '' : e?.why?.text || e?.message || '沒有成功，再試一次。');
