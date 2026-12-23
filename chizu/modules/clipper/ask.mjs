// 問這一頁：側邊的小視窗。回答下面附原文的句子，點了會捲到那裡。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Note, Spinner, sheet, toast, cx } from '../../core/ui.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { askText, QUICK } from './answer.mjs';
import { textOf } from './data.mjs';

const kept = new Map();                                                              // 這次打開期間問過的，關掉視窗再開還在
function Ask({ clip, onQuote, close, first }) {
  const [list, set] = useState(kept.get(clip.id) || []), [q, setQ] = useState(''), [busy, setBusy] = useState(false), ac = useRef(), end = useRef(), ai = aiReady() && canShareWithAI(clip);
  useEffect(() => { kept.set(clip.id, list); end.current?.scrollIntoView?.({ block: 'nearest' }); }, [list, busy]); useEffect(() => { if (first) go(first); return () => ac.current?.abort(); }, []);
  async function go(question, quick = '') {
    question = question.trim(); if (!question || busy) return; setQ(''); setBusy(question); ac.current = new AbortController();
    try { const r = await askText({ text: textOf(clip), title: clip.title, url: clip.url, question, quick, history: list.filter((x) => x.by === 'model'), signal: ac.current.signal }); set((l) => [...l, { question, ...r }]); } catch (e) { if (e.name !== 'AbortError') { toast(e.message, { tone: 'bad' }); setQ(question); } } setBusy(false);
  }
  return html`<div class="cw-ask">
    <div class="cw-ask-l" aria-live="polite">${!list.length && !busy && html`<p class="cw-ask-h">${ai ? '回答只根據這一篇，會附上是哪一句。' : '還沒有連接模型，芝芝會找出文章裡最有關的句子。'}</p><div class="cz-chips">${QUICK.filter(([, k]) => ai || k).map(([t, k]) => html`<button type="button" key=${t} class="cz-chip" onClick=${() => go(t, k)}><span>${t}</span></button>`)}</div>`}
      ${list.map((x, i) => html`<section key=${i}><h3>${x.question}</h3>${x.answer && html`<p>${x.answer}</p>`}${x.by === 'rules' && x.quotes.length > 0 && html`<small>文章裡有關的句子</small>`}
        ${x.quotes.map((s) => html`<button type="button" key=${s.from} class="cw-q" onClick=${() => onQuote(s, close)}><span>${s.text}</span></button>`)}${x.missing > 0 && html`<small>另外 ${x.missing} 句引文在文章裡找不到，沒有放上來。</small>`}${x.cut && html`<small>文章很長，只看了前面六萬字。</small>`}</section>`)}
      ${busy && html`<section><h3>${busy}</h3><${Spinner} /></section>`}<i ref=${end} /></div>
    <form class="cw-ask-f" onSubmit=${(e) => { e.preventDefault(); go(q); }}><input class="cw-ask-i" value=${q} placeholder="問關於這一篇的事" aria-label="問題" enterkeyhint="send" onInput=${(e) => setQ(e.target.value)} />${busy ? html`<${IconBtn} n="square" label="停下來" onClick=${() => ac.current?.abort()} />` : html`<${IconBtn} n="arrow-up" label="送出" type="submit" disabled=${!q.trim()} onClick=${(e) => { e.preventDefault(); go(q); }} />`}</form>
  </div>`;
}
export const openAsk = (clip, { onQuote, first } = {}) => sheet(({ close }) => html`<${Ask} clip=${clip} onQuote=${onQuote} close=${close} first=${first} />`, { title: '問這一頁', side: true, cls: 'cw-ask-w' });
