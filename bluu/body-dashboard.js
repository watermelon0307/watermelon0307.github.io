'use strict';
(()=>{
 const C=BluuCare,K=BluuKit,U=BluuHomeUI,H=BluuHome,T=BluuTravel,B=BluuBody,O=BluuObservations,L=BluuBodyLog;
 const {row,empty,select,group,input,form,quiet}=K,{text,fmt}=H;
 const recent=(k,rows)=>h`<section class="obRecent">
     ${head2('最近紀錄','obView:'+k+':history','完整時間軸')}
     ${!rows.length?empty('book','這裡會留著你的觀察','只收錄親手確認或匯入的紀錄。'):O.series(k,rows.slice(0,4),4)}
     ${rows.length?row(btn('obSame:'+k+':'+rows[0].d,'查看最近一天','s sm','book'),btn('obSummary:'+k,'整理就醫摘要','s sm','paper')):''}
   </section>`;
 const jumpSummary=()=>jump('go:dossier:prep','careCase','看診準備','整理問題、用藥與回診安排');
 O.main.symptom=a=>h`
    <div class="obColumns">
      ${B.stage()}
      <section>
       ${recent('symptom',a)}
       ${jump('go:dossier:contact','book','醫療聯絡簿','查詢院所與當地就醫用語')}
       ${jumpSummary()}
      </section>
    </div>
 `;
 const byDay=(a,days=7)=>Array.from({length:days},(_,i)=>{
    const d=addDay(today(),i+1-days);
    return [d,a.filter(x=>x.d===d).length]
 });
 const menuGut=[
    ['排便','型態和當時的感受','edit'],['腹脹','出現的時間和位置','time'],
    ['餐後感受','相關餐點和持續時間','pot'],['腸胃不適','部位與情況','pulse']
 ];
 ACTS.obGut=i=>{
    if(O.enabled('gut')&&menuGut[+i])ACTS.log2('gut','',{tag:menuGut[+i][0]})
 };
 const activity=(k,a)=>{
    const groups=byDay(a);
    const high=Math.max(1,...groups.map(x=>x[1]));
    return h`<div class="obWeek">
       ${groups.map(([dt,n])=>h`<button type="button" data-a="obDay:${k}:${dt}" aria-label="${dt} · ${n} 筆">
       <strong>${n||'–'}</strong><i><span style="height:${n?Math.max(6,100*n/high):0}%"></span></i>
       <span>${dt.slice(5).replace('-','/')}</span></button>`)}
    </div>`
 };
 O.main.gut=a=>h`
    <div class="obColumns">
     <section>
       <div class="obCover obMint">
         <div class="obTitle"><div><small>近七天 · 日誌筆數</small><h2>${a.filter(x=>x.d>=addDay(today(),-6)&&x.d<=today()).length} 筆觀察</h2></div>${img('hf_cocoa')}</div>
         ${activity('gut',a)}
       </div>
       <div class="obShortcuts">${menuGut.map(([n,b,i],j)=>h`<button data-a="obGut:${j}">${ic(i)}<span>${n}<small>${b}</small></span></button>`)}</div>
       ${jump('obSame:gut:'+today(),'book','今天的餐單和日誌','自行選擇要一起查看的紀錄')}
     </section>
     <section>${recent('gut',a)}
       ${jump('go:health:symptom','pulse','身體分區圖','選擇想記錄的位置')}
       ${jumpSummary()}</section>
    </div>
 `;
 const sets=['day','week','month','year','custom','all'];
 const period=(s)=>{
    const d=today(),span=s.span;
    if(span==='custom'&&s.start&&s.end)return [s.start,s.end];
    return [span==='all'?'':addDay(d,-({day:0,week:6,month:29,year:364}[span]??29)),d]
 };
 const available=(a)=>{
    const m=new Map();
    for(const x of a){
       const p=L.parse(x);
       if(!p)continue;
       const id=JSON.stringify([x.tag,p.n,p.unit,p.numbers.length]);
       const entry=m.get(id)||{id,name:p.n,unit:p.unit,tag:x.tag,label:text(p.n,p.unit,p.n!==x.tag?x.tag:''),points:[]};
       entry.points.push({x,p});m.set(id,entry)
    }
    return [...m.values()]
 };
 const at=(x)=>Date.parse(x.d+'T'+x.t+':00Z')||Date.parse(x.d+'T00:00Z');
 const round=n=>Number(n.toFixed(3)).toLocaleString('zh-TW',{maximumFractionDigits:3});
 function plot(points){
    if(!points.length)return '';
    const vector=points.slice().reverse();
    // Keep first/last and both extrema of both readings per time bucket.
    let subset=vector;
    if(vector.length>360){
       const stride=Math.ceil(vector.length/60),kept=new Set([0,vector.length-1]);
       for(let i=0;i<vector.length;i+=stride){
          const end=Math.min(i+stride,vector.length)-1;kept.add(i);kept.add(end);
          for(let j=0;j<vector[0].p.numbers.length;j++){
             let lo=i,hi=i;
             for(let k=i+1;k<=end;k++){
                if(vector[k].p.numbers[j]<vector[lo].p.numbers[j])lo=k;
                if(vector[k].p.numbers[j]>vector[hi].p.numbers[j])hi=k
             }
             kept.add(lo);kept.add(hi)
          }
       }
       subset=Array.from(kept).sort((x,y)=>x-y).map(i=>vector[i])
    }
    let lo=Infinity,hi=-Infinity;
    for(const {p} of subset){
       lo=Math.min(lo,...p.numbers);hi=Math.max(hi,...p.numbers)
    }
    const y=n=>hi===lo?57:13+(hi-n)*88/(hi-lo);
    const start=at(subset[0].x),end=at(subset.at(-1).x),same=start===end;
    const x=item=>same?155:11+288*(at(item.x)-start)/(end-start);
    const split=subset[0].p.numbers.length===2;
    const group=j=>h`<g class="obPoints obPoints${j}">
      ${subset.map((pt,i)=>{
         const p=subset[i-1];
         // Missing days are gaps. No inferred readings or medical thresholds.
         return p&&T.diff(p.x.d,pt.x.d)<=1?h`<line x1="${x(p)}" x2="${x(pt)}" y1="${y(p.p.numbers[j])}" y2="${y(pt.p.numbers[j])}"/>`:''
      })}
      ${subset.map(pt=>h`<circle cx="${x(pt)}" cy="${y(pt.p.numbers[j])}" r="${subset.length>60?2.1:3.3}"><title>${O.stamp(pt.x)} · ${pt.p.numbers[j]}</title></circle>`)}
    </g>`;
    return h`<figure class="obPlot">
       <div><span>${round(hi)}</span>${hi!==lo?h`<span>${round(lo)}</span>`:''}</div>
       <svg viewBox="0 0 310 114" role="img" aria-label="${points.length} 筆，紀錄範圍 ${round(lo)} 到 ${round(hi)}">
         <path d="M10 13H300M10 57H300M10 101H300" stroke="#b3cde4" stroke-width=".9" stroke-dasharray="3 4"/>
         ${group(0)}${split?group(1):''}
       </svg>
       <figcaption><time>${O.stamp(subset[0].x)}</time><time>${same?'':O.stamp(subset.at(-1).x)}</time></figcaption>
    </figure>
    ${split?h`<div class="obLegend"><i></i>收縮壓<i></i>舒張壓</div>`:''}
    ${vector.length>360?h`<small>圖表依序分段保留首尾與極值。原始紀錄可逐筆展開。</small>`:''}`
 }
 function chooseMetric(v,s,all){
    const m=all.find(i=>i.id===s.metric)||all[0];
    if(!m)return {m,points:[],origins:[]};
    const [a,b]=period(s);
    const origins=K.uniq(m.points.map(({x})=>x.source||'未指定'));
    const pts=m.points.filter(({x})=>(!v||!origins.includes(v)||v===(x.source||'未指定'))&&(!a||a<=x.d)&&x.d<=b);
    return {m,points:pts,origins}
 }
 const chart=(a,s)=>{
    const all=available(a);
    const {m,points,origins}=chooseMetric(s.origin,s,all);
    const [start,end]=period(s);
    const missing=a.length-all.reduce((n,g)=>n+g.points.length,0);
    const latest=points[0]?.x;
    const top=h`<div class="obTitle"><div><small>${m?'依測量時間':'日常測量'}</small>
        <h2>${m?m.name:'從一次紀錄開始'}</h2>${latest?h`<p>${L.reading(latest)} <span>${stampWhen(latest)}</span></p>`:''}
      </div>${img('hf_tubes')}</div>`;
    if(!m)return h`<section class="obCover">${top}
       <p>${missing?'目前沒有適合繪圖的數值，可到時間軸查看文字或缺少單位的紀錄。':'可以記下裝置顯示的讀值或檢驗報告。每個項目和單位會分開呈現。'}</p>
       ${row(btn('obNew:vital','新增紀錄','sm','plus'),btn('deviceData','裝置匯入','s sm','list'))}
       </section>`;
    return h`<section class="obCover">
      ${top}
      ${group(select('curve','項目與單位',all.map(({label},i)=>[i,label]),all.indexOf(m),'obCurve'),select('origin','來源',[['','所有來源'],...origins],s.origin,'obOrigin'))}
      ${U.tabs([['day','今日'],['week','7 天'],['month','30 天'],['year','一年'],['all','全部'],['custom','自訂']],s.span,'obRange','obSpan')}
      <div class="obLabel">${text((start||'最早')+' – '+end,fmt(points.length)+' 筆')}</div>
      ${points.length?plot(points):quiet('這個期間沒有可繪製的數值。可以切換期間或來源。')}
      ${row(btn('obNew:vital','新增紀錄','sm','plus'),points.length?btn('obValues','逐筆讀值','s sm','list'):'')}
      ${missing?h`<small>另有 ${missing} 筆文字、單位不明或其他未列入趨勢的紀錄。</small>`:''}
    </section>`
 };
 const stampWhen=x=>x.d===today()?'今天 '+x.t:x.d;
 ACTS.obCurve=n=>{if(!O.enabled('vital'))return;const d=O.state.vital,m=available(L.history('vital'))[+n];if(m){d.metric=m.id;d.origin='';UI.render()}};
 ACTS.obOrigin=v=>{if(!O.enabled('vital'))return;O.state.vital.origin=v;UI.render()};
 ACTS.obRange=k=>{
    if(!O.enabled('vital')||!sets.includes(k))return;
    const s=O.state.vital;
    if(k!=='custom'){s.span=k;UI.render();return}
    const [a,b]=period(s);
    return form('自訂趨勢期間',()=>group(input('start','開始日期',s.start||a||addDay(b,-29),'date',{req:true}),input('end','結束日期',s.end||b,'date',{req:true})),(v,f,o)=>{
       if(!C.active(o,'vital'))return;
       if(!T.date(v.start)||!T.date(v.end)||v.start>v.end)throw Error('請核對日期範圍。');
       Object.assign(s,{span:'custom',start:v.start,end:v.end});Sheet.close();UI.render()
    },{button:'顯示趨勢',protected:true})
 };
 ACTS.obValues=()=>{
    if(!O.enabled('vital'))return;
    const d=O.state.vital,{m,points}=chooseMetric(d.origin,d,available(L.history('vital')));
    if(!points.length)return;
    let count=40;
    const o={title:m.label,protected:true,body:()=>h`<section class="hfMatches">
       ${points.slice(0,count).map(({x})=>jump('obItem:vital:'+x.id,'pulse',L.reading(x),text(O.stamp(x),x.source,x.device)))}
       ${points.length>count?btn('obAddValues','顯示更多','s sm','down'):''}
    </section>`,showMore:()=>{count+=40;Sheet.refresh()}};
    Sheet.open(o)
 };
 ACTS.obAddValues=()=>Sheet.top()?.showMore?.();
 O.main.vital=(a,s)=>h`<div class="obColumns"><article>
       ${chart(a,s)}
       ${quiet('維持原始讀值。沒有量測的日期不當作零，圖表不提供診斷或自動判讀。')}
       ${a.length?jump('deviceData','list','匯入裝置紀錄','選擇 Apple 健康 XML 或 CSV 後核對'):''}
    </article><section>
       ${recent('vital',a)}
       ${jump('go:dossier:lab','compare','檢驗比較','並排核對原始報告與單位')}
       ${jumpSummary()}
    </section></div>`;
 Object.assign(O,{chooseMetric,available,period,plot,activity,byDay})
})();
