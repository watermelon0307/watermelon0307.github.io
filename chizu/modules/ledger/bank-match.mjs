import {bookWindow,dueIn} from './closing-model.mjs';
import {openPeriod,PeriodHistory} from './period-check.mjs';
import {action,openAccount,pickStatement} from './deferred.mjs';
import {html,useState} from '../../core/lib.mjs';
import {usePane} from '../../core/router.mjs';
import {store} from '../../core/store.mjs';
import {today,addDays,fmtShort} from '../../core/time.mjs';
import {Btn,Icon,Field,Select,Search,Empty,useMore,toast} from '../../core/ui.mjs';
import {isBank,masked} from './bank-model.mjs';
import {useQuickFocus} from './capture-target.mjs';
import {openEntry} from './form.mjs';
import {pending,review} from './review-data.mjs';
import {Entry} from './parts.mjs';
import {postingRows} from './posting-data.mjs';
import * as L from './data.mjs';

const openCheck=action(()=>import('./accounts.mjs'),'openCheck');
function CheckList({a,range,clear,flagged}){
  const [q,find]=useState(''),[filter,set]=useState(flagged?'flag':'todo');
  const from=range?.from||(filter==='month'?addDays(today(),-29):null);
  const list=L.pick({account:a.id,search:q,from,to:range?.to}).filter(e=>filter==='flag'?e.reviewFlag:filter!=='todo'||!e.checked?.[a.id]||e.reviewFlag);
  const [n,more]=useMore(list.length,40);
  const mark=(e,flag)=>{
    if(!L.editable(e)||store.peek(e.id)!==e)return toast('交易已變動，請重新檢查。');
    if(flag)store.update(e.id,{reviewFlag:true},{label:'標記待核對'});
    else store.update(e.id,{reviewFlag:false,checked:{...e.checked,[a.id]:today()}},{label:'核對帳單'});
    toast(flag?'已標記待核對':'已對過這筆交易',{undo:true});
  };
  return html`<section class="le-card le-day">
    <header><h2>核對交易</h2>
      <${Select} size="s" label="核對篩選" options=${[{v:'todo',label:'未核對'},{v:'flag',label:'已標記'},...(range?[]:[{v:'month',label:'近 30 天'}]),{v:'all',label:'全部交易'}]} value=${filter} onChange=${set}/></header>
    ${range&&html`<div class="le-closing-filter"><span>${range.from} – ${range.to}</span>
      <${Btn} size="s" kind="plain" onClick=${clear}>清除期間</${Btn}></div>`}
    <${Search} value=${q} onInput=${find} placeholder="搜尋名稱或店家"/>
    ${list.slice(0,n).map(e=>html`<div class="le-verify-row" key=${e.id}>
      <${Entry} e=${e} account=${a.id} day/>
      <div class="le-acts">
        ${!e.reviewFlag&&e.checked?.[a.id]&&html`<small>${fmtShort(e.checked[a.id])} 已核對</small>`}
        ${L.editable(e)&&html`
          <${Btn} size="s" kind="plain" icon="flag" disabled=${!!e.reviewFlag} onClick=${()=>mark(e,true)}>${e.reviewFlag?'已標記':'需要核對'}</${Btn}>
          ${(!e.checked?.[a.id]||e.reviewFlag)&&html`<${Btn} size="s" icon="check" onClick=${()=>mark(e,false)}>已核對</${Btn}>`}
        `}
      </div>
    </div>`)}
    ${more}
    ${!list.length&&html`<p class="cz-dim">這個範圍目前沒有交易。</p>`}
  </section>`;
}

export function BankMatch({focus:quick,query,at}){
  const range=bookWindow(query.closing,L.monthSpan,today());
  const pane=usePane(),list=L.accounts().filter(a=>!L.isPoint(a.currency)&&a.type!=='due');
  const [id,pick]=useState(query.id),a=list.find(x=>x.id===id)||list.find(isBank)||list[0];
  useQuickFocus(quick,a?.id);
  if(!a)return html`<${Empty} icon="landmark" title="先建立要核對的帳戶" text="可選銀行、現金或電子支付。"
    action=${html`<${Btn} kind="primary" onClick=${()=>openAccount(null,{type:'bank'})}>加帳戶</${Btn}>`}/>`;
  const drafts=pending(),checks=review(drafts),thisCard=drafts.filter(d=>(d.account===a.id||d.to===a.id)&&
    (!range||L.personal(d)&&dueIn(range,d)));
  const n=thisCard.filter(d=>['matched','repeat'].includes(checks.get(d.id)?.state)).length;
  const hide=a.hide||L.veiled(),info=L.balanceInfo(a),foreign=postingRows(a);
  const detail=()=>pane.go(at('review',{id:a.id,closing:range?.m}));
  const history=(a.checks||[]).slice().reverse();
  return html`<div class="le-bank-page">
    <div class="le-main">
      <section class="le-card">
        <${Field} label="核對帳戶"><${Select} label="核對帳戶" value=${a.id} onChange=${pick}
          options=${list.map(x=>({v:x.id,label:[x.title,!hide&&!x.hide&&masked(x),x.currency].filter(Boolean).join(' · ')}))}/></${Field}>
        <small>${range?'目前帳面餘額':'帳面餘額'}</small>
        <strong class="le-big">${hide?'••••':L.fmt(info.amount,a.currency)}</strong>
        ${info.miss>0&&html`<small class="le-warn">${L.incompleteBalance}</small>`}
        <div class="le-acts">
          <${Btn} kind="primary" icon="upload" onClick=${()=>pickStatement(null,{reconcile:true,account:a.id})}>比對銀行流水</${Btn}>
          <${Btn} icon="check-circle" disabled=${hide} onClick=${()=>openCheck(a.id)}>核對餘額</${Btn}>
          <${Btn} icon="calendar-days" disabled=${hide} onClick=${()=>openPeriod(a,range||undefined)}>期間對帳</${Btn}>
          <${Btn} icon="plus" kind="plain" onClick=${()=>openEntry({account:a.id,currency:a.currency,type:'out',category:'fee',title:'手續費'})}>補手續費</${Btn}>
        </div>
        <p class="cz-dim">先上傳帳單，確認欄位與記入帳戶。已配對的項目會先取消勾選，其他項目可留到待確認頁面。</p>
      </section>
      <button class="le-line-b" type="button" onClick=${detail}><${Icon} n="inbox"/>
        <span>待確認 ${thisCard.length} 筆${n?' · 其中 '+n+' 筆可能重複':''}</span><${Icon} n="caret-right"/></button>
      ${foreign.length>0&&html`<button type="button" aria-label="核對外幣入帳" class="le-line-b"
        onClick=${()=>import('./posting-check.mjs').then(m=>m.openPostings(a.id))}>
        <${Icon} n="arrow-left-right"/><span>核對外幣入帳</span><small>${foreign.length} 筆</small><${Icon} n="caret-right"/>
      </button>`}
      <${PeriodHistory} key=${a.id} a=${a}/>
      ${history.length>0&&html`<section class="le-card">
        <header><h2>餘額核對紀錄</h2><small>最近 ${history.length} 次</small></header>
        ${history.map((r,i)=>html`<div class="le-review-check" key=${i}>
          <span>${r.at}</span><b>${hide?'••••':L.fmt(r.real,a.currency)}</b>
          <small>${r.diff?'校正 '+(hide?'••••':L.fmt(r.diff,a.currency)):'相符'}</small>
        </div>`)}
      </section>`}
    </div>
    <${CheckList} key=${a.id+':'+(range?.m||'')} a=${a} range=${range} flagged=${range&&query.focus==='flag'}
      clear=${()=>pane.go(at('match',{id:a.id}),{replace:true})}/>
  </div>`;
}
