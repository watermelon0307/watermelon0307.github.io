'use strict';
(()=>{
 const D=window.BluuDaily,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI;
 const {input,group,select,area,num,row,tag,check,form,empty,quiet,attr}=K;
 const {text,values,checkDate,fmt}=H;
 const {tabs,entry,details,attempt,line}=U;
 const {data,items,sections,pg,plans,find,due,record,available,products,edited,clock,art,route,state,done,header,card,history,open,tools,when}=D;
 const slots=['晨間','白天','夜晚','睡前','其他'];
 const modes=[['daily','每天'],['one','只在當天'],['days','每週指定日'],['interval','每隔幾天']];
 const among=[1,2,3,4,5,6,0].map(i=>[String(i),'週'+WD[i]]);
 const freq=x=>x.mode==='days'?among.filter(([k])=>x.week.includes(+k)).map(p=>p[1]).join('、'):
    x.mode==='interval'?'每 '+x.every+' 天':x.mode==='one'?x.start:'每天';
 const rid=id=>'dr_'+id;
 const permitted=x=>!!x&&available(data[x.tool].k);
 const prepared=(x,old)=>{
    const id=rid(x.id),prior=DB.get('remind',id);
    const a=[['dailyPlan/'+x.id,x]];
    if(!x.alert||x.archived||x.paused){
       if(prior?.dailyPlan===x.id)a.push(['remind/'+id,null]);
       return a
    }
    const k=data[x.tool].k;
    const keep=old?.alert&&prior&&prior.time===x.time&&prior.kind===k;
    const v={id,kind:k,dailyPlan:x.id,name:'查看日常照護',time:x.time,date:x.mode==='one'?x.start:'',week:x.mode==='days'?x.week:[],
       created:keep?prior.created:today(),at:keep?prior.at:nowHM(),done:keep?prior.done:null,shown:keep?prior.shown:null,
       waiting:keep?prior.waiting:'',defer:keep?prior.defer:0};
    a.push(['remind/'+id,v]);
    return a
 };
 const commit=rows=>{
    if(DB.outdated())throw Error('另一個頁面已更新資料，請重新整理後再試。');
    if(!Vault.commit(rows))throw Error('裝置空間不足，清單尚未儲存。')
 };
 const rules=f=>{
    const m=f.elements.mode.value;
    for(const el of f.querySelectorAll('[data-when]')){
       const on=el.dataset.when===m||el.dataset.when==='other'&&m!=='one';
       el.hidden=!on;for(const e of el.querySelectorAll('input'))e.disabled=!on
    }
 };
 ACTS.dcRules=(v,el)=>rules(el.form);
 ACTS.dcType=(v,el)=>{
    const f=el.form,t=data[v];if(!t)return;
    const name=f.elements.n;
    if(!name.value.trim()||name.value===name.dataset.auto)name.value=t.id==='custom'?'':t.n;
    name.dataset.auto=t.n
 };
 function editor(id,preset){
    const prev=id&&find(id);
    if(id&&!prev)return toast('這個項目已移除。');
    const selected=data[prev?.tool]||data[preset]||data.custom,t=selected;
    if(Health.hidden(t.k))return toast('請先顯示對應的健康工具。');
    if(Vault.locked(t.k))return C.guard(t.k,()=>editor(id,preset));
    const x=prev||{tool:t.id,n:t.id==='custom'?'':t.n,start:today(),week:[],rest:[],slot:t.id==='pm'?'睡前':t.id==='am'?'晨間':D.part(),mode:'daily',time:nowHM(),every:2};
    const key=id||uid('dc');
    const choices=items.filter(x=>available(x.k)).map(z=>[z.id,tools[z.page]+' · '+z.n]);
    const opt=D.allProducts(t.page,x);
    return form(prev?'編輯照護清單':'新增照護清單',()=>h`
        ${quiet('清單名稱與提醒會保存在本機的日程中，請使用簡短代稱。日誌和附件沿用各自的密碼設定。')}
        ${prev?h`<section class="dcDraftIcon">${art(t)}<b>${tools[t.page]} · ${t.n}</b><input type="hidden" name="tool" value="${t.id}"></section>`:select('tool','紀錄到',choices,x.tool,'dcType')}
        ${input('n','項目名稱',x.n,'text',{maxlength:72,req:true,ph:'例如　換洗毛巾'})}
        ${group(select('slot','時段',slots,x.slot),select('mode','重複方式',modes,x.mode,'dcRules'))}
        <div data-when="days">${C.choices('weekday','每週哪幾天',among,x.week.map(String))}</div>
        <div data-when="interval">${num('every','間隔天數',x.every,{req:true,min:1,max:3650,step:1,note:'從開始日算起，每隔指定天數顯示。'})}</div>
        <div class="dcDates">${input('start','開始日期',x.start,'date',{req:true})}<div data-when="other">${input('end','結束日期（選填）',x.end,'date')}</div></div>
        ${opt.length>1?select('stock','搭配用品',opt,x.stock):''}
        ${check('alert','在指定時間提醒我',x.alert)}
        ${input('time','提醒時間',x.time,'time',{note:'未勾選時不會提醒。網頁關閉期間無法保證送達。'})}
        ${check('paused','暫停這個項目',x.paused)}
      `,(v,f,o)=>{
        const tool=data[v.tool];if(!tool||!C.active(o,tool.k)||!available(tool.k)||prev&&(prev!==find(id)||v.tool!==prev.tool))throw Error('資料已變更，請重新開啟。');
        const n=K.ensure(values(v.n,72)),start=checkDate(v.start,true);
        const end=v.mode==='one'?'':checkDate(v.end);
        if(end&&end<start)throw Error('結束日不能早於開始日。');
        const alert=!!v.alert,time=v.time||'';
        if(alert&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('請輸入提醒時間。');
        const week=C.ticks(f,'weekday').map(Number).filter(i=>i>=0&&i<7&&Number.isInteger(i));
        if(!slots.includes(v.slot)||!modes.some(x=>x[0]===v.mode))throw Error('請確認時段與重複方式。');
        if(v.mode==='days'&&!week.length)throw Error('請選擇每週顯示日。');
        const every=v.mode==='interval'?+v.every:2;
        if(!Number.isInteger(every)||every<1||every>3650)throw Error('請確認間隔天數。');
        const stock=v.stock||'';
        if(stock&&prev?.stock!==stock&&!H.get('stock',stock))throw Error('找不到這件用品。');
        const y={...x,id:key,tool:v.tool,slot:v.slot,n,start,end,alert,time,week,mode:v.mode,every,stock,paused:!!v.paused,order:prev?.order??Math.max(-1,...plans().map(z=>+z.order||0))+1};
        if(end&&v.mode==='days'&&Array.from({length:7},(_,i)=>T.shift(start,i)).every(d=>!due({...y,paused:false,archived:false},d,true)))throw Error('這段期間沒有包含所選的星期。');
        commit(prepared(y,prev));state.archived=!!x.archived;done('清單已儲存')
     },{button:'儲存清單',protected:true,after:f=>{f.elements.n.dataset.auto=t.n;rules(f)},
         extra:()=>prev?btn('dcRemove:'+key,'刪除','s','trash'):''})
 }
 ACTS.dcPlan=(id,preset)=>editor(typeof id==='string'?id:'',typeof preset==='string'?preset:'');
 ACTS.dcNewPlan=tool=>editor('',typeof tool==='string'?tool:'');
 function update(x,delta,msg){
    if(!x||find(x.id)!==x)return toast('資料已變更，請重開清單。');
    try{commit(prepared({...x,...delta},x));done(msg)}catch(e){toast(e.message)}
 }
 D.silence=id=>update(find(id),{alert:false},'提醒已移除，清單仍保留');
 ACTS.dcRemove=id=>{
    const x=find(id);if(!permitted(x))return;
    ask2('刪除這個清單項目？','會一併移除它的提醒，過去的日誌與用品都會保留。','刪除',()=>{
       if(find(id)!==x||!permitted(x))return toast('請重新開啟。');
       const writes=[['dailyPlan/'+id,null]],r=DB.get('remind',rid(id));
       if(r?.dailyPlan===id)writes.push(['remind/'+r.id,null]);
       try{commit(writes);done('已刪除清單項目')}catch(e){toast(e.message)}
    })
 };
 ACTS.dcToggle=(prop,id)=>{
   const x=find(id);if(!permitted(x))return;
   if(prop==='paused'||prop==='archived')return update(x,{[prop]:!x[prop]},(prop==='archived'?'收藏匣':'排程')+'已更新');
   if(prop==='rest'&&due(x,today(),true)){
      const rest=x.rest.includes(today())?x.rest.filter(d=>d!==today()):[...x.rest,today()];
      update(x,{rest},rest.includes(today())?'今天先休息':'已恢復今天的安排')
   }
 };
 const logged=(x,d=today())=>permitted(x)&&Health.records(data[x.tool].k,d).find(y=>y.planId===x.id);
 ACTS.dcMark=(id,day)=>{
    const x=find(id),tool=x&&data[x.tool];if(!tool)return;
    const d=T.date(day)?day:today();
    C.guard(tool.k,()=>{
       if(!permitted(x)||find(id)!==x||d>today())return;
       const a=logged(x,d);if(a)return D.edit(tool.k,a.id);
       if(!due(x,d))return toast('這個日期沒有排程。');
       const ref=H.get('stock',x.stock);
       D.edit(tool.k,'',{d,dailyTool:x.tool,tag:tool.n,planId:id,planName:x.n,dailySlot:x.slot,value:x.n,stock:ref&&!ref.closed?ref.id:''})
    })
 };
 const dayList=(d=today(),page='')=>plans().filter(x=>permitted(x)&&due(x,d,true)&&(!page||data[x.tool].page===page));
 const rowFor=(x,d)=>{
    const t=data[x.tool],r=logged(x,d),rest=x.rest.includes(d);
    return h`<div class="dcLine${rest?' dcRest':''}">
        <button data-a="${r?open(r):rest||d>today()?'dcPlan:'+x.id:'dcMark:'+x.id+':'+d}" class="dcItem">
          ${art(t)}<span><b>${x.n}</b><small>${text(x.slot,r?'已記錄 '+r.t:rest?'今天休息':x.alert?x.time:t.n)}</small></span>
          <i class="dcCheck${r?' dcYes':''}">${ic(r?'check':rest?'moon':d>today()?'cal':'plus')}</i>
        </button>
        ${!r&&d===today()?btn('dcToggle:rest:'+x.id,rest?'恢復':'休息','s sm'):''}
      </div>`
 };
 const todayList=(d=today(),page='')=>{
    const list=dayList(d,page);
    const content=slots.map(k=>list.filter(x=>x.slot===k)).filter(v=>v.length);
    return content.length?h`<section class="dcList">${content.map(a=>a.map(x=>rowFor(x,d)))}</section>`:''
 };
 const swap=(from,to)=>{
    const all=plans(),left=all.findIndex(x=>x.id===from),right=all.findIndex(x=>x.id===to);
    if(left===right||left<0||right<0||!permitted(all[left])||!permitted(all[right])||all[left].archived!==all[right].archived)return;
    all.splice(right,0,all.splice(left,1)[0]);
    try{commit(all.flatMap((x,i)=>x.order===i?[]:[['dailyPlan/'+x.id,{...x,order:i}]]));UI.render()}catch(e){toast(e.message)}
 };
 ACTS.dcUp=(id,step)=>{
    const a=plans().filter(x=>permitted(x)&&!!x.archived===!!state.archived);
    const i=a.findIndex(x=>x.id===id);
    if(i>=0&&a[i+ +step])swap(id,a[i+ +step].id)
 };
 ACTS.dcArchive=v=>{state.archived=v==='archived';UI.render()};
 const drag=()=>{
    const parent=$('.dcSortable');if(!parent)return;
    let from;
    parent.ondragstart=e=>{const el=e.target.closest('[data-plan]');if(!el)return;from=el.dataset.plan;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','排序')};
    parent.ondragover=e=>{const el=e.target.closest('[data-plan]');if(!from||!el)return;e.preventDefault();e.dataTransfer.dropEffect='move';el.classList.add('dcOver')};
    parent.ondragleave=e=>e.target.closest('[data-plan]')?.classList.remove('dcOver');
    parent.ondrop=e=>{if(!from)return;e.preventDefault();swap(from,e.target.closest('[data-plan]')?.dataset.plan);from=null};
    parent.ondragend=()=>{from=null;for(const el of parent.querySelectorAll('.dcOver'))el.classList.remove('dcOver')}
 };
 const render=()=>{
    const all=plans().filter(permitted),a=all.filter(x=>!!x.archived===!!state.archived);
    const after=UI.after;UI.after=()=>{after?.();drag()};
    return h`<div class="dcNote">${art('clock')}<span><b>我的照護清單</b><p>選好日期與時段。想暫停時，可以只休息一天，或暫停整個排程。</p></span></div>
      ${row(btn('dcNewPlan','新增清單','','plus'),btn('reminders','生活提醒','s','bell'))}
      ${tabs([['now','使用中'],['archived','已收起']],state.archived?'archived':'now','dcArchive')}
      ${a.length?h`<div class="dcSortable">${a.map((x,i)=>h`
        <section data-plan="${x.id}" draggable="true">
          ${card('dcPlan:'+x.id,data[x.tool],x.n,text(x.slot,freq(x),x.paused?'已暫停':x.alert?'提醒 '+x.time:'',x.end?'至 '+x.end:''))}
          ${row(...[[-1,'↑ 上移'],[1,'↓ 下移']].map(([d,l])=>a[i+d]?btn('dcUp:'+x.id+':'+d,l,'s sm'):''),
             !x.archived?btn('dcToggle:paused:'+x.id,x.paused?'繼續':'暫停','s sm'):'',
             btn('dcToggle:archived:'+x.id,x.archived?'放回清單':'收起','s sm'))}
        </section>`)}</div>`:quiet(state.archived?'還沒有收起來的項目。':'清單目前是空的。可以先挑一個日常項目。')}
      ${head2('快速安排')}
      ${D.gridPlan()}
      ${quiet('只有手動儲存日誌才會顯示「已記錄」。開啟、完成或略過提醒都不會新增日誌或改變庫存。')}
      ${D.privacy()}
    `
 };
 D.gridPlan=()=>h`<div class="dcGrid">${['am','pm','brush','look','lens','towel','hair','sheet','focus','outside','custom','air'].filter(id=>available(data[id].k)).map(id=>card('dcNewPlan:'+id,data[id],data[id].n,data[id].note))}</div>`;
 Object.assign(D,{dayList,todayList,permitted,logged,slots,freq});
 pg.plan=render
})();
