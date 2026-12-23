// 右邊的設定：這一題的細節，和整份表單的外觀。窄的畫面用面板打開。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, Input, Area, Field, Toggle, Seg, Select, Stepper, DateField, Options, ColorDots, cx } from '../../core/ui.mjs';
import { isInput, isAsked, numberText } from './fill/logic.mjs';
import { STYLES, FORM_COLORS, FORM_FONTS, COVERS, DEFAULT_LOOK, coverURL } from './fill/look.mjs';
import { FormMini, Pic, wantFont } from './mini.mjs';
import { pickPhoto } from './item.mjs';
import { condOf } from './rules.mjs';

const Num = ({ q, put, k, label, ph, step }) => html`<${Field} label=${label}><${Input} type="number" step=${step || 'any'} value=${q[k] ?? ''} placeholder=${ph || '不限'} onInput=${(v) => put({ [k]: v === '' ? undefined : +v })} /></${Field}>`;
const Text = ({ q, put, k, label, ph, max = 60 }) => html`<${Field} label=${label}><${Input} value=${q[k] || ''} maxlength=${max} placeholder=${ph || ''} onInput=${(v) => put({ [k]: v || undefined })} /></${Field}>`;
const Flip = ({ q, put, k, label, hint, also }) => html`<${Field} label=${label} hint=${hint} row><${Toggle} on=${!!q[k]} label=${label} onChange=${(v) => put({ [k]: v || undefined, ...also?.(v) })} /></${Field}>`;
const Pair = ({ children }) => html`<div class="fz-pair">${children}</div>`;
const Money = ({ q, put }) => html`<${Flip} q=${q} put=${put} k="money" label="這是金額" />${!q.money && html`<${Text} q=${q} put=${put} k="unit" label="單位" ph="例如 人、公斤" max=${8} />`}`;
const Choices = ({ q, put }) => html`${q.type !== 'select' && html`<${Field} label="排列"><${Seg} block value=${q.cols || 0} onChange=${(cols) => put({ cols: cols || undefined })} options=${[{ v: 0, label: '自動' }, { v: 1, label: '一欄' }, { v: 2, label: '兩欄' }, { v: 3, label: '三欄' }]} /></${Field}>`}
  ${(q.type === 'multi' || q.many) && html`<${Pair}><${Num} q=${q} put=${put} k="min" label="至少選" step="1" /><${Num} q=${q} put=${put} k="max" label="最多選" step="1" /></${Pair}>`}<${Flip} q=${q} put=${put} k="shuffle" label="每個人看到的順序不同" hint="減少大家都選第一個" />
  ${q.type !== 'picture' && html`<${Flip} q=${q} put=${put} k="priced" label="選項帶數字" hint="價錢或分數，計算題會用到" also=${(on) => (on ? {} : { options: q.options.map(({ n, price, ...o }) => o) })} />${q.priced && html`<${Field} label="把數字當價錢顯示出來" row><${Toggle} on=${!!q.options?.some((o) => o.price)} label="顯示價錢" onChange=${(v) => put({ options: q.options.map((o) => ({ ...o, price: v || undefined })) })} /></${Field}>`}`}`;

// 公式存的是題目的 id，畫面上換成題目的名字，改題目也不會壞
const labels = (qs) => { const used = new Map(); return new Map(qs.filter(isInput).map((q) => { const base = (q.title || '沒有題目').replace(/[{}]/g, ''), n = (used.get(base) || 0) + 1; used.set(base, n); return [q.id, n > 1 ? `${base} ${n}` : base]; })); };
export const toNames = (f, map) => String(f || '').replace(/\{([^}]+)\}/g, (m, id) => (map.has(id) ? `{${map.get(id)}}` : m));
export const toIds = (f, map) => { const back = new Map([...map].map(([id, n]) => [n, id])); return String(f || '').replace(/\{([^}]+)\}/g, (m, n) => (back.has(n.trim()) ? `{${back.get(n.trim())}}` : m)); };
function Formula({ q, put, form }) {
  const before = form.questions.filter((x) => x.id !== q.id && isInput(x) && !['file', 'sign', 'long', 'rank'].includes(x.type)), map = labels(form.questions), [text, set] = useState(toNames(q.formula, map)), [calc, setCalc] = useState(null), [at, setAt] = useState(null);
  useEffect(() => { import('../../calc/formula.mjs').then((m) => setCalc(() => m.calculate)); }, []); useEffect(() => set(toNames(q.formula, map)), [q.id]);
  const save = (t) => { set(t); const formula = toIds(t, map), r = calc?.(formula, { field: () => 1, now: new Date() }, { mode: 'field' }); put({ formula, words: r?.ok && typeof r.value === 'string' ? true : undefined }); }, r = calc && q.formula?.trim() ? calc(q.formula, { field: (id) => (map.has(id) ? 1 : undefined), now: new Date() }, { mode: 'field' }) : null;
  const add = (id) => { const chip = `{${map.get(id)}}`, i = at ?? text.length; save(text.slice(0, i) + chip + text.slice(i)); setAt(i + chip.length); };
  return html`<${Field} label="怎麼算" hint=${r && (r.ok ? `每題都當 1 來算會是 ${typeof r.value === 'number' ? numberText(q, r.value) : r.text}` : '')} error=${r && !r.ok ? r.error?.message || '這個算式還看不懂' : ''}><${Area} rows=${2} value=${text} onInput=${save} onBlur=${(e) => setAt(e.target.selectionStart)} placeholder="點下面的題目放進來，例如 {數量} * 120" /></${Field}>
    ${before.length > 0 && html`<div class="fz-chips">${before.map((x) => html`<button type="button" key=${x.id} onClick=${() => add(x.id)}>${map.get(x.id)}</button>`)}</div>`}
    <${Field} label="給填的人看"><${Seg} block value=${q.show || 'here'} onChange=${(show) => put({ show })} options=${[{ v: 'here', label: '填的時候' }, { v: 'end', label: '填完之後' }, { v: 'never', label: '不給看' }]} /></${Field}>
    <${Money} q=${q} put=${put} /><${Field} label="小數"><${Seg} block value=${q.digits ?? -1} onChange=${(d) => put({ digits: d < 0 ? undefined : d })} options=${[{ v: -1, label: '自動' }, { v: 0, label: '整數' }, { v: 1, label: '1 位' }, { v: 2, label: '2 位' }]} /></${Field}>`;
}
const FORMATS = [{ v: 'text', label: '什麼都可以' }, { v: 'email', label: 'Email' }, { v: 'phone', label: '電話' }, { v: 'url', label: '網址' }, { v: 'pattern', label: '自己訂格式' }];
const SETS = {
  short: ({ q, put }) => html`<${Field} label="要填什麼"><${Select} value=${q.format || 'text'} options=${FORMATS} onChange=${(format) => put({ format: format === 'text' ? undefined : format })} /></${Field}>${q.format === 'pattern' && html`<${Text} q=${q} put=${put} k="pattern" label="格式（正規表示式）" ph="例如 [A-Z]\\d{4}" max=${200} /><${Text} q=${q} put=${put} k="patternSay" label="不對時怎麼說" ph="例如 學號是一個英文字加四個數字" />`}<${Text} q=${q} put=${put} k="hint" label="框裡的提示" />${(!q.format || q.format === 'text') && html`<${Num} q=${q} put=${put} k="max" label="最多幾個字" step="1" />`}`,
  long: ({ q, put }) => html`<${Text} q=${q} put=${put} k="hint" label="框裡的提示" /><${Pair}><${Num} q=${q} put=${put} k="min" label="至少幾個字" step="1" /><${Num} q=${q} put=${put} k="max" label="最多幾個字" step="1" /></${Pair}>`,
  single: Choices, multi: Choices, select: Choices, picture: ({ q, put }) => html`<${Flip} q=${q} put=${put} k="many" label="可以選好幾個" /><${Choices} q=${q} put=${put} />`,
  rating: ({ q, put }) => html`<${Field} label="圖案"><${Seg} block value=${q.icon || 'star'} onChange=${(icon) => put({ icon })} options=${[{ v: 'star', label: '星星' }, { v: 'heart', label: '愛心' }, { v: 'thumb', label: '讚' }]} /></${Field}><${Field} label="最高幾分" row><${Stepper} value=${q.max || 5} min=${3} max=${10} onChange=${(max) => put({ max })} /></${Field}>`,
  scale: ({ q, put }) => html`<${Field} label="從" row><${Seg} value=${q.from ?? 1} onChange=${(from) => put({ from })} options=${[{ v: 0, label: '0' }, { v: 1, label: '1' }]} /></${Field}><${Field} label="到" row><${Stepper} value=${q.to ?? 5} min=${3} max=${10} onChange=${(to) => put({ to })} /></${Field}><${Pair}><${Text} q=${q} put=${put} k="lo" label="最低代表" ph="很不同意" max=${16} /><${Text} q=${q} put=${put} k="hi" label="最高代表" ph="很同意" max=${16} /></${Pair}>`,
  matrix: ({ q, put }) => html`<${Flip} q=${q} put=${put} k="many" label="每一列可以選好幾個" />`,
  date: ({ q, put }) => html`<${Field} label="要填"><${Seg} block value=${q.want || 'date'} onChange=${(want) => put({ want })} options=${[{ v: 'date', label: '日期' }, { v: 'time', label: '時間' }, { v: 'datetime', label: '都要' }]} /></${Field}>${q.want !== 'time' && html`<${Pair}><${Field} label="最早"><${DateField} value=${q.min || null} onChange=${(v) => put({ min: v || undefined })} /></${Field}><${Field} label="最晚"><${DateField} value=${q.max || null} onChange=${(v) => put({ max: v || undefined })} /></${Field}></${Pair}>`}`,
  number: ({ q, put }) => html`<${Money} q=${q} put=${put} /><${Flip} q=${q} put=${put} k="integer" label="只能整數" hint="會出現加減按鈕" /><${Pair}><${Num} q=${q} put=${put} k="min" label="最小" /><${Num} q=${q} put=${put} k="max" label="最大" /></${Pair}>`,
  slider: ({ q, put }) => html`<${Pair}><${Num} q=${q} put=${put} k="min" label="從" ph="0" /><${Num} q=${q} put=${put} k="max" label="到" ph="100" /></${Pair}><${Num} q=${q} put=${put} k="step" label="每一格" ph="1" /><${Money} q=${q} put=${put} />`,
  file: ({ q, put }) => html`<${Field} label="收什麼"><${Seg} block value=${q.accept || 'any'} onChange=${(accept) => put({ accept })} options=${[{ v: 'image', label: '只收照片' }, { v: 'any', label: '任何檔案' }]} /></${Field}><${Field} label="最多幾個" row><${Stepper} value=${q.max || 1} min=${1} max=${10} onChange=${(max) => put({ max })} /></${Field}><${Field} label="每個最大"><${Seg} block value=${q.mb || 10} onChange=${(mb) => put({ mb })} options=${[5, 10, 20].map((v) => ({ v, label: v + ' MB' }))} /></${Field}>`,
  rank: ({ q, put }) => html`<${Field} label="只要排前幾名" hint=${q.top ? '' : '全部都要排'} row><${Stepper} value=${q.top || 0} min=${0} max=${Math.max(1, (q.options || []).length)} onChange=${(top) => put({ top: top || undefined })} /></${Field}><${Flip} q=${q} put=${put} k="shuffle" label="每個人看到的順序不同" />`,
  calc: Formula
};
export function QuestionPanel({ id, qid, act }) {
  const form = store.get(id), q = form?.questions.find((x) => x.id === qid); if (!q) return html`<div class="fz-none"><p>點一題來改。</p></div>`;
  const S = SETS[q.type], put = (p) => act.put(qid, p), cond = condOf(qid, form.rules, new Map(form.questions.map((x) => [x.id, x])));
  return html`<div class="cz-form fz-set" key=${qid + q.type}>${S && html`<${S} q=${q} put=${put} form=${form} />`}${!['text', 'page'].includes(q.type) && html`<${Field} label="補充說明"><${Area} rows=${2} value=${q.desc || ''} onInput=${(desc) => put({ desc: desc || undefined })} placeholder="題目下面的小字" /></${Field}>`}
    ${q.type !== 'page' && !q.img && html`<${Btn} icon="image" onClick=${async () => { const img = await pickPhoto(); if (img) put({ img }); }}>放一張圖</${Btn}>`}${isAsked(q) && html`<${Btn} icon="git-branch" onClick=${() => act.rule(qid)}>${cond ? '改條件' : '什麼時候才問'}</${Btn}>`}</div>`;
}

export function LookPanel({ id }) {
  const form = store.get(id); if (!form) return null; const look = { ...DEFAULT_LOOK, ...form.look }, set = (p) => store.update(id, { look: { ...look, ...p } }, { label: '改表單外觀', merge: 'look:' + id }), save = (p, label) => store.update(id, p, { label, merge: 'form:' + id }), art = look.style !== 'big' && look.style !== 'plain';
  FORM_FONTS.forEach((f) => wantFont({ font: f.id }));
  return html`<div class="cz-form fz-look"><${Field} label="版型"><div class="fz-styles" role="radiogroup" aria-label="版型">${STYLES.map((s) => html`<button type="button" role="radio" key=${s.id} title=${s.desc} aria-checked=${look.style === s.id} class=${cx(look.style === s.id && 'is-on')} onClick=${() => set({ style: s.id })}><${FormMini} form=${{ ...form, look: { ...look, style: s.id } }} /><span>${s.name}</span></button>`)}</div></${Field}>
    <${Field} label="顏色"><${ColorDots} value=${look.color} colors=${FORM_COLORS} custom onChange=${(color) => set({ color })} /></${Field}>
    ${art && html`<${Field} label="封面"><div class="fz-arts" role="radiogroup" aria-label="封面">${COVERS.map(([c, name]) => html`<button type="button" role="radio" key=${c} aria-checked=${!look.coverBlob && look.cover === c} aria-label=${name} title=${name} class=${cx(!look.coverBlob && look.cover === c && 'is-on')} onClick=${() => set({ cover: c, coverBlob: null })}><i style=${{ backgroundImage: coverURL(c, look, { w: 600, h: 360 }) }} /></button>`)}<button type="button" class=${cx('is-own', look.coverBlob && 'is-on')} onClick=${async () => { const b = await pickPhoto(); if (b) set({ coverBlob: b }); }}>${look.coverBlob ? html`<${Pic} id=${look.coverBlob} />` : html`<${Icon} n="image-plus" /><span>自己的照片</span>`}</button></div></${Field}>`}
    <${Field} label="字體"><${Options} label="字體" cols=${2} value=${look.font} onChange=${(font) => set({ font })} options=${FORM_FONTS.map((f) => ({ v: f.id, label: html`<span style=${{ fontFamily: f.stack, fontSize: '17px' }}>${f.name}</span>` }))} /></${Field}>
    <${Field} label="填的方式"><${Seg} block value=${form.mode} onChange=${(mode) => save({ mode }, '改填的方式')} options=${[{ v: 'page', label: '一整頁' }, { v: 'one', label: '一題一頁' }]} /></${Field}>
    <${Field} label="深淺"><${Seg} block value=${look.tone} onChange=${(tone) => set({ tone })} options=${[{ v: 'light', label: '淺' }, { v: 'dark', label: '深' }, { v: 'auto', label: '看對方裝置' }]} /></${Field}>
    <${Field} label="題目前面加編號" row><${Toggle} on=${!!form.numbered} label="題目前面加編號" onChange=${(numbered) => save({ numbered: numbered || undefined }, '改題號')} /></${Field}><${Field} label="送出按鈕的字"><${Input} value=${form.sendText || ''} placeholder="送出" maxlength="10" onInput=${(v) => save({ sendText: v || undefined }, '改送出按鈕')} /></${Field}></div>`;
}
