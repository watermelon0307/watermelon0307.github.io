// 表單視圖：一次填一筆，存進資料庫。要填哪些、順序、說明、必填在「調整」裡改；要給別人填，就開成可以分享的表單。
import { html, useState, useRef, useEffect } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Chip, Input, Area, Toggle, Field, Empty, menu, loadCSS, useSort, moveIn } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { today } from '../core/time.mjs';
import { iconFor, toText } from './fields.mjs';
import { Cell } from './cell.mjs';
import { valuesFromFilter } from './parts.mjs';
import { asksOf, askable, startOf, readAnswers, TYPED } from './ask.mjs';

loadCSS(new URL('./entry.css', import.meta.url).href);
const drafts = new Map();                                                              // 換到別的視圖再回來，填到一半的還在
const KEYS = { number: 'decimal', currency: 'decimal', percent: 'decimal', url: 'url', email: 'email', phone: 'tel' }, FEW = 8;
const unitOf = (f) => (f.type === 'percent' ? '%' : f.type === 'currency' ? (f.currency && f.currency !== 'TWD' ? f.currency : '元') : f.unit || '');

function Answer({ f, value, set, source, onEnter }) {
  const said = { 'aria-label': f.name };
  if (f.type === 'check') return html`<div class="vw-en-t"><${Toggle} on=${!!value} onChange=${set} label=${f.name} /><span>${value ? '是' : '不是'}</span></div>`;
  if (f.main || TYPED.has(f.type)) { const unit = !f.main && unitOf(f); return html`<${Input} value=${typeof value === 'number' ? toText({ ...f, type: 'number', format: undefined }, value) : value ?? ''} onInput=${set} onEnter=${onEnter} inputmode=${f.main ? undefined : KEYS[f.type]} enterkeyhint="next" ...${said} end=${unit && html`<span class="vw-en-u">${unit}</span>`} />`; }
  if (f.type === 'longtext') return html`<${Area} value=${value || ''} onInput=${set} rows=${3} max=${360} ...${said} />`;
  const many = f.type === 'multi', list = f.options || [], has = (id) => (many ? (value || []).includes(id) : value === id);
  if ((many || f.type === 'select' || f.type === 'status') && list.length && list.length <= FEW) return html`<div class="vw-en-os" role=${many ? 'group' : 'radiogroup'} aria-label=${f.name}>${list.map((o) => html`<button type="button" key=${o.id} role=${many ? 'checkbox' : 'radio'} aria-checked=${has(o.id)} class=${has(o.id) ? 'is-on' : ''} onClick=${() => set(many ? (has(o.id) ? value.filter((x) => x !== o.id) : [...(value || []), o.id]) : has(o.id) ? null : o.id)}>${o.name}</button>`)}</div>`;
  return html`<div class="vw-en-c"><${Cell} field=${f} value=${value} source=${source} onChange=${set} placeholder=${PICK[f.type] || '選一個'} /></div>`;   // 日期、人、檔案、地點…：和表格裡同一個選取器
}
const PICK = { date: '選日期', daterange: '選日期', time: '選時間', image: '選圖片', file: '選檔案', location: '選地點', tags: '加標籤', color: '選顏色', duration: '多久', progress: '到幾成', person: '選人' };

function Saved({ made, count, source, again, open }) {
  const o = store.get(made.id), gone = !o || o.deletedAt, first = useRef(); useEffect(() => { first.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  return html`<div class="vw-en-ok" role="status" ref=${first}><${Icon} n=${gone ? 'undo-2' : 'circle-check'} /><h2>${gone ? '這一筆收回了' : '存好了'}</h2><p>${gone ? '資料庫裡已經沒有它。' : `「${titleOf(o)}」在「${source.name}」裡了。`}${count > 1 ? `這次填了 ${count} 筆。` : ''}</p>
    <div><${Btn} kind="primary" icon="plus" onClick=${again}>再填一筆</${Btn}>${!gone && html`<${Btn} kind="plain" onClick=${() => open(o)}>打開看看</${Btn}>`}</div></div>`;
}

/** 選欄位、排順序、寫說明、設必填。順序可以拖，也可以從「更多」往上往下 */
function Tune({ source, view, asks, patch, close }) {
  const box = useRef(), opts = view.opts || {}, put = (p) => patch({ opts: { ...opts, ...p } }), say = (id, p) => put({ ask: { ...opts.ask, [id]: { ...opts.ask?.[id], ...p } } }), ids = asks.filter((a) => a.id !== 'title').map((a) => a.id), show = (list) => patch({ show: list }), off = askable(source).filter((f) => !ids.includes(f.id));
  useSort(box, { handle: '.vw-grip', onSort: ({ id, index }) => show(moveIn(ids, id, index)) });
  const row = ({ id, field: f, desc, need }, i) => { const free = id !== 'title', more = (e) => menu(e.currentTarget, [i > 0 && { label: '往上移', icon: 'arrow-up', run: () => show(moveIn(ids, id, i - 1)) }, i < ids.length - 1 && { label: '往下移', icon: 'arrow-down', run: () => show(moveIn(ids, id, i + 1)) }, { label: '不用填這一欄', icon: 'eye-closed', run: () => show(ids.filter((x) => x !== id)) }].filter(Boolean));
    return html`<div class="vw-en-s" key=${id} data-id=${free ? id : undefined}><span class=${cx(free && 'vw-grip')} aria-hidden="true">${free && html`<${Icon} n="grip-vertical" />`}</span><div><b><${Icon} n=${iconFor(f)} />${f.name}</b><${Input} value=${opts.ask?.[id]?.desc ?? ''} placeholder=${f.desc || '加一句說明，可以不寫'} aria-label=${`「${f.name}」的說明`} onInput=${(v) => say(id, { desc: v || undefined })} /></div>
      ${f.type === 'check' ? html`<span />` : html`<label title=${f.required ? '資料庫裡設成一定要填' : ''}><span>必填</span><${Toggle} on=${need} disabled=${!!f.required} label=${`「${f.name}」必填`} onChange=${(v) => say(id, { need: v })} /></label>`}${free ? html`<${IconBtn} n="dots-three" label=${`「${f.name}」更多`} onClick=${more} />` : html`<span />`}</div>`; };
  return html`<div class="vw-en-tune"><div class="cz-form"><${Field} label="表單的標題"><${Input} value=${opts.title || ''} placeholder="例如：買書登記" onInput=${(v) => put({ title: v })} /></${Field}><${Field} label="說明"><${Input} value=${opts.desc || ''} placeholder="例如：每買一本就填一次" onInput=${(v) => put({ desc: v })} /></${Field}></div>
    <section><h3>要填的欄位</h3>${row(asks[0], 0)}<div data-list="asks" ref=${box}>${asks.slice(1).map(row)}</div></section>
    ${off.length > 0 && html`<section><h3>沒有放進來的</h3><div class="vw-en-off">${off.map((f) => html`<${Chip} key=${f.id} icon="plus" onClick=${() => show([...ids, f.id])}>${f.name}</${Chip}>`)}</div></section>`}
    <${Btn} kind="primary" onClick=${close}>好了</${Btn}></div>`;
}

export default function EntryForm({ source, view, patch, open, create, readonly, narrow, auto, fixed }) {
  const key = source.id + ':' + view.id, asks = asksOf(source, view), fresh = () => startOf(asks, today(), valuesFromFilter(source, view.filter)), box = useRef();
  const [draft, setDraft] = useState(() => drafts.get(key) || fresh()), [bad, setBad] = useState({}), [made, setMade] = useState(null), [count, setCount] = useState(0), [tune, setTune] = useState(false);
  const put = (id, v) => { setDraft((d) => { const next = { ...d, [id]: v }; drafts.set(key, next); return next; }); if (bad[id]) setBad(({ [id]: _, ...rest }) => rest); };
  const go = (id) => { const el = box.current?.querySelector(`[data-ask="${CSS.escape(id)}"]`); el?.scrollIntoView({ block: 'nearest' }); el?.querySelector('input,textarea,button,[tabindex]')?.focus(); }, next = (i) => (i + 1 < asks.length ? go(asks[i + 1].id) : save());
  const save = () => {
    const r = readAnswers(source, asks, draft), wrong = asks.find((a) => r.bad[a.id]); setBad(r.bad); if (wrong) return go(wrong.id);
    const o = create(r.values); if (!o) return; drafts.delete(key); setDraft(fresh()); setMade(o); setCount((n) => n + 1); box.current?.scrollTo?.({ top: 0 });
  };
  const again = () => { setMade(null); setTimeout(() => go(asks[0].id), 30); }, share = async () => (await import('../modules/forms/into.mjs')).shareView(source.again?.() || source, view), can = !readonly && !fixed, word = view.opts?.title || '新增一筆';
  if (readonly) return html`<div class="vw-none-b"><${Empty} small icon="lock" title="這裡只能看，不能新增" /></div>`;
  return html`<div class=${cx('vw-en', auto && 'is-auto')} ref=${box} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !tune && !made) { e.preventDefault(); save(); } }}><div class="vw-en-in">
    ${made && !tune ? html`<${Saved} made=${made} count=${count} source=${source} again=${again} open=${open} />` : html`<header class="vw-en-h"><div><h2>${tune ? '調整表單' : word}</h2>${!tune && view.opts?.desc && html`<p>${view.opts.desc}</p>`}</div>${can && !tune && html`${source.kind === 'record' && html`<${Btn} kind="plain" size="s" icon="send" aria-label="給別人填" onClick=${share}>${narrow ? '' : '給別人填'}</${Btn}>`}<${Btn} kind="plain" size="s" icon="sliders-horizontal" aria-label="調整表單" onClick=${() => setTune(true)}>${narrow ? '' : '調整'}</${Btn}>`}</header>
      ${tune ? html`<${Tune} source=${source} view=${view} asks=${asks} patch=${patch} close=${() => setTune(false)} />` : html`${asks.map((a, i) => html`<div key=${a.id} class=${cx('vw-en-q', bad[a.id] && 'is-bad')} data-ask=${a.id}><b>${a.field.name}${a.need && a.field.type !== 'check' && html`<i>必填</i>`}</b>${a.desc && html`<p>${a.desc}</p>`}<${Answer} f=${a.field} value=${draft[a.id]} set=${(v) => put(a.id, v)} source=${source} onEnter=${() => next(i)} />${bad[a.id] && html`<small class="cz-err" role="alert">${bad[a.id]}</small>`}</div>`)}<${Btn} kind="primary" size="l" block=${narrow} onClick=${save}>存成一筆</${Btn}>`}`}</div></div>`;
}
