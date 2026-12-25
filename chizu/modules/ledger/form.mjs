// 記一筆：上面算式、中間分類、下面數字鍵。手機用畫面上的數字鍵，電腦直接打字，Enter 就存。改一筆也是這張。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtRelDay } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Area, Seg, Select, Field, DateField, Img, sheet, menu, toast, pickFiles, cx, isTouch } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { solve, press, pretty, tidy } from './calc.mjs';

export const TYPES = [{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }, { v: 'move', label: '轉帳' }];
export const openEntry = (o = {}) => sheet(({ close }) => html`<${Entry} o=${o} close=${close} />`, { bare: true, title: o.id ? '改一筆' : '記一筆', size: 'm', side: !!o.id, cls: 'is-le' });

const KEYS = ['7', '8', '9', 'back', '4', '5', '6', '+', '1', '2', '3', '−', '.', '0', '00', '×'], SAY = { back: '刪一個字', '+': '加', '−': '減', '×': '乘' };
export const Pad = ({ onKey }) => html`<div class="le-pad" role="group" aria-label="數字鍵">${KEYS.map((k) => html`<button type="button" key=${k} tabindex="-1" aria-label=${SAY[k] || k} class=${/\d|\./.test(k) ? '' : 'is-op'} onPointerDown=${(e) => e.preventDefault()} onClick=${() => { navigator.vibrate?.(5); onKey(k); }}>${k === 'back' ? html`<${Icon} n="delete" />` : k}</button>`)}</div>`;
/** 分類格子 */
export const CatGrid = ({ type, value, onPick, onEdit }) => html`<div class="le-cats" role="radiogroup" aria-label="分類">${L.cats(type).map((c) => html`<button type="button" key=${c.id} role="radio" aria-checked=${value === c.id} class=${cx('t-' + c.tint, value === c.id && 'is-on')} onClick=${() => onPick(c.id)}><span><${Icon} n=${c.icon} /></span>${c.name}</button>`)}${onEdit && html`<button type="button" class="is-more" onClick=${onEdit}><span><${Icon} n="sliders-horizontal" /></span>編輯</button>`}</div>`;
export const AccSelect = ({ value, onChange, label = '帳戶', none = '不指定', not }) => html`<${Select} size="s" label=${label} value=${value || ''} options=${[...(none ? [{ v: '', label: none }] : []), ...L.accounts().filter((a) => a.id !== not).map((a) => ({ v: a.id, label: titleOf(a), icon: L.accIcon(a) }))]} onChange=${(v) => onChange(v || null)} />`;
/** 沒有設過匯率的外幣：就地問一次 */
export function RateRow({ cur, rate, onRate }) {
  const now = rate ?? L.rateFor(cur), b = L.base(); if (cur === b) return null;
  return html`<${Field} row label=${`1 ${L.curOf(cur).name}`} hint=${now ? '' : '還沒有匯率，先不算進總額'}><span class="le-rate"><${Input} type="text" inputmode="decimal" value=${now ?? ''} placeholder="0" aria-label=${`1 ${L.curOf(cur).name}等於多少${L.curOf(b).name}`} onChange=${(v) => { const n = +tidy(v); if (n > 0) onRate(n); }} />${L.curOf(b).name}</span></${Field}>`;
}
export const curMenu = (e, value, onPick) => menu(e.currentTarget, L.CURRENCIES.map((c) => ({ label: c.name, checked: c.id === value, run: () => onPick(c.id) })), { title: '幣別' });

function Entry({ o, close }) {
  const old = o.id && store.peek(o.id), src = old || o, first = { type: src.type || 'out', currency: src.currency || L.base(), rate: src.rate ?? null, category: src.category || null, account: src.account !== undefined ? src.account : L.useAcc(), to: src.to || null, date: src.date || today(), title: src.title || '', note: src.note || '', receipt: src.receipt || null, projectId: src.projectId || null };
  const [v, setV] = useState(first), [amt, setAmt] = useState(src.amount ? String(src.amount) : ''), [pad, setPad] = useState(true), [picked, setPicked] = useState(!!src.category), [more, setMore] = useState(!!(src.note || src.receipt || src.projectId)), [shake, setShake] = useState(0), box = useRef(), fresh = useRef(!!old), up = (p) => setV((x) => ({ ...x, ...p })), n = solve(amt), ops = /[+−×÷]/.test(amt.slice(1)), touch = isTouch.value;
  useEffect(() => { if (touch) return; const t = setTimeout(() => { box.current?.focus(); if (old) box.current?.select(); }, 60); return () => clearTimeout(t); }, []);
  const key = (k) => { setAmt((s) => press(fresh.current && /\d/.test(k) ? '' : s, k)); fresh.current = false; }, focus = () => { setPad(true); if (!touch) box.current?.focus(); };
  const name = (title) => { up({ title, ...(!picked && v.type !== 'move' && { category: L.guessCat(title, v.type) }) }); };
  const save = (again) => {
    if (!(n > 0)) { setShake((x) => x + 1); focus(); return; } if (v.type === 'move' && (!v.account || !v.to || v.account === v.to)) return toast('轉帳要選兩個不同的帳戶', { tone: 'warn' });
    if (v.rate && v.currency !== L.base()) L.setRate(v.currency, v.rate); const e = L.save({ ...v, ...(old && { id: old.id }), amount: n });
    toast(old ? '改好了' : `${v.type === 'in' ? '收入' : v.type === 'move' ? '轉帳' : '支出'} ${L.fmt(e.amount, e.currency)}`, { undo: true, icon: 'check-circle' }); if (!again) return close(e); setAmt(''); setPicked(false); up({ title: '', note: '', receipt: null, category: null }); focus();
  };
  const photo = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; const { blobs } = await import('../../core/blobs.mjs'); up({ receipt: await blobs.put(f) }); };
  const acc = L.accounts(), projects = store.all('project', { archived: false }).filter((p) => p.status !== 'done');
  return html`<form class="le-add" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <header><${Seg} label="哪一種" value=${v.type} options=${TYPES} onChange=${(type) => { up({ type, category: type === 'move' ? null : L.guessCat(v.title, type) }); setPicked(false); }} /><span class="sp" /><${IconBtn} n="x" label="關閉" onClick=${() => close()} /></header>
    <div class=${cx('le-amt', 'is-' + v.type, shake && 'is-shake')} key=${'s' + shake}><button type="button" aria-label="幣別" onClick=${(e) => curMenu(e, v.currency, (currency) => up({ currency, rate: null }))}>${L.curOf(v.currency).sign.trim()}</button><input ref=${box} value=${touch ? pretty(amt) : amt} inputmode=${touch ? 'none' : 'decimal'} readonly=${touch} placeholder="0" aria-label="金額" autocomplete="off" onFocus=${() => setPad(true)} onInput=${(e) => { fresh.current = false; setAmt(tidy(e.target.value)); }} />${ops && n != null && html`<b>= ${L.fmt(n, v.currency)}</b>`}</div>
    <div class="le-add-b">
      ${v.type !== 'move' && html`<${CatGrid} type=${v.type} value=${v.category} onPick=${(category) => { setPicked(true); up({ category }); }} onEdit=${() => import('./manage.mjs').then((m) => m.openCats(v.type))} />`}
      <${RateRow} cur=${v.currency} rate=${v.rate} onRate=${(rate) => up({ rate })} />
      <div class="le-set"><${DateField} size="s" clear=${false} value=${v.date} label="哪一天" onChange=${(date) => up({ date })} />${v.type === 'move' ? html`<${AccSelect} label="從哪裡" none="從哪裡" value=${v.account} onChange=${(account) => up({ account })} /><${Icon} n="arrow-right" /><${AccSelect} label="到哪裡" none="到哪裡" value=${v.to} not=${v.account} onChange=${(to) => up({ to })} />` : acc.length > 0 && html`<${AccSelect} value=${v.account} onChange=${(account) => up({ account })} />`}</div>
      ${v.type === 'move' && acc.length < 2 && html`<p class="cz-dim">轉帳要有兩個帳戶。<button type="button" class="le-link" onClick=${() => import('./manage.mjs').then((m) => m.openAccounts())}>加帳戶</button></p>`}
      <div class="le-name"><${Input} value=${v.title} onInput=${name} onFocus=${() => setPad(false)} placeholder=${v.type === 'in' ? '哪來的（可以不寫）' : v.type === 'move' ? '備註（可以不寫）' : '買了什麼（可以不寫）'} aria-label="名稱" maxlength="60" enterkeyhint="done" /><${IconBtn} n="dots-three" label="備註、收據" on=${more} onClick=${() => setMore(!more)} /></div>
      ${more && html`<div class="le-more"><${Area} value=${v.note} onInput=${(note) => up({ note })} onFocus=${() => setPad(false)} rows=${2} placeholder="備註" aria-label="備註" />${projects.length > 0 && html`<${Field} row label="算在哪個專案"><${Select} size="s" label="算在哪個專案" value=${v.projectId || ''} options=${[{ v: '', label: '沒有' }, ...projects.map((p) => ({ v: p.id, label: titleOf(p) }))]} onChange=${(x) => up({ projectId: x || null })} /></${Field}>`}<${Field} row label="收據">${v.receipt ? html`<span class="le-rcp"><${Img} id=${v.receipt} alt="收據" /><${IconBtn} n="x" size="s" label="拿掉收據" onClick=${() => up({ receipt: null })} /></span>` : html`<${Btn} size="s" icon="camera" onClick=${photo}>加照片</${Btn}>`}</${Field}></div>`}
    </div>
    ${touch && pad && html`<${Pad} onKey=${key} />`}
    <footer>${old ? html`<${Btn} kind="plain" icon="trash" onClick=${() => { L.drop(old); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); }}>刪除</${Btn}><span class="sp" />` : html`<${Btn} onClick=${() => save(true)}>再記一筆</${Btn}>`}<${Btn} type="submit" kind="primary" class="le-ok">${old ? '儲存' : v.date === today() ? '記下來' : `記在${fmtRelDay(v.date)}`}</${Btn}></footer></form>`;
}
