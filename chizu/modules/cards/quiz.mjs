// 測驗畫面：一次一題，答完馬上知道對不對；最後列出錯的。知識卡、詞庫、學院共用。
//   <Quiz questions onWrong onRight onClose onAgain note />　　題目用 quiz-logic.mjs 的 buildQuiz 做
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { useBare } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Input, isTouch, useHotkey, loadCSS, cx } from '../../core/ui.mjs';
import { play } from '../../core/sound.mjs';
import { stopSpeak } from '../../core/speech.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { plainText, checkAnswer } from './model.mjs';
import { Rich, RichLine, Say, say } from './face.mjs';
import { Compare, Tiles } from './run.mjs';
import { asked } from './quiz-logic.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Quiz({ questions, onWrong, onRight, onClose, onAgain, note }) {
  useBare(true); const [i, setI] = useState(0), [ans, setAns] = useState(null), [wrong, setWrong] = useState([]), total = asked(questions), q = questions[i], done = asked(questions.slice(0, i)) + (ans ? (q?.type === 'match' ? q.items.length : 1) : 0);
  const settle = (r) => { if (ans) return; setAns(r); play(r.ok ? 'check' : 'tap'); const bad = r.bad || (r.ok ? [] : [q.item]); bad.forEach((it) => onWrong?.(it, r)); (r.good || (r.ok ? [q.item] : [])).forEach((it) => onRight?.(it)); if (bad.length) setWrong((w) => [...w, ...bad.filter((x) => !w.includes(x))]); }, next = () => { stopSpeak(); setAns(null); setI((k) => k + 1); };
  useHotkey('enter', () => ans && next()); useHotkey('space', () => ans && next()); useHotkey('escape', onClose);
  if (!q) return html`<div class="kr in-pane kq"><header><${IconBtn} n="x" label="關閉" onClick=${onClose} /></header><main class="kq-end"><${Chizu} state=${wrong.length ? 'read' : 'happy'} size=${116} label="" /><h1>${total} 題，對了 ${total - wrong.length} 題</h1><p>${wrong.length ? note || '錯的排回今天的複習了。' : '全部都對。'}</p>
    ${wrong.length > 0 && html`<ul>${wrong.map((w, k) => html`<li key=${k}><b><${RichLine} text=${w.ask || w.term} side="q" /></b><span><${RichLine} text=${w.options?.length ? w.answer.map((x) => w.options[x]).join('、') : w.meaning} /></span></li>`)}</ul>`}<div class="kq-act"><${Btn} kind="primary" size="l" onClick=${onClose}>好</${Btn}>${wrong.length > 0 && onAgain && html`<${Btn} size="l" onClick=${() => { setI(0); setWrong([]); onAgain(wrong); }}>錯的再考一次</${Btn}>`}</div></main></div>`;
  return html`<div class="kr in-pane kq"><header><${IconBtn} n="x" label="離開測驗" onClick=${onClose} /><div class="kr-bar" role="progressbar" aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${done} aria-label="做到第幾題"><i style=${{ width: (done / total) * 100 + '%' }} /></div><span class="kr-left"><b>${Math.min(done + (ans ? 0 : 1), total)}</b> / ${total}</span></header>
    <main class="kq-main"><div key=${i} class="kq-q">${q.type === 'choice' ? html`<${Choice} q=${q} ans=${ans} onDone=${settle} />` : q.type === 'match' ? html`<${Match} q=${q} ans=${ans} onDone=${settle} />` : html`<${Write} q=${q} ans=${ans} onDone=${settle} />`}</div></main>
    <footer>${ans ? html`<${Btn} kind="primary" size="l" block onClick=${next}>${i + 1 < questions.length ? '下一題' : '看結果'}</${Btn}>` : html`<${Btn} kind="plain" block onClick=${() => settle(q.type === 'match' ? { ok: false, bad: q.items, skip: true } : { ok: false, skip: true, parts: null })}>不會，看答案</${Btn}>`}</footer></div>`;
}
const Ask = ({ q }) => html`<div class="kq-ask"><${Rich} text=${q.ask} side="q" class=${plainText(q.ask).length <= 12 ? 'is-l' : 'is-m'} />${q.ask === q.item.term && q.item.lang && html`<${Say} text=${q.item.term} lang=${q.item.lang} id="quiz" />`}</div>`;
function Choice({ q, ans, onDone }) {
  const [sel, set] = useState([]), many = q.right.length > 1, tap = (o) => { if (ans) return; if (many) return set((l) => (l.includes(o) ? l.filter((x) => x !== o) : [...l, o])); set([o]); onDone({ ok: q.right.includes(o) }); }; for (let k = 0; k < 6; k++) useHotkey(String(k + 1), () => q.options[k] && tap(q.options[k]));
  return html`<${Ask} q=${q} /><div class="kr-opts kq-opts">${q.options.map((o, k) => { const right = q.right.includes(o); return html`<button type="button" key=${k} disabled=${!!ans} class=${cx(sel.includes(o) && 'is-on', ans && (right ? 'is-ok' : sel.includes(o) ? 'is-bad' : 'is-dim'))} onClick=${() => tap(o)}><${Rich} text=${o} />${ans && (right || sel.includes(o)) && html`<${Icon} n=${right ? 'check' : 'x'} />`}</button>`; })}${many && !ans && html`<${Btn} kind="primary" disabled=${!sel.length} onClick=${() => onDone({ ok: sel.length === q.right.length && sel.every((x) => q.right.includes(x)) })}>對答案</${Btn}>`}</div>`;
}
const LATIN = /^[A-Za-zÀ-ɏ'’-]{2,12}$/;
function Write({ q, ans, onDone }) {
  const [v, set] = useState(''), ref = useRef(), word = plainText(q.right[0] || ''), tiles = q.type === 'spell' && LATIN.test(word), hear = q.type === 'dictation', check = (x) => onDone({ ...checkAnswer(x, q.right), typed: x });
  useEffect(() => { if (hear) say(q.item.term, { lang: q.item.lang, id: 'quiz' }); if (!tiles && !isTouch.value) ref.current?.focus(); }, []);
  return html`${hear ? html`<div class="kq-ask"><${Say} size="l" text=${q.item.term} lang=${q.item.lang} id="quiz" label="再聽一次" /></div>` : html`<${Ask} q=${q} />`}
    ${ans ? html`<div class="kq-ans">${ans.parts ? html`<${Compare} r=${ans} />` : html`<div class="kr-cmp"><b>${word}</b></div>`}${q.item.reading && html`<p>${q.item.reading}</p>`}${hear && html`<p>${plainText(q.item.meaning)}</p>`}</div>` : tiles ? html`<${Tiles} word=${word} onDone=${check} />` : html`<form class="kr-type" onSubmit=${(e) => { e.preventDefault(); if (v.trim()) { ref.current?.blur(); check(v); } }}><${Input} inputRef=${ref} value=${v} onInput=${set} placeholder=${hear ? '聽到什麼就打什麼' : '打出來'} aria-label="你的答案" lang=${q.item.lang || undefined} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck=${false} enterkeyhint="done" /><${Btn} kind="primary" type="submit" disabled=${!v.trim()}>對答案</${Btn}></form>`}`;
}
// 配對：左邊點一個、右邊點一個。配錯會記下來，但可以一直試到全部配完
function Match({ q, ans, onDone }) {
  const [a, setA] = useState(null), [b, setB] = useState(null), [ok, setOk] = useState([]), [no, setNo] = useState(null), miss = useRef(new Set());
  useEffect(() => { if (!a || !b) return; if (a === b) { const l = [...ok, a]; setOk(l); setA(null); setB(null); play('tap'); if (l.length === q.items.length) { const bad = q.items.filter((x) => miss.current.has(x)); setTimeout(() => onDone({ ok: !bad.length, bad, good: q.items.filter((x) => !bad.includes(x)) }), 260); } } else { miss.current.add(a); setNo([a, b]); const t = setTimeout(() => { setNo(null); setA(null); setB(null); }, 520); return () => clearTimeout(t); } }, [a, b]);
  const cell = (it, side, sel, set) => html`<button type="button" key=${side + it.id} disabled=${!!ans || ok.includes(it) || !!no} aria-pressed=${sel === it} class=${cx(sel === it && 'is-on', (ok.includes(it) || ans) && 'is-done', no?.[side === 'a' ? 0 : 1] === it && 'is-bad')} onClick=${() => set(sel === it ? null : it)}><${RichLine} text=${side === 'a' ? it.term : it.meaning} /></button>`;
  return html`<p class="kq-tip">把一樣意思的連起來</p><div class="kq-match"><div>${q.items.map((it) => cell(it, 'a', a, setA))}</div><div>${(ans ? q.items : q.right).map((it) => cell(it, 'b', b, setB))}</div></div>`;
}
