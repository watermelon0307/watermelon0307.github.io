import {HiddenForm} from './hidden-form.mjs';
import {html,useState} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Field,Check,Input,Select,DateField,TimeField,Seg,sheet,toast,confirm} from '../../core/ui.mjs';
import {Currency} from './currency-select.mjs';
import {accountList,templates,frequencies,frequencyOf,expected,candidates,savePlan,settlePlan,togglePlan} from './scheduled.mjs';
import {remindOf} from './tools.mjs';
import {shut} from './lock.mjs';
import * as L from './data.mjs';

const leads=[-1,0,1,2,3,5,7,10,14,30].map(v=>({v,label:v===-1?'不提醒':v===0?'當天':'提前 '+v+' 天'}));
function Acc({value,label,onChange,only}){
  const rows=accountList().filter(a=>!only||a.currency===only);
  const old=value&&!rows.some(a=>a.id===value)?[{v:value,label:'已停用的帳戶',disabled:true}]:[];
  return html`<${Field} label=${label}><${Select} label=${label} value=${value||''}
    options=${[...old,{v:'',label:'不指定帳戶'},...rows.map(a=>({v:a.id,label:a.title+' · '+a.currency}))]}
    onChange=${id=>onChange(rows.find(a=>a.id===id))}/></${Field}>`;
}
const success=(text,close)=>{
  close();toast(text,{icon:'check-circle',undo:true});
};

function PlanForm({type,old,close,work}){
  const incoming=type==='in',list=templates[type],reminder=remindOf();
  const [v,set]=useState(()=>({
    service:old?.service||list[0][0],title:old?.title||list[0][0],amount:old?String(old.amount):'',
    currency:old?.currency||L.base(),account:old?.account||null,frequency:frequencyOf(old)||'month',
    start:old?.next||today(),end:old?.end===old?.start?null:old?.end||null,category:old?.category||list[0][1],
    note:old?.note||'',remind:old?.remind??3,remindAt:old?.remindAt||reminder.at,
    ...(work&&{service:'兼職',title:work.title,amount:String(work.amount),currency:work.currency,
      note:work.note,category:'side',frequency:'once'})
  }));
  const [issue,warn]=useState('');
  if(shut()||work&&work.owner!==me.value.id)return null;
  if((old||work)&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const patch=x=>{set(now=>({...now,...x}));warn('');};
  const submit=e=>{
    e.preventDefault();
    if(shut()||work&&work.owner!==me.peek().id||(old||work)&&L.veiled())return;
    try{savePlan({...v,type},old);success(old?'已儲存變更':incoming?'已新增預計收入':'已新增待繳費用',()=>close(true));}
    catch(e){warn(e.message);}
  };
  const pause=()=>{
    try{togglePlan(old);success(old.paused?'已恢復':'已暫停',close);}
    catch(e){warn(e.message);}
  };
  const remove=async()=>{
    if(!await confirm({title:'刪除這項安排？',text:'過去已確認的收支會保留，未來不再顯示這項安排。',ok:'刪除安排',danger:true}))return;
    if(!L.editable(old)||store.peek(old.id)!==old)return warn('安排已變更。');
    store.remove(old.id,{label:'刪除收支安排'});success('已刪除安排',close);
  };
  const date=incoming?'預計入帳日':'繳費到期日';
  return html`<form class="le-form le-plan-form" onSubmit=${submit}>
    <div class="le-templates" role="group" aria-label=${incoming?'收入類型':'費用類型'}>
      ${list.map(([name,category])=>html`<button type="button" key=${name} aria-pressed=${v.service===name}
        onClick=${()=>patch({service:name,category,title:work?v.title:name.startsWith('自訂')?'':name})}>${name}</button>`)}
    </div>
    ${work&&html`<small class="cz-dim">已帶入試算的實收金額，費用已扣除。請核對入帳日與帳戶。</small>`}
    <${Field} label="名稱"><${Input} aria-label="名稱" value=${v.title} onInput=${title=>patch({title})} maxlength="60"/></${Field}>
    <div class="le-bank-pair">
      <${Field} label="預計金額"><${Input} inputmode="decimal" aria-label="預計金額" value=${v.amount} onInput=${amount=>patch({amount})}/></${Field}>
      <${Field} label="幣別">${work?html`<b>${v.currency}</b>`:html`<${Currency} value=${v.currency} onChange=${currency=>patch({currency})}/>`}</${Field}>
    </div>
    <${Acc} only=${work?.currency} label=${incoming?'入帳帳戶':'付款帳戶'} value=${v.account} onChange=${a=>patch({account:a?.id||null,currency:a?.currency||v.currency})}/>
    <${Field} row label="分類"><${Select} label="分類" value=${v.category} options=${L.cats(type).map(c=>({v:c.id,label:c.name,icon:c.icon}))} onChange=${category=>patch({category})}/></${Field}>
    <${Field} row label="週期"><${Select} label="週期" value=${v.frequency} options=${frequencies} onChange=${frequency=>patch({frequency})}/></${Field}>
    <${Field} row label=${date}><${DateField} label=${date} value=${v.start} onChange=${start=>patch({start})} clear=${false}/></${Field}>
    ${v.frequency!=='once'&&html`<${Field} row label="結束日"><${DateField} label="結束日" value=${v.end} onChange=${end=>patch({end})}/></${Field}>`}
    <${Field} row label="提醒"><${Select} label="提醒" value=${v.remind} options=${leads} onChange=${remind=>patch({remind})}/></${Field}>
    ${v.remind>=0&&html`<${Field} row label="提醒時間"><${TimeField} label="提醒時間" value=${v.remindAt} clear=${false} onChange=${remindAt=>patch({remindAt})}/></${Field}>`}
    <${Field} label="備註"><${Input} aria-label="備註" value=${v.note} onInput=${note=>patch({note})} maxlength="400"/></${Field}>
    <p class="cz-dim">這項安排只用於預估和提醒。確認實際金額後才記帳，不會發起收付款。${v.remind>=0&&!reminder.on?'目前固定收支提醒已關閉。':''}</p>
    ${old&&html`<div class="le-acts">
      <${Btn} kind="plain" size="s" onClick=${pause}>${old.paused?'恢復安排':'暫停安排'}</${Btn}>
      <${Btn} kind="plain" size="s" onClick=${remove}>刪除安排</${Btn}>
    </div>`}
    ${issue&&html`<p role="alert">${issue}</p>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/><${Btn} kind="primary" type="submit">儲存安排</${Btn}></footer>
  </form>`;
}
export function editPlan(type,old,work){
  if(shut()||work&&(old||type!=='in'||work.owner!==me.peek().id))return;
  return sheet(({close})=>html`<${PlanForm} work=${work} type=${type} old=${old} close=${close}/>`,
    {privateArea:'money',title:old?'修改收支安排':type==='in'?'新增預計收入':'新增生活繳費',icon:'calendar-plus',size:'m'});
}

function PayForm({s,close}){
  const incoming=s.type==='in',label=incoming?'實際收入':'實付金額';
  const [v,set]=useState({amount:String(expected(s)),fee:'',date:s.next<today()?s.next:today(),account:s.account,note:s.note||''});
  const [issue,warn]=useState(''),[mode,choose]=useState('add'),[record,pick]=useState(null);
  if(shut())return null;
  if(L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const next=s.next&&L.after(s,s.next);
  const invalid=!!v.account&&!accountList().some(x=>x.id===v.account);
  const ready=candidates(s),active=record&&ready.includes(record),pair=mode==='match';
  const patch=x=>{set({...v,...x});warn('');};
  const submit=async e=>{
    e.preventDefault();
    if(pair&&!active)return warn('請先選擇交易。');
    if(!pair){
      const same=L.possibleCharges()(s);
      const draft=same.some(e=>e.kind==='moneydraft');
      if(same.length&&!await confirm({
        title:'另記一筆收支？',
        text:draft?'待確認裡有相同的草稿。要合併請先返回，從草稿選「核對固定收支」。':'已有相同的交易。可以返回選「配對已記帳」。',
        ok:'另外記一筆'
      }))return;
      if(same.length&&L.possibleCharges()(s).some(e=>!same.includes(e)))return warn('內容已變更，請重新檢查。');
    }
    try{
      if(L.veiled())return;
      settlePlan(s,pair?{record}:v);
      success(pair?'已配對既有交易':incoming?'已登記收入':'已登記繳費',close);
    }catch(e){warn(e.message);}
  };
  const skip=async()=>{
    if(!await confirm({title:'跳過這一期？',text:'略過 '+s.next+' 的安排，不產生交易。',ok:'跳過本期'}))return;
    try{settlePlan(s,{skip:true});success('已跳過本期',close);}catch(e){warn(e.message);}
  };
  return html`<form class="le-form le-pay-form" onSubmit=${submit}>
    <p>${s.next} · 預計 ${L.fmt(expected(s),s.currency)}</p>
    ${ready.length>0&&html`<${Seg} block value=${mode} label="核對方式" onChange=${choose}
      options=${[{v:'add',label:'新增交易'},{v:'match',label:'配對已記帳 '+ready.length}]}/>`}
    ${pair?html`<div class="le-main">
      <p class="cz-dim">前後 31 天內同幣別、同名稱或同金額的紀錄。選擇後會連結原來的交易，餘額維持不變。</p>
      ${ready.map(e=>html`<button key=${e.id} type="button" class="le-match-choice" aria-pressed=${record===e} onClick=${()=>pick(e)}>
        <span>${L.nameOf(e)}<small>${e.date} · ${L.accOf(e.account)?.title||'未指定帳戶'}</small></span>
        <b>${L.fmt(e.amount,e.currency)}</b></button>`)}
    </div>`:html`
      ${ready.length>0&&html`<p class="cz-dim">有可能相同的交易。若已經記過，可先切換到「配對已記帳」。</p>`}
      <${Field} label=${label+' · '+s.currency}><${Input} aria-label=${label} inputmode="decimal" value=${v.amount} onInput=${amount=>patch({amount})}/></${Field}>
      ${incoming&&html`<${Field} label="平台手續費" hint="另外記為支出"><${Input} inputmode="decimal" aria-label="平台手續費" placeholder="未收取可留空" value=${v.fee} onInput=${fee=>patch({fee})}/></${Field}>`}
      <${Field} row label=${incoming?'實際入帳日':'實際繳費日'}><${DateField} label="實際日期" value=${v.date} onChange=${date=>patch({date})} clear=${false}/></${Field}>
      ${invalid&&html`<p role="alert">原帳戶已停用，請另選帳戶。</p>`}
      <${Acc} label=${incoming?'入帳帳戶':'付款帳戶'} value=${v.account} onChange=${a=>patch({account:a?.id||null,keepAccount:false})}/>
      ${next&&!invalid&&(v.account||null)!==(s.account||null)&&html`<div class="le-acts">
        <${Check} label="後續也套用這項帳戶設定" on=${!!v.keepAccount} onChange=${keepAccount=>patch({keepAccount})}/>
        <span>後續也套用這項帳戶設定</span></div>`}
      <${Field} label="備註"><${Input} value=${v.note} onInput=${note=>patch({note})} maxlength="400" aria-label="備註"/></${Field}>
    `}
    ${issue&&html`<p role="alert">${issue}</p>`}
    <footer><${Btn} kind="plain" onClick=${skip}>跳過這次</${Btn}><span class="sp"/>
      <${Btn} type="submit" kind="primary" disabled=${pair?!active:invalid}>${pair?'確認配對':'確認記帳'}</${Btn}></footer>
  </form>`;
}
export function payPlan(s){
  if(shut()||!L.live(s))return;
  return sheet(({close})=>html`<${PayForm} s=${s} close=${close}/>`,{privateArea:'money',title:L.nameOf(s),icon:'check-circle',size:'m'});
}
