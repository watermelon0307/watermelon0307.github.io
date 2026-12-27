// 補帳戶先選帳，再核對變動。保留目前餘額的選項會明列新的期初金額。
import {html,useLayoutEffect,useRef,useState} from '../../core/lib.mjs';
import {Btn,Icon,Search,Seg,Select,sheet,toast} from '../../core/ui.mjs';
import {store} from '../../core/store.mjs';
import {settings} from '../../core/settings.mjs';
import {openAccount} from './accounts.mjs';
import {RecordPages} from './records.mjs';
import {shut} from './lock.mjs';
import {canAssign,assignment,commitAssignment,unlinked,sameCurrency} from './unlinked.mjs';
import * as L from './data.mjs';

function Row({entry:e,selected,toggle}){
  const name=L.nameOf(e);
  const body=html`<span class="le-row-t"><b translate=${e.title?'no':null}>${name}</b>
    <small>${e.date}${e.shop&&e.shop!==name&&html`<span translate="no"> · ${e.shop}</span>`}</small>
    ${e.account&&html`<small>原帳戶已移除</small>`}</span>
    <b>${e.type==='in'?'+':'−'}${L.fmt(e.amount,e.currency)}</b>`;
  return toggle?html`<button type="button" class="le-row" role="checkbox" aria-checked=${String(selected)} onClick=${toggle}>
    <${Icon} n=${selected?'check-circle':'circle'}/>${body}
  </button>`:html`<div class="le-row">${body}</div>`;
}

function Preview({plan,back,close}){
  const {account,entries,currency,now,after,start,opening,plus,minus}=plan;
  const [keep,choose]=useState('keep'),[error,fail]=useState('');
  const fixed=keep==='keep',fmt=n=>L.fmt(n,currency);
  const submit=()=>{
    try{
      const n=commitAssignment(plan,fixed);
      close(n);
      toast('已補上 '+n+' 筆收支的帳戶',{undo:true,icon:'check-circle'});
    }catch(e){fail(e.message);}
  };
  if(!canAssign(store.get(account.id))||store.get(account.id).hide||L.missingEntries(account.id))
    return html`<p>帳戶已變動，請重新選取。</p><${Btn} onClick=${back}>重新選取</${Btn}>`;
  return html`<div class="le-form le-assign-review">
    <header><b translate="no">${account.title}</b><span>${entries.length} 筆 · ${currency}</span></header>
    <div class="le-assign-amounts"><span>入帳合計</span><b>+${fmt(plus)}</b>
      <span>付出合計</span><b>−${fmt(minus)}</b></div>
    <${Seg} block label="餘額處理" value=${keep} onChange=${choose}
      options=${[{v:'keep',label:'保留目前餘額'},{v:'change',label:'更新目前餘額'}]}/>
    <div class="le-assign-total" aria-live="polite">
      <small>${fixed?'帳戶已包含這些收支，回推期初餘額。':'帳戶尚未包含這些收支，從餘額加減。'}</small>
      <div class="le-assign-amounts">
        <span>目前餘額</span><b>${fmt(now)}${!fixed&&' → '+fmt(after)}</b>
        <span>期初餘額</span><b>${fmt(start)}${fixed&&' → '+fmt(opening)}</b>
      </div>
    </div>
    <small>只更新帳戶流水，原有收支統計不變。</small>
    ${account.checks?.length>0&&html`<small>這個帳戶有對帳紀錄，請重新核對受影響的日期。</small>`}
    <details><summary>核對所選收支 · ${entries.length} 筆</summary>
      <${RecordPages} list=${entries} size=${20} show=${rows=>rows.map(e=>html`<${Row} key=${e.id} entry=${e}/>`)}/>
    </details>
    ${error&&html`<small role="alert">${error}</small>`}
    <footer><${Btn} kind="plain" onClick=${back}>重新選取</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${!!error} onClick=${submit}>確認補上</${Btn}></footer>
  </div>`;
}

function Assign({initial,close,range}){
  const [id,pick]=useState(initial),[q,search]=useState(''),[selected,write]=useState(new Set());
  const [plan,preview]=useState(null),[error,fail]=useState('');
  const heading=useRef();
  useLayoutEffect(()=>{heading.current?.focus();heading.current?.scrollIntoView({block:'nearest'});},[!!plan]);
  if(shut())return null;
  if(L.veiled())return html`<div class="le-form"><p>請先顯示金額，再核對餘額。</p>
    <${Btn} icon="eye" onClick=${()=>settings.set('ledger.veil',undefined)}>顯示金額</${Btn}></div>`;
  const all=unlinked().filter(e=>!range||range.from<=e.date&&e.date<=range.to).sort(L.byNew);
  const options=L.accounts().filter(canAssign),a=options.find(x=>x.id===id);
  const reset=()=>{write(new Set());fail('');};
  const change=id=>{pick(id);reset();search('');};
  const add=async()=>{
    const item=await openAccount(null,{fromAssign:true,currency:all[0]?.currency||L.base()});
    if(item?.id)change(item.id);
  };
  const currency=a?.currency||L.base(),same=all.filter(e=>sameCurrency(e,currency));
  const word=q.trim().toLowerCase();
  const list=word?same.filter(e=>[L.nameOf(e),e.date,e.shop,e.note,e.amount,...(e.tags||[])].some(v=>v!=null&&String(v).toLowerCase().includes(word))):same;
  const toggle=rows=>{
    const next=new Set(selected),all=rows.every(e=>next.has(e));
    for(const e of rows)all?next.delete(e):next.add(e);
    write(next);fail('');
  };
  const review=()=>{
    if(range&&[...selected].some(e=>!all.includes(e))){
      reset();fail('資料已變動，請重新選取。');return;
    }
    try{preview(assignment(a,[...selected]));}catch(e){fail(e.message);}
  };
  const back=()=>{preview(null);if(!a||plan.entries.some(e=>store.get(e.id)!==e))reset();};
  return html`<div class="le-form le-assign">
    ${range&&html`<small>${range.from} – ${range.to}</small>`}
    <h3 tabIndex="-1" ref=${heading}>${plan?'預覽變動':'未指定帳戶的收支'}</h3>
    ${plan?html`<${Preview} plan=${plan} close=${close} back=${back}/>`:!all.length?
      html`<p>沒有需要補上帳戶的個人收支。</p>`:html`
      <div class="le-assign-select">
        ${options.length>0&&html`<${Select} label="選擇帳戶" placeholder="選擇帳戶" value=${a?.id||''} onChange=${change}
          options=${options.map(x=>({v:x.id,label:x.title+' · '+(x.currency||L.base())}))}/>`}
        <${Btn} kind="plain" icon="plus" onClick=${add}>加帳戶</${Btn}>
      </div>
      ${!a?html`<p class="cz-dim">選擇或新增帳戶後，可挑選同幣別的個人收支。</p>`:
        a.hide?html`<p class="cz-dim">請先在帳戶設定顯示餘額。</p>`:
        L.missingEntries(id)?html`<p class="cz-dim">請先解鎖相關帳本再調整餘額。</p>`:
        !same.length?html`<p class="cz-dim">沒有同幣別的收支，請換一個帳戶。</p>`:html`
        <div class="le-assign-hint"><small>${currency} · ${same.length} 筆</small>
          <small>選取後可預覽餘額</small></div>
        <${Search} value=${q} placeholder="名稱、商家、日期或金額" onInput=${search}/>
        <div class="le-assign-actions">
          <${Btn} kind="plain" disabled=${!selected.size} onClick=${reset}>清除選取</${Btn}>
          <${Btn} kind="primary" disabled=${!selected.size} onClick=${review}>預覽 ${selected.size} 筆</${Btn}>
        </div>
        ${error&&html`<small role="alert">${error}</small>`}
        ${!list.length&&html`<small>沒有符合的收支。</small>`}
        <${RecordPages} list=${list} key=${id+'_'+q} size=${16} show=${rows=>html`<div class="le-assign-rows">
          <${Btn} kind="plain" size="s" onClick=${()=>toggle(rows)}>${rows.every(e=>selected.has(e))?'取消本頁選取':'全選本頁'}</${Btn}>
          ${rows.map(e=>html`<${Row} key=${e.id} entry=${e} selected=${selected.has(e)} toggle=${()=>toggle([e])}/>`)}
        </div>`}/>
        <small>僅列出同幣別的個人收支。分帳、專案和附手續費的交易請單獨核對。</small>
      `}
    `}
  </div>`;
}
export function openAssign(id,range){
  return sheet(({close})=>html`<${Assign} initial=${id||L.useAcc()} close=${close} range=${range}/>`,
    {title:'補上帳戶',icon:'wallet',size:'m',privateArea:'money'}).done;
}
