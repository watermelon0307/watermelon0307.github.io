// 編輯題目：中間就是對方會看到的那張表單，點哪裡改哪裡。
import { html, useState, useRef, useMemo, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Seg, Icon, IconBtn, sheet, toast, useSort, moveIn, cx } from '../../core/ui.mjs';
import { isDark } from '../../core/theme.mjs';
import { Sheet, Player, marksOf } from './fill/player.mjs';
import { route, isAsked } from './fill/logic.mjs';
import { newQuestion, convert, twin, withoutQuestion, TYPE } from './model.mjs';
import { Item, Grow, typeMenu, pickPhoto } from './item.mjs';
import { Rules, condOf, newRule } from './rules.mjs';
import { QuestionPanel, LookPanel } from './panel.mjs';
import { Pic, wantFont } from './mini.mjs';

export const openTry = (form) => sheet(() => html`<${Try} id=${form.id} />`, { title: '試填', size: 'full', center: true, cls: 'fz-try' });
function Try({ id }) {
  const form = store.get(id), [calculate, setCalc] = useState(null), calc = form.questions.some((q) => q.type === 'calc'); useEffect(() => { if (calc) import('../../calc/formula.mjs').then((m) => setCalc(() => m.calculate)); }, [calc]);
  return html`<div class="fz-tryin"><${Player} form=${form} ctx=${{ peek: true, seed: 'try', dark: isDark.value, Img: Pic, calculate }} after=${({ restart }) => html`<p class="ff-way">這是試填，沒有存起來。</p><button type="button" class="ff-link" onClick=${restart}>再試一次</button>`} /></div>`;
}
const QUICK = ['single', 'multi', 'short', 'rating', 'date'];

export function Edit({ form, pane }) {
  const [sel, setSel] = useState(null), [side, setSide] = useState(null), [ruleOpen, setRule] = useState(null), [calculate, setCalc] = useState(null), fresh = useRef(null), list = useRef(), id = form.id, wide = pane.width >= 1000, roomy = pane.width >= 560, qs = form.questions, on = qs.some((q) => q.id === sel) ? sel : null, tab = side || (on ? 'q' : 'look'); wantFont(form.look);
  const hasCalc = qs.some((q) => q.type === 'calc'); useEffect(() => { if (hasCalc) import('../../calc/formula.mjs').then((m) => setCalc(() => m.calculate)); }, [hasCalc]);
  const now = () => store.peek(id), save = (p, label, merge) => store.update(id, p, { label, ...(merge && { merge }) }), setAll = (questions, label) => save({ questions }, label);
  const put = (qid, p) => save({ questions: now().questions.map((q) => (q.id === qid ? tidy({ ...q, ...p }) : q)) }, '修改題目', `q:${qid}:${Object.keys(p)[0]}`);
  const pick = (qid) => { setSel(qid); setSide('q'); }, add = (type, after = on) => { const q = newQuestion(type), l = now().questions, i = after ? l.findIndex((x) => x.id === after) + 1 : l.length; setAll([...l.slice(0, i || l.length), q, ...l.slice(i || l.length)], `加一題${TYPE.get(type).name}`); fresh.current = q.id; pick(q.id); };
  const move = (qid, d) => { const l = now().questions, i = l.findIndex((q) => q.id === qid), to = i + d; if (to >= 0 && to < l.length) setAll(moveIn(l, qid, to), '調整順序'); }, remove = (qid) => { const f = now(), q = f.questions.find((x) => x.id === qid), i = f.questions.indexOf(q); save(withoutQuestion(f, qid), `刪掉「${q.title || TYPE.get(q.type).name}」`); setSel(f.questions[i + 1]?.id || f.questions[i - 1]?.id || null); toast(`刪掉「${(q.title || TYPE.get(q.type).name).slice(0, 14)}」了`, { undo: true }); };
  // 從某一題加條件：它平常藏著，前面第一個選擇題選了什麼才出現
  const rule = (qid) => { const f = now(), old = (f.rules || []).find((r) => r.to?.includes(qid) && (r.do === 'show' || r.do === 'hide')); if (old) setRule(old.id); else { const before = f.questions.slice(0, f.questions.findIndex((q) => q.id === qid)).filter(isAsked), src = [...before].reverse().find((q) => ['single', 'select', 'multi', 'rating', 'scale'].includes(q.type)) || before.at(-1); if (!src) { toast('這一題前面要先有別的題目，才能依回答決定要不要問'); return; } const r = newRule(src, qid); save({ rules: [...(f.rules || []), r] }, '加一條條件'); setRule(r.id); } setTimeout(() => document.getElementById('fz-rules')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); };
  const more = (qid) => sheet(() => html`<${QuestionPanel} id=${id} qid=${qid} act=${{ put, rule }} />`, { title: TYPE.get(now().questions.find((q) => q.id === qid)?.type)?.name, size: 's' });
  useSort(list, { handle: '.fz-grip.is-out', onSort: ({ id: qid, index }) => setAll(moveIn(now().questions, qid, index), '調整順序') });
  useEffect(() => { if (!sel) return; const el = list.current?.querySelector(`[data-id="${sel}"]`); if (fresh.current === sel) el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); fresh.current = null; }, [sel]);
  // 計算題在編輯時先用還沒填的狀態算，看得到算式有沒有錯
  const r = useMemo(() => route({ ...form, rules: [] }, {}, { calculate, now: new Date() }), [form, calculate]), byId = new Map(qs.map((q) => [q.id, q])), mark = marksOf(form), asks = qs.filter(isAsked), ctx = { Img: Pic, seed: '' };
  const cover = html`<div class="fz-cover"><${Btn} size="s" icon="image" onClick=${() => (wide ? (setSel(null), setSide('look')) : openLook())}>換封面</${Btn}></div>`, openLook = () => sheet(() => html`<${LookPanel} id=${id} />`, { title: '外觀', size: 's', side: roomy });
  return html`<div class=${cx('fz-edit', wide && 'is-wide')}><div class="fz-stage" onClick=${(e) => { if (e.target.closest('.fz-item, .fz-add, .fz-rules, .fz-end, .fz-head, button')) return; setSel(null); }}><div class="ff-box"><${Sheet} look=${form.look} dark=${isDark.value} ctx=${ctx} mode="page" phase="fill" onCover=${cover}><div class="ff-paper">
        <header class="ff-head fz-head"><${Grow} class="fz-h1" value=${form.title} onInput=${(title) => save({ title }, '改表單名稱', 'title:' + id)} onEnter=${(e) => e.currentTarget.blur()} placeholder="表單的名稱" aria-label="表單的名稱" maxlength="80" /><${Grow} class="fz-p" value=${form.desc} onInput=${(desc) => save({ desc }, '改表單說明', 'desc:' + id)} placeholder="寫一句話，說明這份表單要做什麼" aria-label="說明" /></header>
        <div class="fz-list" ref=${list} data-list="questions">${qs.map((q, i) => html`<${Item} key=${q.id} q=${q} n=${form.numbered && isAsked(q) ? asks.indexOf(q) + 1 : null} mark=${mark(q)} on=${q.id === on} fresh=${fresh.current === q.id} first=${i === 0} last=${i === qs.length - 1} roomy=${roomy} cond=${condOf(q.id, form.rules, byId)} calc=${r.values[q.id]} ctx=${ctx} act=${{ select: () => pick(q.id), put: (p) => put(q.id, p), swap: (t) => t !== q.type && setAll(now().questions.map((x) => (x.id === q.id ? convert(x, t) : x)), '換題型'), copy: () => { const c = twin(now().questions.find((x) => x.id === q.id)), l = now().questions; setAll([...l.slice(0, i + 1), c, ...l.slice(i + 1)], '複製一題'); pick(c.id); }, remove: () => remove(q.id), move: (d) => move(q.id, d), rule: () => rule(q.id), enter: () => add(q.type === 'page' || q.type === 'text' ? 'short' : q.type), more: wide ? null : () => more(q.id) }} />`)}</div>
        <div class="fz-add"><span>加一題</span><div>${(roomy ? QUICK : QUICK.slice(0, 3)).map((t) => html`<button type="button" key=${t} onClick=${() => add(t, null)}><${Icon} n=${TYPE.get(t).icon} size=${17} />${TYPE.get(t).name}</button>`)}<button type="button" aria-haspopup="menu" onClick=${(e) => typeMenu(e, (t) => add(t, null), { title: '加一題' })}><${Icon} n="dots-three" size=${17} />更多題型</button></div></div>
        <section class="fz-end"><small>送出之後</small><${Grow} class="fz-h2" value=${form.thanks?.title} onInput=${(title) => save({ thanks: { ...now().thanks, title } }, '改感謝的話', 'thanks:' + id)} onEnter=${(e) => e.currentTarget.blur()} placeholder="收到了，謝謝你" aria-label="送出之後的標題" /><${Grow} class="fz-p" value=${form.thanks?.text} onInput=${(text) => save({ thanks: { ...now().thanks, text } }, '改感謝的話', 'thanks2:' + id)} placeholder="接下來會怎麼樣，例如 週五會公布結果" aria-label="送出之後的說明" /></section></div></${Sheet}></div>
      <${Rules} form=${form} open=${ruleOpen} setOpen=${setRule} save=${(rules, label) => save({ rules }, label, 'rules:' + id)} /></div>
    ${wide && html`<aside class="fz-side"><div class="fz-side-t"><${Seg} block value=${tab} onChange=${setSide} label="設定" options=${[{ v: 'q', label: '這一題' }, { v: 'look', label: '外觀' }]} /></div><div class="fz-side-b">${tab === 'look' ? html`<${LookPanel} id=${id} />` : html`<${QuestionPanel} id=${id} qid=${on} act=${{ put, rule }} />`}</div></aside>`}
    ${!wide && !sel && html`<button type="button" class="fz-lookbtn" onClick=${openLook}><${Icon} n="palette" />外觀</button>`}</div>`;
}
const tidy = (q) => Object.fromEntries(Object.entries(q).filter(([k, v]) => v !== undefined && !(k === 'required' && !v)));
