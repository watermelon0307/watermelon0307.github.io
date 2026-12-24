// 給人填的那一面。App 裡的預覽、資訊站、連結、傳出去的檔案都是這一個元件。
//
// <Player form ctx start onAnswer(answers) onSend(answers, { ms, ended }) → Promise after={({ answers, restart }) => …} />
//   handOver：送出之後還要交到對方手上（連結、檔案）。完成的話（thanks）交給 after，等真的送到再放；held 是上次填好、還沒交出去的那一份
//   form：{ title, desc, mode:'one'|'page', look, questions, rules, thanks:{ title, text }, numbered }
//   ctx：{ kiosk, seed, dark, Img, keep, calculate, peek（只看不能送）, only（只看這一題）}
import { html, useState, useRef, useMemo, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { route, problem, finalAnswers, isAsked, isBlank, minutesOf, numberText } from './logic.mjs';
import { Question, Words, Ic, cx } from './controls.mjs';
import { varsOf, coverURL, DEFAULT_LOOK } from './look.mjs';

const RATIO = { cover: { w: 1200, h: 340 }, letter: { w: 1200, h: 210 }, split: { w: 900, h: 1100 }, big: { w: 1200, h: 800 }, plain: { w: 1200, h: 240 } };
const useDark = (look, dark) => { const [sys, set] = useState(() => !!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches); useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => set(m.matches); m.addEventListener?.('change', f); return () => m.removeEventListener?.('change', f); }, []); return look.tone === 'dark' || (look.tone === 'auto' && (dark ?? sys)); };
const calm = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 整份表單的外殼：顏色、字體、版型。編輯畫面也用它，做的時候就看得到最後的樣子。 */
export function Sheet({ look: given, dark, mode, phase, ctx = {}, children, onCover, class: c, ...rest }) {
  const look = { ...DEFAULT_LOOK, ...given }, night = useDark(look, dark), Img = ctx.Img, tall = phase === 'intro' && look.style !== 'split', r = tall ? { w: 900, h: 760 } : RATIO[look.style] || RATIO.cover, art = useMemo(() => (look.coverBlob ? '' : coverURL(look.cover, look, { ...r, dark: night })), [look.cover, look.color, look.style, look.coverBlob, night, tall]);
  const has = look.style === 'big' || look.style === 'plain' ? !!look.coverBlob : true;
  return html`<div class=${cx('ff', c)} data-look=${look.style} data-mode-fill=${mode} data-phase=${phase} data-night=${night} style=${varsOf(look, night)} ...${rest}>${has && html`<div class="ff-cover" style=${art ? { backgroundImage: art } : undefined}>${look.coverBlob && (Img ? html`<${Img} id=${look.coverBlob} alt="" />` : html`<img src=${look.coverBlob} alt="" />`)}${onCover}</div>`}<div class="ff-main">${children}</div></div>`;
}
const Head = ({ form, children }) => html`<header class="ff-head"><h1>${form.title || '未命名表單'}</h1>${form.desc && html`<p><${Words} text=${form.desc} /></p>`}${children}</header>`;
const jump = (el, calmly) => el?.scrollIntoView({ block: 'center', behavior: calmly ? 'auto' : 'smooth' });

/** 題目旁邊的小字：必填比較多就標「選填」，選填比較多就標「必填」，畫面才不會每一題都有記號 */
export function marksOf(form) { const ask = (form.questions || []).filter(isAsked), need = ask.filter((q) => q.required).length, most = need * 2 >= ask.length; return (q) => (!isAsked(q) || need === 0 || need === ask.length ? '' : q.required ? (most ? '' : '必填') : most ? '選填' : ''); }

export function Player({ form, ctx = {}, start, onAnswer, onSend, after, cover, handOver, held }) {
  const one = form.mode === 'one', [answers, setAnswers] = useState(held?.answers || start || {}), [phase, setPhase] = useState(held ? 'done' : one ? 'intro' : 'fill'), [at, setAt] = useState(null), [errs, setErrs] = useState({}), [fail, setFail] = useState(''), [sent, setSent] = useState(held || null), box = useRef(), began = useRef(0), tapped = useRef(0), way = useRef('next');
  const now = useMemo(() => new Date(), []), opts = { calculate: ctx.calculate, now }, r = useMemo(() => route(form, answers, opts), [form, answers, ctx.calculate]), mark = useMemo(() => marksOf(form), [form.questions]);
  const steps = useMemo(() => { if (!one) return r.pages; let page = null; return r.pages.flatMap((p) => { page = p.page || page; return p.items.map((q, i) => ({ page: i === 0 || !page ? page : { title: page.title }, items: [q] })); }); }, [r, one]);
  // 答案會改變後面有哪些題，所以記「現在在哪一題」，不記第幾步
  const found = steps.findIndex((s) => s.items.some((q) => q.id === at)), i = Math.max(0, found), step = steps[i] || { items: [] }, last = i >= steps.length - 1, asks = r.list.filter(isAsked), left = steps.length ? i / steps.length : 0;
  const put = (q, v) => { began.current ||= Date.now(); const next = { ...answers }; if (v === undefined) delete next[q.id]; else next[q.id] = v; setAnswers(next); onAnswer?.(next); if (errs[q.id]) setErrs({ ...errs, [q.id]: '' }); if (one && ['single', 'rating', 'scale', 'picture'].includes(q.type) && !q.many && !isBlank(v) && !(v && typeof v === 'object') && Date.now() - tapped.current < 700) setTimeout(() => forward.current(q.id), 320); };
  const toStep = (n, d) => { way.current = d; setAt(steps[n]?.items[0]?.id ?? null); };
  const check = (items) => { const bad = {}; for (const q of items) { const p = problem(q, answers[q.id]); if (p) bad[q.id] = p; } setErrs(bad); const first = Object.keys(bad)[0]; if (first) requestAnimationFrame(() => { const el = box.current?.querySelector(`[data-q="${first}"]`); jump(el, calm()); el?.querySelector('input:not([type=hidden]), textarea, select, button')?.focus({ preventScroll: true }); }); return !first; };
  async function send() {
    for (const [n, s] of steps.entries()) if (s.items.some((q) => problem(q, answers[q.id]))) { if (n !== i) toStep(n, 'back'); setTimeout(() => check(s.items), n === i ? 0 : 60); return; }
    if (ctx.peek) { setPhase('done'); return; }
    setPhase('sending'); setFail(''); const out = finalAnswers(form, answers, opts), info = { ms: began.current ? Date.now() - began.current : 0, ended: r.ended };
    try { setSent({ answers: out, more: await onSend?.(out, info) }); setPhase('done'); } catch (e) { setFail(e.message || '沒有存起來，再按一次試試'); setPhase('fill'); }
  }
  const next = () => { if (phase === 'sending') return; if (!check(step.items)) return; if (last) send(); else toStep(i + 1, 'next'); }, back = () => (i ? toStep(i - 1, 'back') : one && setPhase('intro'));
  const forward = useRef(() => {}); forward.current = (id) => { if (step.items[0]?.id === id && phase === 'fill' && !last) next(); };
  const edit = () => { setSent(null); setAt(null); setPhase('fill'); };
  const restart = () => { setAnswers({}); setErrs({}); setSent(null); setAt(null); began.current = 0; setPhase(one ? 'intro' : 'fill'); onAnswer?.({}); };
  // 換頁：捲回最上面，把焦點放到第一個可以填的地方（手機不要自動跳鍵盤）
  const key = phase + '|' + (step.items[0]?.id || ''), seen = useRef(key);
  useLayoutEffect(() => { if (seen.current === key) return; seen.current = key; const el = box.current; let up = el; while (up && up.scrollHeight <= up.clientHeight + 1) up = up.parentElement; (up || document.scrollingElement)?.scrollTo?.(0, 0); if (phase === 'fill') { const f = matchMedia('(pointer: fine)').matches && el.querySelector('.ff-q input:not([type=file]), .ff-q textarea, .ff-q select'); (f || el.querySelector('.ff-step'))?.focus?.({ preventScroll: true }); } }, [key]);
  const keys = (e) => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || phase !== 'fill' || !one) return; const t = e.target; if (t.tagName === 'TEXTAREA' ? !(e.metaKey || e.ctrlKey) : t.tagName === 'BUTTON' || t.tagName === 'A') return; e.preventDefault(); next(); };
  const many = steps.length > 1, end = r.list.filter((q) => q.type === 'calc' && q.show === 'end' && r.values[q.id]?.value != null), said = r.ended?.say?.trim();
  const thanks = html`<span class="ff-ok"><${Ic} n="check" size=${30} /></span><h1>${said || form.thanks?.title || '收到了，謝謝你'}</h1>${!said && form.thanks?.text && html`<p><${Words} text=${form.thanks.text} /></p>`}`;
  const totals = end.map((q) => html`<div class="ff-end" key=${q.id}><span>${q.title}</span><strong>${numberText(q, r.values[q.id].value)}</strong></div>`);

  return html`<div class="ff-box" ref=${box} onKeyDown=${keys} onPointerDownCapture=${() => { tapped.current = Date.now(); }}><${Sheet} look=${form.look} dark=${ctx.dark} ctx=${ctx} mode=${form.mode} phase=${phase} onCover=${cover}>
    ${phase === 'intro' && html`<div class="ff-paper ff-intro"><${Head} form=${form} /><div class="ff-go"><button type="button" class="ff-btn" onClick=${() => { began.current = Date.now(); setPhase('fill'); }}>開始</button><span>${asks.length} 題，大約 ${minutesOf(form)} 分鐘</span></div></div>`}
    ${(phase === 'fill' || phase === 'sending') && html`<div class="ff-paper">
      ${(one || many) && html`<div class="ff-prog"><button type="button" class="ff-back" aria-label="上一步" disabled=${!one && !i} onClick=${back}><${Ic} n="left" /></button><div role="progressbar" aria-label="進度" aria-valuemin="0" aria-valuemax=${steps.length} aria-valuenow=${i + 1}><i style=${`width:${Math.max(4, ((left * steps.length + (one ? 0.5 : 1)) / steps.length) * 100)}%`} /></div><span>${i + 1} / ${steps.length}</span></div>`}
      ${!one && i === 0 && html`<${Head} form=${form} />`}
      <div class="ff-step" key=${step.items[0]?.id || 'none'} tabindex="-1" data-way=${way.current} role="group" aria-label=${step.page?.title || form.title}>
        ${step.page?.title && html`<div class="ff-part"><h2>${step.page.title}</h2>${step.page.desc && html`<p><${Words} text=${step.page.desc} /></p>`}</div>`}
        ${step.items.map((q) => html`<${Question} key=${q.id} q=${q} n=${form.numbered && isAsked(q) ? asks.indexOf(q) + 1 : null} mark=${mark(q)} value=${answers[q.id]} set=${(v) => put(q, v)} err=${errs[q.id]} calc=${r.values[q.id]} ctx=${ctx} />`)}
        ${!steps.length && html`<p class="ff-d">這份表單還沒有題目。</p>`}</div>
      ${fail && html`<p class="ff-err is-send" role="alert"><${Ic} n="alert" size=${16} />${fail}</p>`}
      ${steps.length > 0 && html`<footer class="ff-foot"><button type="button" class="ff-btn" aria-busy=${phase === 'sending'} onClick=${next}>${phase === 'sending' ? '送出中…' : last ? form.sendText || '送出' : '下一' + (one ? '題' : '頁')}</button>${!last && one && !step.items.some((q) => q.required) && step.items.some(isAsked) && isBlank(answers[step.items[0].id]) && html`<span class="ff-skip">可以跳過</span>`}</footer>`}</div>`}
    ${phase === 'done' && html`<div class="ff-paper ff-done" role="status">${!handOver && thanks}${!handOver && totals}${after?.({ answers: sent?.answers || {}, more: sent?.more, restart, edit, thanks, totals, said })}</div>`}</${Sheet}></div>`;
}
