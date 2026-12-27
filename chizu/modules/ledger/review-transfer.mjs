// 從兩個帳戶各選一筆流水。在兩邊金額都確認前不動帳本。
import {store} from '../../core/store.mjs';
import {html,useState} from '../../core/lib.mjs';
import {Btn,Field,Input,Search,Icon,Empty,sheet,toast,useMore} from '../../core/ui.mjs';
import * as L from './data.mjs';
import {combinePair,legsAgree,transferPreview} from './review-data.mjs';

const amount=r=>L.displayMoney(r.amount,r.currency,r.currency+' ');
function Line({d,choose}){
  const a=L.accOf(d.account);
  return html`<button type="button" class="le-row" onClick=${choose}>
    <span class="le-row-t"><b>${a?.title}</b><small>${d.date} · ${L.nameOf(d)}
      ${d.reference&&' · '+d.reference.slice(-4)}</small></span>
    <b>${amount(d)}</b><${Icon} n="caret-right"/>
  </button>`;
}
function Link({rows,cards,close}){
  const [out,pay]=useState(null),[into,pick]=useState(null);
  const [fee,edit]=useState(''),[q,search]=useState(''),[error,warn]=useState('');
  const matches=out?(into?[]:rows.filter(r=>legsAgree(out,r))):rows.filter(r=>r.type==='out');
  const filter=q.trim().toLowerCase();
  const found=filter?matches.filter(d=>[L.accOf(d.account)?.title,L.nameOf(d),d.date,d.amount,d.reference?.slice(-4)]
    .join(' ').toLowerCase().includes(filter)):matches;
  const [n,more]=useMore(found.length,16);
  if(L.veiled())return null;
  if(cards.some(a=>L.accOf(a.id)!==a)||rows.some(r=>!L.editable(r)||store.get(r.id)!==r))return html`<p role="alert">交易或帳單已改變，請重新核對。</p>`;
  function change(side,row){
    side(row);edit('');search('');warn('');
    if(side===pay)pick(null);
  }
  let preview,issue;
  if(out&&into){
    try{preview=transferPreview(out,into,fee);}
    catch(e){issue=e.message;}
  }
  const save=()=>{
    if(!preview)return;
    try{
      combinePair(out.id,into.id,{manual:true,fee:preview.fee,expected:new Set([...cards,out,into])});
      toast('已合併成轉帳',{undo:true,icon:'check-circle'});close();
    }catch(e){warn(e.message);}
  };
  return html`<div class="le-form le-pair-transfer">
    <p class="cz-dim">只核對本人帳戶之間的轉帳。兩份流水須屬同一帳本，日期相隔三天以內。</p>
    ${[[out,'轉出總額',pay],[into,'實際到帳',pick]].map(([row,name,fn])=>row&&html`
      <section><small>${name}</small><${Line} d=${row} choose=${()=>change(fn,null)}/></section>`)}
    ${!into&&html`
      <strong>${out?'選擇轉入流水':'選擇轉出流水'}</strong>
      <${Search} value=${q} onInput=${search} placeholder="找帳戶、日期或金額"/>
      <div class="le-pair-options">
        ${found.slice(0,n).map(row=>html`<${Line} d=${row} key=${row.id} choose=${()=>change(out?pick:pay,row)}/>`)}
        ${more}
        ${!found.length&&html`<${Empty} small icon="inbox" title="沒有符合的流水"
          text="請核對帳戶、日期、幣別及重複項目。"/>`}
      </div>`}
    ${into&&html`
      <${Field} label=${'已含手續費 · '+out.currency} hint="只填轉出總額裡已扣的費用。另列的費用請分開記。">
        <${Input} aria-label="已含手續費" value=${fee} onInput=${v=>{edit(v);warn('');}} inputmode="decimal" placeholder="0"/>
      </${Field}>
      ${preview&&html`<section class="le-pair-sum">
        <b>${amount({...out,amount:preview.principal})} → ${amount(into)}</b>
        ${preview.fx&&html`<small>1 ${out.currency} ≈ ${Number((into.amount/preview.principal).toPrecision(8))} ${into.currency}</small>`}
        <p>依轉出日 ${out.date} 入帳，只有手續費 ${L.fmt(preview.fee,out.currency)} 計為支出。</p>
      </section>`}
      ${(issue||error)&&html`<p role="alert" class="le-warn">${error||issue}</p>`}
    `}
    <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      ${out&&html`<${Btn} kind="plain" onClick=${()=>change(into?pick:pay,null)}>上一步</${Btn}>`}
      ${into&&html`<${Btn} kind="primary" disabled=${!preview||!!error} onClick=${save}>確認合併</${Btn}>`}
    </footer>
  </div>`;
}

export function pairSheet(rows){
  const cards=[...new Set(rows.map(r=>L.accOf(r.account)))];
  return sheet(({close})=>html`<${Link} rows=${rows} cards=${cards} close=${close}/>`,
    {title:'配對轉帳',size:'m',icon:'arrow-right-left'});
}
