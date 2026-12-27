import {HiddenForm} from './hidden-form.mjs';
// 分帳、還錢、退款的表單。算法在 split.mjs。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Select, Stepper, Field, DateField, sheet, menu, prompt, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import * as P from './split.mjs';
import { SharedItems, SharedPayments, linesFor } from './split-lines.mjs';
import { validSplit } from './apportion.mjs';
import { readSplit } from './split-entry.mjs';
import { memberIssue } from './bank-model.mjs';
import { moneyValue } from './calc.mjs';

export const Face = ({ name, size = 28 }) => { const t = ['cheese', 'sea', 'strawberry', 'matcha', 'taro', 'caramel'], n = [...String(name)].reduce((a, c) => a + c.codePointAt(0), 0); return html`<span class=${'le-face t-' + (name === '我' ? 'cheese' : t[n % 6])} style=${{ '--av': size + 'px' }} aria-hidden="true">${[...String(name).trim()][0] || '?'}</span>`; };
const askName = async (not = []) => { const n = (await prompt({ title: '誰一起分', placeholder: '名字或稱呼', ok: '加進來', validate: v=>memberIssue(v,not,true) }))?.trim().slice(0, 12); return n || null; };
/** 加一個人：用過的名字直接點，沒有的自己打 */
export async function addWho(e, not, onAdd) { const l = P.friends().filter((n) => !not.includes(n)); if (!l.length) { const n = await askName(not); if (n) onAdd(n); return; } menu(e.currentTarget, [...l.slice(0, 8).map((n) => ({ label: n, icon: 'user', run: () => onAdd(n) })), '-', { label: '新的名字', icon: 'user-plus', run: async () => { const n = await askName(not); if (n) onAdd(n); } }], { title: '誰一起分' }); }

const MODES = [{ v: 'even', label: '平分' }, { v: 'ratio', label: '照比例' }, { v: 'amount', label: '各自金額' }];
/** 分帳：選人、選分法、誰付的。amount 給整筆的金額，下面會直接算出每個人多少 */
export function SplitBox({ v, amount, up, book }) {
  const me = book ? book.me : 'me', s = v.split, nm = (k) => P.memberName(k, book), all = book ? book.members.map((m) => m.id) : [...new Set(['me', ...Object.keys(s?.parts || {}), ...(v.payer && v.payer !== 'me' ? [v.payer] : [])])], parts = s?.parts || {}, on = !!s;
  const split=readSplit(s,v.currency), values=split?.parts||{};
  const put = (p, mode = s.mode, more) => up({ split: { mode, parts:p, ...(s.payments&&{payments:s.payments}) }, ...more }), S = on && amount > 0 ? P.sharesOf({ split, amount, currency: v.currency }) : new Map(), sum = Object.values(values).reduce((a, b) => a + Number(b), 0), off = s?.mode === 'amount' && amount > 0 && L.round(sum-amount,v.currency)!==0;
  if (!on) return html`<${Field} row label="分帳" hint="平分、照比例、幫人代墊"><${Btn} size="s" icon="split" onClick=${(e) => { if (book) up({ split: { mode: 'even', parts: Object.fromEntries(all.map((k) => [k, 1])) }, payer: v.payer || me }); else addWho(e, [], (n) => up({ split: { mode: 'even', parts: { me: 1, [n]: 1 } }, payer: 'me' })); }}>和誰分</${Btn}></${Field}>`;
  const turn = (mode) => mode==='items'?up({split:{...linesFor(v,amount,all),payments:s.payments}}):put(Object.fromEntries((s.mode==='items'?all:Object.keys(parts)).map((k) => [k, mode === 'amount' ? S.get(k) || 0 : 1])), mode), flip = (k) => { const p = { ...parts }; if (Object.hasOwn(p,k)) { if (Object.keys(p).length < 2) return; delete p[k]; } else p[k] = s.mode === 'amount' ? 0 : 1; put(p); };
  return html`<section class="le-split"><header><b>分帳</b><${Seg} size="s" label="怎麼分" value=${s.mode} options=${book?[...MODES,{v:'items',label:'按品項'}]:MODES} onChange=${turn} />${!book&&html`<${IconBtn} n="x" size="s" label="不分帳" onClick=${() => up({ split: null, payer: null })} />`}</header>
    ${s.mode==='items'&&book&&html`<${SharedItems} book=${book} v=${v} amount=${amount} up=${up}/>`}
    <ul>${all.map((k) => { const has = Object.hasOwn(s.mode==="items"?values:parts,k); return html`<li key=${k} class=${has ? '' : 'is-off'}><button type="button" disabled=${s.mode==="items"} aria-pressed=${has} aria-label=${`${nm(k)}${has ? '有分' : '沒有分'}`} onClick=${() => flip(k)}><${Face} name=${nm(k)} /><span>${nm(k)}</span></button>${has && s.mode === 'ratio' && html`<${Stepper} value=${parts[k]} min=${1} max=${99} unit="份" label=${`${nm(k)}幾份`} onChange=${(x) => put({ ...parts, [k]: x })} />`}${has && (s.mode === 'amount' ? html`<${Input} class="le-num-in" inputmode="decimal" value=${parts[k] || ''} placeholder="0" aria-label=${`${nm(k)}多少`} onInput=${(x) => put({ ...parts, [k]: x })} />` : html`<em>${amount > 0 ? L.fmt(S.get(k) || 0, v.currency) : ''}</em>`)}</li>`; })}</ul>
    ${off && !Number.isFinite(sum) && html`<p class="le-warn" role="alert">請核對分帳金額。</p>`}
    ${off && Number.isFinite(sum) && html`<p class="le-warn"><${Icon} n="info" />${sum > amount ? `多了 ${L.fmt(sum - amount, v.currency)}` : `還差 ${L.fmt(amount - sum, v.currency)}`}<button type="button" class="le-link" onClick=${() => { const k = Object.keys(parts), gap = L.round(amount - sum, v.currency), to = k.find((x) => x === me && x in parts) || k[0]; put({ ...parts, [to]: Math.max(0, L.round(values[to] + gap, v.currency)) }); }}>補給我</button></p>`}
    ${book&&html`<${SharedPayments} book=${book} v=${v} up=${up} amount=${amount}/>`}
    ${!s.payments&&html`<footer><label>誰付的<${Select} size="s" label="誰付的" value=${v.payer || me} options=${all.map((k) => ({ v: k, label: nm(k) }))} onChange=${(payer) => up({ payer })} /></label><span class="sp" />${!book && html`<${Btn} size="s" kind="plain" icon="user-plus" onClick=${(e) => addWho(e, all, (n) => put({ ...parts, [n]: s.mode === 'amount' ? 0 : 1 }))}>加人</${Btn}>`}</footer>`}</section>`;
}
/** 分帳填的對不對：各自金額要剛好等於總額 */
export const splitOK=validSplit;
/** 一筆分帳的一行說明 */
export function splitSay(e) { const book = e.bookId ? P.bookOf(e.bookId) : null, me = P.meOf(e), S = P.sharesOf(e), payer = e.payer || me, n = S.size; if(e.split?.payments)return `${n} 人分・${P.paymentsOf(e).size} 人墊付`; if (payer === me) { const rest = [...S].filter(([k]) => k !== me).reduce((a, [, x]) => a + x, 0); return rest ? `${n} 人分・幫忙墊 ${L.fmt(rest, e.currency)}` : ''; } return S.get(me) ? `${n} 人分・${P.memberName(payer, book)}付的` : `${P.memberName(payer, book)}付的`; }

const Money = ({ value, set, cur, label = '金額' }) => html`<div class="le-amtl"><span class="le-cur">${L.displaySign(cur).trim() || L.curOf(cur).name}</span><${Input} auto inputmode="decimal" value=${value} placeholder="0" aria-label=${label} onInput=${set} /></div>`;
const Acc = ({ value, onChange, label }) => html`<${Select} size="s" label=${label} value=${value || ''} options=${[{ v: '', label: '不指定' }, ...L.accounts().filter((a) => !L.isPoint(a.currency)).map((a) => ({ v: a.id, label: titleOf(a) }))]} onChange=${(v) => onChange(v || null)} />`;

/** 還錢：from → to。和我有關的才需要選帳戶 */
export const openSettle = (o) => sheet(({ close }) => html`<${Settle} o=${o} close=${close} />`, { title: o.id ? '改還錢紀錄' : '記還錢', icon: 'hand-coins', size: 's', center: true }).done;
function Settle({ o, close }) {
  const old = o.id && store.peek(o.id), src = old ? { ...old, ...old.settle } : o, book = src.bookId ? P.bookOf(src.bookId) : null, me = book ? book.me : 'me', cur = src.currency || book?.currency || L.base(), out = src.from === me, inn = src.to === me, [amt, set] = useState(src.amount ? String(src.amount) : ''), [date, setD] = useState(src.date || today()), [acc, setA] = useState((old ? old.account || old.to : (out || inn) && L.useAcc()) || null), n = moneyValue(amt,cur);
  if(L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const save = () => { if (!(n > 0)||L.veiled()) return; const d = { type: 'move', amount: n, currency: cur, date, account: out ? acc : null, to: inn ? acc : null, settle: { from: src.from, to: src.to }, bookId: src.bookId || null, title: `${P.memberName(src.from, book)}還${P.memberName(src.to, book)}` }; L.save({ ...d, ...(old && { id: old.id }) }); toast(old ? '改好了' : `${out ? '還了' : inn ? '收到' : '記下'} ${L.fmt(n, cur)}`, { undo: true, icon: 'check-circle' }); close(true); };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><div class="le-pay2"><span><${Face} name=${P.memberName(src.from, book)} size=${40} />${P.memberName(src.from, book)}</span><${Icon} n="arrow-right" /><span><${Face} name=${P.memberName(src.to, book)} size=${40} />${P.memberName(src.to, book)}</span></div><${Money} value=${amt} set=${set} cur=${cur} /><${Field} row label="哪一天"><${DateField} size="s" clear=${false} value=${date} max=${today()} onChange=${setD} /></${Field}>${(out || inn) && L.accounts().length > 0 && html`<${Field} row label=${out ? '從哪裡付' : '放進哪裡'}><${Acc} label="帳戶" value=${acc} onChange=${setA} /></${Field}>`}
    <footer>${old && html`<${Btn} kind="plain" icon="trash" onClick=${() => { if(!L.drop(old))return toast("請先核對訂單配對、退款或報銷紀錄。",{tone:"warn"}); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); }}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!(n > 0)}>${old ? '儲存' : '記下來'}</${Btn}></footer></form>`;
}

/** 退款：看得到原來那筆和已經退了多少 */
export const openRefund = (e) => sheet(({ close }) => html`<${Refund} e=${e} close=${close} />`, { title: '退款', sub: L.nameOf(e), icon: 'undo-2', size: 's', center: true }).done;
function Refund({ e, close }) {
  const had = L.refundsOf(e.id), back = L.refunded(e.id), rest = L.round(Math.max(0, e.amount - back), e.currency), [amt, set] = useState(rest ? String(rest) : ''), [date, setD] = useState(today()), [acc, setA] = useState(e.account || null), n = moneyValue(amt,e.currency), over = L.round(n-rest,e.currency)>0;
  if(!L.editable(store.get(e.id)))return null;
  if(L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const save = () => { if (!(n > 0) || over || L.veiled()) return; try{L.refund(e, { amount: n, date, account: acc });}catch(x){return toast(x.message,{tone:'warn'});} toast(`退回 ${L.fmt(n, e.currency)}`, { undo: true, icon: 'check-circle' }); close(true); };
  return html`<form class="le-form" onSubmit=${(x) => { x.preventDefault(); save(); }}><dl class="le-dl"><div><dt>原本</dt><dd>${L.fmt(e.amount, e.currency)}</dd></div>${had.map((r) => html`<div key=${r.id}><dt>${fmtShort(r.date)} 退款</dt><dd>${L.fmt(r.amount, r.currency)}</dd></div>`)}</dl><${Money} value=${amt} set=${set} cur=${e.currency} label="退多少" />${over && html`<p class="le-warn"><${Icon} n="info" />最多還能退 ${L.fmt(rest, e.currency)}</p>`}<${Field} row label="哪一天"><${DateField} size="s" clear=${false} value=${date} min=${e.date} onChange=${setD} /></${Field}>${!P.bookOf(e.bookId)?.financeProject&&L.accounts().length > 0 && html`<${Field} row label="退到哪裡"><${Acc} label="退到哪裡" value=${acc} onChange=${setA} /></${Field}>`}<p class="cz-dim">會從「${L.catOf(e.category).name}」的支出扣掉，不算收入。</p><footer><span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!(n > 0) || over}>記下來</${Btn}></footer></form>`;
}
