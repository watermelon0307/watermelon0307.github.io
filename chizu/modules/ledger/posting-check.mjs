import {textFilter} from './text-filter.mjs';
import {html,useState,useLayoutEffect} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {Btn,Check,Icon,Input,Search,Seg,sheet,toast} from '../../core/ui.mjs';
import * as L from './data.mjs';
import {RecordPages} from './records.mjs';
import {available,postingRows,quote,applyPostings,preparePosting} from './posting-data.mjs';

export function openPostings(account,id){
  const a=L.accOf(account);
  if(!available(a))return;
  const rows=id?[quote(store.get(id),a)].filter(Boolean):postingRows(a);
  if(!rows.length)return toast('沒有可以核對的外幣交易。');
  return sheet(({close})=>html`<${PostingCheck} a=${a} rows=${rows} close=${close}/>`,
    {size:'m',title:'核對外幣入帳',icon:'arrow-left-right',privateArea:'money'}).done;
}
function edited(item,input){
  const value=input.normalize('NFKC').trim();
  if(!/^(?:\d+\.?\d*|\.\d+)$/.test(value))return null;
  try{return {...preparePosting(item,+value),n:+value,item};}catch{return null;}
}
function PostingCheck({a,rows,close}){
  const [drafts,update]=useState(new Map()),[search,find]=useState('');
  const [all,setAll]=useState(rows.every(x=>x.checked));
  const visible=available(a)&&rows.every(({e})=>store.get(e.id)===e&&L.editable(e));
  useLayoutEffect(()=>{if(!visible)close();},[visible]);
  if(!visible)return null;
  const currency=a.currency,amount=n=>L.fmt(n,currency);
  const draft=x=>drafts.get(x)??{value:x.amount==null?'':String(x.amount),on:false};
  const patch=(x,p)=>update(prev=>new Map(prev).set(x,{...draft(x),...p}));
  const picked=rows.filter(x=>draft(x).on),changes=picked.map(x=>edited(x,draft(x).value));
  const invalid=changes.some(x=>!x),delta=L.round(changes.reduce((n,x)=>n+(x?.delta||0),0),currency);
  const match=textFilter(search);
  const list=rows.filter(x=>(all||!x.checked)&&(!match||match([x.e.title,x.e.shop,x.e.currency],x.e.date)));
  const shown=new Set(list),selected=picked.filter(x=>shown.has(x)).length;
  const save=()=>{
    if(invalid||!picked.length)return;
    try{
      applyPostings(changes);
      close();
      toast('已核對 '+changes.length+' 筆外幣入帳',{undo:true});
    }catch(e){toast(e.message,{tone:'warn'});}
  };
  return html`<form class="le-postings" onSubmit=${event=>{event.preventDefault();save();}}>
    <header><strong translate="no">${a.title}</strong><span>${currency}</span></header>
    <p class="cz-dim">填寫帳單上的實際扣款或入帳金額。確認後會更新原交易，不會再記一筆。</p>
    ${rows.length>1&&html`<${Seg} size="s" label="核對狀態" value=${all} onChange=${setAll}
      options=${[{v:false,label:'待核對'},{v:true,label:'全部'}]}/>`}
    ${rows.length>6&&html`<${Search} placeholder="搜尋交易、日期或幣別" value=${search} onInput=${find}/>`}
    ${!list.length&&html`<p class="cz-dim">沒有符合的交易。</p>`}
    <${RecordPages} list=${list} size=${18} key=${all+search} show=${(part,start)=>html`<ul>
      ${part.map((x,index)=>{
        const {e,paid,checked,frozen}=x,{value,on}=draft(x),valid=edited(x,value);
        const n=start+index+1;
        return html`<li key=${e.id} class=${on?'is-picked':''}>
          <${Check} on=${on} onChange=${on=>patch(x,{on})} label=${`核對第 ${n} 筆`}/>
          <span><b translate="no">${L.nameOf(e)}</b><small>${e.date} · ${e.type==='out'?'支出':'收入'}</small></span>
          <strong translate="no">${e.currency} ${L.round(paid,e.currency).toLocaleString('zh-TW',{maximumFractionDigits:6})}</strong>
          <div class="le-post-amount"><small>${checked?'已核對':frozen!=null?'記帳時換算':x.amount==null?'待核對匯率':'依參考匯率'}
            ${x.amount!=null&&html`<b translate="no">${amount(x.amount)}</b>`}</small>
            <label><${Icon} n="arrow-right"/>
              <${Input} value=${value} maxlength="22" inputmode="decimal" autocomplete="off" aria-invalid=${on&&!valid}
                aria-label=${`第 ${n} 筆實際入帳金額`} placeholder="0" onInput=${value=>patch(x,{value,on:true})}/>
            </label>
          </div>
          ${on&&!valid&&html`<small class="le-warn">請核對金額和幣別的小數位數</small>`}
        </li>`;
      })}
    </ul>`}/>
    <footer>
      ${picked.length>selected&&html`<small class="le-warn">另有 ${picked.length-selected} 筆已選交易在篩選範圍外</small>`}
      <div><span>餘額變動</span><b translate="no">${invalid?'—':(delta>0?'+':'')+amount(delta)}</b></div>
      <div><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
        <${Btn} kind="primary" type="submit" disabled=${invalid||!picked.length} icon="check">確認 ${picked.length} 筆</${Btn}></div>
    </footer>
  </form>`;
}
