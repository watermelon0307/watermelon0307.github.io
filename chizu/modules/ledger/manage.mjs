// 帳戶、分類、幣別與每月從幾號算。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { fmtShort } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Select, Stepper, Field, List, Row, Toggle, Options, sheet, menu, confirm, toast, pickIcon, useSort, moveIn, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { tidy } from './calc.mjs';
import { CatIcon } from './parts.mjs';

// ── 帳戶 ──
export const openAccounts = () => sheet(({ close }) => html`<${Accounts} close=${close} />`, { title: '帳戶', icon: 'wallet', size: 'm', actions: () => html`<${Btn} size="s" icon="plus" onClick=${() => openAccount()}>加帳戶</${Btn}>` }).done;
function Accounts() {
  const l = L.accounts(true), w = L.worth(), r = useRef(); useSort(r, { onSort: ({ id, index }) => store.tx('排帳戶', () => moveIn(l, id, index).forEach((a, i) => store.update(a.id, { order: i }))) });
  if (!l.length) return html`<div class="le-none"><p>分開記現金、銀行和信用卡，就知道每一邊還有多少。</p><${Btn} kind="primary" icon="plus" onClick=${() => openAccount()}>加帳戶</${Btn}></div>`;
  return html`<div class="le-acl"><p><span>全部加起來</span><b class=${w.n < 0 ? 'is-neg' : ''}>${L.fmt(w.n)}</b></p>${w.miss > 0 && html`<p class="cz-dim">有 ${w.miss} 個帳戶還沒設匯率。</p>`}<div class="cz-list" data-list="acc" ref=${r}>${l.map((a) => { const b = L.balance(a); return html`<${Row} key=${a.id} data-id=${a.id} icon=${L.accIcon(a)} title=${titleOf(a)} sub=${a.closed ? '收起來了' : ((n) => (n === titleOf(a) ? '' : n))(L.ACC.find((x) => x.id === a.type)?.name || '')} end=${html`<b class=${cx('le-num', b < 0 && 'is-neg')}>${L.fmt(b, a.currency || L.base())}</b>`} onClick=${() => openAccount(a.id)} />`; })}</div></div>`;
}
export const openAccount = (id) => sheet(({ close }) => html`<${AccForm} id=${id} close=${close} />`, { title: id ? '改帳戶' : '加帳戶', icon: 'wallet', size: 'm' }).done;
function AccForm({ id, close }) {
  const a = id && store.peek(id), [v, setV] = useState({ type: a?.type || 'cash', title: a?.title || '', currency: a?.currency || L.base(), closed: !!a?.closed }), [now, setNow] = useState(a ? String(L.balance(a)) : ''), [named, setNamed] = useState(!!a), r = useRef(), up = (p) => setV((x) => ({ ...x, ...p })), title = v.title || (named ? '' : L.ACC.find((x) => x.id === v.type).name), n = Number(String(now).replace(/[,\s]/g, '').replace(/−/g, '-')), empty = !id && !L.accounts(true).length, loose = empty ? store.where('expense', (e) => !e.account && e.type !== 'move').length : 0, [take, setTake] = useState(true);
  const save = () => { if (!title.trim() || !Number.isFinite(n)) return; store.tx(id ? `改帳戶「${title}」` : `加帳戶「${title}」`, () => { const x = L.saveAcc(id, { ...v, title }); if (loose && take) store.updateMany(store.where('expense', (e) => !e.account && e.type !== 'move').map((e) => e.id), { account: x.id }); store.update(x.id, { start: 0 }); L.saveAcc(x.id, { ...v, title, now: n }); }); toast(id ? '改好了' : `加了「${title}」`, { undo: true, icon: 'check-circle' }); close(); };
  const drop = async () => { const c = store.where('expense', (e) => e.account === id || e.to === id).length; if (await confirm({ title: `刪除「${a.title}」？`, text: c ? `有 ${c} 筆記在這裡，帳會留著，只是不再屬於這個帳戶。也可以改成收起來。` : '', ok: '刪除', danger: true })) { store.remove(id, { label: `刪除帳戶「${a.title}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); } };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Options} label="種類" cols=${5} value=${v.type} options=${L.ACC.map((x) => ({ v: x.id, label: x.name, icon: x.icon }))} onChange=${(type) => up({ type })} /><${Field} label="名稱"><${Input} inputRef=${r} value=${title} onInput=${(t) => { setNamed(true); up({ title: t }); }} maxlength="20" /></${Field}>
    <${Field} label=${v.type === 'card' ? '現在欠多少（欠款寫負的）' : '現在有多少'} hint=${id ? '改成實際的數字，就會校正' : ''}><${Input} value=${now} onInput=${setNow} inputmode="text" placeholder="0" /></${Field}><${Field} row label="幣別"><${Select} size="s" label="幣別" value=${v.currency} options=${L.CURRENCIES.map((c) => ({ v: c.id, label: c.name }))} onChange=${(currency) => up({ currency })} /></${Field}>
    ${loose > 0 && html`<${Field} row label=${`把之前的 ${loose} 筆放進來`}><${Toggle} on=${take} label="把之前的放進來" onChange=${setTake} /></${Field}>`}${id && html`<${Field} row label="收起來" hint="不用了，但帳還留著"><${Toggle} on=${v.closed} label="收起來" onChange=${(closed) => up({ closed })} /></${Field}>`}
    <footer>${id && html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!title.trim() || !Number.isFinite(n)}>${id ? '儲存' : '加進來'}</${Btn}></footer></form>`;
}

// ── 分類 ──
const TINTS = ['cheese', 'caramel', 'matcha', 'sea', 'taro', 'strawberry', 'cocoa', 'gray'];
export const openCats = (type = 'out') => sheet(() => html`<${Cats} type0=${type} />`, { title: '分類', sub: '拖曳排順序，點一下改名稱', icon: 'shapes', size: 'm' }).done;
function Cats({ type0 }) {
  const [type, set] = useState(type0 === 'in' ? 'in' : 'out'), [at, setAt] = useState(null), l = L.cats(type), r = useRef(), put = (n) => L.setCats(type, n); useSort(r, { onSort: ({ id, index }) => put(moveIn(L.cats(type), id, index)), handle: '.le-grip' });
  const edit = (id, p) => put(l.map((c) => (c.id === id ? { ...c, ...p } : c))), add = () => { const c = { id: 'c' + shortId(5), name: '新分類', icon: 'shapes', tint: TINTS[l.length % 7], words: '' }; put([...l, c]); setAt(c.id); };
  const drop = (c) => { const was = L.cats(type); put(l.filter((x) => x.id !== c.id)); setAt(null); toast(`拿掉「${c.name}」，記過的帳還在`, { action: { label: '復原', run: () => L.setCats(type, was) } }); };
  return html`<div class="le-ce"><${Seg} block label="哪一種" value=${type} options=${[{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }]} onChange=${(v) => { set(v); setAt(null); }} /><div data-list="cats" ref=${r}>${l.map((c) => html`<div key=${c.id} data-id=${c.id} class=${at === c.id ? 'is-open' : ''}><span class="le-grip" aria-hidden="true"><${Icon} n="dots-six-vertical" /></span><button type="button" onClick=${() => setAt(at === c.id ? null : c.id)} aria-expanded=${at === c.id}><${CatIcon} c=${c} size="s" />${c.name}</button>${at === c.id && html`<section><${Field} label="名稱"><${Input} value=${c.name} onInput=${(name) => name.trim() && edit(c.id, { name: name.trim().slice(0, 12) })} maxlength="12" /></${Field}><${Field} label="出現這些字就猜是它" hint="用空格分開"><${Input} value=${c.words || L.CATS[type].find((x) => x.id === c.id)?.words || ''} onChange=${(words) => edit(c.id, { words })} /></${Field}><div class="le-ce-t"><${Btn} size="s" icon=${c.icon} onClick=${async (e) => { const i = await pickIcon(e.currentTarget, c.icon); if (i) edit(c.id, { icon: i }); }}>換圖示</${Btn}><span role="radiogroup" aria-label="顏色">${TINTS.map((t) => html`<button type="button" key=${t} role="radio" aria-checked=${c.tint === t} aria-label=${t} class=${cx('t-' + t, c.tint === t && 'is-on')} onClick=${() => edit(c.id, { tint: t })} />`)}</span><${IconBtn} n="trash" size="s" label=${`拿掉「${c.name}」`} onClick=${() => drop(c)} /></div></section>`}</div>`)}</div>
    <footer><${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加分類</${Btn}><span class="sp" />${settings.get('ledger.cats', {})[type] && html`<${Btn} size="s" kind="plain" onClick=${() => { const was = L.cats(type); L.setCats(type, null); toast('換回預設分類', { action: { label: '復原', run: () => L.setCats(type, was) } }); }}>恢復預設</${Btn}>`}</footer></div>`;
}

// ── 幣別、匯率、每月從幾號算 ──
export const openPrefs = () => sheet(() => html`<${Prefs} />`, { title: '收支設定', icon: 'sliders-horizontal', size: 'm' }).done;
function Prefs() {
  const b = L.base(), rates = settings.get('ledger.rates', {}), used = new Set([...Object.keys(rates), ...store.all('expense').map((e) => e.currency), ...store.all('sub').map((e) => e.currency), ...L.accounts(true).map((a) => a.currency)].filter((c) => c && c !== b)), rest = L.CURRENCIES.filter((c) => c.id !== b && !used.has(c.id));
  return html`<div class="le-pr"><${List}><${Field} row label="主要幣別"><${Select} size="s" label="主要幣別" value=${b} options=${L.CURRENCIES.map((c) => ({ v: c.id, label: c.name }))} onChange=${(v) => settings.set('ledger.currency', v)} /></${Field}><${Field} row label="每月從幾號算" hint="例如發薪日"><${Stepper} value=${L.first()} min=${1} max=${28} unit="號" label="每月從幾號算" onChange=${(v) => settings.set('ledger.first', v === 1 ? undefined : v)} /></${Field}><${Field} row label="平常用哪個帳戶"><${Select} size="s" label="平常用哪個帳戶" value=${settings.get('ledger.account', '')} options=${[{ v: '', label: '上次用的' }, ...L.accounts().map((a) => ({ v: a.id, label: titleOf(a) }))]} onChange=${(v) => settings.set('ledger.account', v || undefined)} /></${Field}></${List}>
    <h4>匯率</h4><p class="cz-dim">自己填，芝芝不會連出去查。改了只影響之後記的。</p>${[...used].map((c) => html`<${Field} row key=${c} label=${`1 ${L.curOf(c).name}`} hint=${rates[c]?.r ? `${fmtShort(rates[c].at)} 填的` : "還沒填"}><span class="le-rate"><${Input} inputmode="decimal" value=${rates[c]?.r ?? ''} placeholder="0" aria-label=${`1 ${L.curOf(c).name}等於多少${L.curOf(b).name}`} onChange=${(x) => L.setRate(c, +tidy(x))} />${L.curOf(b).name}</span></${Field}>`)}
    <${Btn} size="s" kind="plain" icon="plus" onClick=${(e) => menu(e.currentTarget, rest.map((c) => ({ label: c.name, run: () => settings.set('ledger.rates', (o = {}) => ({ ...o, [c.id]: { r: null, at: null } })) })), { title: '加幣別' })}>加幣別</${Btn}></div>`;
}
