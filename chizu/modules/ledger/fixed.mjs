import {HiddenForm} from './hidden-form.mjs';
// 固定收支：房租、薪水、訂閱、分期。到期時自動記，或等你按一下再記；要不要由使用者選。訂閱和分期的畫面在 subs.mjs。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Select, Stepper, Field, DateField, Empty, Toggle, sheet, menu, usePress, toast, confirm, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { moneyValue } from './calc.mjs';
import {manageURL} from './recurring.mjs';
import {digits} from './currencies.mjs';
import { canChangeSub, CatIcon, iconFor, Due } from './parts.mjs';
import { TYPES, CatGrid, AccSelect, RateRow, curMenu } from './form.mjs';
import { Face, addWho } from './share.mjs';
import { Subs, Plans, openOne, subMenu } from './subs.mjs';
import { GRPS, grpIn } from './subdata.mjs';

const NAME = { fixed: '固定收支', sub: '訂閱', plan: '分期' };
export const openSub = (id, first = {}) => { if(id&&!canChangeSub(store.peek(id)))return; const as = id ? L.asOf(store.peek(id)) : first.as || 'fixed'; return sheet(({ close }) => html`<${Form} id=${id} first=${{ as, ...first }} close=${close} />`, { title: (id ? '改' : '加') + NAME[as], icon: 'repeat', size: 'm', privateArea:'money',side: !!id }).done; };
const WD = '一二三四五六日';
function Form({ id, first, close }) {
  const [o] = useState(()=>id&&store.peek(id)), src = o || first, was = o && L.countOf(o), [v, setV] = useState(() => ({ as: id ? L.asOf(o) : first.as, type: src.type || 'out', title: src.title || '', currency: src.currency || L.base(), rate: null, category: src.category || null, account: src.account !== undefined ? src.account : L.useAcc(), to: src.to || null, every: src.every || { unit: 'month', n: 1 }, start: src.start || today(), end: src.end || null, times: src.times || null, auto: src.auto ?? true, remind: src.remind ?? 1, paused: !!src.paused, grp: src.grp || 'other', trial: !!src.trial, url: src.url || '', share: src.share || [], alt: src.alt || null })), [amt, setAmt] = useState(src.amount ? String(src.amount) : ''), [picked, setPicked] = useState(!!src.category), [asked, setAsked] = useState(!!id || !!first.as && first.as !== 'fixed'), [own, setOwn] = useState(!!src.grp), up = (p) => setV((x) => ({ ...x, ...p })), plan = v.as === 'plan', sub = v.as === 'sub', n = moneyValue(amt,v.currency), until = v.times ? 'times' : v.end ? 'end' : 'on';
  // 分期：總額和每期互相算；已經繳過的不重複記
  const [all, setAll] = useState(was?.all || 12), [paid, setPaid] = useState(o?.paid0 || 0), [tot, setTot] = useState(o ? String(L.planOf(o)?.total || '') : first.total ? String(first.total) : ''), total = moneyValue(tot,v.currency), rest = Math.max(1, all - paid), fill = (T, k) => { if(T>0){
    const scale=10**digits(v.currency);
    setAmt(String(Math.floor(Math.round(T*scale)/k)/scale));
  } };
  if((id||first.amount!=null)&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const comparison=sub?moneyValue(v.alt?.amount,v.currency):null;
  const invalid=Number.isNaN(n)||plan&&Number.isNaN(total)||Number.isNaN(comparison)||comparison<0;
  const invalidURL=sub&&v.url.trim()&&!manageURL(v.url);
  const good = !invalidURL && !invalid && !Number.isNaN(v.rate) && n > 0 && (v.title.trim() || v.category || v.type === 'move') && (v.type !== 'move' || (v.account && v.to && v.account !== v.to));
  const name = (title) => { const g = grpIn(title); up({ title, ...(!picked && v.type !== 'move' && { category: L.guessCat(title, v.type) || (g ? 'fun' : null) }), ...(!asked && v.type === 'out' && { as: g || /訂閱|會員|月卡/.test(title) ? 'sub' : 'fixed' }), ...(!own && g && { grp: g }) }); };
  const save = () => {
    if (!good||id&&!canChangeSub(o)||(id||first.amount!=null)&&L.veiled()) return; const past = !id && v.start < today(); if (v.rate && v.currency !== L.base() && !L.rateFor(v.currency)) L.setRate(v.currency, v.rate); const { alt, share, url, grp, trial, ...x } = v, first1 = plan && !paid && total > 0 ? L.round(total - n * (all - 1), v.currency) : 0;
    const s = L.saveSub(id, { ...x,...(!sub&&o&&L.asOf(o)==='sub'&&{share:[],trial:false,url:'',alt:null,grp:null,ended:null}), amount: n, times: plan ? rest : v.times, paid0: plan ? paid : 0, firstAmt: plan && first1 > 0 && first1 !== n ? first1 : null, ...(sub && { grp, trial: trial && v.start > today(), url:manageURL(url), share, alt: comparison>0 ? {unit:flip,amount:comparison} : null }) });
    if (v.auto && s.next === today()) L.runAuto(); toast(id ? '改好了' : s.next ? `${past ? '從下一次開始，' : ''}${s.next === today() ? '今天' : fmtShort(s.next)}${v.auto ? '自動記' : '提醒你'}` : '這個已經到期了', { undo: true, icon: 'check-circle' }); close();
  };
  const drop = async () => { if (await confirm({ title: `刪除「${L.nameOf(o)}」？`, text: '已經記下的帳會留著。', ok: '刪除', danger: true })) { if(!canChangeSub(o))return; store.remove(id, { label: `刪除「${L.nameOf(o)}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); } }, flip = v.every.unit === 'year' ? 'month' : 'year';
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>${sub || plan ? '' : html`<${Seg} block label="哪一種" value=${v.type} options=${TYPES} onChange=${(type) => { up({ type, category: type === 'move' ? null : L.guessCat(v.title, type) }); setPicked(false); }} />`}
    <${Field} label="名稱"><${Input} auto=${!id} data-auto=${id?undefined:""} value=${v.title} onInput=${name} placeholder=${plan ? '例如：筆電、冰箱' : sub ? '例如：音樂、雲端空間' : v.type === 'in' ? '例如：薪水' : v.type === 'move' ? '例如：存錢' : '例如：房租、音樂訂閱'} maxlength="40" /></${Field}>
    ${v.type === 'out' && (!id || L.asOf(o) !== 'plan') && html`<${Field} row label="這是"><${Seg} size="s" label="這是" value=${v.as} options=${[{ v: 'fixed', label: '一般固定' }, { v: 'sub', label: '訂閱' }, !id && { v: 'plan', label: '分期' }].filter(Boolean)} onChange=${(as) => { setAsked(true); up({ as, ...(as === 'plan' && { every: { unit: 'month', n: 1 }, category: v.category || 'shop' }) }); }} /></${Field}>`}
    ${invalid&&html`<p role="alert" class="le-warn">請核對金額和幣別的小數位數</p>`}
    ${plan && html`<${Field} label="總共多少"><${Input} value=${tot} onInput=${(x) => { setTot(x);fill(moneyValue(x,v.currency),all); }} inputmode="decimal" placeholder="0" /></${Field}><${Field} row label="共幾期"><${Stepper} value=${all} min=${2} max=${360} unit="期" label="共幾期" onChange=${(k) => { setAll(k); if (paid >= k) setPaid(k - 1); fill(total, k); }} /></${Field}><${Field} row label="已經繳了" hint="開始記之前繳過的"><${Stepper} value=${paid} min=${0} max=${all - 1} unit="期" label="已經繳了" onChange=${setPaid} /></${Field}>`}
    <${Field} label=${plan ? '每期多少' : '金額'}><div class="le-amtl"><button type="button" aria-label="幣別" onClick=${(e) => curMenu(e, v.currency, (currency) => up({ currency, rate: null }))}>${L.displaySign(v.currency).trim()}</button><${Input} value=${amt} onInput=${(x) => { setAmt(x);const t=moneyValue(x,v.currency);if(plan&&t>0)setTot(String(L.round(t*all,v.currency))); }} inputmode="decimal" placeholder="0" aria-label=${plan ? '每期多少' : '金額'} /></div></${Field}><${RateRow} cur=${v.currency} rate=${v.rate} onRate=${(rate) => up({ rate })} />
    ${sub && html`<${Field} row label="種類"><${Select} size="s" label="種類" value=${v.grp} options=${GRPS.map((g) => ({ v: g.id, label: g.name, icon: g.icon }))} onChange=${(grp) => { setOwn(true); up({ grp }); }} /></${Field}><${Field} row label="免費試用中" hint=${v.trial ? '開始扣款前三天會提醒' : ''}><${Toggle} on=${v.trial} label="免費試用中" onChange=${(trial) => up({ trial, ...(trial && v.start <= today() && { start: addDays(today(), 7) }), ...(trial && v.remind < 3 && { remind: 3 }) })} /></${Field}>`}
    ${v.type !== 'move' && html`<${Field} label="分類"><${CatGrid} type=${v.type} value=${v.category} onPick=${(category) => { setPicked(true); up({ category }); }} /></${Field}>`}
    ${!plan && html`<${Field} row label="多久一次"><span class="le-line"><${Stepper} value=${v.every.n || 1} min=${1} max=${24} label="每幾" onChange=${(x) => up({ every: { ...v.every, n: x } })} /><${Select} size="s" label="單位" value=${v.every.unit} options=${L.UNITS} onChange=${(unit) => up({ every: { ...v.every, unit } })} /></span></${Field}>`}
    <${Field} row label=${sub && v.trial ? '開始扣款' : id ? '從哪一天算' : plan ? '下一期' : '第一次'} hint=${v.every.unit === 'week' ? `每${v.every.n > 1 ? ` ${v.every.n} ` : ''}週${WD[(new Date(v.start + 'T00:00').getDay() + 6) % 7]}` : v.every.unit === 'month' ? `每${v.every.n > 1 ? ` ${v.every.n} 個` : ''}月 ${+v.start.slice(8)} 日` : ''}><${DateField} size="s" clear=${false} value=${v.start} onChange=${(start) => up({ start })} /></${Field}>
    ${!plan && !sub && html`<${Field} row label="到什麼時候"><span class="le-line">${until === 'times' && html`<${Stepper} value=${v.times} min=${2} max=${360} unit="期" label="共幾期" onChange=${(times) => up({ times })} />`}${until === 'end' && html`<${DateField} size="s" clear=${false} value=${v.end} onChange=${(end) => up({ end })} />`}<${Select} size="s" label="到什麼時候" value=${until} options=${[{ v: 'on', label: '一直' }, { v: 'times', label: '共幾期' }, { v: 'end', label: '到某天' }]} onChange=${(x) => up({ times: x === 'times' ? v.times || 12 : null, end: x === 'end' ? v.end || addDays(v.start, 365) : null })} /></span></${Field}>`}
    ${(v.type === 'move' || L.accounts().length > 0) && html`<${Field} row label=${v.type === 'move' ? '從哪裡' : '帳戶'}><${AccSelect} value=${v.account} onChange=${(account) => up({ account })} /></${Field}>`}${v.type === 'move' && html`<${Field} row label="到哪裡"><${AccSelect} value=${v.to} not=${v.account} onChange=${(to) => up({ to })} /></${Field}>`}
    ${sub && html`<${Field} row label="一起分的人" hint=${v.share.length && n > 0 ? `我出 ${L.fmt(L.myPart(v,n),v.currency)}` : ''}><span class="le-line">${v.share.map((k) => html`<button type="button" key=${k} class="le-who" aria-label=${`拿掉${k}`} title=${k} onClick=${() => up({ share: v.share.filter((x) => x !== k) })}><${Face} name=${k} />${k}<${Icon} n="x" /></button>`)}<${IconBtn} n="user-plus" size="s" label="加一起分的人" onClick=${(e) => addWho(e, v.share, (k) => up({ share: [...v.share, k] }))} /></span></${Field}>
      <${Field} row label=${flip === 'year' ? '改年繳要多少' : '改月繳要多少'} hint=${comparison>0 && n>0 ? gapSay({every:v.every,amount:n,currency:v.currency,alt:{unit:flip,amount:comparison}}) : '填了就會幫你比'}><${Input} class="le-in-s" inputmode="decimal" value=${v.alt?.amount || ''} placeholder="可以不寫" aria-label="另一種繳法的價錢" onInput=${(x) => up({ alt: { unit: flip, amount: x } })} /></${Field}><${Field} row label="管理網址"><${Input} class="le-in-m" value=${v.url} placeholder="可以不寫" aria-label="管理網址" onInput=${(url) => up({ url })} /></${Field}>${invalidURL&&html`<p role="alert" class="le-warn">請填寫有效的管理網址，不要包含帳號或密碼。</p>`}`}
    <${Field} row label="到期自動記" hint=${v.auto ? '打開芝芝時補上' : '到期時按一下才記'}><${Toggle} on=${v.auto} label="到期自動記" onChange=${(auto) => up({ auto })} /></${Field}><${Field} row label="提前提醒"><${Select} size="s" label="提前提醒" value=${v.remind} options=${[{ v: -1, label: '不用' }, { v: 0, label: '當天' }, { v: 1, label: '前一天' }, { v: 3, label: '三天前' }, { v: 7, label: '一週前' }]} onChange=${(remind) => up({ remind })} /></${Field}>
    ${id && !sub && html`<${Field} row label="停用"><${Toggle} on=${v.paused} label="停用" onChange=${(paused) => up({ paused })} /></${Field}>`}
    <footer>${id && html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!good}>${id ? '儲存' : '加進來'}</${Btn}></footer></form>`;
}
/** 兩種繳法換成一年來比 */
export function gapSay(s) { const a = L.perYear(s.every, s.amount), b = L.perYear({ unit: s.alt.unit, n: 1 }, s.alt.amount), d = Math.abs(a - b), other = s.alt.unit === 'year' ? '年繳' : '月繳'; return !L.round(d,s.currency) ? '兩種一樣' : `${b < a ? '改' : '比'}${other}一年省 ${L.fmt(d, s.currency)}`; }

export const inDays = (d) => { const n = diffDays(today(), d); return n <= 0 ? '今天' : n === 1 ? '明天' : n <= 31 ? `${n} 天後` : fmtShort(d); };
export function Row({ s, say }) {
  const c = L.countOf(s), a = L.accOf(s.account), dead = !s.next || (s.end && s.next > s.end), press = usePress((at) => menu(at, subMenu(s), { title: L.nameOf(s) }), () => (s.service?import('./scheduled-form.mjs').then(m=>m.editPlan(s.type,s)):L.asOf(s) === 'fixed' ? openSub(s.id) : openOne(s.id)));
  return html`<button type="button" class=${cx('le-row', (s.paused || dead) && 'is-off')} ...${press}><${CatIcon} c=${iconFor(s)} /><span class="le-row-t"><b>${L.nameOf(s)}</b><small>${say || [L.cycleText(s) + (!L.oneTime(s)&&s.every.unit === 'month' ? ` ${+s.start.slice(8)} 日` : ''), c ? (c.at ? `第 ${c.at} / ${c.all} 期` : `共 ${c.all} 期`) : '', a && titleOf(a)].filter(Boolean).join('・')}</small></span><span class=${cx('le-a', 'is-' + s.type)}><b>${s.type === 'in' ? '+' : ''}${L.fmt(s.amount, s.currency)}</b><small>${s.ended ? '取消了' : s.paused ? '停用' : dead ? '結束了' : inDays(s.next)}</small></span></button>`;
}
const T3 = [{ v: 'all', label: '全部' }, { v: 'sub', label: '訂閱' }, { v: 'plan', label: '分期' }];
export function Fixed({ t = 'all' }) {
  const pane = usePane(), tabs = html`<div class="le-tabs2"><${Seg} size="s" label="固定收支" value=${t} options=${T3} onChange=${(v) => pane.go('#/ledger/fixed' + (v === 'all' ? '' : '?t=' + v), { replace: true })} /></div>`;
  if (t === 'sub') return html`<div class="le-main">${tabs}<${Subs} /></div>`; if (t === 'plan') return html`<div class="le-main">${tabs}<${Plans} /></div>`;
  const all = L.subs(), T = today(), on = all.filter(L.live).filter((s) => s.auto || s.next > T).sort((a, b) => a.next.localeCompare(b.next)), off = all.filter((s) => !L.live(s)), sum=k=>L.recurring(all.filter(s=>s.type===k)), out=sum('out'), inn=sum('in'), miss=out.missing+inn.missing;
  if (!all.length) return html`<div class="le-main">${tabs}<${Empty} face="empty" icon="repeat" title="還沒有固定收支" text="房租、訂閱、薪水，設一次就好。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openSub()}>加固定</${Btn}>`} /></div>`;
  return html`<div class="le-main">${tabs}<section class="le-sum le-cost-sum"><div><p>每月固定支出約</p><b>${L.estimate(out.month)}</b></div><dl>${(inn.month>0||inn.missing>0) && html`<div><dt>固定收入</dt><dd>${L.estimate(inn.month)}</dd></div>`}<div><dt>一年下來</dt><dd>${L.estimate(out.year)}</dd></div></dl>${miss>0&&html`<p class="cz-dim">${miss} 筆缺匯率，未計入</p>`}</section><${Due} />
    ${on.length > 0 && html`<section class="le-day"><header><h2>接下來</h2></header><div>${on.map((s) => html`<${Row} key=${s.id} s=${s} />`)}</div></section>`}${off.length > 0 && html`<section class="le-day"><header><h2>停用和結束的</h2></header><div>${off.map((s) => html`<${Row} key=${s.id} s=${s} />`)}</div></section>`}</div>`;
}
