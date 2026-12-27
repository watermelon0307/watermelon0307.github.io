import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {usePane} from '../../core/router.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Field,Select,Input,Empty,Seg,toast,download} from '../../core/ui.mjs';
import {toDelimited} from '../../calc/delimited.mjs';
import {useQuickFocus} from './capture-target.mjs';
import {openEntry} from './form.mjs';
import {openAccount} from './accounts.mjs';
import {DateCopy} from './handoff.mjs';
import {Entry} from './parts.mjs';
import {moneyValue} from './calc.mjs';
import {openPeriod} from './period-check.mjs';
import {masked} from './bank-model.mjs';
import * as L from './data.mjs';

export {cardNotices} from './data.mjs';

function statementFile(a,b){
  if(!L.readable(a)||a.hide||L.veiled()||L.missingEntries(a.id))return toast('請先解鎖、顯示金額再匯出。');
  const rows=[['帳戶','幣別','結帳日','繳款日','帳單金額','本期還款','抵扣','尚欠'],
    [a.title,a.currency,b.last,b.due,b.owed,b.paid,b.credits,b.left],[],
    ['區間','日期','名稱','類型','分類','附卡','帳戶變化']];
  for(const [list,name] of [[b.lines,'已出帳'],[b.after,'結帳後']]){
    for(const t of list){
      const e=store.peek(t.id);if(!L.readable(e))return;
      rows.push([name,t.date,L.nameOf(e),e.adjust?'餘額調整':e.type==='move'?'轉帳':e.refundOf?'退款':t.value<0?'支出':'入帳',
        e.type==='move'?'':L.catOf(e.category,e.refundOf?'out':e.type)?.name,e.supplement||'',t.value??'缺匯率']);
    }
  }
  download('\ufeff'+toDelimited(rows,',',{guard:true}),`信用卡帳單-${b.last}.csv`,'text/csv;charset=utf-8');
}

function Difference({a,b}){
  const [actual,set]=useState(''),real=moneyValue(actual,a.currency);
  const delta=real!=null&&Number.isFinite(real)&&real>=0?L.round(real-b.owed,a.currency):null;
  return html`<details class="le-difference"><summary>核對帳單金額</summary>
    <${Field} row label="實際帳單金額" hint=${a.currency}>
      <${Input} class="le-in-s" inputmode="decimal" value=${actual} onInput=${set} aria-label="實際帳單金額"/>
    </${Field}>
    <${Btn} size="s" icon="calendar-days" disabled=${!!b.miss||!!actual&&delta==null}
      onClick=${()=>openPeriod(a,{from:b.from,to:b.last,ending:real})}>期間對帳</${Btn}>
    ${b.miss?html`<p role="status">仍有未換算的交易。</p>`:actual&&html`<p role="status">${delta==null?'請填寫非負金額。':delta===0?'帳單金額相符。':
      '銀行帳單'+(delta>0?'多':'少')+'了 '+L.fmt(Math.abs(delta),a.currency)+'，請核對手續費、退款或尚未入帳的消費。'}</p>`}
  </details>`;
}
export function Credit({focus:quick,query,at}){
  const pane=usePane(),cards=L.accounts().filter(x=>x.type==='card');
  const [id,pick]=useState(query.id),[ago,period]=useState(0),[part,show]=useState('current');
  const a=cards.find(c=>c.id===id)||cards[0],b=L.billOf(a),hide=a?.hide||L.veiled();
  useQuickFocus(quick,a?.id);
  if(!a)return html`<${Empty} icon="credit-card" title="整理已有的信用卡帳單" text="新增本機帳戶，手動記錄結帳與還款。"
    action=${html`<${Btn} onClick=${()=>openAccount(null,{type:'card'})}>加信用卡帳戶</${Btn}>`}/>`;
  const cur=a.currency,fmt=n=>hide?'••••':L.fmt(n,cur);
  const choose=html`<div class="le-credit-head">
    <${Select} value=${a.id} label="選擇信用卡" options=${cards.map(c=>({v:c.id,label:[c.title,!hide&&masked(c),c.currency].filter(Boolean).join(' · ')}))}
      onChange=${value=>{pick(value);period(0);show('current');}}/>
    <${Btn} size="s" kind="plain" icon="settings" onClick=${()=>openAccount(a.id)}>卡片設定</${Btn}></div>`;
  if(!b)return html`<div class="le-main">${choose}<p class="cz-dim">${L.missingEntries(a.id)?'請先解鎖相關帳本。':'請在卡片設定填寫結帳日和繳款日。'}</p></div>`;
  const all=L.pick({account:a.id});
  const c=ago?L.billOf(a,ago):b,first=all.length?L.accountDay(all.at(-1),a.id):today();
  const options=[{v:0,label:'本期 · '+b.last}];
  for(let i=1;i<=240;i++){
    const d=L.stepMonth(b.last.slice(0,7),-i);
    if(d<first.slice(0,7))break;
    options.push({v:i,label:d.replace('-',' 年 ')+' 月'});
  }
  const payments=c.after.filter(t=>t.value>0),rows=part==='current'?c.lines:part==='unbilled'?c.after:payments;
  const amount=ago?'下期結帳時未清':'本期待還款';
  const pay=()=>openEntry({type:'move',to:a.id,account:L.accounts().find(x=>['bank','cash','epay'].includes(x.type)&&x.currency===cur)?.id||null,
    amount:c.left,currency:cur,title:'信用卡還款'});
  return html`<div class="le-bank-page">
    <div class="le-main">
      ${choose}
      <section class="le-card le-credit-sum">
        <header><h2>${amount}</h2><${Select} label="歷史帳單" size="s" value=${ago} options=${options}
          onChange=${n=>{period(n);show('current');}}/></header>
        <p class="le-big">${fmt(c.left)}</p>
        <p>${c.due?'還款日 · '+c.due:'未設定繳款日'}${c.due&&c.left&&!ago&&c.due<today()?' · 已過期':''}</p>
        <dl class="le-dl is-row">
          <div><dt>本期帳單</dt><dd>${fmt(c.owed)}</dd></div><div><dt>${ago?'下期新增':'未出帳'}</dt><dd>${fmt(c.fresh)}</dd></div>
          <div><dt>已還款</dt><dd>${fmt(c.paid)}</dd></div><div><dt>退回與抵扣</dt><dd>${fmt(c.credits)}</dd></div>
        </dl>
        ${c.miss>0&&html`<small>尚有 ${c.miss} 筆缺匯率，請先核對。</small>`}
        ${!ago&&c.left>0&&html`<div class="le-acts">
          <${Btn} kind="primary" onClick=${pay}>記錄還款</${Btn}>
          ${c.due&&html`<${DateCopy} source=${a} date=${c.due} label="信用卡還款"/>`}
        </div>`}
        <small>${a.bank?.remind===false?'未開啟提醒':a.bank?.remind===0?'繳款日提醒':'提前 '+(a.bank?.remind??3)+' 天提醒'} · 僅記錄，不會代扣款項。</small>
      </section>
      <section class="le-card">
        <header><h2>帳單週期</h2><small>每月 ${a.close} 日結帳</small></header>
        <p>${c.from} 至 ${c.last}</p>
        <dl class="le-dl is-row"><div><dt>期間支出</dt><dd>${fmt(c.purchases)}</dd></div><div><dt>其中費用</dt><dd>${fmt(c.fees)}</dd></div></dl>
        ${!hide&&html`<${Difference} key=${a.id+c.last} a=${a} b=${c}/>`}
        <div class="le-acts"><${Btn} icon="check-circle" size="s" onClick=${()=>pane.go(at('match',{id:a.id}))}>銀行對帳</${Btn}>
          <${Btn} size="s" icon="download" disabled=${hide} onClick=${()=>statementFile(a,c)}>匯出帳單</${Btn}>
          ${!ago&&html`<${Btn} size="s" onClick=${()=>openEntry({type:'out',title:'信用卡年費',tags:['年費'],account:a.id,currency:cur,category:'fee'})}>記年費</${Btn}>`}
        </div>
      </section>
    </div>
    <section class="le-card le-day">
      <${Seg} block size="s" label="信用卡流水" options=${[{v:'current',label:'本期交易'},{v:'unbilled',label:ago?'下一期':'未出帳'},{v:'payment',label:'還款與抵扣'}]}
        value=${part} onChange=${show}/>
      ${rows.length?rows.map(t=>{
        const e=store.get(t.id);
        return html`<div key=${e.id}><${Entry} e=${e} account=${a.id} day/>${e.supplement&&html`<small>附卡 · ${e.supplement}</small>`}</div>`;
      }):html`<p class="cz-dim">這段期間沒有相關紀錄。</p>`}
    </section>
  </div>`;
}
