// 做考卷：一次一題，可以跳題、標記；交卷後逐題講解。練習是答一題講解一題，模擬考要交卷才看得到答案。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtDate } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Area, Btn, Empty, Icon, IconBtn, Input, Note, Seg, confirm, cx, sheet, toast, useHotkey } from './kit.mjs';
import { Dialogue, Sub } from './bits.mjs';
import { FROM, SKILLS } from './bank/index.mjs';
import { answerText, answered, givenText, isRight } from './quiz.mjs';
import { finishPaper, judgeShort, startPaper, toCards } from './data.mjs';
import { fromBank } from './paper-new.mjs';

const ABC = 'ABCDEFGH', clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, spent = (s) => (s < 60 ? `${Math.round(s)} 秒` : `${Math.floor(s / 60)} 分 ${Math.round(s % 60)} 秒`);
export const skillName = (s) => SKILLS[s]?.name || (s && s !== 'note' ? s : '內容');   // 檢討考卷時，類別是那一題考的主題

/** 做題的時間：離開這一頁或切走就停錶，十秒存一次，回來接著算 */
function useUsed(p, onUp) {
  const [used, set] = useState(p.used || 0), r = useRef(p.used || 0), up = useRef(onUp); up.current = onUp;
  useEffect(() => {
    let last = Date.now(), saved = r.current, over = false; const save = () => { if (store.peek(p.id)?.state === 'open' && r.current !== saved) { saved = r.current; store.update(p.id, { used: Math.round(r.current) }, { undo: false }); } };
    const t = setInterval(() => { const now = Date.now(); if (!document.hidden) r.current += Math.min(2, (now - last) / 1000); last = now; set(Math.floor(r.current)); if (r.current - saved >= 10) save(); if (p.minutes && r.current >= p.minutes * 60 && !over) { over = true; save(); up.current(); } }, 500);
    addEventListener('pagehide', save); return () => { clearInterval(t); removeEventListener('pagehide', save); save(); };
  }, [p.id]);
  return used;
}
function Sheet({ id, at, onPick, onEnd }) {
  const p = store.get(id), left = p.questions.filter((q) => !answered(q, p.answers[q.id])).length;
  return html`<div class="ac-ans"><div>${p.questions.map((q, i) => { const done = answered(q, p.answers[q.id]), seen = p.checked?.[q.id]; return html`<button type="button" key=${q.id} class=${cx(i === at && 'is-at', done && 'is-done', seen && (isRight(q, p.answers[q.id]) ? 'is-ok' : 'is-no'))} aria-label=${`第 ${q.no || i + 1} 題，${done ? '寫了' : '還沒寫'}${p.flags?.[q.id] ? '，有標記' : ''}`} onClick=${() => onPick(i)}>${i + 1}${p.flags?.[q.id] && html`<${Icon} n="flag" size=${12} />`}</button>`; })}</div><p>${left ? `${left} 題還沒寫` : '全部寫完了'}</p><${Btn} block kind=${left ? 'soft' : 'primary'} onClick=${onEnd}>交卷</${Btn}></div>`;
}
/** 題目本身（文章、聽力、選項）。shown：可以看答案了 */
function Question({ q, a, shown, onAnswer, onCheck, no }) {
  const pick = q.options && (q.type === 'choice' || q.type === 'truefalse');
  return html`<div class="ac-q">${q.passage && html`<article class="ac-pas" lang=${q.lang}>${q.passage.title && html`<b>${q.passage.title}</b>`}${q.passage.text.split('\n').filter(Boolean).map((t, i) => html`<p key=${i}>${t}</p>`)}</article>`}
    ${q.say && html`<${Dialogue} say=${q.say} lang=${q.lang} id=${q.id} open=${shown} />`}
    <h2 lang=${q.lang}>${no && html`<em>${no}</em>`}${q.q}</h2>
    ${pick ? html`<div class="ac-op" role="radiogroup" aria-label="選項">${q.options.map((t, i) => html`<button type="button" key=${i} role="radio" aria-checked=${a === i} disabled=${shown} class=${cx(a === i && 'is-on', shown && i === q.answer && 'is-ok', shown && a === i && i !== q.answer && 'is-no')} onClick=${() => onAnswer(i)}><i>${shown && i === q.answer ? html`<${Icon} n="check" />` : shown && a === i ? html`<${Icon} n="x" />` : ABC[i]}</i><span lang=${q.lang}>${t}</span></button>`)}</div>`
      : q.type === 'cloze' ? html`<form class="ac-fill" onSubmit=${(e) => { e.preventDefault(); onCheck?.(); }}><${Input} key=${q.id} value=${a ?? ''} disabled=${shown} onInput=${onAnswer} placeholder="填進空格的字" autocomplete="off" autocapitalize="off" />${onCheck && !shown && html`<${Btn} type="submit" disabled=${!answered(q, a)}>對答案</${Btn}>`}</form>${shown && html`<p class=${cx('ac-verdict', isRight(q, a) ? 'is-ok' : 'is-no')}>${isRight(q, a) ? '答對了' : html`答案是「${answerText(q)}」`}</p>`}`
      : html`<${Area} key=${q.id} rows=${4} value=${a?.text ?? ''} disabled=${shown} onInput=${(text) => onAnswer({ text, ok: null })} placeholder="用自己的話寫，交卷後對照參考答案" />`}</div>`;
}
export function Explain({ q }) { return (q.explain || q.zh || q.passage?.zh || q.quote) ? html`<div class="ac-why">${q.explain && html`<p>${q.explain}</p>`}${q.zh && html`<p class="is-zh">${q.zh}</p>`}${q.passage?.zh && html`<details><summary>文章翻譯</summary><p class="is-zh">${q.passage.zh}</p></details>`}${q.quote && q.quote !== q.explain && html`<blockquote>${q.quote}</blockquote>`}</div>` : null; }

function Doing({ p }) {
  const pane = usePane(), n = p.questions.length, [at, setAt] = useState(Math.min(p.at || 0, n - 1)), q = p.questions[at], a = p.answers[q.id], wide = pane.size === 'wide', top = useRef(), put = (patch) => store.update(p.id, patch, { undo: false }), busy = useRef(false);
  const shown = !!(p.instant && p.checked?.[q.id]), last = at === n - 1, flag = !!p.flags?.[q.id];
  const move = (i) => { if (i < 0 || i >= n) return; setAt(i); put({ at: i }); top.current?.scrollTo(0, 0); };
  const answer = (v) => { if (shown) return; put((d) => { d.answers = { ...d.answers, [q.id]: v }; if (p.instant && q.options) d.checked = { ...d.checked, [q.id]: true }; }); };
  const check = p.instant ? () => { if (answered(q, a)) put((d) => { d.checked = { ...d.checked, [q.id]: true }; }); } : null;
  const hand = async (late) => {
    if (busy.current) return; const left = p.questions.filter((x) => !answered(x, store.peek(p.id).answers[x.id])).length;
    if (late !== true && left && !(await confirm({ title: `還有 ${left} 題沒寫`, text: '沒寫的會算答錯。', ok: '交卷', cancel: '回去寫' }))) return;
    busy.current = true; const { fresh } = finishPaper(p.id); if (late === true) toast('時間到，已經交卷'); if (fresh.length && settings.peek('academy.cards', true)) toCards(fresh).catch((e) => toast(e.message, { tone: 'bad' }));
  };
  const used = useUsed(p, () => hand(true)), left = p.minutes ? Math.max(0, p.minutes * 60 - used) : null, grid = () => { const s = sheet(({ close }) => html`<${Sheet} id=${p.id} at=${at} onPick=${(i) => { close(); move(i); }} onEnd=${() => { close(); hand(); }} />`, { title: '作答表', size: 's' }); return s; };
  for (let i = 0; i < 5; i++) useHotkey(String(i + 1), () => q.options?.[i] != null && answer(i));   // 固定五個，hook 的順序不會變
  useHotkey('arrowright', () => move(at + 1)); useHotkey('arrowleft', () => move(at - 1)); useHotkey('f', () => put((d) => { d.flags = { ...d.flags, [q.id]: !flag }; }));
  const quit = async () => { if (await confirm({ title: '不做這一份了？', text: '已經寫的答案不會留下來。只是想休息的話，直接離開就好，下次會接著做。', ok: '不做了', danger: true })) { store.remove(p.id, { label: '放棄一份考卷' }); pane.go(p.lang ? `#/academy/lang/${p.lang}/${p.level || ''}` : '#/academy/exams'); toast('已放棄', { undo: true }); } };
  return html`<${Sub} scrollRef=${top} wide=${wide} class="ac-paper" title=${html`<h1 class="num">${at + 1}<small> / ${n}</small></h1>`} sub=${[skillName(q.skill), p.title].join('・')} actions=${left != null && html`<time class=${cx('ac-clock num', left < 60 && 'is-late')} aria-label="剩下的時間">${clock(left)}</time>`} more=${[{ label: '交卷', icon: 'check', run: () => hand() }, { label: '不做這一份', icon: 'x', danger: true, run: quit }]}
    foot=${html`<div class="ac-pf"><${IconBtn} n="flag" on=${flag} label=${flag ? '拿掉標記' : '標記起來，等一下再看'} onClick=${() => put((d) => { d.flags = { ...d.flags, [q.id]: !flag }; })} />${!wide && html`<${IconBtn} n="layout-grid" label="作答表" onClick=${grid} />`}<span class="sp" /><${Btn} size="l" icon="caret-left" aria-label="上一題" disabled=${!at} onClick=${() => move(at - 1)}></${Btn}><${Btn} size="l" kind=${shown || answered(q, a) ? 'primary' : 'soft'} class="ac-pn" onClick=${() => (last ? hand() : move(at + 1))}>${last ? '交卷' : answered(q, a) || shown ? '下一題' : '跳過'}</${Btn}></div>`}>
    <div class=${cx(wide && 'ac-split')}><div key=${q.id}><${Question} q=${q} a=${a} shown=${shown} onAnswer=${answer} onCheck=${check} />${shown && html`<${Explain} q=${q} />`}</div>${wide && html`<aside><${Sheet} id=${p.id} at=${at} onPick=${move} onEnd=${() => hand()} /></aside>`}</div></${Sub}>`;
}

function Checked({ p, q, i }) {
  const a = p.answers[q.id], ok = isRight(q, a), wait = q.type === 'short' && a?.text && a.ok == null;
  return html`<article class="ac-re"><header><b class=${ok ? 'is-ok' : wait ? '' : 'is-no'}>${wait ? '自己對' : ok ? '對' : '錯'}</b><span>第 ${q.no || i + 1} 題・${skillName(q.skill)}</span>${p.flags?.[q.id] && html`<${Icon} n="flag" size=${14} />`}<small>${FROM[q.from] || ''}</small></header>
    ${q.type === 'short' ? html`<h2>${q.q}</h2><dl class="ac-pair"><div><dt>你寫的</dt><dd>${givenText(q, a)}</dd></div><div><dt>參考答案</dt><dd>${q.answer}</dd></div></dl>${wait && html`<div class="ac-judge"><${Btn} onClick=${() => judgeShort(p.id, q.id, true)}>我有答到</${Btn}><${Btn} onClick=${() => judgeShort(p.id, q.id, false)}>沒答到</${Btn}></div>`}` : html`<${Question} q=${q} a=${a} shown=${true} onAnswer=${() => {}} />`}
    ${!answered(q, a) && html`<p class="ac-verdict is-no">這題沒有寫</p>`}<${Explain} q=${q} /></article>`;
}
function Result({ p }) {
  const pane = usePane(), r = p.result, bad = p.questions.map((q, i) => ({ q, i })).filter(({ q }) => !isRight(q, p.answers[q.id])), [show, setShow] = useState(bad.length ? 'bad' : 'all'), list = show === 'bad' ? bad : p.questions.map((q, i) => ({ q, i })), [busy, setBusy] = useState(false);
  usePlace({ title: p.title, ids: [p.id], text: () => `一份練習的結果，答對 ${r.right}／${r.total}。答錯的題目：\n` + bad.slice(0, 12).map(({ q, i }) => `${i + 1}. ${q.passage?.text || ''}\n${q.q}\n選項：${(q.options || []).join('／')}\n他的答案：${givenText(q, p.answers[q.id])}\n正確答案：${answerText(q)}`).join('\n\n') });
  const again = async () => { setBusy(true); try { if (p.recipe) await fromBank(p.recipe); else { const x = startPaper({ title: p.title, questions: p.questions, lang: p.lang, level: p.level, courseId: p.courseId, minutes: p.minutes, instant: p.instant }); pane.go('#/academy/paper/' + x.id); } } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<${Sub} title=${p.title} sub=${[fmtDate(p.doneAt), p.used > 0 && `用了 ${spent(p.used)}`].filter(Boolean).join('・')} more=${[{ label: '錯題本', icon: 'rotate-ccw', run: () => pane.go('#/academy/mistakes') }, { label: '刪掉這份考卷', icon: 'trash', danger: true, run: () => { store.remove(p.id, { label: '刪掉一份考卷' }); pane.go('#/academy/exams'); toast('已刪掉，錯題還留在錯題本', { undo: true }); } }]} foot=${html`<${Btn} kind="primary" size="l" block busy=${busy} onClick=${again}>${p.recipe ? '再練一份新的' : '重做這一份'}</${Btn}>`}>
    <section class="ac-score"><p><b class="num">${r.right}</b><span>／${r.total} 題答對</span></p><div>${r.by.map((s) => html`<div key=${s.skill}><span>${skillName(s.skill)}</span><i><u style=${{ width: (s.right / s.total) * 100 + '%' }}></u></i><em class="num">${s.right}/${s.total}</em></div>`)}</div></section>
    ${r.waiting > 0 && html`<${Note}>有 ${r.waiting} 題簡答要自己對：看完參考答案，按有沒有答到。</${Note}>`}
    ${r.wrong.length > 0 && html`<p class="ac-none">答錯的 ${r.wrong.length} 題放進錯題本，明天會再出現。</p>`}
    ${bad.length > 0 && bad.length < p.questions.length && html`<${Seg} label="看哪些" value=${show} options=${[{ v: 'bad', label: '答錯的', count: bad.length }, { v: 'all', label: '全部', count: p.questions.length }]} onChange=${setShow} />`}
    <div class="ac-res">${list.map(({ q, i }) => html`<${Checked} key=${q.id} p=${p} q=${q} i=${i} />`)}</div></${Sub}>`;
}
export default function Paper({ id }) {
  const pane = usePane(), p = store.get(id); if (!p || p.deletedAt || p.kind !== 'paper' || !p.questions?.length) return html`<${Sub} title="考卷"><${Empty} icon="file-x" title="找不到這份考卷" action=${html`<${Btn} onClick=${() => pane.go('#/academy/exams')}>回考試</${Btn}>`} /></${Sub}>`;
  return p.state === 'done' ? html`<${Result} key="r" p=${p} />` : html`<${Doing} key="d" p=${p} />`;
}
