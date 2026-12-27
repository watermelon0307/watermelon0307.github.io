import {selectBase} from './base-change.mjs';
import { openMerge } from './classification.mjs';
import { Currency } from './currency-select.mjs';
// 分類、幣別與每月從幾號算。帳戶在 accounts.mjs。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { fmtShort } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Select, Stepper, Field, List, sheet, menu, toast, pickIcon, useSort, moveIn, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { parseRate } from './calc.mjs';
import { CatIcon } from './parts.mjs';

// ── 分類 ──
const TINTS = ['cheese', 'caramel', 'matcha', 'sea', 'taro', 'strawberry', 'cocoa', 'gray'];
export const openCats = (type = 'out') => sheet(() => html`<${Cats} type0=${type} />`, { title: '分類', sub: '拖曳排順序，點一下改名稱', icon: 'shapes', size: 'm' }).done;
function Cats({ type0 }) {
  const [type, set] = useState(type0 === 'in' ? 'in' : 'out'), [at, setAt] = useState(null), l = L.cats(type), r = useRef(), put = (n) => L.setCats(type, n); useSort(r, { onSort: ({ id, index }) => put(moveIn(L.cats(type), id, index)), handle: '.le-grip' });
  const edit = (id, p) => put(l.map((c) => (c.id === id ? { ...c, ...p } : c))), add = () => { const c = { id: 'c' + shortId(5), name: '新分類', icon: 'shapes', tint: TINTS[l.length % 7], words: '' }; put([...l, c]); setAt(c.id); };
  const drop = (c) => { const was = L.cats(type); put(l.filter((x) => x.id !== c.id)); setAt(null); toast(`拿掉「${c.name}」，記過的帳還在`, { action: { label: '復原', run: () => L.setCats(type, was) } }); };
  return html`<div class="le-ce"><${Seg} block label="哪一種" value=${type} options=${[{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }]} onChange=${(v) => { set(v); setAt(null); }} /><div data-list="cats" ref=${r}>${l.map((c) => html`<div key=${c.id} data-id=${c.id} class=${at === c.id ? 'is-open' : ''}><span class="le-grip" aria-hidden="true"><${Icon} n="dots-six-vertical" /></span><button type="button" onClick=${() => setAt(at === c.id ? null : c.id)} aria-expanded=${at === c.id}><${CatIcon} c=${c} size="s" />${c.name}</button>${at === c.id && html`<section><${Field} label="名稱"><${Input} value=${c.name} onInput=${(name) => name.trim() && edit(c.id, { name: name.trim().slice(0, 12) })} maxlength="12" /></${Field}>${type === 'out' && html`<${Field} row label="這一類算"><${Seg} size="s" label="這一類算" value=${L.catNeed(c)} options=${[{ v: true, label: '必要' }, { v: false, label: '想要' }]} onChange=${(need) => edit(c.id, { need })} /></${Field}>`}<${Field} label="出現這些字就猜是它" hint="用空格分開"><${Input} value=${c.words || L.CATS[type].find((x) => x.id === c.id)?.words || ''} onChange=${(words) => edit(c.id, { words })} /></${Field}><div class="le-ce-t"><${Btn} size="s" icon=${c.icon} onClick=${async (e) => { const i = await pickIcon(e.currentTarget, c.icon); if (i) edit(c.id, { icon: i }); }}>換圖示</${Btn}><span role="radiogroup" aria-label="顏色">${TINTS.map((t) => html`<button type="button" key=${t} role="radio" aria-checked=${c.tint === t} aria-label=${t} class=${cx('t-' + t, c.tint === t && 'is-on')} onClick=${() => edit(c.id, { tint: t })} />`)}</span><${IconBtn} n="trash" size="s" label=${`拿掉「${c.name}」`} onClick=${() => drop(c)} /></div>${l.length>1&&html`<${Btn} kind="plain" icon="git-merge" size="s" onClick=${()=>openMerge(type,c)}>合併分類</${Btn}>`}</section>`}</div>`)}</div>
    <footer><${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加分類</${Btn}><span class="sp" />${settings.get('ledger.cats', {})[type] && html`<${Btn} size="s" kind="plain" onClick=${() => { const was = L.cats(type); L.setCats(type, null); toast('換回預設分類', { action: { label: '復原', run: () => L.setCats(type, was) } }); }}>恢復預設</${Btn}>`}</footer></div>`;
}

// ── 幣別、匯率、每月從幾號算 ──
export const openPrefs = () => sheet(() => html`<${Prefs} />`, { title: '收支設定', icon: 'sliders-horizontal', size: 'm' }).done;
function RateSetting({cur,base,rate}){
  const [draft,set]=useState(null);
  const commit=x=>{
    const r=parseRate(x);
    set(null);
    if(Number.isNaN(r))return toast('請輸入有效的正數匯率',{tone:'warn'});
    if(base===L.base()&&L.rateFor(cur)===(rate??null))L.setRate(cur,r);
  };
  return html`<span class="le-rate"><${Input} inputmode="decimal" value=${draft??rate??''} maxlength="22"
    placeholder="0" aria-label=${`1 ${L.curOf(cur).name}等於多少${L.curOf(base).name}`}
    onInput=${set} onChange=${commit}/>${L.curOf(base).name}</span>`;
}
function Prefs() {
  const b = L.base(), rates = settings.get('ledger.rates', {}), used = new Set([...L.planCurrencies(),...Object.keys(rates), ...store.all('expense').filter(L.readable).map((e) => e.currency), ...store.all('sub').map((e) => e.currency), ...L.accounts(true).map((a) => a.currency)].filter((c) => c && c !== b && !L.isPoint(c))), rest = L.CURRENCIES.filter((c) => c.id !== b && !used.has(c.id));
  return html`<div class="le-pr"><${List}><${Field} row label="主要幣別"><${Currency} size="s" label="主要幣別" value=${b} onChange=${selectBase} /></${Field}><${Field} row label="每月從幾號算" hint="例如發薪日"><${Stepper} value=${L.first()} min=${1} max=${28} unit="號" label="每月從幾號算" onChange=${(v) => settings.set('ledger.first', v === 1 ? undefined : v)} /></${Field}><${Field} row label="平常用哪個帳戶"><${Select} size="s" label="平常用哪個帳戶" value=${settings.get('ledger.account', '')} options=${[{ v: '', label: '上次用的' }, ...L.accounts().map((a) => ({ v: a.id, label: titleOf(a) }))]} onChange=${(v) => settings.set('ledger.account', v || undefined)} /></${Field}></${List}>
    <h4>匯率</h4><p class="cz-dim">匯率由你填寫。修改後會更新資產估值，已記錄的交易匯率不變。</p>${[...used].map((c) => html`<${Field} row key=${c} label=${`1 ${L.curOf(c).name}`} hint=${rates[c]?.r ? `${fmtShort(rates[c].at)} 填的` : "還沒填"}><${RateSetting} key=${b+c} cur=${c} base=${b} rate=${rates[c]?.r}/></${Field}>`)}
    <${Btn} size="s" kind="plain" icon="plus" onClick=${(e) => menu(e.currentTarget, rest.map((c) => ({ label: c.name, run: () => settings.set('ledger.rates', (o = {}) => ({ ...o, [c.id]: { r: null, at: null } })) })), { title: '加幣別' })}>加幣別</${Btn}></div>`;
}
