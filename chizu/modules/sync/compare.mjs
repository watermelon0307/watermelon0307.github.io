// 財務資料只在受錢包鎖保護的面板比對，連線頁和錯誤訊息不顯示品名或金額。
import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {settings} from '../../core/settings.mjs';
import {kindInfo} from '../../core/registry.mjs';
import {fmtAgo} from '../../core/time.mjs';
import {Btn,sheet,toast} from '../../core/ui.mjs';
import {canonical} from '../../text/diff.mjs';
import {fields} from '../ledger/audit-data.mjs';
import {canSync} from '../ledger/sync-data.mjs';
import {fmt,veiled,catOf} from '../ledger/data.mjs';
import {body} from './reconcile.mjs';
import {readChoices,pickChoices} from './wallet-choice.mjs';

const labels={...fields,deletedAt:'回收站',type:'類型',goal:'目標金額',logs:'存錢紀錄',shop:'商家',
  amountUnit:'預算幣別',goalUnit:'目標幣別',reserveUnit:'預留幣別',reserve:'預留金額',extra:'追加預算',
  bookId:'帳本',look:'卡面',bank:'銀行卡',jacket:'封面',time:'時間',fee:'手續費',toAmount:'轉入金額'};
const money=['amount','start','goal','reserve','fee','toAmount'];
const display=(key,o)=>{
  const x=o[key];
  if(x==null||x==='')return '—';
  if(money.includes(key)&&Number.isFinite(x))return fmt(x,o[key+'Unit']||o.currency);
  if(['account','to','bookId'].includes(key)&&typeof x==='string')return store.get(x)?.title||x;
  if(key==='type')return ({in:'收入',out:'支出',move:'轉帳'})[x]||String(x);
  if(key==='category')return catOf(x,o.type).name||x;
  if(key==='deletedAt')return '已移到回收站';
  if(typeof x==='boolean')return x?'是':'否';
  if(key==='logs'&&Array.isArray(x))return x.map(entry=>`${entry.at||''} ${fmt(entry.n,entry.currency||o.currency)}`).join('\n');
  if(Array.isArray(x)&&x.every(v=>typeof v==='string'))return x.join('、');
  return typeof x==='object'?JSON.stringify(x,null,2):String(x);
};
function differences(group){
  const rows=group.map(x=>body(x.o));
  const keys=new Set(rows.flatMap(o=>Object.keys(o)));
  const changed=[...keys].filter(k=>rows.some(r=>canonical(r[k])!==canonical(rows[0][k])));
  const shared=['title','date','amount'].filter(k=>keys.has(k)&&!changed.includes(k)&&
    (k!=='amount'||!changed.includes('currency'))&&rows[0][k]!=null);
  const common=shared.map(k=>display(k,group[0].o)).filter(v=>v&&v!=='—').join(' · ');
  const items=changed.map(key=>{
    const values=group.map(({o})=>display(key,o));
    if(new Set(values).size===1)
      return {key,values:rows.map(o=>canonical(o[key])||'—')};
    return {key,values};
  });
  return {common,items};
}
const lack='請重新同步，再比對版本。';
function Compare({notice,scope,close}){
  const [index,page]=useState(0),[picks,pick]=useState(new Map());
  const allowed=settings.get('sync.wallet')===scope&&canSync()&&!veiled();
  const versions=allowed&&readChoices(notice,scope);
  if(!versions)return html`<p role="alert">${allowed?lack:'請先解鎖錢包、顯示金額，再核對版本。'}</p>`;
  const [id,group]=[...versions][index];
  const {items,common}=differences(group);
  const amount=items.find(x=>x.key==='amount');
  const rest=items.filter(x=>x!==amount);
  const kind=kindInfo(group[0].o.kind).name;
  const decide=()=>{
    try{close(pickChoices(notice,scope,picks));}catch(e){toast(e.message,{tone:'warn'});close();}
  };
  return html`<div class="sy-compare">
    <header><b aria-live="polite">${versions.size>1?`${kind} · ${index+1} / ${versions.size}`:common||kind}</b>
      ${versions.size>1&&html`<span><${Btn} size="s" disabled=${!index} onClick=${()=>page(index-1)}>上一筆</${Btn}>
      <${Btn} size="s" disabled=${index+1===versions.size} onClick=${()=>page(index+1)}>下一筆</${Btn}></span>`}
    </header>
    ${versions.size>1&&common&&html`<b>${common}</b>`}
    <p class="cz-dim">請選擇要保留的版本。確認後才會更新帳目。</p>
    <div key=${id} class="sy-options">
      ${group.map(({local,device,o},i)=>html`<label class=${picks.get(id)===i?'is-picked':''}>
        <header><input type="radio" name="sy-keep" checked=${picks.get(id)===i}
          onChange=${()=>pick(new Map(picks).set(id,i))}/>
          <b>${local?'這台裝置':device||'其他裝置'}</b>
          ${Number.isFinite(Date.parse(o.updatedAt))&&html`<small>${fmtAgo(o.updatedAt)}</small>`}
          ${amount&&html`<strong translate="no">${amount.values[i]}</strong>`}</header>
        ${rest.length>0&&html`<dl>${rest.map(({key,values})=>html`<div><dt>${labels[key]||key}</dt><dd translate="no">${values[i]}</dd></div>`)}</dl>`}
      </label>`)}
    </div>
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
      ${picks.size<versions.size&&versions.size>1?html`<${Btn} onClick=${()=>page([...versions.keys()].findIndex(k=>!picks.has(k)))}>尚未選擇 · ${versions.size-picks.size}</${Btn}>`:
      html`<${Btn} kind="primary" disabled=${picks.size!==versions.size} icon="check" onClick=${decide}>保留選擇並同步</${Btn}>`}
    </footer>
  </div>`;
}

export function compareWallet(notice){
  const scope=settings.peek('sync.wallet');
  if(!canSync()||veiled())throw new Error('請先解鎖錢包、顯示金額，再核對版本。');
  if(!readChoices(notice,scope))throw new Error(lack);
  return sheet(({close})=>html`<${Compare} close=${close} scope=${scope} notice=${notice}/>`,
    {title:'比對錢包版本',icon:'git-merge',privateArea:'money',size:'m'}).done;
}
