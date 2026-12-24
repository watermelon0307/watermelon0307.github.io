// 從一段文字或筆記整理出卡片。有模型就請模型，沒有就用本機的規則（只從原文挑，不會編）。
import { complete, aiReady } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { clozeFrom, quizFrom } from '../../text/cards.mjs';
import { extractFacts } from '../../text/facts.mjs';
import { checkSpec, frontKey, hasCloze } from './model.mjs';
import { readTable, toSpecs, guessRoles } from './table.mjs';

export const sourceText = (o) => { const t = kindInfo(o.kind)?.text?.(o) || ''; return o.title && t.startsWith(o.title) ? t.slice(o.title.length).trim() : t; };
const MAX = 12000;
const SYSTEM = `你把資料整理成間隔複習用的記憶卡。規則：
- 只用資料裡有的內容，資料沒寫的不要補。
- 一張只問一件事，答案短到一眼就能判斷對錯，避免「是或否」和一長串清單。
- 題目單獨看也看得懂，不要寫「上文」「這段」。
- 挑真的值得記的：定義、因果、數字、差別、步驟、單字；跳過客套話和一次性的事。
- 句子適合挖空的用 cloze，把重點寫成 {{c1::答案}}；其他用 basic。
- 用資料的語言，解釋用台灣繁體中文。`;
const SHAPE = { type: 'object', properties: { cards: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', enum: ['basic', 'cloze'] }, front: { type: 'string' }, back: { type: 'string' }, text: { type: 'string', description: 'cloze 的整句' }, extra: { type: 'string', description: '補充，可以空著' } }, required: ['type'] } } }, required: ['cards'] };

// kind：mix | cloze | qa → { specs, by: 'ai'|'local', cut 太長只看了前面, why 為什麼沒用模型 }
/** 短短一則、看不出「名詞：解釋」的：標題當正面，內容當背面，至少有一張 */
const wholeSpec = (title, text, kind) => (title && text && kind !== 'cloze' && text.length <= 300 ? [{ type: 'basic', front: title, back: text }] : []);
export async function makeSpecs(text, { count = 12, kind = 'mix', title = '', signal, onText } = {}) {
  const src = String(text || '').trim(), cut = src.length > MAX, part = src.slice(0, MAX); if (src.length < 8) return { specs: tidy(wholeSpec(title, src, kind), count), by: 'local', cut };
  let why = null; if (aiReady('extract')) { try { const r = await complete({ use: 'extract', system: SYSTEM, json: SHAPE, signal, onText, prompt: `最多 ${count} 張${kind === 'cloze' ? '，全部用 cloze' : kind === 'qa' ? '，全部用 basic' : ''}。\n${wrapData('要整理的內容', part)}` }); const specs = tidy((r?.cards || []).map((c) => ({ type: c.type === 'cloze' && hasCloze(c.text) ? 'cloze' : 'basic', front: c.front || '', back: c.back || '', text: c.text || '', extra: c.extra || '' })), count); if (specs.length) return { specs, by: 'ai', cut }; } catch (e) { if (e.name === 'AbortError') throw e; why = e.code === 'none' ? null : e.message; } }
  const found = localSpecs(part, { count, kind }); return { specs: found.length ? found : tidy(wholeSpec(title, part, kind), count), by: 'local', cut, why };
}
export function localSpecs(text, { count = 12, kind = 'mix' } = {}) {
  const table = kind !== 'cloze' && readTable(text), pairs = table && table.rows.length > 1 && table.cols >= 2 ? toSpecs(table, guessRoles(table)).specs : [], facts = kind === 'cloze' ? [] : extractFacts(text).filter((f) => f.term && f.definition).map((f) => ({ type: 'basic', front: f.term, back: f.definition })), blanks = kind === 'qa' ? [] : clozeFrom(text, { max: count }).filter((c) => c.answer && c.q.includes('____')).map((c) => ({ type: 'cloze', text: c.q.replace('____', `{{c1::${c.answer}}}`), extra: '' }));
  const quiz = kind === 'cloze' ? [] : quizFrom(text, { count: Math.ceil(count / 2), types: ['choice'] }).filter((q) => q.options?.length > 2).map((q) => ({ type: 'choice', front: q.q, options: q.options, answer: [Math.max(0, q.options.indexOf(q.answer))], back: q.answer }));
  const mix = [], lists = [[...pairs, ...facts], blanks, quiz]; for (let i = 0; mix.length < count * 2 && lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) mix.push(l[i]); return tidy(mix, count);
}
const tidy = (list, count) => { const seen = new Set(); return list.filter((s) => { if (checkSpec(s)) return false; const k = frontKey(s.type === 'cloze' ? s.text : s.front); return !seen.has(k) && seen.add(k); }).slice(0, count); };
