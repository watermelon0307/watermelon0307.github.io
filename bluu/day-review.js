'use strict';
/* Life recap. Dates, counts and links are derived from the timeline. No
   separate store of unlocked entries, filtered extracts or rendered cards. */
const BluuReview=window.BluuReview=(()=>{
 const L=BluuLibrary,T=BluuTravel,A=BluuApps,K=BluuKit;
 const menus=[['week','週'],['month','月'],['year','年']];
 const artwork={life:'dy_journal',todo:'dy_plan',home:'dy_chores',cash:'dy_money',meal:'dy_kitchen',trip:'dy_travel',health:'dy_health'};
 const state={mode:'week',d:'',group:'',pick:'',more:false};
 const now=()=>T.date(state.d)&&state.d<today()?state.d:today();
 const period=(mode=state.mode,d=now())=>{
   const a=mode==='week'?monday(d):mode==='month'?d.slice(0,7)+'-01':d.slice(0,4)+'-01-01';
   const b=mode==='week'?T.shift(a,6):mode==='month'?T.shift(T.shift(a,32).slice(0,7)+'-01',-1):a.slice(0,4)+'-12-31';
   const until=b>today()?today():b;
   return {a,b,until,mode}
 };
 const dateText=(d,year=false)=>(year?d.slice(0,4)+' 年 ':'')+(+d.slice(5,7))+' 月 '+(+d.slice(8))+' 日';
 const label=({a,b,mode})=>mode==='week'?(a.slice(0,4)===b.slice(0,4)?a.slice(0,4)+' 年 '+mdOf(a)+' – '+mdOf(b):a.replaceAll('-','/')+' – '+mdOf(b)):
   a.slice(0,4)+' 年'+(mode==='month'?' '+(+a.slice(5,7))+' 月':'');
 const available=()=>UI.tab==='report'&&!BluuView.withheld()&&!document.hidden&&!window.BluuShell?.covered;
 const counts=(rows,key)=>{
   const m=new Map();
   for(const item of rows){const k=key(item);m.set(k,(m.get(k)||0)+1)}
   return m
 };
 function load(){
   const r=period(),rows=L.read(r.a,r.until,'',true,true),groups=counts(rows,x=>x.g);
   if(!groups.has(state.group))state.group='';
   const group=state.group,given=group?rows.filter(x=>x.g===group):rows;
   const by=r.mode==='year'?7:10;
   const buckets=counts(given,x=>x.d.slice(0,by));
   if(!buckets.has(state.pick))state.pick='';
   const slice=state.pick?given.filter(x=>x.d.startsWith(state.pick)):given;
   return {...r,rows,groups,buckets,given,slice,group,days:new Set(given.map(x=>x.d)).size}
 }
 const real=(table,field='d',r)=>DB.all(table).filter(x=>{
   const d=x[field];
   return typeof d==='string'&&(!r||d>=r.a&&d<=r.until)&&T.date(d)&&!DB.isDemo(table,x.id)
 });
 // Legacy kitchen and movement statistics have different units. Keep them
 // separate from the count of unique journal entries. Only visible modules.
 function details(r){
   const inside=d=>d>=r.a&&d<=r.until;
   const data=(show,k,field='d')=>show?real(k,field,r):[];
   const dy=data(A.allowed('mealbook'),'diary'),kitchen=A.allowed('kitchen'),activity=A.allowed('move');
   // The first cooking date of a recipe may precede this report.
   const all=kitchen?real('cooked'):[],ck=all.filter(x=>inside(x.d));
   const mv=data(activity,'move'),rs=data(activity,'rest','id'),steps=data(A.allowed('walk'),'steps','id');
   const st=steps.reduce((n,x)=>n+Math.max(0,+x.n||0),0);
   const first=new Map();
   for(const c of all)if(c.n&&(!first.has(c.n)||c.d<first.get(c.n)))first.set(c.n,c.d);
   const recipes=A.allowed('recipes');
   const nw=recipes?[...first.values()].filter(inside).length+DB.all('mine').filter(x=>
      !DB.isDemo('mine',x.id)&&inside(ymd(new Date(DB.m['mine/'+x.id]?.t||0)))).length:0;
   const min=mv.reduce((n,x)=>n+Math.max(0,+x.min||0),0);
   const tiles=[[dy.length,'收藏美食','go:kitchen:diary','dy_platebook'],[ck.length,'親手料理','go:kitchen:class','s_cook'],
     [nw,'新食譜','go:kitchen:recipes','g_k_book'],[mv.length,'活動紀錄','go:move:log','dy_move'],
     [rs.length,'休息日','go:move:log','s_sleep'],[st,'步數','go:move:log','s_walk']].filter(x=>x[0]>0);
   return {dy,ck,nw,mv,rs,st,steps,min,tiles,recipes}
 }
 function cuisines(s){
   if(!s.recipes)return [];
   const seen=new Map(),types=[],linked=new Set(s.dy.map(x=>x.sourceCook).filter(Boolean));
   for(const x of [...s.ck.filter(x=>!linked.has(x.id)),...s.dy]){
     const n=x.n||x.title;if(!n)continue;
     if(!seen.has(n))seen.set(n,planRecipe(n)?.cu);
     if(seen.get(n))types.push(seen.get(n))
   }
   return [...counts(types,x=>x)].sort((a,b)=>b[1]-a[1]).slice(0,5)
 }
 const jump=(dir,r)=>{
   const next=T.shift(dir===1?r.b:r.a,dir);
   return h`<button type="button" class="ico" data-a="brPeriod:${dir}" aria-label="${dir===1?'下一':'上一'}${menus.find(x=>x[0]===r.mode)[1]}"${K.attr('disabled',!T.date(next)||next>today())}>${ic(dir===1?'right':'left')}</button>`
 };
 function rail(r){
   const current=r.b>=today(),i=menus.findIndex(x=>x[0]===r.mode);
   return h`<div class="brDates">
    <div class="brTabs" role="group" aria-label="回顧範圍" style="--i:${i}">
      ${menus.map(([k,n])=>h`<button data-a="brUnit:${k}" aria-pressed="${r.mode===k}">${n}</button>`)}
    </div>
    <div class="brRange">
      ${jump(-1,r)}
      <button class="brDate" data-a="brDate" aria-label="選擇日期，${label(r)}">${label(r)}${ic('vCaret')}</button>
      ${jump(1,r)}
    </div>
    ${!current?h`<button data-a="brNow">回到本${menus[i][1]}</button>`:''}
   </div>`
 }
 function stripe(r){
   const {a,mode,buckets}=r,year=mode==='year',month=mode==='month';
   const total=year?12:T.diff(a,r.b)+1,max=Math.max(1,...buckets.values());
   const week=mode==='week',weekdays='一二三四五六日'.split('');
   const offset=month?T.diff(monday(a),a):0;
   return h`<div class="brGrid br${mode}" role="group" aria-label="依${year?'月份':'日期'}查看紀錄">
    ${month?weekdays.map(t=>h`<span aria-hidden="true">${t}</span>`):''}
    ${Array.from({length:total},(_,i)=>{
      const d=year?a.slice(0,5)+pad2(i+1):T.shift(a,i);
      const count=buckets.get(d)||0,active=d===state.pick,title=year?(i+1)+' 月':dateText(d);
      const current=today().startsWith(d);
      return h`<button data-a="brPick:${d}"${K.attr('disabled',!count)}
       style="--value:${Math.round(count/max*100)}%;grid-column:${i===0&&month?offset+1:'auto'}"
       aria-label="${title}，${count} 筆" aria-pressed="${active}"${K.attr('aria-current',current?'date':false)}>
       ${week?h`<span>${weekdays[i]}</span>`:''}
       ${week?h`<i><b></b></i>`:''}
       <strong>${year?(i+1)+'月':+d.slice(8)}</strong>
       ${!month?h`<small>${count||'–'}</small>`:h`<i></i>`}
      </button>`
    })}
   </div>`
 }
 const letter=(r,s)=>s.ck.length?'你親手做了 '+s.ck.length+' 道料理':s.dy.length?'你收藏了 '+s.dy.length+' 份美食':s.mv.length?'這段時間一起動了動':s.rs.length?'你留了時間好好休息':'每天的小事，都值得留念';
 const noData=(r,s)=>h`<section class="brBlank">
    <div class="brPop">${img('dy_popup')}</div>
    <h2>${s.tiles.length?'這段時間的生活片段':'還沒有生活紀錄'}</h2>
    ${s.tiles.length?'':h`<p>${r.b>=today()?'記下今天的一件小事':'換個日期找找看'}</p>`}
    <div class="brCtas">${r.b>=today()?btn('quick','記一筆','','plus'):btn('brNow','回到今天','','cal')}</div>
  </section>`;
 const totalText=(r)=>r.days+' 天 · '+r.given.length.toLocaleString('en-US')+' 筆';
 function overview(r){
   const groups=L.sections.filter(([k])=>!k||r.groups.has(k));
   const name=groups.find(([k])=>k===r.group)?.[1]||'全部';
   return h`<section class="brStory">
    <div class="brCover"><div>
      <small>${r.group?name+'紀錄':'生活點滴'}</small>
      <h2 aria-live="polite"><b>${r.given.length.toLocaleString('en-US')}</b> 筆</h2>
      <p>${r.days} 天有紀錄</p></div>
      ${img('dy_popup')}
    </div>
    ${groups.length>2?h`<div class="brFilters" role="group" aria-label="篩選分類">
      ${groups.map(([k,n])=>h`<button data-a="brGroup:${k}" aria-pressed="${k===r.group}">${n} <span>${r.groups.get(k)||r.rows.length}</span></button>`)}
    </div>`:''}
    ${stripe(r)}
   </section>`
 }
 function list(r){
   const d=state.pick,week=r.mode==='week';
   const caption=d?d.length===7?(+d.slice(5))+' 月':dateText(d):'最近紀錄';
   return h`<section class="brLines"><div class="rowHead">
     <h2 aria-live="polite">${caption}</h2>
     ${d?h`<button class="more" data-a="brPick:${d}">${week?'整週':'全部日期'}${ic('x')}</button>`:h`<button class="more" data-a="brOpen">查看全部${ic('right')}</button>`}
    </div>
    <div class="lbEntries">${r.slice.slice(0,5).map((x,i)=>h`
      ${d.length!==10&&x.d!==r.slice[i-1]?.d?h`<h3>${dateText(x.d)}・星期${wdOf(x.d)}</h3>`:''}
      ${L.line(x)}`)}
    </div>
    ${d||r.slice.length>5?btn('brOpen','查看 '+r.slice.length+' 筆紀錄','s sm wide','vBook'):''}
   </section>`
 }
 function extras(r,s){
   if(!s.tiles.length)return '';
   const cat=[...counts(s.mv,x=>catOf(x.cat)[1])].sort((a,b)=>b[1]-a[1]);
   const minutes=new Map();
   for(const x of s.mv)minutes.set(x.d,(minutes.get(x.d)||0)+Math.max(0,+x.min||0));
   const mx=Math.max(1,...minutes.values());
   const more=state.more;
   return h`<section class="brExtras"><button class="brMore" aria-expanded="${more}" data-a="brMore">
     ${img(s.ck.length||s.dy.length?'s_cook':'s_hop')}<strong>飲食與活動</strong>${ic('vCaret')}</button>
    ${more?h`<div class="brMargin"><div class="brTiles">
    ${s.tiles.map(([n,t,act,pic])=>h`<button data-a="${act}">${img(pic)}<span>${t}</span><b>${n.toLocaleString('en-US')}</b></button>`)}
    </div>
    ${r.mode==='week'&&(s.mv.length||s.rs.length)?h`<div class="brBars">${Array.from({length:7},(_,i)=>{
      const d=T.shift(r.a,i),min=minutes.get(d)||0,off=s.rs.some(x=>x.id===d);
      return h`<div title="${mdOf(d)}"><span>${min||off&&'休'||'–'}</span><i class="${off&&!min?'off':''}" style="height:${min?Math.min(51,10+41*min/mx):off?17:3}px"></i>${wdOf(d)}</div>`
    })}</div>`:''}
    ${s.min?h`<p>活動 ${s.min} 分鐘</p>`:''}
    ${s.st?h`<p>${s.steps.length} 天有步數紀錄</p>`:''}
    <div class="brMini">${[...cat,...cuisines(s)].map(([k,v])=>h`<span>${k} · ${v}</span>`)}</div>
    ${s.dy.length?h`<div class="brPhotos">${s.dy.slice(0,8).map(x=>h`<button data-a="${T.validId(x.id)?'dyopen:'+x.id:'go:kitchen:diary'}">
       ${x.ph?pimg(x.ph,x.title):img(x.img||mealImg(x.title))}<b>${x.title}</b><small>${mdOf(x.d)}</small></button>`)}</div>`:''}
    <div class="brLetter">${img('s_love')}<span>${letter(r,s)}</span></div>
    </div>`:''}
   </section>`
 }
 PAGES.report=()=>{
   const r=load(),s=details(r),empty=!r.rows.length;
   return h`<div class="brReview">
    <header class="vwToolHeading">${icoBtn('bk:me','left','回到我的','vwBack')}${title2('JOURNAL','生活回顧',
     h`<div class="spaceBtns">${empty&&!s.tiles.length?'':icoBtn('brExport','download','匯出回顧')}</div>`)}
    </header>
    ${rail(r)}
    ${empty?h`<div class="brFirst">${noData(r,s)}${extras(r,s)}</div>`:h`<div class="brCols">
      <div>${overview(r)}${!r.group?extras(r,s):''}</div>
      ${list(r)}
    </div>`}
   </div>`
 };
 function update(v={}){
   Object.assign(state,{pick:'',more:false},v);UI.render();
   const b=$('.brFilters [aria-pressed=true]');
   if(b&&b.parentElement.scrollWidth>b.parentElement.clientWidth)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
 }
 ACTS.brPeriod=n=>{
   const r=period(),d=T.shift(+n===1?r.b:r.a,+n===1?1:-1);
   if(T.date(d)&&d<=today())update({d})
 };
 ACTS.brUnit=mode=>{
   if(menus.some(([k])=>k===mode)){
      const d=state.pick?state.pick+(state.pick.length===7?'-01':''):now();
      update({mode,d})
   }
 };
 ACTS.brNow=()=>update({d:'',group:''});
 ACTS.brDate=()=>K.form('前往日期',()=>K.input('d','日期',now(),'date',{req:true,max:today()}),v=>{
   BluuDay.assert(T.date(v.d)&&v.d<=today(),'請選擇今天或更早的日期');
   Sheet.close();update({d:v.d})
 },{button:'查看'});
 ACTS.brGroup=k=>{if(L.sections.some(([key])=>key===k))update({group:k})};
 ACTS.brPick=k=>{
   if(!available()||!load().buckets.has(k))return;
   state.pick=k===state.pick?'':k;UI.render();
   const result=$('.brLines'),focus=$('.brGrid [data-a="brPick:'+k+'"]');
   focus?.focus({preventScroll:true});
   if(result&&focus&&result.getBoundingClientRect().top>innerHeight-190)
     focus.closest('.brGrid').scrollIntoView({block:'start',behavior:'instant'})
 };
 ACTS.brMore=()=>{state.more=!state.more;UI.render()};
 ACTS.brOpen=()=>{
    if(!available())return;
    if(BluuSpace.privateView()){
      let limit=28;
      Sheet.open({title:'生活紀錄',protected:true,reviewMore:()=>{limit+=28;Sheet.refresh()},
       body:()=>{
        if(!available())return K.quiet('已隱藏生活回顧');
        const rows=load().slice;
        return h`<div class="lbEntries">${rows.slice(0,limit).map((x,i)=>h`${rows[i-1]?.d!==x.d?h`<h3>${dateText(x.d)}</h3>`:''}${L.line(x)}`)}</div>
        ${rows.length>limit?btn('brPages','更多紀錄','wide s sm'):''}`}});
      return
    }
    const r=load();
    const d=state.pick?period(state.pick.length===7?'month':'week',state.pick+(state.pick.length===7?'-01':'')):r;
    const date=state.pick.length===10?state.pick:d.a,through=state.pick.length===10?'':d.until;
    Object.assign(BluuDay.state('library'),{date,through,filter:r.group,recorded:true,limit:32,q:''});
    UI.go('library')
 };
 ACTS.brPages=()=>Sheet.top()?.reviewMore?.();
 // Export the selection, not the surrounding hidden records. The default
 // contains only dates, group labels and totals. Optional food memories
 // require their own explicit checkbox. Re-check the locks before saving.
 function snapshot(){
   const r=load();
   if(state.pick){
     const d=state.pick;
     if(d.length===7)Object.assign(r,period('month',d+'-01'));
     else Object.assign(r,{mode:'day',a:d,b:d,until:d});
     r.given=r.slice;r.days=new Set(r.slice.map(x=>x.d)).size
   }
   const s=details(r);
   if(r.group&&r.group!=='meal'){s.dy=[];s.ck=[]}
   if(r.group&&r.group!=='health')s.mv=[];
   return {r,s,period:r.mode==='day'?dateText(r.a,true):label(r),
     scope:L.sections.find(([k])=>k===r.group)?.[1]||'全部',
     types:L.sections.filter(([k])=>k&&r.given.some(x=>x.g===k)).map(([k,t])=>
      [t,r.given.filter(x=>x.g===k).length,artwork[k]])}
 }
 async function draw(data,extra,photos,valid){
   const {r,s,period,scope,types}=data;
   const rows=extra&&!r.group?s.tiles:[],flavours=extra?cuisines(s):[];
   const list=photos?s.dy.slice(0,6):[];
   const groupLines=[...types,...rows.map(([n,t,_,pic])=>[t,n,pic])];
   const height=810+Math.ceil(types.length/2)*128+(rows.length?126+Math.ceil(rows.length/2)*128:0)
    +(flavours.length?102:0)+(list.length?124+Math.ceil(list.length/3)*320:0);
   const c=document.createElement('canvas');c.width=1080;c.height=height;
   const x=c.getContext('2d');
   const text=(t,a,b,size=32,bold=650,color='#304d71',align='left',width=940)=>{
     x.font=bold+' '+size+'px "Huninn UI","Chiron GoRound TC","PingFang TC",sans-serif';
     x.textAlign=align;x.textBaseline='middle';x.fillStyle=color;
     x.fillText(String(t),a,b,width)
   };
   const card=(a,b,w,H,colour='#ffffff',radius=32)=>{
     x.fillStyle=colour;x.beginPath();x.roundRect(a,b,w,H,radius);x.fill()
   };
   const art=async(src,a,b,w,H)=>{
     if(!src||!valid())return;
     try{
       const im=await loadImg(src);
       const k=Math.min(w/im.naturalWidth,H/im.naturalHeight);
       x.save();x.beginPath();x.roundRect(a,b,w,H,22);x.clip();
       x.drawImage(im,a+(w-im.naturalWidth*k)/2,b+(H-im.naturalHeight*k)/2,im.naturalWidth*k,im.naturalHeight*k);
       x.restore()
     }catch{}
   };
   if(document.fonts)try{await document.fonts.load('700 40px "Huninn UI"','生活回顧')}catch{}
   const fill=x.createLinearGradient(0,0,0,650);
   fill.addColorStop(0,'#d4eaff');fill.addColorStop(1,'#f3f8fe');
   x.fillStyle=fill;x.fillRect(0,0,c.width,c.height);
   text('bluu.   /   LIFE JOURNAL',64,78,32,750,'#3569a7');
   text('生活回顧',64,178,76,800);
   text(period,64,259,36,600,'#496787');
   text(scope+'   ·   '+totalText(r),64,349,46,750,'#3166a3','left',544);
   await art(imgSrc('dy_popup'),596,44,467,372);
   card(56,456,968,202);
   if(r.given.length){
     const n=r.mode==='year'?12:r.mode==='day'?1:T.diff(r.a,r.b)+1;
     const map=counts(r.given,row=>row.d.slice(0,n===12?7:10)),mx=Math.max(1,...map.values());
     const dx=882/n;
     for(let i=0;i<n;i++){
       const d=n===12?r.a.slice(0,5)+pad2(i+1):T.shift(r.a,i);
       const count=map.get(d)||0,h=count?18+78*count/mx:7;
       const centre=99+dx*(i+.5),width=Math.min(46,dx*.64);
       card(centre-width/2,593-h,width,h,count?'#639ae2':'#e3effe',width/2);
       if(n<=12&&count)text(count,centre,573-h,23,700,'#2e5179','center',dx-4);
       if(n<=12||(+d.slice(8))%5===0||i===0)
         text(n===12?(i+1)+'月':n===7?wdOf(d):+d.slice(8),centre,624,24,600,'#526d90','center',52)
     }
   }else text('分類摘要',540,554,39,700,'#536988','center');
   let y=690;
   for(let i=0;i<groupLines.length;i++){
     if(i===types.length){y+=Math.ceil(types.length/2)*128;text('飲食與活動',64,y+56,39,750);y+=126}
     const [t,n,pic]=groupLines[i],j=i<types.length?i:i-types.length;
     const a=56+j%2*493,b=y+Math.floor(j/2)*128;
     card(a,b,476,108);
     await art(await imgReady(pic),a+16,b+9,87,88);
     text(t,a+119,b+55,33,600);
     text(n.toLocaleString('en-US'),a+448,b+56,41,740,'#3368a2','right',185)
   }
   y+=Math.ceil((rows.length||types.length)/2)*128;
   if(flavours.length){text(flavours.map(([k,n])=>k+' × '+n).join('    '),65,y+45,33,660);y+=102}
   if(list.length){
     text('美食手帳',65,y+54,39,720);y+=124;
     for(let i=0;i<list.length;i++){
       const a=56+i%3*328,b=y+Math.floor(i/3)*320,item=list[i];
       card(a,b,310,300);
       const src=item.ph?await Photo.load(item.ph):await imgReady(item.img||mealImg(item.title));
       await art(src,a+18,b+18,274,205);
       text([...String(item.title||'')].slice(0,10).join(''),a+155,b+259,30,650,'#334e73','center',270)
     }
   }
   text('BLUU  LIFE     /     '+period,65,height-63,27,730,'#5b7391');
   return c
 }
 const signature=()=>[UI.visit,DB.revision,Vault.epoch,DB.useDemo,state.pick,state.mode,state.group,now()].join('/');
 ACTS.brExport=()=>{
   if(!available())return;
   const key=signature(),data=snapshot();
   const {period,scope,r,s}=data;
   const allowFood=s.dy.length>0,allowStats=!r.group&&s.tiles.length>0;
   if(!r.given.length&&!allowStats)return;
   K.form('匯出回顧',()=>h`<div class="brExport">${img('dy_popup')}<div><b>${period}</b><p>${scope} · ${totalText(r)}</p></div></div>
    ${K.select('format','檔案格式',[['pdf','PDF'],['png','長圖 PNG']],'pdf')}
    ${K.quiet('只含日期與分類統計','safePin')}
    ${allowStats?K.check('extra','加上飲食與活動統計'):''}
    ${allowFood?K.check('photos','加上美食照片與餐名（最多六筆）'):''}`,async(v,f,o)=>{
     const valid=()=>available()&&!o.closed&&Sheet.top()===o&&signature()===key;
     const guard=()=>BluuDay.assert(valid(),'資料有更新，請重新選擇');
     guard();
     const type=v.format==='png'?'png':'pdf';
     const c=await draw(data,allowStats&&v.extra==='1',allowFood&&v.photos==='1',valid);
     guard();
     const blob=type==='pdf'?await Saver.pdf(c):await new Promise(ok=>c.toBlob(ok,'image/png'));
     guard();
     if(!blob)throw Error('請再試一次');
     const done=await Saver.save('布嚕生活回顧-'+r.a+(r.a===r.b?'':'-'+r.b)+'.'+type,blob);
     if(!valid())return;
     if(done===1){Sheet.close();toast('已匯出生活回顧')}
     else if(done<0)throw Error('裝置無法儲存，請再試一次')
   },{button:'確認匯出',icon:'download',protected:true})
 };
 return {period}
})();
