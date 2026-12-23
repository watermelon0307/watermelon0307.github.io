// 條件：寫成「如果…就…」的句子。看的時候是一句話，點一下就能改。
import { html, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Input, Select, DateField, popover, Check, cx } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { OPS, familyOf, needsValue, isAsked, isInput, isPick, optionOf, dateText, numberText, isBlank } from './fill/logic.mjs';

const nameOf = (q) => (q?.title || '').trim() || '還沒寫的題目', cut = (s, n = 16) => ([...s].length > n ? [...s].slice(0, n).join('') + '…' : s);
export const DOES = [{ v: 'show', label: '才會出現' }, { v: 'hide', label: '不要出現' }, { v: 'skip', label: '直接跳到' }, { v: 'end', label: '就結束，不用再填' }];
const valueText = (q, c) => (!needsValue(c.op) || isBlank(c.v) ? '' : isPick(q) ? [].concat(c.v).map((id) => (id === 'other' ? q.otherName || '其他' : optionOf(q, id)?.name)).filter(Boolean).map((x) => `「${cut(x)}」`).join('或') : q.type === 'date' ? dateText(c.v) : typeof c.v === 'number' ? numberText(q, c.v) : `「${c.v}」`);
export const ifText = (c, byId) => { const q = byId.get(c.q); if (!q) return '（題目不見了）'; const op = OPS[familyOf(q)].find(([id]) => id === c.op)?.[1] || ''; return `「${cut(nameOf(q))}」${op}${valueText(q, c)}`; };
/** 整句：如果「會來嗎」選了「不行」，就結束 */
export function ruleText(r, byId) { const to = (r.to || []).map((id) => byId.get(id)).filter(Boolean).map((q) => `「${cut(nameOf(q))}」`).join('、'), cond = r.if.map((c) => ifText(c, byId)).join(r.any ? '，或是' : '，而且'); return { cond, then: r.do === 'end' ? '結束，不用再填' : r.do === 'skip' ? `跳到${to}` : r.do === 'hide' ? `不問${to}` : `才問${to}` }; }
/** 某一題底下的小字：什麼時候才出現 */
export function condOf(id, rules, byId) { const own = (rules || []).filter((r) => (r.do === 'show' || r.do === 'hide') && r.to?.includes(id) && r.if.length); return own.length ? own.map((r) => ruleText(r, byId).cond + (r.do === 'show' ? '時才問' : '時不問')).join('；') : ''; }
export const newRule = (q, target) => ({ id: 'r' + shortId(5), if: [{ q: q?.id || '', op: q ? OPS[familyOf(q)][0][0] : '', v: undefined }], do: 'show', to: target ? [target] : [] });

function Pickers({ list, value, onChange, label, all }) {
  const v = [].concat(value ?? []), flip = (id) => onChange(v.includes(id) ? v.filter((x) => x !== id) : [...v, id]), names = v.map((id) => list.find((o) => o.id === id)?.name).filter(Boolean);
  return html`<button type="button" class=${cx('cz-sel', !names.length && 'is-empty')} aria-label=${label} onClick=${(e) => popover(e, () => html`<${Many} list=${list} start=${v} onFlip=${flip} />`, { width: 280 })}><span>${names.length ? names.map((n) => cut(n, 12)).join('、') : all || '選一個'}</span><${Icon} n="caret-down" /></button>`;
}
function Many({ list, start, onFlip }) { const [v, set] = useState(start); return html`<div class="fz-many">${list.map((o) => html`<label key=${o.id}><${Check} on=${v.includes(o.id)} label=${o.name} onChange=${() => { set(v.includes(o.id) ? v.filter((x) => x !== o.id) : [...v, o.id]); onFlip(o.id); }} /><span>${o.name}</span></label>`)}</div>`; }
function Value({ q, c, put }) {
  if (!needsValue(c.op)) return null;
  if (isPick(q)) return html`<${Pickers} label="哪個選項" list=${[...(q.options || []).map((o, i) => ({ id: o.id, name: o.name || `第 ${i + 1} 個` })), ...(q.other ? [{ id: 'other', name: q.otherName || '其他' }] : [])]} value=${c.v} onChange=${(v) => put({ v })} />`;
  if (q.type === 'date') return q.want === 'time' ? html`<${Input} value=${c.v || ''} placeholder="18:00" onInput=${(v) => put({ v })} />` : html`<${DateField} value=${c.v || null} onChange=${(v) => put({ v })} />`;
  const n = familyOf(q) === 'number'; return html`<${Input} type=${n ? 'number' : 'text'} value=${c.v ?? ''} placeholder=${n ? '數字' : '哪些字'} onInput=${(v) => put({ v: n ? (v === '' ? undefined : +v) : v })} class="fz-short" />`;
}
/** 改一條。onChange 直接存，不用另外按儲存 */
export function RuleEdit({ rule: r, form, onChange, onRemove, onClose }) {
  const qs = form.questions, byId = new Map(qs.map((q) => [q.id, q])), name = (q) => ({ v: q.id, label: `${qs.indexOf(q) + 1}. ${cut(nameOf(q), 22)}` }), put = (i, p) => onChange({ ...r, if: r.if.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const lastIf = Math.max(-1, ...r.if.map((c) => qs.findIndex((q) => q.id === c.q))), targets = qs.filter((q, i) => (r.do === 'skip' ? i > lastIf : !r.if.some((c) => c.q === q.id)));
  return html`<div class="fz-rule is-on">${r.if.map((c, i) => { const q = byId.get(c.q); return html`<div class="fz-rule-l" key=${i}><b>${i === 0 ? '如果' : html`<button type="button" class="cz-link" title="換成${r.any ? '而且' : '或是'}" onClick=${() => onChange({ ...r, any: !r.any })}>${r.any ? '或是' : '而且'}</button>`}</b><${Select} label="哪一題" placeholder="哪一題" value=${c.q || null} options=${qs.filter(isInput).map(name)} onChange=${(id) => { const x = byId.get(id); put(i, { q: id, op: OPS[familyOf(x)][0][0], v: undefined }); }} />${q && html`<${Select} label="怎麼比" value=${c.op} options=${OPS[familyOf(q)].map(([v, label]) => ({ v, label }))} onChange=${(op) => put(i, { op })} /><${Value} q=${q} c=${c} put=${(p) => put(i, p)} />`}${r.if.length > 1 && html`<${IconBtn} n="x" size="s" label="拿掉這個條件" onClick=${() => onChange({ ...r, if: r.if.filter((_, k) => k !== i) })} />`}</div>`; })}
    <div class="fz-rule-l"><b>就</b>${r.do === 'skip' || r.do === 'end' ? null : html`<${Pickers} label="哪些題" all="哪些題" list=${targets.filter((q) => q.type !== 'page').map((q) => ({ id: q.id, name: nameOf(q) }))} value=${r.to} onChange=${(to) => onChange({ ...r, to })} />`}<${Select} label="做什麼" value=${r.do} options=${DOES} onChange=${(d) => onChange({ ...r, do: d, to: d === 'end' ? [] : d === 'skip' ? [] : r.do === 'skip' ? [] : r.to })} />${r.do === 'skip' && html`<${Select} label="跳到哪一題" placeholder="哪一題" value=${r.to?.[0] || null} options=${targets.map(name)} onChange=${(id) => onChange({ ...r, to: [id] })} />`}</div>
    ${r.do === 'end' && html`<${Input} value=${r.say || ''} onInput=${(say) => onChange({ ...r, say })} placeholder="結束時說什麼，例如 沒關係，下次再約" maxlength="80" />`}
    <footer><button type="button" class="cz-link" onClick=${() => onChange({ ...r, if: [...r.if, { q: '', op: '', v: undefined }] })}>再加一個條件</button><span class="sp" /><${IconBtn} n="trash-2" label="刪掉這條" onClick=${onRemove} /><${Btn} onClick=${onClose}>好了</${Btn}></footer></div>`;
}
export function Rules({ form, open, setOpen, save }) {
  const byId = new Map(form.questions.map((q) => [q.id, q])), rules = form.rules || [], ask = form.questions.filter((q) => isAsked(q)), first = ask.find(isPick) || ask[0]; if (form.questions.length < 2 && !rules.length) return null;
  const add = () => { const r = newRule(first); save([...rules, r], '加一條條件'); setOpen(r.id); }, put = (r) => save(rules.map((x) => (x.id === r.id ? r : x)), '修改條件'), drop = (id) => { save(rules.filter((x) => x.id !== id), '刪掉一條條件'); setOpen(null); };
  return html`<section class="fz-rules" id="fz-rules"><header><h2>依回答改變題目</h2>${rules.length > 0 && html`<${Btn} kind="plain" icon="plus" onClick=${add}>加一條</${Btn}>`}</header>${!rules.length && html`<p>例如：如果「會來嗎」選了「不行」，就結束，不用再填。<button type="button" class="cz-link" onClick=${add}>加一條</button></p>`}
    ${rules.map((r) => { if (open === r.id) return html`<${RuleEdit} key=${r.id} rule=${r} form=${form} onChange=${put} onRemove=${() => drop(r.id)} onClose=${() => setOpen(null)} />`; const t = ruleText(r, byId), bad = !r.if.length || r.if.some((c) => !byId.has(c.q) || (needsValue(c.op) && isBlank(c.v))) || (r.do !== 'end' && !r.to?.length); return html`<button type="button" key=${r.id} class=${cx('fz-rule', bad && 'is-bad')} onClick=${() => setOpen(r.id)}><span><b>如果</b>${t.cond}</span><span><b>就</b>${t.then}</span>${bad && html`<small>還沒寫完，先不會作用</small>`}</button>`; })}</section>`;
}
