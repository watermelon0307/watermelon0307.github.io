import {html,useRef,useState,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,Field,Select,Toggle,useMore,sheet,confirm,download,toast} from '../../core/ui.mjs';
import {LineChart} from './deferred.mjs';
import {me} from '../../core/account.mjs';
import {settings} from '../../core/settings.mjs';
import {bookPrice} from './short-price.mjs';
import {today} from '../../core/time.mjs';
import {store} from '../../core/store.mjs';
import {validShot,seriesFor,compareShots,masked} from './snapshot-model.mjs';
import * as L from './data.mjs';

const hidden=id=>!!L.accOf(id)?.hide;
export const maskedShot=x=>L.veiled()||masked(x,hidden);
const title=x=>x.live?'現在':x.date;
const stateName={in:'新列入',out:'不再列入',same:'未變動',change:'變動'};
const fmt=(n,c)=>n==null?'—':bookPrice(n,c,c);
const delta=(n,c)=>n==null?'—':(n>0?'+':'')+fmt(n,c);

export function snapshotOptions(all){
  const base=L.base(),map=new Map();
  for(const x of all){
    if(!validShot(x)||x.date>today())continue;
    if(!map.has(x.currency))map.set(x.currency,new Set());
    map.get(x.currency).add(x.date);
  }
  const choices=[...map.keys()].filter(c=>c!==base&&map.get(c).size>=2);
  if(map.has(base))choices.unshift(base);
  return choices;
}
function Result({report,a,b}){
  const [changes,select]=useState(true);
  const {net,assets,debt,currency,lines,plot,partial,residual,unknown}=report;
  const visible=changes?lines.filter(l=>l.state!=='same'):lines;
  const [n,more]=useMore(visible.length,30);
  return html`<section class="le-snap-report">
    ${partial?html`<p role="status">這兩筆快照有未換算的金額，先看各項的原幣變化。</p>`:html`
      <div class=${settings.get('ledger.appearance','cheese')==='cheese'?'le-snap-hero is-cheese':'le-snap-hero'}>
        <div class="le-snap-diff">
          <div><small>淨資產變動 · ${currency}</small><b>${delta(net,currency)}</b>
            <small>${fmt(a.net,currency)} → ${fmt(b.net,currency)}</small></div>
        </div>
        <div class="le-snap-totals">
          <span><small>資產變動</small><strong>${delta(assets,currency)}</strong></span>
          <span><small>負債變動</small><strong>${delta(debt,currency)}</strong></span>
        </div>
      </div>`}
    ${plot.length>2&&html`<${LineChart} data=${plot} x="date" series=${[{key:'net',name:'淨資產',color:'caramel'}]} area smooth=${false} height=${178} valueLabels="none" table=${false} bare/>`}
    <${Field} row label="只看有變動的項目"><${Toggle} label="只看有變動的項目" on=${changes} onChange=${select}/></${Field}>
    ${!visible.length&&html`<p class="cz-dim">${lines.length?'兩次的帳面餘額相同。':'這段期間沒有資產項目。'}</p>`}
    <div class="le-snap-lines">${visible.slice(0,n).map(r=>html`
      <article key=${r.key}>
        <header><strong translate="no">${r.name}</strong><b>${delta(r.value,currency)}</b></header>
        ${(r.name!==r.group||r.currency!==currency||r.state!=='change')&&html`<small>${[r.name!==r.group&&r.group,r.currency!==currency&&r.currency,r.state!=='change'&&stateName[r.state]].filter(Boolean).join(' · ')}</small>`}
        ${r.was&&html`<small>原名稱 <span translate="no">${r.was}</span></small>`}
        <span>${r.state==='in'?'—':fmt(r.before,r.currency)} → ${r.state==='out'?'—':fmt(r.after,r.currency)}</span>
        ${r.currency!==currency&&html`<small>原幣變動 ${delta(r.native,r.currency)}</small>`}
      </article>`)}${more}</div>
    ${unknown>0&&html`<small>部分項目未保存換算結果，以原幣顯示。</small>`}
    ${residual!=null&&residual!==0&&html`<small>合計與逐項相差 ${fmt(residual,currency)}，請核對換算和四捨五入。</small>`}
    <small>依快照當時的匯率及估值比較。封存帳戶、支付訂單或更換幣別都會影響列入的項目。</small>
  </section>`;
}

function readSeries(currency,current){
  const all=store.all('assetshot',{archived:false}).filter(s=>s.date<=today());
  const live=currency===L.base()?{...current(),id:'live',live:true}:null;
  return seriesFor(all,currency,live);
}

function Compare({current}){
  const [cur,pick]=useState(''),[from,start]=useState(''),[to,end]=useState('');
  const owner=useRef(me.value.id),pending=useRef(null);
  const allowed=()=>me.value.id===owner.current&&!L.veiled()&&!L.missingEntries();
  const visible=allowed();
  // 變更日期、幣別、可見狀態或關閉視窗，都會撤回前一次確認。顯示金額後須重新確認。
  useLayoutEffect(()=>()=>{pending.current=null;},[cur,from,to,visible]);
  if(!visible)return html`<p>請先解鎖帳本並顯示金額。</p>`;
  const options=snapshotOptions(store.all('assetshot',{archived:false}));
  if(!options.length)return html`<p>請先儲存兩筆相同幣別的快照，或使用目前主幣別的快照和現在比較。</p>`;
  const currency=options.includes(cur)?cur:options[0],series=readSeries(currency,current);
  const j=series.findIndex(s=>s.id===to),last=j>=1?j:series.length-1;
  const initial=last>1&&series[last-1].date===series[last].date?last-2:last-1;
  const i=series.findIndex(s=>s.id===from),first=i>=0&&i<last?i:initial;
  const range=series.slice(first,last+1),a=range[0],b=range.at(-1);
  const report=compareShots(range,hidden);
  const option=x=>({v:x.id,label:title(x)});
  const exportDiff=async()=>{
    if(!allowed()||report.error||pending.current)return;
    const request={};
    pending.current=request;
    const active=()=>pending.current===request&&allowed();
    try{
      const before=JSON.stringify(report);
      if(!await confirm({title:'匯出資產比較？',text:'檔案會列出兩次的所有項目、名稱和金額，沒有加密。',ok:'匯出 CSV'}))return;
      if(!active())return;
      // 只有確認後才需要 CSV。網路中斷不能影響帳戶列表，也不能把等待期間已隱藏的金額匯出。
      const csv=await import('../../calc/delimited.mjs').catch(()=>null);
      if(!active())return;
      if(!csv)return toast('匯出工具載入失敗，請連線後重新整理。',{tone:'warn'});
      const {toDelimited}=csv;
      const live=readSeries(currency,current),lo=live.findIndex(x=>x.id===a.id),hi=live.findIndex(x=>x.id===b.id);
      const now=lo<0||hi<=lo?null:compareShots(live.slice(lo,hi+1),hidden);
      if(!now||before!==JSON.stringify(now)||live[lo].date!==a.date||live[hi].date!==b.date)return toast('資產已變更，請重新核對。');
      const headers=['項目','分類','狀態','原幣',a.date,b.live?b.date+' 現在':b.date,'原幣變動','變動 '+currency];
      const rows=now.lines.map(r=>[r.name,r.group,stateName[r.state],r.currency,r.state==='in'?null:r.before,r.state==='out'?null:r.after,r.native,r.value]);
      download('\uFEFF'+toDelimited([headers,...rows],',',{guard:true}),`資產比較-${a.date}-${b.date}-${currency}.csv`,'text/csv;charset=utf-8');
    }finally{
      if(pending.current===request)pending.current=null;
    }
  };
  return html`<div class="le-form le-snap-compare">
    ${options.length>1&&html`<${Field} row label="快照幣別"><${Select} label="快照幣別" value=${currency} options=${options} onChange=${c=>{pick(c);start('');end('');}}/></${Field}>`}
    <div class="le-snap-range">
      <${Field} label="從快照"><${Select} label="從快照" value=${a.id} options=${series.slice(0,-1).map(option)}
        onChange=${id=>{start(id);if(series.findIndex(x=>x.id===id)>=last)end('');}}/></${Field}>
      <${Field} label="比較到"><${Select} label="比較到" value=${b.id} options=${series.slice(1).map(option)} onChange=${id=>{end(id);if(series.findIndex(x=>x.id===id)<=first)start('');}}/></${Field}>
    </div>
    ${report.error?html`<p role="status">這段期間含隱藏的帳戶。請改選其他快照。</p>`:html`
      <${Result} report=${report} a=${a} b=${b}/>
      <${Btn} icon="download" onClick=${exportDiff} disabled=${!report.lines.length}>匯出資產比較</${Btn}>`}
  </div>`;
}
export const openSnapshots=current=>sheet(()=>html`<${Compare} current=${current}/>`,{title:'比較資產快照',icon:'chart-line',size:'m',privateArea:'money'});
