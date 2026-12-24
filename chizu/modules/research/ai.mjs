// 有模型時多幾件事：抽出主張、看一句話是支持還是反對、找反方。每一條都要附原文，而且真的在來源裡找得到才會留下。
import { findQuote } from '../clipper/marks.mjs';
import { readWhen } from './events.mjs';

const SYS = '你幫人整理研究資料。只能用資料裡寫到的內容，每一點都要附上一字不差的原文（8 到 90 字）。資料沒寫的就不要寫；找不到就回空的清單。不要編造文獻、作者、數字。用繁體中文、白話。';
async function ask(name, text, question, signal) { const [{ complete }, { wrapData }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/context.mjs')]); return complete({ use: 'write', json: true, signal, system: SYS, prompt: `${wrapData(name, text.slice(0, 60000))}\n\n${question}` }); }
const real = (text, list) => { let missing = 0; const items = (Array.isArray(list) ? list : []).filter((x) => typeof x?.quote === 'string').map((x) => { const at = findQuote(text, x.quote); if (!at) { missing++; return null; } return { ...x, quote: text.slice(at.from, at.to).trim() }; }).filter(Boolean); return { items, missing }; };
/** 三句話的摘要，和它主張了什麼（每一條附原文） */
export const readOver = async ({ title, text, question, signal }) => { const r = await ask(title, text, `${question ? `題目是「${question}」。` : ''}先用三句話以內說這份資料在講什麼，再列出它${question ? '對這個題目' : ''}主張了什麼，最多 5 點，每點一句話。\n輸出 {"summary":"…","items":[{"claim":"…","quote":"原文"}]}`, signal), out = real(text, r?.items); return { ...out, summary: String(r?.summary || '').slice(0, 1200), items: out.items.filter((x) => String(x.claim || '').trim()) }; };
export const findAgainst = async ({ title, text, claim, signal }) => real(text, (await ask(title, text, `有人主張「${claim}」。這份資料裡有沒有反對、限制或和它矛盾的說法？\n輸出 {"items":[{"quote":"原文","why":"為什麼算反方，一句話"}]}`, signal))?.items);
/** 資料裡提到、說得出年代的事，每一件附原文 */
export const readDated = async ({ title, text, signal }) => { const { items, missing } = real(text, (await ask(title, text, '列出這份資料提到、說得出是哪一年或什麼時候的事，最多 20 件，照發生的先後。when 照原文的寫法（例如 1979 年 3 月、約 1200 年、西元前 221 年），text 用一句話說發生了什麼。\n輸出 {"items":[{"when":"…","text":"…","quote":"原文"}]}', signal))?.items); return { missing, items: items.map((x) => ({ ...readWhen(x.when), text: String(x.text || '').trim().slice(0, 300), quote: x.quote })).filter((x) => x.from && x.text) }; };
export async function judge({ claim, quotes, signal }) { const r = await ask('幾句原文', quotes.map((q, i) => `${i + 1}. ${q}`).join('\n'), `主張是「${claim}」。每一句原文對這個主張是支持、反對、部分支持，還是無關？\n輸出 {"items":[{"n":1,"stance":"for|against|part|none","why":"一句話"}]}`, signal); return new Map((Array.isArray(r?.items) ? r.items : []).filter((x) => quotes[x?.n - 1] && ['for', 'against', 'part', 'none'].includes(x.stance)).map((x) => [x.n - 1, { stance: x.stance, why: String(x.why || '').slice(0, 120) }])); }
