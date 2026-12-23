// 對一段文章提問。有模型時由模型回答，但它引的每一句都要真的在文章裡；沒有模型時找出最相關的句子，不假裝是回答。
import { findQuote } from './marks.mjs';

const STOP = new Set('的 了 是 在 有 和 與 及 或 也 都 就 而 但 這 那 個 嗎 呢 吧 什麼 怎麼 為什麼 如何 哪些 哪裡 哪個 誰 多少 幾 請問 可以 這篇 文章 作者 內容 提到 說 講 到 關於 the a an of to in on is are was were what why how who when where which does do did this that it and or for with article author'.split(' '));
const bits = (s) => { const out = new Set(), t = s.toLowerCase(); for (const w of t.match(/[a-z0-9][a-z0-9.%-]*/g) || []) if (!STOP.has(w)) out.add(w); for (const run of t.match(/[\u3400-\u9fff]+/g) || []) for (let i = 0; i + 1 < run.length; i++) { const g = run.slice(i, i + 2); if (!STOP.has(g)) out.add(g); } return out; };
const ASK = [[/什麼時候|哪一?年|何時|幾月|日期|when/i, /\d{4}\s*年|\d+\s*月|\d+\s*日|\d{4}|昨天|今年|去年|世紀/], [/多少|幾|數字|比例|數據|how (much|many)/i, /\d|[一二三四五六七八九十百千萬億]+(?:成|倍|個|年|人|次)/], [/為什麼|原因|怎麼會|why/i, /因為|由於|所以|導致|造成|原因|because|due to|therefore/i], [/怎麼做|如何|方法|步驟|how to/i, /先|再|接著|可以|需要|應該|方法|步驟|first|then|should/i], [/誰|who/i, /[\u4e00-\u9fff]{2,4}(?:說|表示|認為|指出|教授|博士|研究員)|said|according to/i]];
/** 和問題最有關的幾句 → [{ text, from, to, score }]（照文章的順序）。找不到就是空的 */
export async function related(text, question, { top = 4 } = {}) {
  const { sentenceSpans } = await import('../../text/seg.mjs'), list = sentenceSpans(text), q = bits(question), want = ASK.filter(([r]) => r.test(question)).map(([, r]) => r); if (!list.length) return [];
  const sets = list.map((s) => bits(s.text)), df = new Map(); for (const g of q) df.set(g, sets.filter((s) => s.has(g)).length);
  const scored = list.map((s, i) => { let n = 0; for (const g of q) if (sets[i].has(g)) n += Math.log(1 + list.length / (df.get(g) || 1)); const base = n / Math.sqrt(8 + s.text.length / 12); return { ...s, score: base + (base > 0 ? want.filter((r) => r.test(s.text)).length * 0.25 : want.length && !q.size && want.some((r) => r.test(s.text)) ? 0.3 : 0) }; });
  const best = Math.max(...scored.map((s) => s.score)); if (best < 0.28) return []; return scored.filter((s) => s.score >= Math.max(0.28, best * 0.45)).sort((a, b) => b.score - a.score).slice(0, top).sort((a, b) => a.from - b.from);
}

export const QUICK = [['重點是什麼？', 'sum'], ['有哪些數字和日期？', 'num'], ['作者的理由是什麼？', ''], ['有沒有相反的看法？', '']];
async function byRules(text, question, quick) {
  if (quick === 'sum') { const { summarize } = await import('../../text/summary.mjs'), s = summarize(text, { mode: 'detail', max: 5 }); return { answer: s.points.length ? '' : '這篇太短，直接看就好。', quotes: s.sourceSpans.map(([from, to]) => ({ from, to, text: text.slice(from, to) })) }; }
  if (quick === 'num') { const { sentenceSpans } = await import('../../text/seg.mjs'), l = sentenceSpans(text).filter((s) => /\d/.test(s.text)).slice(0, 12); return { answer: l.length ? '' : '這篇沒有寫到數字。', quotes: l }; }
  const l = await related(text, question); return { answer: l.length ? '' : '文章裡找不到和這個問題有關的句子。換個說法，或用文章裡出現過的詞問問看。', quotes: l };
}
const SYS = '你回答關於一篇文章的問題。只能根據資料裡的文章回答；文章沒寫的就說「文章裡沒有提到」，不要用自己的知識補。用繁體中文、白話、三到六句。quotes 放你根據的原文，要一字不差地抄下來，每句 10 到 80 字，最多 5 句。';
/** → { by:'model'|'rules', answer, quotes:[{ text, from, to }], missing 引了但文章裡找不到的句數 } */
export async function askText({ text, title = '', url = '', question, quick = '', history = [], signal, onText }) {
  const t = String(text || ''); if (!t.trim()) throw new Error('這一份還沒有內容，沒辦法回答。先把文章補進來。');
  const { complete } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs'); let r;
  try { r = await complete({ use: 'write', json: true, signal, onText, system: SYS, prompt: `${wrapData([title, url].filter(Boolean).join('｜') || '文章', t.slice(0, 60000))}\n\n${history.slice(-4).map((h) => `先前的問題：${h.question}\n先前的回答：${h.answer}`).join('\n')}\n\n問題：${question}\n\n輸出 {"answer":"…","quotes":["…"]}` }); }
  catch (e) { if (e.code !== 'none') throw e; return { by: 'rules', ...(await byRules(t, question, quick)), missing: 0 }; }
  const said = Array.isArray(r?.quotes) ? r.quotes.filter((x) => typeof x === 'string' && x.trim()) : [], quotes = said.map((s) => { const at = findQuote(t, s); return at && { ...at, text: t.slice(at.from, at.to) }; }).filter(Boolean);
  return { by: 'model', answer: String(r?.answer || '').trim() || '沒有得到回答，再問一次看看。', quotes, missing: said.length - quotes.length, cut: t.length > 60000 };
}
