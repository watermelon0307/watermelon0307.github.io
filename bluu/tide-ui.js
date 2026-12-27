'use strict';
(()=>{
 const P=BluuTide,C=BluuCare,K=BluuKit,T=BluuTravel,U=BluuHomeUI;
 const {start,end,supply,temp,key}=P;
 const {text,fmt}=BluuHome,{row,quiet,empty,tag}=K;
 const dt=d=>d===today()?'今天':Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日';
 const span=x=>x.a===x.b?x.a:x.a+' 至 '+x.b;
 const stamp=d=>d?.replaceAll('-','.');
 const label=x=>x.product&&x.tag===supply?x.product:x.custom||x.tag;
 const number=x=>x.count+' '+x.packUnit;
 const dayButton=(x,n)=>btn('tdDay:'+x,n,'s sm','cal');
 const clip=s=>s.length<100?s:s.slice(0,99)+'…';
 const item=(x,byDay=false)=>h`<button class="tdItem" data-a="log2:period:${x.id}">
    <i>${ic(x.tag===supply?'stack':x.tag===temp?'pulse':x.tag===start||x.tag===end?'cal':'edit')}</i>
    <span><b>${label(x)}</b><small>${text(!byDay?stamp(x.d):'',x.t)}</small>
    ${clip([...new Set([x.tag===supply&&x.product?number(x):x.value,x.tag!==supply&&x.custom?x.detail:''].filter(s=>s&&s!==label(x)))].join(' · '))}
    ${!x.value&&x.note?tag('含私人備註','lock'):''}${x.files?.length?tag(x.files.length+' 個附件'):''}</span>
    ${ic('right')}</button>`;
 const list=(a,day=false)=>h`<div class="tdRows">${a.map(x=>item(x,day))}</div>`;
 const compare=d=>btn('obSame:period:'+d,'查看同期紀錄','s sm','book');
 const legend=(summary)=>{
    return (d,rows)=>{
       const p=summary.periods.find(x=>d>=x.a&&d<=x.b),st=rows?.some(x=>x.tag===start),ed=rows?.some(x=>x.tag===end);
       const reason=[st?start:'',ed?end:''].filter(Boolean).join('、');
       if(st||ed||p)return {label:reason||'已登記經期內',css:p?'tdSpan':'tdEdge'};
       const next=summary.forecast;
       if(next&&!next.elapsed&&next.a<=d&&next.b>=d)return {label:'推估開始區間',css:'tdGuess'}
    }
 };
 const detail=(d,summary,days)=>{
    const a=days.get(d)||[],st=a.some(x=>x.tag===start),ed=a.some(x=>x.tag===end),future=d>today();
    const block=summary.periods.find(x=>d>=x.a&&d<=x.b);
    const forecast=legend(summary)(d,a)?.css==='tdGuess';
    const old=d!==today();
    return h`<section class="tdDay">
       ${head2(old?stamp(d):'今天 · '+stamp(d),old?'tdMonth:0':'tdPair',old?'回到今天':'補登起迄')}
       ${block?tag('已登記 · 第 '+(T.diff(block.a,d)+1)+' 天'):forecast?tag('推估開始區間') :''}
       ${!future?h`<div class="tdRecord">
          ${btn('tdNew:流量','記錄身體感受','wide','plus')}
          ${!st?btn('tdNew:'+start,'記開始日','s sm','cal'):''}
          ${!ed?btn('tdNew:'+end,'記結束日','s sm','cal'):''}
       </div>`:quiet('未來日期可以先設定提醒。實際紀錄請等當天再填寫。','cal')}
       ${a.length?list(a,true):!future?h`<p class="tdHint">這一天還沒有日誌。選擇日期可補登，點紀錄可以編輯。</p>`:''}
       ${row(!future?compare(d):btn('remindNew:period','安排提醒','s sm','bell'),old&&!future?btn('tdPair','補登起迄','s sm','plus'):'')}
    </section>`
 };
 const calendar=(a,d)=>{
    const days=C.byDay(a),s=P.state;
    return h`<div class="tdLayout">
      <section class="tdCalendar">
       ${C.month(s.month,days,'tdDay','tdMonth',s.d,'月汐',legend(d))}
       <div class="tdKey"><span>已記經期</span><span>單獨起迄</span><span>推估開始</span></div>
      </section>
      ${detail(s.d,d,days)}
    </div>`
 };
 const forecast=(s,expanded)=>{
    const f=s.forecast,last=s.last;
    const name=!last?'從一個日期開始':!f?'上次開始日':f.elapsed?'上次推估區間':'下次開始日推估';
    return h`<section class="tdForecast">
      ${img('hf_tide')}<div><span>${name}</span>
        <strong>${f?span(f):last?stamp(last):'月汐日曆'}</strong>
        <p>${f?f.elapsed?'這個區間已過。會依新紀錄更新，不會自行補登。':
         '參考最近 '+s.recent.length+' 個間隔。僅供參考，不能用於診斷或避孕。':'至少記錄三個不同的開始日後，才會顯示推估。'}</p>
      </div>${expanded?'':icoBtn('tdTab:overview','right','推估依據與週期回顧')}
    </section>`
 };
 const history=()=>{
    const s=P.state,a=P.search(),terms=[s.category,s.a&&'從 '+s.a,s.b&&'到 '+s.b,s.q].filter(Boolean);
    return h`${head2('時間軸 · '+fmt(a.length)+' 筆','tdFind','搜尋篩選')}
       ${terms.length?row(...terms.map(x=>tag(x)),btn('tdClear','清除','s sm','x')):''}
       ${row(btn('tdNew:流量:'+today(),'新增紀錄','sm','plus'),a.length?btn('tdOut','選擇就醫摘要','s sm','paper'):'')}
       ${a.length?list(a.slice(0,s.n)):empty('cal','沒有符合的紀錄',terms.length?'可以改用其他日期或關鍵字。':'已保存的日誌會按時間排列。')}
       ${a.length>s.n?btn('tdMore','顯示更多','s wide'):''}`
 };
 const series=(x,i)=>h`<button class="tdTrack" data-a="tdDay:${x.a}">
    <span>${stamp(x.a)}<small>至 ${stamp(x.b)}</small></span>
    <i><b style="width:${Math.max(3,Math.min(100,100*x.n/i))}%"></b></i>
    <span>${x.n} 天</span>${ic('right')}</button>`;
 const timeline=(a,s)=>{
    const latest=s.intervals.slice(-6).reverse(),max=Math.max(1,...latest.map(x=>x.n));
    const min=Math.min(...s.recent);
    const un=s.orphan.slice().reverse(),dates=s.periods.slice().reverse();
    const temps=a.filter(x=>x.tag===temp&&x.tempValue).slice(0,6);
    const topics=new Map();
    for(const x of a.filter(x=>x.d>=T.shift(today(),-29)))for(const label of K.uniq([...(Array.isArray(x.feelings)?x.feelings:[]),x.custom,x.vibe].filter(Boolean))){
       if(!topics.has(label))topics.set(label,new Set());topics.get(label).add(x.d)
    }
    return h`<div class="tdLayout tdOverview">
       <section>${head2('開始日之間的間隔','tdPair','補登起迄')}
       ${latest.length?h`<div class="tdTracks">${latest.map(x=>series(x,max))}</div>`:quiet('先將其中兩次的開始日記下來，就能比較它們的間隔。','cal')}
       <p class="tdHint">${s.recent.length>1?'取最近至多六個間隔中最短的 '+min+' 天及最長的 '+max+' 天，分別從最後一次開始日往後計算。':'以兩次開始日的日期差計算間隔。'}沒有記到的日期可能影響推估。</p>
       ${head2('經期天數','tdTab:log','查看紀錄')}
       ${dates.length?h`<div class="tdPeriods">${dates.slice(0,12).map(x=>h`<button data-a="tdDay:${x.a}">${span(x)}<b>${x.n} 天</b></button>`)}</div>
           <p class="tdHint">只列出有起迄的最近 12 次，天數包含首日及末日。</p>`:quiet('只會計算起迄日期都已確認的天數。')}
       ${un.length||s.collisions.length?h`
         ${head2('核對起迄日期')}
         <p class="tdHint">只有單一開始或結束日，或同一天有重複的起迄紀錄。點日期可核對或補登。</p>
         ${row(...K.uniq(s.collisions.concat(un.map(x=>x[0]))).slice(0,12).map(x=>dayButton(x,stamp(x))))}`:''}
       </section>
       <section>${head2('30 天內的感受','tdFind','搜尋紀錄')}
         ${topics.size?row(...[...topics].map(([n,v])=>tag(n+' · '+v.size+' 天'))):quiet('有記下的感受、心情與自訂項目會顯示出現日期的天數。')}
         ${head2('近期基礎體溫','tdNew:'+temp+':'+today(),'記下數值')}
         ${temps.length?list(temps):quiet('保留原來的攝氏或華氏讀值，不推測排卵或其他身體狀態。')}
         ${head2('看診前')}
         ${jump('tdOut','paper','整理月汐摘要','逐筆選擇，預設排除用品、附件和私人備註')}
         ${jump('go:dossier:contact','book','醫療聯絡簿','台灣、韓國、美國、日本和中國大陸')}
       </section>
    </div>`
 };
 const supplies=a=>{
    const groups=P.stocks(a),unknown=a.filter(x=>x.tag===supply&&!x.product);
    return h`${head2('我的用品','tdNew:用品:'+today(),'新增用品')}
      ${quiet('顯示自己最近一次登記的存量，0 件也會保留。更換或補充之後，可再記一筆。','stack')}
      <div class="tdGoods">${groups.map(g=>{
        const x=g[0],show=P.state.focus===x.id;
        return h`<section>
        <div class="tdStockHead">${img('hf_warmth')}<div><h3>${x.product}</h3>
          <small>${text(x.d,x.t,x.storageArea)}</small></div>
          <strong>${number(x)}</strong></div>
          ${P.low(x)?tag('已達自訂補充量','bell'):''}
          ${row(btn('tdStock:'+x.id,'更新存量','sm','plus'),btn('tdHistory:'+x.id,(show?'收起':'查看')+' '+g.length+' 筆','s sm','list'))}
          ${show?list(g):''}
        </section>`
      })}</div>
      ${!groups.length&&!unknown.length?empty('stack','這裡還沒有用品','可填寫品名、剩餘量與放置位置。資料沿用月汐隱私設定。','tdNew:用品:'+today(),'第一次盤點'):''}
      ${unknown.length?h`${head2('其他用品紀錄')}${list(unknown)}`:''}
      ${jump('remindNew:period','bell','更換與補充提醒','提醒名稱另存在日程，可使用代稱')}
    `
 };
 P.page=()=>{
    if(!P.active()){P.reset();return Vault.gate(key)}
    const v=P.state.view,a=P.read(),s=P.calc(a);
    C.keepSelected('.tdPage .hmTabs');
    return h`<section class="tdPage">
     <header class="hfHead">${icoBtn('go:health','left','健康中心')}<div><small>BLUU · CYCLE</small><h1>月汐</h1></div>
       ${icoBtn('obLock:period','lock','月汐隱私')}${icoBtn('remindNew:period','bell','新增提醒')}</header>
     ${U.tabs([['cal','日曆'],['log','時間軸'],['overview','週期回顧'],['stock','用品'] ],v,'tdTab')}
     ${v==='cal'||v==='overview'?forecast(s,v==='overview'):''}
     ${v==='cal'?calendar(a,s):v==='log'?history():v==='overview'?timeline(a,s):supplies(a)}
     <footer>${jump('modeEdit:cycle','moon','經期照護','自己選擇時段與生活安排')}${jump('statKind:period','pulse','月汐報告','比較不同時期的紀錄')}</footer>
    </section>`
 };
})();
