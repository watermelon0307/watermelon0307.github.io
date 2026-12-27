'use strict';
(()=>{
 const D=BluuDrinks,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuCupShape;
 const {row,quiet,tag,empty}=K,{fmt,text}=H;
 const kind=x=>x.tag||'其他',lit=x=>fmt(x)+' mL';
 const stamp=(d)=>d.replaceAll('-','.');
 const flag=x=>h`<i class="hyDot" style="background:${M.drinks[x]||M.drinks['其他']}"></i>`;
 const item=x=>h`<button data-a="log2:water:${x.id}" class="hyItem">
      ${flag(kind(x))}<span><b>${x.beverage||kind(x)}</b>
      <small>${text(x.t,x.beverage?x.tag:'',x.cupName,x.modified?'手動調整':x.device)}</small></span>
      <strong>${lit(D.amount(x))}</strong>${ic('right')}</button>`;
 const list=(a,n,d)=>{
    if(!a.length)return h`<div class="hyEmpty">${img('hf_sip')}<p>${d>today()?'可以先安排生活提醒。':'這一天還沒有飲品紀錄。'}</p></div>`;
    return h`<div class="hyList">${a.slice(0,n).map(item)}${a.length>n?btn('hyMore','顯示更多','s wide'):''}</div>`
 };
 const totals=a=>{
    const g=D.groupBy(a,kind);
    return h`<div class="hyBadges">${[...g].map(([k,v])=>h`<span>${flag(k)}${k}　${lit(D.total(v))}</span>`)}</div>`
 };
 const todayView=(a,s)=>{
    const c=D.current(),x=a[0],q=[...new Set([c.size,150,250,350,500])].slice(0,4);
    return h`<div class="hySplit">
     <section>
       <article class="hyHero"><div class="modelBox">${CareViews.canvas('cup','自訂杯子，輕點填寫飲品')}</div>
       <div><small>今天的飲品 · ${a.length} 筆</small><h2>${a.length?lit(D.total(a)):'記下第一杯'}</h2>
       <p>${c.name} · ${lit(c.size)}</p>
       <button class="more" data-a="editVessel">${ic('tune')}我的水杯</button></div></article>
       <p class="hyNote">${x?text('杯內顯示最近一筆',x.tag,lit(D.amount(x)),D.amount(x)>c.size?'超過杯量時顯示滿杯':'旋轉查看背面刻度'):'旋轉杯子或點杯子填寫飲品。確認儲存後才會留下紀錄。'}</p>
       ${head2('快捷新增','log2:water','自訂容量')}
       <div class="hySizes">${q.map(n=>h`<button type="button" data-a="cup:${n}" class="${n===c.size?'hyPick':''}">${n} mL</button>`)}</div>
       ${row(btn('log2:water','記錄飲品','wide','plus'))}
     </section>
     <section>
       ${head2('今天喝了什麼','hyTab:month','補登紀錄')}
       ${a.length>1?totals(a):''}
       ${list(a,s.n,today())}
     </section>
    </div>`
 };
 const calendar=(a,s)=>{
    const ds=C.byDay(a),items=ds.get(s.d)||[];
    return h`<div class="hySplit"><section>${C.month(s.month,ds,'hyDay','hyMonth',s.d,'飲品日誌')}
     ${quiet('角標是當日登記的筆數。沒有紀錄的日期保留空白。','cal')}</section>
     <section>${head2(stamp(s.d),s.d===today()?'':'hyMonth:0','回到今天')}
       ${s.d<=today()?row(btn('hyAdd','新增這一天','sm','plus'),items.length?tag(lit(D.total(items)),'drop'):''):''}
       ${list(items,s.n,s.d)}
     </section>
    </div>`
 };
 const period=(a,span,k='')=>{
    const n=span==='week'?7:span==='month'?30:90;
    const b=today(),start=T.shift(b,1-n);
    const all=a.filter(x=>x.d>=start&&x.d<=b);
    const items=all.filter(x=>!k||k===kind(x)),ds=C.byDay(items),sum=D.total(items);
    const points=Array.from({length:n},(_,i)=>{
       const d=T.shift(start,i);
       return {d,v:ds.has(d)?D.total(ds.get(d)):null}
    });
    const max=Math.max(1,...points.map(p=>p.v||0));
    return {n,start,b,all,items,sum,ds,points,max,average:ds.size?Math.round(sum/ds.size):null}
 };
 const graph=p=>h`<div class="hyChart" tabindex="0" role="group" aria-label="各日飲品容量，可點選日期">
     <div class="hyAxis" style="grid-template-columns:repeat(${p.n},minmax(43px,1fr))">
      ${p.points.map(({d,v})=>h`<button type="button" data-a="hyDay:${d}" aria-label="${d} · ${v===null?'未記錄':lit(v)}">
        <span>${v===null?'—':fmt(v)}</span>
        <i>${v===null?'':h`<b style="height:${100*v/p.max}%"></b>`}</i>
        <small>${Number(d.slice(5,7))}/${Number(d.slice(-2))}</small></button>`)}
    </div></div>`;
 const report=(a,s)=>{
    const p=period(a,s.span,s.drink);
    const names=K.uniq([...p.all.map(kind),s.drink].filter(Boolean));
    const select=[['all','全部飲品'],...names.map(n=>[n,n])];
    UI.after=()=>{const el=$('.hyChart');if(el)el.scrollLeft=el.scrollWidth};
    return h`<div class="hyReport">
       ${U.tabs([['week','近 7 天'],['month','近 30 天'],['season','近 90 天']],s.span,'hySpan')}
       ${names.length?U.tabs(select,s.drink||'all','hyDrink'):''}
       <div class="hyNumbers">${[['有紀錄的天數',p.ds.size+' 天'],['紀錄總量',p.ds.size?lit(p.sum):'—'],['紀錄日平均',p.ds.size?lit(p.average):'—']].map(([name,v])=>h`<div>${name}<strong>${v}</strong></div>`)}</div>
       ${head2('每日容量 · mL',p.items.length?'hyOut':'','匯出紀錄')}
       ${p.items.length?graph(p):empty('drop','未找到紀錄','可調整日期或飲品種類。')}
       <p class="hyNote">${p.start} 至 ${p.b}。平均只計入有這類紀錄的日期，空白日期不當成 0。點日期可以查看原始紀錄。</p>
       ${p.items.length?totals(p.items):''}
    </div>`
 };
 const page=()=>{
    if(Vault.locked('water')){D.leave();return Vault.gate('water')}
    const s=D.state,a=D.history();
    C.keepSelected('.hyPage .hmTabs');
    return h`<section class="hyPage">
      <header class="hfHead">${icoBtn('go:health','left','健康中心')}<div><small>BLUU · DRINKS</small><h1>飲水紀錄</h1></div>
        ${icoBtn('obLock:water','lock','飲水隱私')}${icoBtn('remindNew:water','bell','飲水提醒')}</header>
      ${U.tabs([['day','今天'],['month','日曆'],['report','飲品回顧']],s.v,'hyTab')}
      ${s.v==='month'?calendar(a,s):s.v==='report'?report(a,s):todayView(a.filter(x=>x.d===today()),s)}
      <footer>${jump('remindNew:water','bell','自訂提醒','設定時間與重複日期')}
        ${jump('deviceData','download','匯入裝置紀錄','Apple 健康 XML、CSV')}
        ${jump('statKind:water','pulse','健康報告','比較不同期間的紀錄')}</footer>
    </section>`
 };
 const set=patch=>{if(Vault.locked('water'))return;Object.assign(D.state,patch);UI.render()};
 ACTS.hyMore=()=>set({n:D.state.n+20});
 ACTS.hyTab=v=>set({v,n:20});
 ACTS.hyDay=d=>{if(!T.date(d))return;D.selectDate(d);set({v:'month'})};
 ACTS.hyMonth=step=>ACTS.hyDay(C.shiftMonth(D.state.month,step));
 ACTS.hyAdd=()=>{if(D.state.d<=today())ACTS.log2('water','',{d:D.state.d})};
 ACTS.hyDrink=n=>set({drink:n==='all'?'':n});
 ACTS.hySpan=span=>set({span});
 ACTS.hyOut=()=>BluuDossier.subset('water',period(D.history(),D.state.span,D.state.drink).items);
 Object.assign(D,{page,period});
})();
