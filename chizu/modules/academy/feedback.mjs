// 寫作、口語、面試共用的回饋：講得好的、可以改的句子（要引用原句）、下次練什麼。
import { html } from '../../core/lib.mjs';
import { Section } from './kit.mjs';
import { LANGS, levelName } from './bank/index.mjs';

const FORM = '輸出 { "good": ["具體做得好的地方，最多 3 點"], "fix": [{ "from": "照抄他原本的句子", "to": "改好的句子", "why": "為什麼，一句話" }], "next": ["下次可以練的事，最多 2 點"] }。用繁體中文（台灣用語）說明，語氣平實具體，不打分數、不誇大。fix 最多 6 句，只挑最值得改的；沒有錯就給空陣列。';
export function feedbackPrompt({ kind, lang, level, ask, points, topic }) {
  const name = LANGS[lang]?.name || '中文', lv = level ? `，程度大約 ${levelName(lang, level)}` : '';
  if (kind === 'write') return `你在看一位學${name}的人寫的短文${lv}。題目：${ask}。要點：${(points || []).join('；')}。看他有沒有寫到要點、文法和用字對不對。${FORM}`;
  if (kind === 'interview') return `下面是一場模擬面試的逐字稿，他面試的是「${topic}」，用${name}回答。看他的回答具不具體、有沒有回答到問題、表達清不清楚。fix 挑他回答裡可以說得更好的句子。${FORM}`;
  return `下面是一段${name}口語練習的逐字稿${lv}，情境是「${topic}」。只看「我」說的話：文法、用字、自不自然。內容可能來自語音辨識，明顯是辨識錯的字不要挑。${FORM}`;
}
/** 模型引用的句子一定要真的出現過，不然那一條不要 */
export function checkFeedback(d, text) {
  const list = (x) => (Array.isArray(x) ? x : []), s = (x) => String(x ?? '').trim(), flat = (x) => x.replace(/\s+/g, ''), body = flat(text);
  const f = { good: list(d?.good).map(s).filter(Boolean).slice(0, 3), fix: list(d?.fix).map((x) => ({ from: s(x?.from), to: s(x?.to), why: s(x?.why) })).filter((x) => x.from && x.to && x.from !== x.to && body.includes(flat(x.from))).slice(0, 6), next: list(d?.next).map(s).filter(Boolean).slice(0, 2) };
  if (!f.good.length && !f.fix.length && !f.next.length) throw new Error('模型沒有給出可以用的回饋，再試一次看看'); return f;
}
export const Feedback = ({ f }) => html`<div class="ac-fb"><p class="ac-from">由模型寫的，可能有錯，拿不準的地方問老師。</p>
  ${f.good.length > 0 && html`<${Section} title="做得好的地方"><ul>${f.good.map((x) => html`<li key=${x}>${x}</li>`)}</ul></${Section}>`}
  ${f.fix.length > 0 && html`<${Section} title="可以改的句子"><div class="ac-fix">${f.fix.map((x) => html`<div key=${x.from}><del>${x.from}</del><ins>${x.to}</ins><small>${x.why}</small></div>`)}</div></${Section}>`}
  ${f.next.length > 0 && html`<${Section} title="下次可以練"><ul>${f.next.map((x) => html`<li key=${x}>${x}</li>`)}</ul></${Section}>`}</div>`;
