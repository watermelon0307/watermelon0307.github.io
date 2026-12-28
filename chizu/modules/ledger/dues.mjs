import {HiddenForm} from './hidden-form.mjs';
import {RecordPages} from './records.mjs';
import { DateCopy } from './handoff.mjs';
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Field, Input, Select, Seg, DateField, Toggle, sheet, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import * as D from './due-data.mjs';
import { Entry } from './parts.mjs';
import { openAccount } from './accounts.mjs';
import { openEntry } from './form.mjs';

const fmt=(a,n)=>a.hide?'••••':L.fmt(n,a.currency);
const safely=(close,fn)=>{try{fn();close();toast('已儲存',{undo:true});}catch(e){toast(e.message,{tone:'warn'});}};
function Payment({mode,id,close}){
  const e=store.get(id), loan=mode==='loan', pay=mode==='pay', credit=mode==='credit', claim=mode==='claim', status=D.claimOf(e);
  const choices=D.sources().filter(x=>loan||x.currency===e?.currency);
  const [fields,write]=useState(()=>({
    direction:'lend',person:'',date:today(),due:e?.claim?.due||null,
    account:choices.find(x=>x.id===e?.account)?.id||choices[0]?.id||'',
    amount:String(pay&&e?Math.abs(L.balance(e)):credit?status?.left||'':claim?status?.amount||'':''),
    note:claim?e?.claim?.note||'':'',recipient:e?.claim?.recipient||'',sent:e?.claim?.sent||false
  }));
  if(!loan&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const up=p=>write(old=>({...old,...p})), field=k=>v=>up({[k]:v});
  if(!loan && (!e || e.deletedAt || (!pay && !status)))return html`<p>找不到這筆資料，請重新開啟。</p>`;
  if((pay||loan)&&!choices.length)return html`<div class="le-main"><p>請先新增收付用的${pay?e.currency:''}帳戶。</p>
    <${Btn} onClick=${()=>openAccount(null,{type:'cash',currency:e?.currency})}>加帳戶</${Btn}></div>`;
  const cur=loan?choices.find(a=>a.id===fields.account)?.currency:e.currency;
  const save=()=>(loan||!L.veiled())&&safely(close,()=>loan?D.recordLoan(fields):pay?D.repay(id,fields):credit?D.reimburse(id,fields):D.saveClaim(id,fields));
  return html`<form class="le-form le-payment" onSubmit=${evt=>{evt.preventDefault();save();}}>
    ${loan?html`<${Seg} label="方向" value=${fields.direction} onChange=${field('direction')} options=${[{v:'lend',label:'借出'},{v:'borrow',label:'借入'}]}/>
      <${Field} label="對方"><${Input} aria-label="對方" auto maxlength="48" value=${fields.person} onInput=${field('person')}/></${Field}>`:
      html`<p><b>${e.title}</b> · ${pay?'未結清 '+fmt(e,Math.abs(L.balance(e))):'支出 '+L.fmt(e.amount,e.currency)+' · 已報銷 '+L.fmt(status.paid,e.currency)}</p>`}
    <${Field} label=${(claim?'申請金額':'金額')+' · '+cur}><${Input} inputmode="decimal" aria-label="金額" value=${fields.amount} onInput=${field('amount')}/></${Field}>
    ${claim?html`<${Field} label="報銷對象"><${Input} aria-label="報銷對象" value=${fields.recipient} onInput=${field('recipient')} maxlength="60"/></${Field}>
      <${Field} label="已提交申請" row hint="只記錄目前狀態"><${Toggle} label="已提交申請" on=${fields.sent} onChange=${field('sent')}/></${Field}>`:
      html`<${Field} label="收付帳戶" row><${Select} label="收付帳戶" value=${fields.account} options=${[...choices.map(a=>({v:a.id,label:a.title+' · '+a.currency})),...(credit?[{v:'',label:'不指定'}]:[])]} onChange=${field('account')}/></${Field}>
        <${Field} row label="交易日"><${DateField} value=${fields.date} onChange=${field('date')} clear=${false}/></${Field}>`}
    ${(claim||loan)&&html`<${Field} row label=${claim?'預計入帳日':'預計還款日'}><${DateField} value=${fields.due} onChange=${field('due')}/></${Field}>`}
    <${Field} label="備註"><${Input} value=${fields.note} onInput=${field('note')} maxlength="400" aria-label="備註"/></${Field}>
    <p class="cz-dim">${claim?'儲存後可分次確認實際入帳。':credit?'收到的款項會扣回原分類的支出。':'以帳戶間轉帳記錄，不計入收入或支出。'}</p>
    <footer>${claim&&e.claim&&!status.paid&&html`<${Btn} kind="plain" onClick=${()=>safely(close,()=>D.cancelClaim(id))}>取消追蹤</${Btn}>`}<span class="sp"/>
      <${Btn} type="submit" kind="primary">${loan?'登記借還款':claim?'儲存申請':credit?'確認入帳':'登記還款'}</${Btn}>
    </footer>
  </form>`;
}
const payment=(mode,id)=>sheet(({close})=>html`<${Payment} mode=${mode} id=${id} close=${close}/>`,{
  title:({loan:'借出或借入',pay:'登記還款',claim:'報銷申請',credit:'報銷入帳'})[mode],icon:'hand-coins',size:'m'
});
export const openClaim=e=>payment('claim',e.id);

function Choose({close}){
  const [q,find]=useState('');
  const rows=L.pick({type:'out',search:q}).filter(e=>!e.claim&&D.mayClaim(e)&&D.claimOf(e).available>0);
  return html`<div class="le-main">
    <${Input} value=${q} onInput=${find} aria-label="找支出" placeholder="找支出、店家或發票號碼"/>
    <${RecordPages} key=${q} list=${rows} show=${list=>list.map(e=>html`<button type="button" class="le-pairline" key=${e.id} onClick=${()=>{close();openClaim(e);}}>
      <span>${e.date} · ${L.nameOf(e)}</span><b>${L.fmt(e.amount,e.currency)}</b></button>`)}/>
    ${!rows.length&&html`<p class="cz-dim">找不到可報銷的個人支出。</p><${Btn} icon="plus" onClick=${()=>{close();openEntry();}}>記支出</${Btn}>`}
  </div>`;
}
function Claim({e}){
  const {paid,left,stage}=D.claimOf(e);
  return html`<section class="le-card">
    <header><h2>${L.nameOf(e)}</h2><span class="cz-side">${stage}</span></header>
    <p>${[e.date,e.claim.recipient,e.claim.due&&left>0&&'預計 '+e.claim.due].filter(Boolean).join(' · ')}</p>
    <p>已入帳 ${L.fmt(paid,e.currency)} · 待收 ${L.fmt(left,e.currency)}</p>
    <div class="le-acts"><${Btn} size="s" onClick=${()=>openClaim(e)}>編輯申請</${Btn}>${left>0&&html`<${DateCopy} source=${e} date=${e.claim.due} label="核對入帳"/>`}
      ${left>0&&html`<${Btn} size="s" kind="primary" onClick=${()=>payment('credit',e.id)}>登記入帳</${Btn}>`}</div>
    <details class="le-pref"><summary>原始支出與入帳紀錄</summary><${Entry} e=${e} day/>
      ${L.refundsOf(e.id).filter(L.readable).map(x=>html`<${Entry} e=${x} key=${x.id} day/>`)}
    </details></section>`;
}
function Loan({a}){
  const pane=usePane(), n=L.balance(a), due=a.loan?.due;
  return html`<section class="le-card">
    <header><h2>${a.title}</h2><b>${n?(n>0?'應收 ':'應付 ')+fmt(a,Math.abs(n)):'已結清'}</b></header>
    ${!!n&&due&&html`<p class=${due<today()?'is-neg':'cz-dim'}>${due<today()?'已過期':'預計還款'} · ${fmtDate(due)}</p>`}
    ${a.loan?.note&&html`<p>${a.loan.note}</p>`}
    <div class="le-acts"><${Btn} size="s" onClick=${()=>pane.go('#/ledger/acc/'+a.id)}>交易紀錄</${Btn}>${!!n&&html`<${DateCopy} source=${a} date=${due} label="核對還款"/>`}
    ${!!n&&html`<${Btn} kind="primary" size="s" onClick=${()=>payment('pay',a.id)}>登記還款</${Btn}>`}</div>
  </section>`;
}
export function Dues({tab}){
  const [mode,set]=useState(tab==='claims'?'claims':'loans'), claim=mode==='claims', list=claim?D.claims():D.loans();
  return html`<div class="le-main le-dues">
    <div class="le-acts"><${Seg} label="借還與報銷" value=${mode} onChange=${set} options=${[{v:'loans',label:'借還款'},{v:'claims',label:'報銷'}]}/>
      <span class="sp"/><${Btn} kind="primary" icon="plus" onClick=${()=>claim?sheet(Choose,{title:'選擇報銷支出',size:'m'}):payment('loan')}>${claim?'新增報銷':'借出或借入'}</${Btn}></div>
    ${!list.length&&html`<section class="le-card"><h2>${claim?'還沒有報銷申請':'還沒有借還款'}</h2><p class="cz-dim">${claim?'從已記帳的個人支出建立申請，收到款項後分次沖銷。':'記下和他人之間的借出或借入金額，再逐筆登記還款。'}</p></section>`}
    ${list.map(o=>claim?html`<${Claim} e=${o} key=${o.id}/>`:html`<${Loan} a=${o} key=${o.id}/>`)}
  </div>`;
}
