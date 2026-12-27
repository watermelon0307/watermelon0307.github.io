// 使用實際日期篩選。跨帳本只計自己的份額，做單本分析時則呈現該本的總額。
import { html, useState } from '../../core/lib.mjs';
import { today, addDays, startOfWeek, daysOf, diffDays } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Field, DateField, Select, download } from '../../core/ui.mjs';
import { LineChart } from '../../charts/index.mjs';
import { toDelimited } from '../../calc/csv.mjs';
import { Entry } from './parts.mjs';
import * as L from './data.mjs';
import { groupLabels, reportGroups } from './reports.mjs';
import { bookShut,shut } from './lock.mjs';
import { books } from './split.mjs';

const personal='個人收支';
const relative=(n,currency)=>n===0?'持平':(n<0?'少 ':'多 ')+L.fmt(Math.abs(n),currency);
export function Range({m}) {
  const [from,setFrom]=useState(L.monthSpan(m)[0]), [to,setTo]=useState(m===L.monthKey()?today():L.monthSpan(m)[1]);
  const [by,group]=useState('category'), [bookId,select]=useState(''), [limit,more]=useState(30);
  const names=books().filter(b=>!bookShut(b)), book=names.find(b=>b.id===bookId);
  const set=(a,b)=>{setFrom(a);setTo(b);more(30);};
  const T=today(), w=startOfWeek(T,settings.get('week.first',1));
  const bad=bookId&&!book?'帳本目前無法開啟。':!from||!to||from>to?'開始日不能晚於結束日。':null;
  const controls=html`<section class="le-card le-interval">
    <header><h2>自訂期間</h2>
      <${Select} label="分析帳本" value=${bookId} options=${[{v:'',label:personal},...names.map(b=>({v:b.id,label:b.title}))]} onChange=${select}/>
    </header>
    <div class="le-acts"><${Btn} size="s" onClick=${()=>set(addDays(T,-6),T)}>近七天</${Btn}>
      <${Btn} size="s" onClick=${()=>set(w,T)}>本週</${Btn}>
      <${Btn} size="s" onClick=${()=>set(addDays(w,-7),addDays(w,-1))}>上週</${Btn}>
      <${Btn} size="s" onClick=${()=>set(addDays(T,-29),T)}>近三十天</${Btn}>
      <${Btn} size="s" onClick=${()=>set(L.monthSpan(L.stepMonth(L.monthKey(),-5))[0],T)}>近半年</${Btn}>
    </div>
    <div class="le-interval-days">
      <${Field} label="開始日"><${DateField} clear=${false} value=${from} onChange=${setFrom}/></${Field}>
      <${Field} label="結束日"><${DateField} clear=${false} value=${to} onChange=${setTo}/></${Field}>
    </div>
    ${bad&&html`<p role="alert">${bad}</p>`}
  </section>`;
  if(bad)return controls;
  const len=diffDays(from,to)+1, earlier=addDays(from,-len);
  const choose=(a,b)=>L.pick({from:a,to:b,book:bookId}).filter(e=>e.type!=='move');
  const rows=choose(from,to), asWhole=list=>book?list.map(e=>({...e,split:null})):list;
  const all=asWhole(rows), t=L.total(all), prev=L.total(asWhole(choose(earlier,addDays(from,-1))));
  const groups=reportGroups(all,by), veil=L.veiled();
  const daily=len<=92, trendKey=daily?'date':len<=640?'week':'month';
  // 兩個交易日之間保留零支出，避免圖表把相隔數週的紀錄排成相鄰兩天。
  let graph=[];
  if(!veil&&all.length) {
    if(daily) {
      const amounts=new Map(L.byDay(all).map(([date,list])=>[date,L.total(list)]));
      graph=daysOf(from,to).map(date=>({x:date.slice(5),out:0,in:0,...amounts.get(date)}));
    } else {
      graph=reportGroups(all,trendKey).reverse().map(g=>({...g,x:g.title}));
    }
  }
  const detail=()=>{
    if(L.veiled()||shut()||(book&&bookShut(book)))return;
    const data=[[groupLabels[by],'筆數','支出','收入','結餘','幣別','未換算筆數'],...groups.map(g=>[g.title,g.n,L.round(g.out),L.round(g.in),L.round(g.net),L.base(),g.miss])];
    download('\uFEFF'+toDelimited(data,',',{guard:true}),`收支報告-${from}-${to}.csv`,'text/csv;charset=utf-8');
  };
  return html`<div class="le-main">${controls}
    <section class="le-card">
      <header><h2>${book?.title||personal}</h2><span class="cz-side">${len} 天 · ${rows.length} 筆 · ${L.base()}</span></header>
      <dl class="le-dl is-row"><div><dt>支出</dt><dd>${L.fmt(t.out)}</dd></div>
        <div><dt>收入</dt><dd>${L.fmt(t.in)}</dd></div><div><dt>結餘</dt><dd>${L.fmt(t.net)}</dd></div></dl>
      ${t.miss>0&&html`<p class="cz-dim">有 ${t.miss} 筆缺少匯率，未計入合計。</p>`}
      ${!veil&&!t.miss&&!prev.miss&&prev.n>0&&html`<p class="cz-dim">支出比前 ${len} 天${relative(t.out-prev.out,L.base())}</p>`}
      ${graph.length>1&&html`<${LineChart} data=${graph} x="x" series=${[{key:'out',name:'支出',color:'caramel'},{key:'in',name:'收入',color:'matcha'}]} height=${190} valueLabels="none" table=${false}/><small class="cz-dim">按${groupLabels[trendKey]}彙總</small>`}
    </section>
    <section class="le-card"><header><h2>收支明細</h2>
      <${Select} size="s" label="分組方式" value=${by} onChange=${group} options=${Object.entries(groupLabels).map(([v,label])=>({v,label}))}/>
    </header>
    ${groups.length?html`<div class="le-table-wrap"><table class="le-table"><thead><tr><th>${groupLabels[by]}</th><th>筆數</th><th>支出</th><th>收入</th></tr></thead>
      <tbody>${groups.map(g=>html`<tr key=${g.title}><th>${g.title}</th><td>${g.n}</td><td>${L.fmt(g.out)}</td><td>${L.fmt(g.in)}</td></tr>`)}</tbody>
    </table></div>
    ${!veil&&html`<div><${Btn} icon="download" onClick=${detail}>匯出期間報告</${Btn}></div>`}`:html`<p class="cz-dim">這段期間沒有收支。</p>`}
    </section>
    ${rows.length>0&&html`<section class="le-card"><h2>交易紀錄</h2>
      ${rows.slice(0,limit).map(e=>html`<${Entry} day key=${e.id} e=${e} book=${book}/>`)}
      ${rows.length>limit&&html`<${Btn} onClick=${()=>more(limit+50)}>顯示更多</${Btn}>`}</section>`}
  </div>`;
}
