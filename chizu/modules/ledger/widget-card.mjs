// 小工具只在顯示時讀帳，不把預覽、交易名稱或金額寫入桌面佈局。
import {html,useEffect,useMemo,useState} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {widgets} from '../../core/registry.mjs';
import {today,addDays,startOfWeek,daysOf,diffDays,endOfMonth} from '../../core/time.mjs';
import {Go,Box} from '../today/widgets.mjs';
import {currentDay} from './rollover.mjs';
import {Icon} from '../../core/ui.mjs';
import {shut} from './lock.mjs';
import {netPosition} from './accounts.mjs';
import {openEntry} from './form.mjs';
import {analyze} from './analytics.mjs';
import {cell,columnName} from './report-kit.mjs';
import * as L from './data.mjs';
import * as builtins from './widgets.mjs';

const info=key=>widgets.get('ledger.'+key);
const privacy=key=>settings.get('ledger.widgetModes',{})[key]||'mint';
const blocked=(key,mode=privacy(key))=>shut()?'起司錢包已上鎖':L.veiled()||mode==='privacy'?'內容已隱藏':'';
const dateLink=d=>'#/ledger/journal?day='+d;
const totals=(from,to)=>L.total(L.pick({from,to}));
const summary=(to,title,amount,suffix,miss,more={})=>({to,title,amount,suffix,warning:miss?'部分未換算':'',...more});
function pulse(key,now=today()){
  const [,end]=L.monthSpan(L.monthKey(now));
  switch(key){
    case 'net':{
      const t=totals(L.monthSpan(L.monthKey(now))[0],end);
      return summary('#/ledger','本月結餘',L.fmt(t.net),'收入 '+L.fmt(t.in)+' · 支出 '+L.fmt(t.out),t.miss);
    }
    case 'worth':{
      const {worth:w,owe}=netPosition();
      return summary('#/ledger/accounts','淨資產',L.fmt(w.n),'資產 '+L.fmt(w.plus)+' · 負債 '+L.fmt(w.minus),w.miss||owe.miss);
    }
    case 'pace':{
      const b=L.budgetOf('all');
      if(!b)return summary('#/ledger/budget','每日可用預算','設定預算','設定月預算後，依剩餘天數計算');
      if(b.miss)return summary('#/ledger/budget','每日可用預算','待核對匯率','',b.miss);
      const n=Math.max(1,diffDays(now,end)+1);
      return summary('#/ledger/budget','每日可用預算',L.fmt(b.daily??0),b.left<0?'超出 '+L.fmt(-b.left):'還有 '+n+' 天 · 剩下 '+L.fmt(b.left),b.miss);
    }
    case 'compare':{
      const start=startOfWeek(now,settings.get('week.first',1));
      const a=totals(start,now),b=totals(addDays(start,-7),addDays(now,-7)),d=a.out-b.out;
      return summary('#/ledger/library?template=weekly','本週比上週',d===0?'相同':(d>0?'多 ':'少 ')+L.fmt(Math.abs(d)),'本週 '+L.fmt(a.out)+' · 上週同期 '+L.fmt(b.out),a.miss||b.miss);
    }
    case 'tomorrow':{
      const next=addDays(now,1),rows=L.ahead(next,next).filter(x=>x.sub.type==='out');
      let amount=0,miss=0;
      for(const {sub} of rows){const v=L.toBase(sub,sub.amount);if(v==null)miss++;else amount+=v;}
      return summary('#/ledger/fixed','明天的扣款',rows.length?L.fmt(amount):'沒有扣款',rows.length?rows.length+' 筆 · '+rows.slice(0,2).map(x=>L.nameOf(x.sub)).join('、'):'新增固定收支',miss);
    }
    case 'anniversary':{
      const items=L.pick({to:addDays(now,-1)}).filter(e=>e.date.slice(4)===now.slice(4)&&e.type==='out');
      const d=items[0]?.date||now,t=L.total(items.filter(e=>e.date===d));
      return summary(dateLink(d),'那年今天',items.length?L.fmt(t.out):'還沒有紀錄',items.length?d+' · '+t.n+' 筆支出':'寫下今天的小故事',t.miss);
    }
    case 'quick':return summary('#/ledger?new=out','快速記帳','記一筆','');
    case 'cal':{
      const first=now.slice(0,7)+'-01';
      const dates=daysOf(first,endOfMonth(first));
      const txs=L.pick({from:first,to:dates[dates.length-1]}),sum=L.total(txs),map=new Map(L.byDay(txs));
      const days=dates.map(d=>({d,v:L.total(map.get(d)||[]).out}));
      return summary(dateLink(now),'消費月曆',L.fmt(sum.out),now.slice(0,7),sum.miss,{days,offset:diffDays(startOfWeek(first,1),first)});
    }
  }
}
const reportPath=t=>'#/ledger/library?template='+t.report;
const valueIndex=r=>r.bar??Math.max(0,r.cols.findIndex(x=>x.endsWith('$')));
function reportLine(r,line,size){
  const at=valueIndex(r);
  const header=columnName(r.cols[at]),values=line.values;
  const extra=values.map((x,i)=>i===at||x==null?null:columnName(r.cols[i])+' '+cell(r.cols[i],x,line.currency)).filter(Boolean).slice(0,size==='l'?4:1).join(' · ');
  return {name:line.label,header,value:cell(r.cols[at],values[at],line.currency),n:values[at],extra};
}
function Report({tile,size}){
  const r=analyze(tile.report),limit=size==='s'?2:size==='l'?6:3;
  const rows=r.lines.slice(0,limit).map(l=>reportLine(r,l,size));
  const amount=r.cols[valueIndex(r)]?.endsWith('$');
  const comparable=!amount||new Set(r.lines.map(l=>l.currency)).size===1;
  const max=comparable?rows.reduce((a,l)=>Number.isFinite(l.n)?Math.max(a,Math.abs(l.n)):a,0):0;
  const to=reportPath(tile);
  return html`<${Box} title=${tile.title} to=${to}>
    <${Go} class="mc-lines" to=${to}>
      <small>${r.range}${rows.length>0&&' · '+rows[0].header}</small>
      ${!rows.length&&html`<small>尚無紀錄，查看報表</small>`}
      ${rows.map((l,i)=>html`<div class="mc-line" key=${i}>
        <div><span>${l.name}</span><b>${l.value}</b></div>
        ${max>0&&Number.isFinite(l.n)&&html`<i><em style=${{width:(100*Math.abs(l.n)/max)+'%'}} class=${l.n<0?'neg':''}/></i>`}
        ${size!=='s'&&l.extra&&html`<small>${l.extra}</small>`}
      </div>`)}
      ${r.lines.length>limit&&html`<small>查看全部 ${r.lines.length} 項</small>`}
      ${r.warning&&html`<small>${r.warning}</small>`}
    </${Go}>
  </${Box}>`;
}
function Calendar({x}){
  const max=x.days.reduce((n,v)=>Math.max(n,v.v),1);
  return html`<div class="mc-calendar">
    ${Array.from('一二三四五六日').map(d=>html`<small key=${d}>${d}</small>`)}
    ${x.days.map(({d,v},i)=>html`<${Go} key=${d} to=${dateLink(d)} title=${d+' '+L.fmt(v)} aria-label=${d+' 支出 '+L.fmt(v)}
      aria-current=${d===today()?'date':undefined} style=${{gridColumn:!i?x.offset+1:undefined,'--mc-opacity':v>0?Math.round(14+Math.sqrt(v/max)*46)+'%':'0%'}}>${+d.slice(-2)}</${Go}>`)}
  </div>`;
}
function Metric({name}){
  const x=pulse(name);
  if(!x)return null;
  return html`<${Box} title=${x.title} to=${x.to}>
    ${name==='quick'?html`<div class="mc-quick">${[['out','支出'],['in','收入'],['move','轉帳']].map(([type,t])=>html`
      <button type="button" key=${type} onClick=${()=>{if(!blocked(name))openEntry({type});}}>${t}</button>`)}</div>`:
      html`<${Go} class="mc-value" to=${x.to}><b>${x.amount}</b><small>${x.suffix}</small>${x.warning&&html`<small>${x.warning}</small>`}</${Go}>`}
    ${x.days&&html`<${Calendar} x=${x}/>`}
  </${Box}>`;
}

// 多張卡共用一張 Three.js 渲染圖，畫完立刻釋放繪圖資源。
let art;
async function picture(){
  const {avatar}=await import('../chat/avatar.mjs');
  const canvas=document.createElement('canvas');
  const drop=avatar(canvas,{current:'listen'});
  try{return canvas.toDataURL('image/png');}finally{drop();}
}
function Mascot(){
  const [url,set]=useState(null);
  useEffect(()=>{let live=true;
    if(!document.hidden)(art||=picture().catch(()=>null)).then(x=>{if(live)set(x);});
    return ()=>{live=false;};
  },[]);
  return url?html`<img alt="芝芝" src=${url}/>`:html`<${Icon} n="wallet"/>`;
}
export function tileComponent(key){
  const tile=info(key),C=builtins[key];
  function Card({skin,...props}){
    currentDay();
    const mode=skin||privacy(key),message=blocked(key,mode);
    if(message)return html`<${Box} title=${tile.title} to="#/ledger"><${Go} to="#/ledger" class="mc-hidden"><${Icon} n=${shut()?'lock':'eye-off'}/>${message}</${Go}></${Box}>`;
    return html`<div class=${'mc-tile mc-'+mode}>
      ${mode==='avatar'&&html`<div class="mc-cat"><${Mascot}/></div>`}
      ${C?html`<${C} ...${props}/>`:tile.report?html`<${Report} tile=${tile} size=${props.size}/>`:html`<${Metric} name=${key}/>`}
    </div>`;
  }
  Card.line=()=>{
    const msg=blocked(key);
    if(msg)return {text:tile.title+' · '+msg,to:'#/ledger'};
    if(C?.line)return C.line();
    if(tile.report){
      const r=analyze(tile.report),l=r.lines.length?reportLine(r,r.lines[0],'s'):null;
      return {text:tile.title+' · '+(l?l.name+' '+l.value:'尚無紀錄'),blank:!l,to:reportPath(tile)};
    }
    const x=pulse(key);
    return {text:x.title+' · '+x.amount,to:x.to};
  };
  return Card;
}
export function Preview({id,skin,size}){
  const C=useMemo(()=>tileComponent(id),[id]);
  return html`<div class="mc-preview"><${C} size=${size} cfg=${{}} setCfg=${()=>{}} skin=${skin}/></div>`;
}
