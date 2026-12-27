// 現金流試算只取使用者逐筆選擇的未到期草稿。選取狀態只存在這個分頁，離開即清空。
import {html,useState} from '../../core/lib.mjs';
import {addDays,fmtShort} from '../../core/time.mjs';
import {Btn,Check,useMore} from '../../core/ui.mjs';
import {pending,review,checkAccounts} from './review-data.mjs';
import {dueOn} from './checks.mjs';
import {chargeDue} from './forecast-model.mjs';
import {liquid} from './forecast.mjs';
import * as L from './data.mjs';

const route='review?t=later';
function project(d,day,to,cash,result){
  const source=L.accOf(d.account),target=L.accOf(d.to);
  const blocked=reason=>({d,reason});
  if(!['ready','refund','uncategorized'].includes(result?.state))return blocked(result?.reason||'需核對');
  if(source?.hide||target?.hide)return blocked('已隱藏的帳戶');
  if(d.type==='move'&&!(source&&target))return blocked('請確認兩個帳戶');
  // 驗證儲存後帳戶是否改過，不提前確認或建立交易。
  try{checkAccounts(d);}catch(e){return blocked(e.message);}
  const event={date:d.date,name:L.nameOf(d),trial:true,icon:'calendar-clock',route};
  let v=L.toBase(d,d.amount);
  if(v==null)return blocked('缺匯率');
  if(d.type!=='in')v=-v;
  if(d.type==='move'){
    const arrived=d.targetDate||d.date;
    if(arrived<d.date||d.date<=day)return blocked('請先核對兩端的日期和餘額。');
    if(!cash.has(d.account))return blocked('轉出帳戶未列入可動用餘額。');
    const fee=L.toBase(d,d.moveFee||0);
    if(target.type==='card'){
      if(source.currency!==target.currency)return blocked('跨幣別卡費請先核對。');
      if(arrived!==d.date){
        const bill=L.billOf(target,0,day);
        if(arrived>to||bill?.left&&bill.due&&arrived>bill.due)
          return blocked('請先核對卡費到帳日與繳款日。');
      }
      event.repay=target.id;
      // 只有轉入卡片的款項可抵待繳金額，手續費另外扣除。
      event.applied=-v;
    }else if(cash.has(d.to)){
      const credit=d.targetCur?L.toBase(target,d.targetAmount):-v;
      if(credit==null)return blocked('缺匯率');
      if(arrived!==d.date){
        // 轉出後暫時無法動用。兩端皆在預估期內時才把轉入金額加回。
        const debit={...event,v:L.round(v-fee),name:event.name+' · 轉出'};
        const arrival=arrived<=to?{...event,date:arrived,v:L.round(credit),name:event.name+' · 轉入'}:null;
        return {d,event:debit,arrival,later:!arrival};
      }
      v+=credit;
      if(!v&&!fee)return blocked('帳戶間轉帳，合計不變。');
    }
    v-=fee;
  }else if(source?.type==='card'){
    const date=chargeDue(source,d.date);
    if(!date)return blocked('請先設定帳單日與繳款日。');
    if(date>to)return blocked('繳款日不在預估期內。');
    Object.assign(event,{cardId:source.id,date,name:source.title+' · 試算'});
  }else if(d.account&&!cash.has(d.account))return blocked('此帳戶未列入可動用餘額。');
  return {d,event:{...event,v:L.round(v,L.base())}};
}

export function trialOptions(days,day){
  if(L.veiled())return [];
  const rows=pending(),to=addDays(day,days);
  const eligible=rows.filter(d=>!d.ruleKey&&d.origin!=='fixed'&&dueOn(d)>day&&
    (dueOn(d)<=to||d.type==='move'&&d.date>day&&d.date<=to)&&L.personal(d));
  if(!eligible.length)return [];
  const cash=new Set(liquid().map(a=>a.id)),checks=review(rows);
  return eligible.sort((a,b)=>a.date.localeCompare(b.date)).map(d=>project(d,day,to,cash,checks.get(d.id)));
}

export function useTrial(days,day){
  const [selected,set]=useState(()=>new Set());
  const rows=trialOptions(days,day);
  const picked=rows.filter(x=>x.event&&selected.has(x.d));
  const [n,more]=useMore(rows.length,12);
  const toggle=(d,on)=>set(prev=>{
    const next=new Set(prev);
    if(on)next.add(d);else next.delete(d);
    return next;
  });
  const reset=()=>set(new Set());
  const panel=rows.length>0&&html`<details class="le-trial">
    <summary>試算未來草稿 <span>${picked.length} / ${rows.length}</span></summary>
    <p>只影響這次預估。已排定的固定費用，請勿重複勾選。</p>
    ${rows.slice(0,n).map(({d,event,reason,arrival,later})=>html`<div class="le-trial-row" key=${d.id}>
      <${Check} disabled=${!event} on=${!!event&&selected.has(d)} label=${'試算 '+L.nameOf(d)} onChange=${on=>toggle(d,on)}/>
      <span><b translate=${d.title?'no':null}>${L.nameOf(d)}</b>
        <small>${fmtShort(d.date)} · ${reason||(later?'到帳日在預估期外':arrival?'轉出 → '+fmtShort(arrival.date)+' 轉入':event.cardId?'繳款 '+fmtShort(event.date):d.type==='move'?'轉帳後差額':'預估變化')}</small></span>
      ${event&&html`<strong>${event.v>0?'+':'−'}${L.fmt(Math.abs(event.v))}${arrival&&html`<small>+${L.fmt(arrival.v)}</small>`}</strong>`}
    </div>`)}
    ${more}
    <${Btn} kind="plain" size="s" disabled=${!picked.length} onClick=${reset}>清除試算</${Btn}>
  </details>`;
  return {panel,reset,events:picked.flatMap(x=>x.arrival?[x.event,x.arrival]:[x.event])};
}
