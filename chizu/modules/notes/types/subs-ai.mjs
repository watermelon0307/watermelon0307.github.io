// 字幕交給模型：翻譯一句對一句，或整理成有時間的重點。字幕是外來的文字，一律包起來當資料。
import { newBlock } from '../../../fmt/blocks.mjs';
import { askModel } from '../ai/engine.mjs';
import { timeLink } from './kit.mjs';
const numbered = (lines, from) => lines.map((l, i) => `${from + i}\t${l.text}`).join('\n');
export async function translateLines(note, lines, to = '繁體中文（台灣用語）') {
  const out = lines.map((l) => ({ ...l })), STEP = 60;
  for (let i = 0; i < lines.length; i += STEP) { const got = await askModel(note, `把下面的字幕一句一句翻成${to}。每行是「編號、Tab、原文」。只回 JSON 物件，鍵是編號、值是譯文，不要漏掉。`, { text: numbered(lines.slice(i, i + STEP), i), json: true, use: 'extract' }); for (const [k, v] of Object.entries(got || {})) if (out[+k] && typeof v === 'string') out[+k].tr = v.trim(); }
  if (!out.some((l) => l.tr)) throw new Error('翻譯沒有成功，再試一次。'); return out;
}
/** 整理成有時間的重點。長影片分段整理，後半段才不會被漏掉 */
export async function chaptersOf(note, lines) {
  const parts = [[]]; let size = 0; for (const l of lines) { if (size > 18000) { parts.push([]); size = 0; } parts.at(-1).push(l); size += l.text.length + 6; }
  const all = []; for (const part of parts) {
    const got = await askModel(note, `下面是影片字幕，每行是「秒數、Tab、內容」。依內容分成 ${parts.length > 1 ? '2 到 5' : '3 到 8'} 段，每段給標題和 1 到 3 個重點，只寫字幕裡有的。只回 JSON：[{"t":開始秒數,"title":"","points":[""]}]`, { text: part.map((l) => `${Math.floor(l.t)}\t${l.text}`).join('\n'), json: true, use: 'extract' });
    all.push(...(Array.isArray(got) ? got : got?.chapters || []).filter((c) => c && c.title));
  }
  if (!all.length) throw new Error('沒有整理出東西，再試一次。'); return all.map((c) => ({ t: Math.max(0, +c.t || 0), title: String(c.title), points: (c.points || []).map(String) }));
}
export const chapterBlocks = (list) => list.flatMap((c) => [newBlock('heading', { level: 3, content: timeLink(c.t) + c.title }), ...c.points.map((p) => newBlock('bullet', { content: p }))]);
