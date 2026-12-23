// 對筆記提問：一則或全部。回答一定附出處；沒有模型時就把最接近的段落找出來，不裝懂。
import { store } from '../../../core/store.mjs';
import { search } from '../../../core/search.mjs';
import { canShareWithAI } from '../../../core/registry.mjs';
import { complete } from '../../../ai/agent.mjs';
import { wrapData } from '../../../ai/context.mjs';
import { nameOf, plain, wordsIn, insideOf } from '../data.mjs';
import { flat, passagesFor } from './logic.mjs';
import { whyNot } from './engine.mjs';

const RULES = '只根據資料回答，用繁體中文（台灣用語），先講答案再補充，不要超過六句。每一句用到的地方在句尾標出段落編號，寫成 [3]。資料裡沒有就直接說「筆記裡沒有寫到」，不要猜。';
const textOf = (b) => wordsIn(b).map(plain).join(' ').trim();
/** 回答裡的 [3] → 出處；沒標的附上最接近的兩段 */
function sourcesIn(text, list) { const n = [...new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]))].filter((i) => list[i - 1]); return n.map((i) => ({ n: i, ...list[i - 1] })); }
export async function askNote(note, blocks, question, { onText, signal, history = [] } = {}) {
  const all = flat(blocks).map((b) => ({ noteId: note.id, blockId: b.id, text: textOf(b) })).filter((x) => x.text), near = passagesFor(question, blocks).map((p) => ({ noteId: note.id, blockId: p.block.id, text: textOf(p.block) })), why = whyNot(note, 'extract');
  if (!all.length) return { text: '這則筆記還是空的，寫一點內容再問。', sources: [], by: 'none' };
  if (why) return { text: near.length ? '這幾段最接近：' : '這則筆記裡找不到相關的段落。', sources: near.map((x, i) => ({ n: i + 1, ...x })), by: 'local', why };
  // 太長時先挑相關的段落，順序照原文
  let list = all; if (all.reduce((n, x) => n + x.text.length, 0) > 20000) { const pick = new Set(passagesFor(question, blocks, 40).map((p) => p.block.id)); list = all.filter((x) => pick.has(x.blockId)); if (!list.length) list = all.slice(0, 80); }
  const text = await complete({ use: 'extract', signal, onText, system: RULES, prompt: `${history.length ? '前面聊過：\n' + history.slice(-3).map((h) => `問：${h.q}\n答：${h.a}`).join('\n') + '\n\n' : ''}問題：${question}\n\n${wrapData('筆記：' + nameOf(note), list.map((x, i) => `[${i + 1}] ${x.text}`).join('\n').slice(0, 24000))}` });
  const sources = sourcesIn(text, list); return { text, sources: sources.length ? sources : near.slice(0, 2).map((x) => ({ n: list.findIndex((y) => y.blockId === x.blockId) + 1 || 1, ...x, guess: true })), by: 'model' };
}
/** 跨筆記問答。folderId 只問那個資料夾 */
export async function askNotes(question, { folderId, limit = 8, onText, signal } = {}) {
  const q = String(question || '').trim(); if (!q) throw new Error('想問什麼？');
  const why = whyNot(null, 'extract'), inside = folderId ? insideOf(folderId) : null, ok = (o) => o.kind === 'note' && !o.sealed && (!inside || inside.has(o.folderId)) && (why || canShareWithAI(o));
  const hits = await search(q, { kinds: ['note'], limit: limit * 2, forAI: !why, filter: ok }), notes = hits.map((h) => store.peek(h.id) || h.object).filter(Boolean).slice(0, limit);
  // 整句搜不到時（口語的問法），改用段落的相似度掃一次
  if (notes.length < 3) for (const n of store.all('note').filter(ok).slice(0, 1500)) { if (notes.length >= limit) break; if (!notes.includes(n) && passagesFor(q, n.blocks, 1)[0]?.score > .8) notes.push(n); }
  const list = notes.flatMap((n) => passagesFor(q, n.blocks, 4).map((p) => ({ noteId: n.id, title: nameOf(n), blockId: p.block.id, text: textOf(p.block), score: p.score }))).sort((a, b) => b.score - a.score).slice(0, 24);
  if (!list.length) return { text: '筆記裡找不到相關的內容。換個說法，或先寫一則。', sources: [], by: 'none', why };
  if (why) return { text: `在 ${new Set(list.map((x) => x.noteId)).size} 則筆記裡找到最接近的段落：`, sources: list.slice(0, 6).map((x, i) => ({ n: i + 1, ...x })), by: 'local', why };
  const text = await complete({ use: 'extract', signal, onText, system: RULES, prompt: `問題：${q}\n\n${wrapData('使用者的筆記', list.map((x, i) => `[${i + 1}]《${x.title}》${x.text.slice(0, 1200)}`).join('\n').slice(0, 24000))}` });
  const s = sourcesIn(text, list); return { text, sources: s.length ? s : list.slice(0, 3).map((x, i) => ({ n: i + 1, ...x, guess: true })), by: 'model' };
}
