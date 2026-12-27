import {HiddenForm} from './hidden-form.mjs';
import {manageURL,pricedSum} from './recurring.mjs';
import {RecordPages} from './records.mjs';
import { DateCopy,canSchedule,deadline } from './handoff.mjs';
import { Renewal } from './renewal.mjs';
// 訂閱管理中心和分期。使用紀錄只看你自己按的「用了」，沒按過就不猜有沒有在用。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Chip, Field, DateField, Empty, sheet, menu, toast, confirm, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import * as S from './subdata.mjs';
import { recordDue, canChangeSub, CatIcon, iconFor } from './parts.mjs';
import { AccSelect, openEntry } from './form.mjs';
import { Face } from './share.mjs';
import { openSub, Row, gapSay, inDays } from './fixed.mjs';
import { moneyValue } from './calc.mjs';

const saved = (s) => (s.alt?.amount > 0 ? L.perYear(s.every, s.amount) - L.perYear({ unit: s.alt.unit, n: 1 }, s.alt.amount) : 0);
export const subMenu = (s) => { const as = L.asOf(s), on = L.live(s); return [
  { label: '改', icon: 'pencil-simple', run: () => openSub(s.id) },
  on&&canSchedule(s,s.next)&&{label:'加入日程',icon:'calendar-days',run:()=>deadline(s,s.next,as==='sub'?(S.onTrial(s)?'試用結束':'訂閱續費'):as==='plan'?'分期繳費':s.type==='in'?'固定收入':'固定支出')},
  on && { label: s.next <= today() ? '記下這一次' : '提前記這一次', icon: 'check-circle', run: () => recordDue(s) },
  on && { label: '跳過這一次', icon: 'arrow-right', run: () => { if(!canChangeSub(s))return; L.settle(s.id, { skip: true,expected:s }); toast(`跳過一次，下次 ${L.subs().find((x) => x.id === s.id)?.next ? fmtShort(store.peek(s.id).next) : '沒有了'}`, { undo: true }); } },
  as === 'sub' ? (s.ended ? { label: '恢復訂閱紀錄', icon: 'undo-2', run: () => { if(!canChangeSub(s))return; S.back(s.id); toast('已恢復訂閱紀錄', { undo: true }); } } : { label: '取消訂閱', icon: 'x', run: () => openEnd(s.id) }) : { label: s.paused ? '繼續' : '停用', icon: s.paused ? 'play' : 'pause', run: () => { if(!canChangeSub(s))return; store.update(s.id, { paused: !s.paused }, { label: `${s.paused ? '繼續' : '停用'}「${L.nameOf(s)}」` }); toast(s.paused ? '繼續了' : '停用了', { undo: true }); } },
  '-', { label: '刪除', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${L.nameOf(s)}」？`, text: '已經記下的帳會留著。', ok: '刪除', danger: true })) { if(!canChangeSub(s))return; store.remove(s.id, { label: `刪除「${L.nameOf(s)}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } } }
].filter(Boolean); };

// ── 取消 ── 只在這裡記，真正的取消要到服務那邊按
const WHY = ['用不到了', '太貴', '換別家', '只是試用', '先停一陣子'];
export function openEnd(id){
  const s=store.peek(id);
  if(!canChangeSub(s)||s.ended)return;
  return sheet(({close})=>html`<${End} s=${s} close=${close}/>`,
    {privateArea:'money',title:'取消訂閱',sub:L.nameOf(s),icon:'x',size:'s',center:true}).done;
}
function End({ s, close }) {
  const [why, setW] = useState(''), [until, setU] = useState(s.next && s.next > today() ? addDays(s.next, -1) : today());
  const go = () => { if(!canChangeSub(s))return; S.cancel(s.id, { why, until }); toast('取消紀錄留在「取消的」', { undo: true, icon: 'check-circle' }); close(true); };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); go(); }}><p class="cz-dim">這裡只停止記帳和提醒。要真的停止扣款，請先到服務那邊取消。</p>${manageURL(s.url) && html`<${Btn} icon="external-link" onClick=${() => window.open(manageURL(s.url), '_blank', 'noopener,noreferrer')}>打開管理網址</${Btn}>`}<${Field} label="為什麼" hint="可以不選"><div class="cz-chips">${WHY.map((x) => html`<${Chip} key=${x} on=${x === why} onClick=${() => setW(x === why ? '' : x)}>${x}</${Chip}>`)}</div></${Field}><${Field} row label="還能用到"><${DateField} size="s" clear=${false} value=${until} onChange=${setU} /></${Field}><footer><span class="sp" /><${Btn} type="submit" kind="primary">我已經取消了</${Btn}></footer></form>`;
}

// ── 訂閱管理中心 ──
export function Subs() {
  const all=S.all(), T=today(), on=all.filter(L.live).sort((a,b)=>a.next.localeCompare(b.next));
  const off=all.filter(s=>!L.live(s)),trial=on.filter(S.onTrial),paid=on.filter(s=>!S.onTrial(s));
  const cost=L.recurring(paid),miss=cost.missing,may=S.maybe();
  const tip = may.length > 0 && html`<section class="le-card is-tip"><div class="le-tip"><span><b>${may.slice(0, 3).map((s) => `「${L.nameOf(s)}」`).join('')}${may.length > 3 ? `等 ${may.length} 個` : ''}像是訂閱</b><small>移過來就能看種類、試用和價格變動</small></span><${Btn} size="s" onClick=${() => { if(!may.every(canChangeSub))return; S.turn(may); toast(`移了 ${may.length} 個`, { undo: true, icon: 'check-circle' }); }}>移過來</${Btn}><${Btn} size="s" kind="plain" onClick=${() => may.every(canChangeSub)&&store.tx('不是訂閱', () => may.forEach((s) => store.update(s.id, { notSub: true })))}>不是</${Btn}></div></section>`;
  if (!all.length) return html`${tip}<${Empty} face="empty" icon="repeat" title="還沒有訂閱" text="影音、AI、雲端空間、遊戲月卡，放在一起看。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openSub(null, { as: 'sub', start: T })}>加訂閱</${Btn}>`} />`;
  const cheap=paid.filter(s=>L.round(saved(s),s.currency)>0)
    .sort((a,b)=>(L.toBase(b,saved(b))||0)-(L.toBase(a,saved(a))||0));
  const old=paid.filter(S.idle).sort((a,b)=>S.idle(b)-S.idle(a));
  const groups=S.GRPS.map(g=>{
    const l=paid.filter(s=>S.grpOf(s).id===g.id);
    return {g,l,month:L.recurring(l).month};
  }).filter(x=>x.l.length);
  const bar=groups.filter(x=>x.month>0),top=Math.max(...bar.map(x=>x.month),0);
  return html`${tip}<section class="le-sum le-cost-sum"><div><p>${on.length} 個訂閱，每月約</p><b>${L.estimate(cost.month)}</b></div><dl><div><dt>一年下來</dt><dd>${L.estimate(cost.year)}</dd></div>${trial.length > 0 && html`<div><dt>試用中</dt><dd>${trial.length} 個</dd></div>`}</dl>
      ${bar.length > 1 && html`<div class="le-gbar" role="img" aria-label=${bar.map((x) => x.g.name).join('、')}>${bar.map(({g,month:v})=>html`<span key=${g.id} class=${'t-' + g.tint} style=${{ flexGrow: Math.max(v, top * 0.04) }}><i /><small>${g.name}</small></span>`)}</div>`}${miss > 0 && html`<p class="cz-dim">有 ${miss} 個外幣訂閱還沒設匯率，沒有算進來。</p>`}</section>
    <${Renewal} on=${on} open=${openOne}/>
    ${trial.length > 0 && html`<section class="le-day"><header><h2>免費試用</h2></header><div>${trial.map((s) => html`<div key=${s.id} class="le-row is-line"><button type="button" class="le-row-b" onClick=${() => openOne(s.id)}><${CatIcon} c=${S.grpOf(s)} /><span class="le-row-t"><b>${L.nameOf(s)}</b><small>${inDays(s.start)}開始扣 ${L.fmt(s.amount, s.currency)}</small></span></button><${Btn} size="s" onClick=${() => openEnd(s.id)}>取消</${Btn}></div>`)}</div></section>`}
    ${groups.map(({g,l,month}) => html`<section class="le-day" key=${g.id}><header><h2>${g.name}</h2><span class="sp" /><span>每月 ${L.estimate(month)}</span></header><div>${l.map((s) => html`<${Row} key=${s.id} s=${s} say=${[L.cycleText(s), s.share?.length && `${s.share.length + 1} 人分`, S.idle(s) && `${S.idle(s)} 天沒用`].filter(Boolean).join('・')} />`)}</div></section>`)}
    ${old.length > 0 && html`<section class="le-card is-tip"><header><h2>很久沒用</h2></header>${old.map((s) => html`<div class="le-tip" key=${s.id}><span><b>${L.nameOf(s)}</b><small>${fmtShort(S.lastUse(s))} 之後就沒有記過使用，每月約 ${L.estimate(L.perMonth(s))}</small></span><${Btn} size="s" onClick=${() => { if(!canChangeSub(s))return; S.used(s.id); toast('記下了', { undo: true }); }}>有在用</${Btn}><${Btn} size="s" kind="plain" onClick=${() => openEnd(s.id)}>取消</${Btn}></div>`)}</section>`}
    ${cheap.length > 0 && html`<section class="le-card is-tip"><header><h2>換個繳法比較省</h2></header>${cheap.map((s) => html`<button type="button" class="le-tip" key=${s.id} onClick=${() => openOne(s.id)}><span><b>${L.nameOf(s)}</b><small>${gapSay(s)}</small></span><${Icon} n="caret-right" /></button>`)}</section>`}
    ${off.length > 0 && html`<section class="le-day"><header><h2>取消的</h2></header><div>${off.map((s) => html`<${Row} key=${s.id} s=${s} say=${s.ended ? [`${fmtShort(s.ended.at)} 取消`, s.ended.why, s.ended.until && s.ended.until >= T && `還能用到 ${fmtShort(s.ended.until)}`].filter(Boolean).join('・') : '停用'} />`)}</div></section>`}`;
}

// ── 一個訂閱 ──
export function openOne(id){
  const s=store.peek(id);
  if(!L.readable(s)||s.archived||s.kind!=='sub')return;
  return L.asOf(s)==='plan'?openPlan(id):sheet(({close})=>html`<${One} id=${id} close=${close}/>`,
    {privateArea:'money',title:L.nameOf(s),icon:S.grpOf(s).icon,size:'m',side:true}).done;
}
function One({ id, close }) {
  const s = store.get(id); if (!L.readable(s)||s.archived||s.kind!=='sub') return null; const T = today(), paid = L.chargesOf(id), sum=pricedSum(paid,e=>L.toBase(e,e.amount)), m = T.slice(0, 7), n = (s.uses || []).filter((d) => d.startsWith(m)).length, month = L.perMonth(s), prices = [...(s.prices || []), { at: null, amount: s.amount, currency: s.currency }], edit = () => { close(); openSub(id); };
  return html`<div class="le-one"><section class="le-one-h"><p class="le-big">${L.fmt(s.amount, s.currency)}<small> / ${L.cycleText(s).replace(/^每\s*/, '')}</small></p><p class="le-say">${s.ended ? `${fmtShort(s.ended.at)} 取消${s.ended.why ? `，${s.ended.why}` : ''}` : S.onTrial(s) ? `試用中，${inDays(s.start)}開始扣款` : s.next ? `${inDays(s.next)}${s.auto ? '自動記一筆' : '到期'}` : '結束了'}</p></section>
    <dl class="le-dl">${s.share?.length > 0 && html`<div><dt>和 ${s.share.length} 個人分</dt><dd class="le-faces">${s.share.map((x) => html`<${Face} key=${x} name=${x} size=${24} />`)}<b>我出 ${L.fmt(L.myPart(s), s.currency)}</b></dd></div>`}${paid.length > 0 && html`<div><dt>付過 ${paid.length} 次</dt><dd>${L.estimate(sum.total)}${sum.missing>0&&html`<small>${sum.missing} 筆缺匯率，未計入</small>`}</dd></div>`}${L.accOf(s.account) && html`<div><dt>帳戶</dt><dd>${titleOf(L.accOf(s.account))}</dd></div>`}${s.alt?.amount > 0 && html`<div><dt>${s.alt.unit === 'year' ? '年繳' : '月繳'} ${L.fmt(s.alt.amount, s.currency)}</dt><dd>${gapSay(s)}</dd></div>`}</dl>
    ${!s.ended && html`<section class="le-use"><span><b>${n ? `這個月用了 ${n} 天` : S.lastUse(s) ? `上次用是 ${fmtShort(S.lastUse(s))}` : '有在用嗎'}</b><small>${n > 0 && month ? `平均一天約 ${L.fmt(month / n)}` : '按了才會記，用來整理不常用的'}</small></span><${Btn} size="s" icon="check" disabled=${S.lastUse(s) === T} onClick=${() => canChangeSub(s)&&S.used(id)}>${S.lastUse(s) === T ? '今天用過' : '今天用了'}</${Btn}></section>`}
    ${prices.length > 1 && html`<section><h3>價格變動</h3><ol class="le-pc">${prices.map((p, i) => { const was = prices[i - 1], d = was && was.currency === p.currency ? p.amount - was.amount : 0; return html`<li key=${i}><span>${i === prices.length - 1 ? '現在' : `${fmtShort(p.at)} 以前`}</span><b>${L.fmt(p.amount, p.currency)}</b>${d ? html`<em class=${d > 0 ? 'is-up' : ''}>${d > 0 ? '漲了' : '降了'} ${L.fmt(Math.abs(d), p.currency)}</em>` : html`<em />`}</li>`; })}</ol></section>`}
    ${paid.length > 0 && html`<section><h3>扣款紀錄</h3><${RecordPages} size=${12} list=${[...paid].reverse()} show=${(rows,offset)=>html`<ul class="le-ls">${rows.map((e) => html`<li key=${e.id}><button type="button" onClick=${() => { close(); openEntry({ id: e.id }); }}><span>${e.date}</span><b>${L.fmt(e.amount, e.currency)}</b></button></li>`)}</ul>`}/></section>`}
    <footer class="le-acts"><${Btn} icon="pencil-simple" onClick=${edit}>改</${Btn}>${L.live(s)&&html`<${DateCopy} source=${s} date=${s.next} label=${S.onTrial(s)?'試用結束':'訂閱續費'}/>`}${manageURL(s.url) && html`<${Btn} icon="external-link" onClick=${() => window.open(manageURL(s.url), '_blank', 'noopener,noreferrer')}>管理網址</${Btn}>`}<span class="sp" />${s.ended ? html`<${Btn} onClick=${() => { if(!canChangeSub(s))return; S.back(id); toast('已恢復訂閱紀錄', { undo: true }); }}>恢復訂閱紀錄</${Btn}>` : html`<${Btn} kind="plain" onClick=${() => openEnd(id)}>取消訂閱</${Btn}>`}<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, subMenu(s).filter((x) => x === '-' || !['改', '取消訂閱', '恢復訂閱紀錄'].includes(x.label)))} /></footer></div>`;
}

// ── 分期 ──
export function Plans() {
  const all = L.subs().filter((s) => L.asOf(s) === 'plan').map((s) => ({ s, p: L.planOf(s) })).filter((x) => x.p), on = all.filter((x) => !x.p.done).sort((a, b) => (a.s.next || '9').localeCompare(b.s.next || '9')), off = all.filter((x) => x.p.done), left=pricedSum(on,({s,p})=>L.toBase(s,p.left)),cost=L.recurring(on.map(x=>x.s));
  if (!all.length) return html`<${Empty} face="empty" icon="split" title="還沒有分期" text="記下總額和期數，就知道還剩多少。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openSub(null, { as: 'plan' })}>加分期</${Btn}>`} />`;
  const card = ({ s, p }) => html`<button type="button" key=${s.id} class=${cx('le-card le-plan', p.done && 'is-done')} onClick=${() => openPlan(s.id)}><span class="le-plan-h"><${CatIcon} c=${iconFor(s)} /><span class="le-row-t"><b>${L.nameOf(s)}</b><small>${p.done ? '繳完了' : `下一期 ${s.next ? inDays(s.next) : '沒有了'}・${L.fmt(s.amount, s.currency)}`}</small></span><em>${p.at} / ${p.all}</em></span><${Dots} at=${p.at} all=${p.all} /><span class="le-plan-f"><span>已繳 ${L.fmt(p.paid, s.currency)}</span><span>${p.done ? '' : `還剩 ${L.fmt(p.left, s.currency)}`}</span></span></button>`;
  return html`${on.length > 0 && html`<section class="le-sum le-cost-sum"><div><p>還沒繳完</p><b>${L.estimate(left.total)}</b></div><dl><div><dt>每月要繳</dt><dd>${L.estimate(cost.month)}</dd></div></dl>${left.missing>0&&html`<p class="cz-dim">${left.missing} 筆缺匯率，未計入</p>`}</section>`}<div class="le-plans">${on.map(card)}</div>${off.length > 0 && html`<details class="le-old"><summary>繳完的 ${off.length} 個</summary><div class="le-plans">${off.map(card)}</div></details>`}`;
}
// 期數少的一格一格看，多的用一條
const Dots = ({ at, all }) => (all <= 36 ? html`<span class="le-dots" role="img" aria-label=${`繳了 ${at} 期，共 ${all} 期`}>${Array.from({ length: all }, (_, i) => html`<i key=${i} class=${i < at ? 'is-on' : ''} />`)}</span>` : html`<span class="le-bar is-thin" role="progressbar" aria-valuemin="0" aria-valuemax=${all} aria-valuenow=${at} aria-label="繳了幾期"><i style=${{ width: (at / all) * 100 + '%' }} /></span>`);
const openPlan = (id) => sheet(({ close }) => html`<${Plan} id=${id} close=${close} />`, { privateArea:'money',title: L.nameOf(store.peek(id)), icon: 'split', size: 'm', side: true }).done;
function Plan({ id, close }) {
  const s = store.get(id); if (!L.readable(s)||s.archived||s.kind!=='sub') return null; const p = L.planOf(s), paid = L.chargesOf(id); if (!p) return null;
  return html`<div class="le-one"><section class="le-one-h"><p class="le-big">${p.done ? '繳完了' : L.fmt(p.left, s.currency)}</p><p class="le-say">${p.done ? `共繳了 ${L.fmt(p.paid, s.currency)}` : `還剩 ${p.all - p.at} 期${p.end ? `，${fmtShort(p.end)} 繳完` : ''}`}</p><${Dots} at=${p.at} all=${p.all} /></section><dl class="le-dl"><div><dt>總額</dt><dd>${L.fmt(p.total, s.currency)}</dd></div><div><dt>已繳</dt><dd>${L.fmt(p.paid, s.currency)}</dd></div><div><dt>每期</dt><dd>${L.fmt(s.amount, s.currency)}</dd></div>${!p.done && s.next && html`<div><dt>下一期</dt><dd>${inDays(s.next)}</dd></div>`}</dl>
    ${paid.length > 0 && html`<section><h3>繳過的</h3><${RecordPages} size=${24} list=${[...paid].reverse()} show=${(rows,offset)=>html`<ul class="le-ls">${rows.map((e, i) => html`<li key=${e.id}><button type="button" onClick=${() => { close(); openEntry({ id: e.id }); }}><span>第 ${(s.paid0 || 0) + paid.length - offset - i} 期・${e.date}</span><b>${L.fmt(e.amount, e.currency)}</b></button></li>`)}</ul>`}/></section>`}
    <footer class="le-acts"><${Btn} icon="pencil-simple" onClick=${() => { close(); openSub(id); }}>改</${Btn}>${!p.done&&html`<${DateCopy} source=${s} date=${s.next} label="分期繳費"/>`}${!p.done && html`<${Btn} icon="check-circle" onClick=${() => recordDue(s)}>繳這一期</${Btn}>`}<span class="sp" />${!p.done && html`<${Btn} kind="plain" onClick=${() => { close(); openClear(id); }}>提前繳清</${Btn}>`}</footer></div>`;
}
const openClear = (id) => sheet(({ close }) => html`<${Clear} s=${store.peek(id)} close=${close} />`, { privateArea:'money',title: '提前繳清', sub: L.nameOf(store.peek(id)), icon: 'check-circle', size: 's', center: true }).done;
function Clear({ s, close }) {
  const p = L.planOf(s), [amt, set] = useState(String(p.left)), [acc, setA] = useState(s.account), n = moneyValue(amt,s.currency||L.base());
  if(L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const go = () => { if (!(n > 0)||L.veiled()||!canChangeSub(s)) return; store.tx(`繳清「${L.nameOf(s)}」`, () => { L.save({ type: 'out', title: s.title, category: s.category, account: acc, currency: s.currency, amount: n, note: '提前繳清', fixId: s.id }); store.update(s.id, { cleared: today(), next: null }); }); toast('繳清了', { undo: true, icon: 'check-circle' }); close(true); };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); go(); }}><${Field} label="這次付多少" hint=${`照原本還要 ${L.fmt(p.left, s.currency)}`}><${Input} auto inputmode="decimal" value=${amt} onInput=${set} /></${Field}>${L.accounts().length > 0 && html`<${Field} row label="帳戶"><${AccSelect} value=${acc} onChange=${setA} /></${Field}>`}<footer><span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!(n > 0)}>記下來</${Btn}></footer></form>`;
}
