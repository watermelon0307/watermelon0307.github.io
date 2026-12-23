// 互動教材：從筆記出題考自己，答完看是哪一段；也可以把題目放進筆記，答案折起來。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { quizFrom } from '../../../text/index.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { sheet, Btn, Input, Progress, Empty, Icon, toast, cx } from '../../../core/ui.mjs';
import { Chizu } from '../../../mascot/index.mjs';
import { nameOf, noteFields } from '../data.mjs';
import { joined, blockAt, blockOfQuote } from './logic.mjs';
import { askModel, whyNot } from './engine.mjs';
import { useJob, Need, Busy, Bad, jump } from './parts.mjs';

const TF = { true: '對', false: '不對' };
export function localQuiz(blocks, count = 8) { const { text, map } = joined(blocks); return quizFrom(text, { count, types: ['choice', 'truefalse', 'cloze'] }).map((q) => ({ type: q.type, q: q.q, options: q.type === 'truefalse' ? ['對', '不對'] : q.options, answer: q.type === 'truefalse' ? TF[String(q.answer)] || String(q.answer) : String(q.answer), explain: q.explain || '', blockId: blockAt(map, q.span?.[0] ?? 0)?.id })); }
async function askQuiz(note, blocks, opts) {
  const r = await askModel(note, '根據這則筆記出 6 到 10 題，確認讀的人真的懂，不要考細枝末節。輸出 JSON：[{"type":"choice","q":"題目","options":["四個選項"],"answer":"和其中一個選項一字不差","explain":"為什麼，一句話","quote":"根據哪一句"}]。', { ...opts, blocks, json: true, use: 'extract' });
  return (Array.isArray(r) ? r : r.questions || []).filter((q) => q.q && Array.isArray(q.options) && q.options.map(String).includes(String(q.answer))).map((q) => ({ type: 'choice', q: String(q.q), options: q.options.slice(0, 6).map(String), answer: String(q.answer), explain: String(q.explain || ''), blockId: blockOfQuote(blocks, q.quote)?.id }));
}
const norm = (s) => String(s).trim().toLowerCase().replace(/[\s，。、]/g, '');
function Quiz({ id, api, close }) {
  const note = store.get(id), blocks = note.blocks || [], [list, setList] = useState(() => localQuiz(blocks)), [i, setI] = useState(0), [got, setGot] = useState({}), [text, setText] = useState(''), [job, run, stop] = useJob(), why = whyNot(note, 'extract');
  const again = (l) => { setList(l); setI(0); setGot({}); setText(''); }, ai = () => run(async (o) => { const l = await askQuiz(note, blocks, o); if (!l.length) throw new Error('這次出不了題，內容可能太少。'); again(l); });
  if (job.state === 'busy') return html`<${Busy} s=${job} stop=${stop} text="芝芝在出題…" />`;
  if (!list.length) return html`<${Empty} small art=${html`<${Chizu} state="think" size=${104} label="" />`} title="內容還不夠出題" text="多寫幾句完整的說明，例如「光合作用是植物把光變成養分的過程」。" action=${why ? html`<${Btn} onClick=${close}>知道了</${Btn}>` : html`<${Btn} class="t-ai" onClick=${ai}>請芝芝出題</${Btn}>`} />`;
  const save = () => { const add = [newBlock('heading', { level: 2, content: '考考自己' }), ...list.flatMap((q) => [newBlock('toggle', { content: q.q + (q.type === 'choice' ? `（${q.options.join('／')}）` : ''), open: false }), newBlock('paragraph', { content: q.answer + (q.explain ? `——${q.explain}` : ''), indent: 1 })])]; store.update(id, noteFields({ blocks: [...(store.peek(id).blocks || []), ...add] }), { label: '加入測驗' }); toast('題目放在筆記最後面，答案折起來了', { undo: true }); close(); };
  if (i >= list.length) { const right = list.filter((q, k) => norm(got[k]) === norm(q.answer)), miss = list.filter((q, k) => norm(got[k]) !== norm(q.answer)); return html`<div class="ntai-quiz"><div class="ntai-score"><b>${right.length}</b> / ${list.length}<p>${miss.length ? '這幾題再看一次' : '都記住了'}</p></div>${miss.map((q, k) => html`<button type="button" key=${k} class="ntai-miss" onClick=${() => { close(); jump(id, q.blockId, api); }}><b>${q.q}</b><small>${q.answer}</small><${Icon} n="arrow-up-right" /></button>`)}<${Bad} s=${job} />
      <footer class="ntai-ft"><${Btn} kind="plain" onClick=${save}>把題目放進筆記</${Btn}>${!why && html`<${Btn} class="t-ai" onClick=${ai}>請芝芝再出一份</${Btn}>`}<${Btn} kind="primary" onClick=${() => again(localQuiz(blocks))}>再考一次</${Btn}></footer></div>`; }
  const q = list[i], mine = got[i], done = mine !== undefined, ok = done && norm(mine) === norm(q.answer), answer = (v) => { if (!done && String(v).trim()) setGot({ ...got, [i]: v }); };
  return html`<div class="ntai-quiz"><${Progress} value=${i} max=${list.length} label="進度" /><p class="ntai-q">${q.q}</p>
    ${q.options ? html`<div class="ntai-opts">${q.options.map((o) => html`<button type="button" key=${o} disabled=${done} class=${cx(done && norm(o) === norm(q.answer) && 'is-ok', done && o === mine && !ok && 'is-bad')} onClick=${() => answer(o)}>${o}</button>`)}</div>` : html`<${Input} key=${i} value=${done ? mine : text} onInput=${setText} disabled=${done} auto placeholder="寫下答案" onEnter=${() => answer(text)} aria-label="答案" />`}
    ${done && html`<div class=${cx('ntai-why', ok ? 'is-ok' : 'is-bad')}><${Icon} n=${ok ? 'circle-check-big' : 'circle-x'} /><div><b>${ok ? '對了' : `答案是「${q.answer}」`}</b>${q.explain && norm(q.explain) !== norm(q.answer) && html`<p>${q.explain}</p>`}</div></div>`}
    <footer class="ntai-ft">${done && q.blockId && html`<${Btn} kind="plain" onClick=${() => { close(); jump(id, q.blockId, api); }}>看原文</${Btn}>`}${done ? html`<${Btn} kind="primary" onClick=${() => { setI(i + 1); setText(''); }}>${i + 1 < list.length ? '下一題' : '看結果'}</${Btn}>` : html`${!q.options && html`<${Btn} kind="primary" disabled=${!text.trim()} onClick=${() => answer(text)}>對答案</${Btn}>`}<${Btn} kind="plain" onClick=${() => answer(q.options ? '（跳過）' : '（不知道）')}>不知道</${Btn}>`}</footer></div>`;
}
export const openQuiz = (id, api) => sheet(({ close }) => html`<${Quiz} id=${id} api=${api} close=${close} />`, { title: '考考自己', sub: nameOf(store.peek(id)), size: 's' }).done;
