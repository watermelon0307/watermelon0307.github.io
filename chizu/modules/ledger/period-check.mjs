import {html,useState,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {today,startOfMonth,addDays} from '../../core/time.mjs';
import {Btn,Field,DateField,Input,confirm,download,useMore,sheet,toast} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {toDelimited} from '../../calc/delimited.mjs';
import {accountDay,atAccount,byAccountDay} from './account-dates.mjs';
import {paidByMe} from './split.mjs';
import {periodNeed,balanceClues} from './period-clues.mjs';
import {pending,review} from './review-data.mjs';
import {needsTime} from './checks.mjs';
import {scrubBankText} from './bank-model.mjs';
import {rangeError,summarizePeriod,periodDiff,recordCompare,samePeriod,totalsChanged,historicalGap,periodCsv} from './period-model.mjs';
import * as L from './data.mjs';

const available=a=>!!a&&!a.hide&&!a.closed&&!a.archived&&!L.veiled()&&a===store.get(a.id)&&L.editable(a)&&!L.missingEntries(a.id);
const listFor=(a,to)=>atAccount(store.all('expense'),a.id).filter(e=>paidByMe(e)&&accountDay(e,a.id)<=to);
const sinceOpen=(a,to,initial)=>{
  const was=initial.filter(e=>accountDay(e,a.id)<=to),next=listFor(a,to);
  if(was.length!==next.length)return true;
  const old=new Set(was);
  return next.some(e=>!old.has(e));
};
export function periodSnapshot(a,from,to){
  const start=L.balanceInfo(a,addDays(from,-1)),end=L.balanceInfo(a,to);
  if(start.miss||end.miss)return {error:'到迄日為止有交易缺少匯率，請先核對。'};
  const rows=listFor(a,to).filter(e=>accountDay(e,a.id)>=from).sort(byAccountDay(a.id)).map(e=>({
    id:e.id,date:accountDay(e,a.id),title:scrubBankText(L.nameOf(e)),value:L.accountDelta(e,a),
    checked:!!e.checked?.[a.id],flagged:!!e.reviewFlag
  }));
  return {rows,snap:summarizePeriod({currency:a.currency,credit:a.type==='card',from,to,start:start.amount,end:end.amount,rows})};
}
function preset(a,key){
  const now=today(),last=addDays(startOfMonth(now),-1);
  if(key==='card'){
    const c=L.billOf(a);
    if(c)return {from:c.from,to:c.last};
  }
  if(key==='this')return {from:startOfMonth(now),to:now};
  if(key==='last')return {from:startOfMonth(last),to:last};
  return {from:addDays(now,-29),to:now};
}
const savedFor=(a,range)=>a.periods?.find(r=>samePeriod(r,{...range,currency:a.currency,credit:a.type==='card'}));
function picked(a,range){
  const r=savedFor(a,range);
  return {from:range.from,to:range.to,opening:r?.initial??'',ending:range.ending??r?.closing??''};
}

export function openPeriod(a,range){
  if(!available(a))return toast('請先解鎖相關帳本並顯示帳戶金額。');
  const init=range||preset(a,a.type==='card'?'card':'this');
  const id=me.peek().id;
  return sheet(({close})=>html`<${PeriodSheet} a=${a} owner=${id} init=${init} close=${close}/>`,
    {title:'期間對帳',icon:'calendar-days',privateArea:'money',size:'m'});
}

function PeriodSheet({a,owner,init,close}){
  const [v,set]=useState(()=>picked(a,init)),[msg,warn]=useState('');
  const {from,to}=v,credit=a.type==='card',sign=credit?-1:1;
  const initial=useRef(null),live=useRef(true);
  const valid=()=>me.value.id===owner&&available(a);
  if(!initial.current)initial.current=listFor(a,'9999-12-31');
  const access=valid();
  useLayoutEffect(()=>()=>{live.current=false;},[]);
  useLayoutEffect(()=>{if(!access){live.current=false;set({});}},[access]);
  if(!live.current||!access)return html`<p role="alert">帳戶或隱私設定已變動，請重新開啟。</p>`;
  const error=rangeError(from,to,today()),before=savedFor(a,v);
  const data=error?{error}:periodSnapshot(a,from,to),{snap,rows}=data;
  const stale=!error&&sinceOpen(a,to,initial.current);
  const diff=snap&&periodDiff(snap,v);
  const disabled=!!(data.error||diff?.error||stale||diff?.closing==null);
  const money=n=>L.fmt(n,a.currency),signed=n=>(n>0?'+':'')+money(n);
  const dates=r=>{set(picked(a,r));warn('');};
  const amount=k=>n=>{set(old=>({...old,[k]:n}));warn('');};
  const changed='交易已變動，請重新開啟核對。';
  const same=()=>live.current&&valid()&&!sinceOpen(a,to,initial.current);
  function perform(exportOnly=false){
    if(disabled||!same())return warn(changed);
    try{
      const check=periodSnapshot(a,from,to);
      if(!check.snap||totalsChanged(snap,check.snap))return warn(changed);
      const record=recordCompare(snap,diff,today());
      if(exportOnly){
        const list=periodCsv(a.title,snap,diff,[...check.rows].reverse());
        download('\ufeff'+toDelimited(list,',',{guard:true}),`期間對帳-${from}-${to}.csv`,'text/csv;charset=utf-8');
        return;
      }
      const periods=(a.periods||[]).filter(r=>!samePeriod(r,record));
      store.update(a.id,{periods:[record,...periods]},{label:'儲存期間對帳'});
      close();toast('已儲存對帳結果，餘額未變動',{undo:true});
    }catch(e){warn(e.message);}
  }
  async function remove(){
    if(!before||!await confirm({title:'移除這次對帳？',text:'只移除核對結果，交易與餘額都會保留。',ok:'移除',danger:true})||!live.current||!valid())return;
    store.update(a.id,{periods:a.periods.filter(r=>r!==before)},{label:'移除期間對帳'});
    close();toast('已移除對帳結果',{undo:true});
  }
  const entry=(key,label,ph)=>html`<${Field} label=${label}>
    <${Input} aria-label=${label} value=${v[key]} onInput=${amount(key)} maxlength=${36} inputmode="decimal" placeholder=${ph}/>
  </${Field}>`;
  return html`<div class="le-form le-period">
    <div class="le-acts"><b translate="no">${a.title}</b><span>${a.currency}</span></div>
    <div class="le-acts">
      ${credit&&a.close&&html`<${Btn} size="s" onClick=${()=>dates(preset(a,'card'))}>本期帳單</${Btn}>`}
      ${[['this','本月至今'],['last','上個月'],['recent','近 30 天']].map(([key,title])=>{
        const r=preset(a,key);
        return html`<${Btn} key=${key} kind=${from===r.from&&to===r.to?'soft':'plain'} size="s" onClick=${()=>dates(r)}>${title}</${Btn}>`;
      })}
    </div>
    <div class="le-period-fields">
      ${[['from','起日'],['to','迄日']].map(([k,label])=>html`<${Field} label=${label} key=${k}>
        <${DateField} value=${v[k]} label=${label} clear=${false} onChange=${d=>dates({...{from,to},[k]:d})}/>
      </${Field}>`)}
    </div>
    ${data.error?html`<p role="alert" class="le-warn">${data.error}</p>`:html`
      <div class="le-period-summary">
        <div><small>期初帳面</small><b>${money(snap.start)}</b><span>存入 ${money(snap.incoming)}</span></div>
        <div><small>期末帳面</small><b>${money(snap.end)}</b><span>扣除 ${money(snap.outgoing)}</span></div>
      </div>
      ${credit&&html`<p class="cz-dim">信用卡的負餘額表示欠款。對帳單請填正數應繳額，溢繳填負數。</p>`}
      <div class="le-period-fields">
        ${entry('opening',credit?'期初應繳':'對帳單期初','選填')}
        ${entry('ending',credit?'期末應繳':'對帳單期末','填入實際金額')}
      </div>
      ${diff.error?html`<p class="le-warn" role="alert">${diff.error}</p>`:html`
        <div class="le-period-result" role="status">
          ${diff.gap==null?html`<span class="cz-dim">${credit?'帳面應繳':'期末帳面金額'} ${money(sign*snap.end)}</span>`:
            html`<b>${diff.gap===0?'期末金額相符':'期末差額 '+signed(diff.gap)}</b>`}
          ${diff.drift!=null&&html`<span>期初差額 ${signed(diff.drift)}</span>`}
          ${diff.movement!=null&&html`<span>期間異動差額 ${signed(diff.movement)}</span>`}
          ${(diff.gap||diff.drift||diff.movement)?html`<small>${diff.movement===0?'期間異動相符，差額來自期初。':
            '差額為對帳單減去帳面金額。可檢查未入帳、手續費或跨日轉帳。'}</small>`:null}
        </div>`}
      ${!stale&&periodNeed(snap,diff)!=null&&html`<${Clues} key=${[from,to,diff.drift,diff.gap].join('/')}
        snap=${snap} diff=${diff} account=${a} rows=${rows} money=${signed}/>`}
      ${before&&html`<p class="cz-dim">${before.at} 已核對 · ${totalsChanged(before,snap)?'原有帳面或核對狀態已變動':'已帶入這段期間的紀錄'}</p>`}
      <${PeriodRows} snap=${snap} rows=${rows} money=${signed}/>
      <p class="cz-dim">只保存對帳數字，不會調整餘額或更改交易的核對狀態。</p>
      <div class="le-acts">
        <${Btn} icon="download" size="s" disabled=${disabled} onClick=${()=>perform(true)}>匯出對帳 CSV</${Btn}>
        ${before&&html`<${Btn} size="s" kind="plain" onClick=${remove}>移除對帳結果</${Btn}>`}
      </div>`}
    ${(stale||msg)&&html`<p class="le-warn" role="alert">${stale?changed:msg}</p>`}
    <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${disabled} onClick=${()=>perform()}>${before?'更新對帳結果':'儲存對帳結果'}</${Btn}>
    </footer>
  </div>`;
}

function pendingValues(a,snap){
  const drafts=pending(),checks=review(drafts),out=[];
  for(const e of drafts){
    if((e.account!==a.id&&e.to!==a.id)||e.reviewFlag||needsTime(e)||!L.editable(e)||L.accOf(e.account)?.hide||L.accOf(e.to)?.hide)continue;
    const date=accountDay(e,a.id),r=checks.get(e.id);
    if(date<snap.from||date>snap.to||!r)continue;
    let value=null;
    if(r.state==='gap'&&e.currency===a.currency&&r.match?.account===a.id&&r.match.currency===a.currency&&r.gap>0){
      value=-r.gap;
    }else if(r.state==='ready'||r.state==='refund'){
      value=L.accountDelta(e,a);
      if(value!=null&&e.type==='move'&&e.account===a.id&&e.moveFee){
        if(e.currency!==a.currency)continue;
        value=L.round(value-e.moveFee,a.currency);
      }
    }
    if(value!=null)out.push({id:e.id,date,title:scrubBankText(L.nameOf(e)),value,fee:r.state==='gap'});
  }
  return out;
}

function Clues({snap,diff,account,rows,money}){
  // 使用者展開才做草稿核對，輸入金額時不反覆掃描交易。
  const [show,toggle]=useState(false);
  const drafts=show?pendingValues(account,snap):[];
  const {items,ambiguous}=show?balanceClues(snap,diff,rows,drafts):{items:[]};
  const [n,more]=useMore(items.length,8);
  return html`<section class="le-gap-clues">
    <${Btn} kind="plain" icon="search" size="s" aria-expanded=${show} onClick=${()=>toggle(!show)}>
      ${show?'收合差額線索':'找差額線索'}</${Btn}>
    ${show&&html`<div>
      <small>${diff.initial==null?'先假設期初相符。':'已扣除期初差額。'}按帳戶收付方向核對 ${money(periodNeed(snap,diff))}</small>
      ${!items.length&&!ambiguous&&html`<p role="status">沒有相符的單筆金額或兩筆同向草稿。</p>`}
      ${items.slice(0,n).map(({kind,rows:list})=>html`<div class="le-gap-hit" key=${kind+list[0].id}>
        <small>${kind==='posted'?'帳內方向相反，請查對帳單是否有這筆':kind==='pair'?'待確認 · 兩筆合計相符':'待確認 · 金額相符'}</small>
        ${list.map(r=>html`<div key=${r.id}><span>${r.date} · <span translate="no">${r.title}</span>${r.fee?' · 可能的手續費':''}</span>
          <b>${money(r.value)}</b></div>`)}
      </div>`)}
      ${more}
      ${ambiguous&&html`<p>有多種兩筆組合，請到待確認逐筆比對。</p>`}
      <small>請比對原始憑證。這裡不會入帳、刪除或調整餘額。</small>
    </div>`}
  </section>`;
}

function PeriodRows({snap,rows,money}){
  const [n,more]=useMore(rows.length,32);
  return html`<details class="le-period-rows">
    <summary>交易 ${snap.count} 筆 · 未核對 ${snap.count-snap.checked} 筆${snap.flagged?'（含已標記 '+snap.flagged+' 筆）':''}</summary>
    ${rows.slice(0,n).map(r=>html`<div class="le-pairline le-query-hit" key=${r.id}>
      <span>${r.title}<small>${r.date} · ${r.flagged?'已標記':r.checked?'已核對':'未核對'}</small></span>
      <b>${money(r.value)}</b>
    </div>`)}
    ${more}
    ${!rows.length&&html`<p class="cz-dim">這段期間沒有交易。</p>`}
  </details>`;
}

export function PeriodHistory({a}){
  const saved=(a.periods||[]).filter(r=>r.credit===(a.type==='card')&&r.currency===a.currency);
  const [n,more]=useMore(saved.length,12);
  if(!saved.length||!available(a))return null;
  return html`<section class="le-card le-period-history">
    <header><h2>期間對帳紀錄</h2><small>依核對日期排列</small></header>
    ${saved.slice(0,n).map((r,i)=>{
      const gap=historicalGap(r);
      return html`<button class="le-pairline le-query-hit" type="button" key=${i} onClick=${()=>openPeriod(a,r)}>
        <span>${r.from} 至 ${r.to}<small>${r.at} 核對 · ${r.count} 筆交易</small></span>
        <b>${gap===0?'期末相符':'期末差額 '+L.fmt(gap,r.currency)}</b>
      </button>`;
    })}
    ${more}
  </section>`;
}
