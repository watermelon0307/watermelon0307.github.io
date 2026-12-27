import {html,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,Icon,confirm,download,sheet,toast,useMore} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {settings} from '../../core/settings.mjs';
import {store} from '../../core/store.mjs';
import {usePane} from '../../core/router.mjs';
import {canExport,closeReview,canKeep,markSeparate} from './closing-data.mjs';
import {states,monthCSV} from './closing-model.mjs';
import {homePrice} from './short-price.mjs';
import {openAssign} from './deferred.mjs';
import {openPeriod} from './period-check.mjs';
import {openPrefs} from './manage.mjs';
import {Entry} from './parts.mjs';
import * as L from './data.mjs';

const advice={
  veiled:'顯示金額後，才能核對收支和差額。',
  hidden:'有交易連到隱藏金額的帳戶。請先到帳戶設定顯示金額。',
  locked:'請先解鎖相關帳本，再核對這段期間。',
  date:'只能核對今天或之前的帳單'
};
function Blocked({block,go}){
  const [label,action]=block==='veiled'?['顯示金額',()=>settings.set('ledger.veil',undefined)]:
    block==='hidden'?['我的帳戶',()=>go('accounts')]:['帳本與多人分帳',()=>go('books')];
  return html`<div class="le-main"><section class="le-card le-check-list">
    <p role="status">${advice[block]}</p>
    ${block!=='date'&&html`<${Btn} onClick=${action}>${label}</${Btn}>`}
  </section></div>`;
}

function SetOfEntries({group,render,i,decide,kept}){
  const [n,more]=useMore(group.length,16);
  return html`<section class="le-check-set"><b>${i+1} · ${group.length} 筆</b>
    ${group.slice(0,n).map(render)}${more}
    ${n>=group.length&&canKeep(group)&&html`<${Btn} kind="plain" icon=${kept?'arrow-counter-clockwise':'check'}
      onClick=${()=>decide(group,!kept)}>${kept?'恢復重複提醒':'確認為不同交易'}</${Btn}>`}
  </section>`;
}

function Results({m,id,go,close,owner}){
  const active=useRef(true);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  const data=closeReview(m),rows=data.checks?.[id]||[];
  const [n,more]=useMore(rows.length,20);
  if(me.value.id!==owner||data.block)return html`<p role="alert">帳戶或隱私設定已變動，請重新開啟。</p>`;
  if(!rows.length)return html`<p role="status">這段期間沒有待核對項目。</p>`;
  async function decide(group,keep){
    if(!await confirm({title:keep?'分開保留這組交易？':'恢復重複提醒？',
      text:keep?'保留每筆金額並收起這組提醒。日後補登或修改這組交易時，會再重新比對。':'這組交易會回到待核對清單，金額和交易內容都不會改變。',
      ok:keep?'分開保留':'恢復提醒'}))return;
    if(!active.current||me.peek().id!==owner)return;
    try{
      markSeparate(m,group,keep);
      if(rows.length===1)close();
      toast(keep?'已分開保留':'已恢復提醒');
    }catch(e){toast(e.message);}
  }
  function record(e){
    const link=id==='flags'&&data.accounts.find(r=>r.id===e.account);
    return html`<section key=${e.id}>
      <${Entry} e=${e} day/>
      ${link&&html`<${Btn} kind="plain" size="s" icon="flag" onClick=${()=>{
        close();go('match',{id:link.id,closing:m,focus:'flag'});
      }}>${link.name} · 核對交易</${Btn}>`}
    </section>`;
  }
  return html`<div class="le-form le-check-sheet">
    <small class="cz-dim">${data.range.from} – ${data.range.to}</small>
    ${id==='missing'&&html`<${Btn} icon="globe" onClick=${openPrefs}>匯率設定</${Btn}>`}
    ${id==='duplicates'&&html`<p>交易編號或發票相同，或同日、同名、同幣別及同金額。請先核對，不會自動刪除。</p>`}
    ${id==='duplicates'||id==='kept'?rows.slice(0,n).map((group,i)=>html`<${SetOfEntries}
      key=${group[0].id} i=${i} group=${group} render=${record} decide=${decide} kept=${id==='kept'}/>`):rows.slice(0,n).map(record)}
    ${more}
  </div>`;
}

function Figures({data}){
  const {range,currency,summary:s,count,moves,refund}=data;
  const money=x=>s.miss?'—':homePrice(x,currency);
  const day=d=>range.from.slice(0,4)===range.to.slice(0,4)?d.slice(5).replace('-','.'):d;
  return html`<section class="le-card le-check-sum">
    <small>${day(range.from)} – ${day(range.to)}</small>
    <div><span><small>結餘 · ${currency}</small><b>${s.miss?'待換算':money(s.net)}</b></span>
      <${Icon} n="calendar-check" size=${32}/></div>
    <footer><span><small>收入</small><strong>${money(s.in)}</strong></span>
      <span><small>支出</small><strong>${money(s.out)}</strong></span></footer>
    <p>收支 ${count} 筆 · 轉帳 ${moves} 筆${refund!=null&&!s.miss&&html`<br/>已抵扣退款 ${money(refund)}`}</p>
  </section>`;
}

function Accounts({data,go}){
  const {accounts,range,progress}=data;
  const [n,more]=useMore(accounts.length,12);
  return html`<section class="le-card le-check-list">
    <header><b>帳戶核對</b><small>期末相符 ${progress.checked} / ${accounts.length}</small></header>
    ${!!accounts.length&&html`<progress max=${accounts.length} value=${progress.checked} aria-label="期末相符"/>`}
    <small>帳戶依實際收付列示，包含代墊與轉帳。核對餘額不會新增交易。</small>
    ${accounts.slice(0,n).map(r=>{
      const {snap:s,currency:c,state}=r;
      const amount=v=>homePrice(v,c,false,true),sign=v=>(v>0?'+':'')+amount(v);
      return html`<article key=${r.id} class="le-check-account">
        <header><b translate="no">${r.name}</b><span class=${state==='match'?'is-ok':state==='new'?'':'is-due'}>${states[state]}</span></header>
        ${s&&html`<strong>${c===data.currency?'':c+' · '}${amount(s.start)} → ${amount(s.end)}</strong>
          <small>已逐筆核對 ${s.checked} / ${s.count}${r.at?' · '+r.at:''}</small>`}
        ${state==='stale'&&html`<small>帳面或核對紀錄已變動，請再次比對。</small>`}
        ${!!r.drift&&html`<small>期初差額 ${sign(r.drift)}</small>`}
        ${!!r.gap&&html`<small>期末差額 ${sign(r.gap)}</small>`}
        ${s?.credit&&html`<small>負數為欠款，差額按帳單待還款計算。</small>`}
        <div><${Btn} size="s" icon="list" onClick=${()=>go('match',{id:r.id,closing:range.m})}>逐筆核對</${Btn}>
          ${s?html`<${Btn} size="s" kind="primary" onClick=${()=>openPeriod(store.get(r.id),range)}>期間對帳</${Btn}>`:
            html`<${Btn} size="s" onClick=${openPrefs}>匯率設定</${Btn}>`}</div>
      </article>`;
    })}
    ${more}
    ${!accounts.length&&html`<${Btn} onClick=${()=>go('accounts')}>我的帳戶</${Btn}>`}
  </section>`;
}

export function Closing({m,at}){
  const pane=usePane(),go=(tab,q)=>pane.go(at(tab,q)),active=useRef(true),owner=me.value.id;
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  const data=closeReview(m);
  if(data.block)return html`<${Blocked} block=${data.block} go=${go}/>`;
  const {range,counters,checks}=data;
  const check=({id,label,icon})=>{
    if(id==='drafts')return go('review',{closing:m});
    if(id==='unlinked')return openAssign(null,range);
    sheet(({close})=>html`<${Results} m=${m} id=${id} go=${go} close=${close} owner=${owner}/>`,
      {title:label,icon,size:'m',privateArea:'money'});
  };
  async function report(){
    const csv=monthCSV(data);
    if(!await confirm({title:'匯出核對摘要？',text:'檔案含收支合計、各帳戶名稱與餘額，沒有加密。',ok:'匯出 CSV'}))return;
    const latest=closeReview(m);
    if(!active.current||me.peek().id!==owner||!canExport(latest)||monthCSV(latest)!==csv)
      return toast('資料或權限已變更，請重新核對。');
    download(csv,'月度核對-'+m+'.csv','text/csv;charset=utf-8');
  }
  return html`<div class="le-main le-closing">
    <div><${Figures} data=${data}/>
      <section class="le-card le-check-steps">
        <b>待核對事項</b>
        ${counters.map(item=>html`<button type="button" key=${item.id} class=${item.count?'is-due':''}
          disabled=${!item.count} onClick=${()=>check(item)}>
          <i><${Icon} n=${item.icon}/></i><span>${item.label}
          ${!!item.count&&html`<small>${item.hint}</small>`}</span><b>${item.count} ${item.unit}</b>
          <${Icon} n="caret-right" size=${14}/></button>`)}
        <small>同一筆交易可能出現在不同組。</small>
        ${!!checks.kept.length&&html`<div><${Btn} icon="check" kind="plain" size="s"
          onClick=${()=>check({id:'kept',label:'分開保留',icon:'check'})}>分開保留 · ${checks.kept.length} 組</${Btn}></div>`}
      </section>
    </div>
    <div><${Accounts} data=${data} go=${go}/>
      <section class="le-card le-check-list">
        <small>收支按個人分攤計算，轉帳本金不列入。帳戶餘額使用各自的幣別。</small>
        ${canExport(data)&&html`<${Btn} icon="download" onClick=${report}>匯出核對摘要</${Btn}>`}
        <${Btn} icon="wallet" onClick=${()=>go('budget')}>預算管理</${Btn}>
        <${Btn} icon="chart-column" onClick=${()=>go('library')}>報表庫</${Btn}>
      </section>
    </div>
  </div>`;
}
