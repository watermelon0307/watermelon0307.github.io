// 問答裡不碰資料的部分：問題的重點、內容切段落、段落排名、回答對照出處。純函式。
import { fold } from '../../text/hans.mjs';
import { termsIn } from './topics.mjs';

// 問句裡不是在講內容的字
const ASKING = /(?:請問|我想知道|幫我|告訴我|說明一下|整理一下|我(?:之前|以前|好像)?(?:有沒有)?(?:寫過|記過|說過|存過|提過|記得)?|是什麼(?:時候|意思)?|為什麼|為何|怎麼(?:樣|做|用|辦)?|如何|哪(?:一|些|裡|個|幾)?[個則天些]?|多少|幾(?:個|次|天|點)?|有沒有|什麼(?:時候|東西|地方)?|嗎|呢|吧|關於|的(?:事|話|時候))/g;
export const coreOf = (q) => { const s = String(q).replace(ASKING, ' ').replace(/[?？!！。，,、]/g, ' ').replace(/(^|\s)的|的(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > 1 ? s : String(q).trim(); };

const LONG = 420, SHORT = 90;
/** 內容切成段落：太短的併在一起，太長的切開。點了要能跳到原文，所以記著第一塊在哪 */
export function chunk(pieces) {
  const out = []; let now = null; const push = () => { if (now?.text.trim()) out.push(now); now = null; };
  for (const p of pieces) {
    if (p.text.length > LONG * 1.6) { push(); for (const s of cutLong(p.text)) out.push({ ...p, text: s }); continue; }
    const apart = p.is === 'file' || p.is === 'ocr' || p.type === 'heading' || (p.t !== undefined && now?.t !== undefined && p.t - now.t > 60);
    if (now && (apart || now.is !== p.is || now.text.length + p.text.length > LONG || now.text.length > SHORT * 3)) push();
    if (!now) now = { ...p }; else now.text += (/[。！？.!?：:]$/.test(now.text) ? ' ' : '，') + p.text;
  }
  push(); return out;
}
function cutLong(text) { const out = []; let s = ''; for (const x of text.match(/[^。！？!?\n]*[。！？!?\n]+|[^。！？!?\n]+$/g) || []) { if (s && s.length + x.length > LONG) { out.push(s); s = ''; } s += x.length > LONG * 2 ? x.slice(0, LONG * 2) : x; } if (s.trim()) out.push(s); return out; }

// 標題有多少在講這件事：問水溫，《手沖咖啡參數》要排在只是提到它的那一則前面
const about = (title, terms) => { const t = fold(title || '').toLowerCase(); if (!t) return 0; let n = 0; for (const k of terms.keys()) if (t.includes(k)) n += k.length; return Math.min(1, n / t.length) * 0.15; };
/** 段落的分數：問題裡的詞出現了哪些（少見的詞比較重要）、整串有沒有連在一起、那一則本身有多相關。share 是問題有幾成寫在裡面 */
export function rank(question, list) {
  const core = coreOf(question), terms = new Map([...termsIn(core)].map(([k]) => [k, 0])), whole = fold(core).toLowerCase().split(' ').filter((w) => w.length > 1); if (!terms.size) for (const w of whole) terms.set(w, 0);
  const docs = list.map((x) => ({ x, f: fold(`${x.title}\n${x.text}`).toLowerCase(), b: fold(x.text).toLowerCase() })); for (const k of terms.keys()) terms.set(k, Math.log(1 + (docs.length + 1) / (0.5 + docs.filter((d) => d.f.includes(k)).length)));
  const most = [...terms.values()].reduce((a, b) => a + b, 0) || 1, count = /多少|幾|什麼時候|何時|哪一?天/.test(question);
  return docs.map(({ x, f, b }) => { let s = 0; for (const [k, w] of terms) s += b.includes(k) ? w : f.includes(k) ? w * 0.85 : 0; const joined = whole.some((w) => w.length > 2 && b.includes(w)) ? 0.25 : 0; return { ...x, share: s / most, score: (s / most) * 0.8 + joined + (count && /\d|[一二三四五六七八九十兩]+(?:度|分|秒|天|週|月|年|元|塊|次|個)/.test(x.text) ? 0.14 : 0) + about(x.title, terms) + Math.min(0.2, (x.base || 0) * 0.2) }; }).sort((a, b) => b.score - a.score);
}
/** 問題裡的詞連一半都沒寫到：列得出最接近的，但不能說成找到了答案 */
export const isFar = (list) => list.length > 0 && Math.max(...list.map((x) => x.share ?? 1)) < 0.5;
export const NONE = /筆記(?:裡|中)?(?:面)?(?:並)?沒有(?:寫到|提到|相關|記)/;
/** 模型的回答拆成一句一句，對照出處：編號不存在、或內容對不上那一段的標成沒有根據 */
export function cite(text, list) {
  const out = []; for (const raw of String(text).match(/[^。！？!?\n]+(?:[。！？!?\n]+(?:\s*\[\d+\])*)?/g) || []) {
    const refs = [...new Set([...raw.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]))].filter((n) => list.some((x) => x.n === n)), s = raw.replace(/\s*\[\d+\](?:\s*[,，、])?/g, '').trim(); if (!s || /^[。，、.\-*•\s]+$/.test(s)) continue;
    const mine = [...termsIn(s).keys()], hit = refs.length ? mine.filter((k) => refs.some((n) => { const x = list.find((y) => y.n === n); return fold(`${x.title} ${x.text}`).toLowerCase().includes(k); })).length : 0;
    out.push({ text: s, refs, ok: NONE.test(s) || (refs.length > 0 && (mine.length < 2 || hit / mine.length >= 0.25)) });
  }
  return out;
}
