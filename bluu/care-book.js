'use strict';
/* Reuse the original care table, its password gates, timeline and report
   exports. Rich forms own attachment drafts until a confirmed save. */
IC.undo??='<path d="m9 5-5 5 5 5M4 10h9a6 6 0 0 1 6 6v3"/>';
const BluuCare=window.BluuCare=(()=>{
 const K=BluuKit,U=BluuHomeUI,H=BluuHome,T=BluuTravel;
 const {input,area,select,group,label,row,quiet,attr,tag,empty,check,form}=K;
 const extensions=new Map(),links=[];
 const handles=(k,id,preset)=>extensions.get(k)?.handles?.(id,preset)||false;
 const edit=(k,id,preset)=>extensions.get(k)?.edit(id,preset);
 const register=(k,o)=>{if(k==='med')throw Error('use explicit confirmation');extensions.set(k,o)};
 const shortcuts=()=>{
    const cards=links.filter(x=>!Health.hidden(x.k));
    if(!cards.length)return '';
    return h`<nav class="ccTools">${cards.map(x=>h`<button data-a="${x.a}">${img(x.pic)}<span>${x.n}<small>${x.desc}</small></span>${ic('right')}</button>`)}</nav>`
 };
 const guard=(k,run)=>Vault.locked(k)?ACTS.pass('open',k,run):run();
 const find=(k,id)=>{const x=Vault.plain(DB.get('care',id));return x?.kind===k?x:null};
 const gate=(k,privacy=true)=>Vault.locked(k)?jump('pass:open:'+k,'lock','輸入密碼查看'+JOURNALS[k][0]):
     Vault.has(k)?jump('relock:'+k,'lock','立即上鎖','切到背景時也會自動鎖定'):
     privacy?jump('pass:set:'+k,'safePin','設定'+JOURNALS[k][0]+'密碼','保護紀錄與附件'):'';
 const summary=(x,limit=150)=>[x.value,CareViews.extra(x),x.note].filter(Boolean).join(' · ').slice(0,limit);
 const dt=(x={},opt={})=>group(input('d',opt.dayLabel||'日期',x.d||today(),'date',{req:true,max:opt.allowFuture?null:today()}),
    input('t',opt.timeLabel||'時間',x.t||nowHM(),'time',{req:true}));
 const checkWhen=(v,allowFuture=false)=>{
    if(!T.date(v.d)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.t))throw Error('請核對日期和時間。');
    if(!allowFuture&&(v.d+'T'+v.t>today()+'T'+nowHM()))throw Error('請使用已發生的時間。');
    return {d:v.d,t:v.t}
 };
 const free=(x,n='備註',max=3000,lines=3)=>area('note',n,x?.note,'',max,lines);
 const active=(o,k)=>!o.closed&&Sheet.top()===o&&!document.hidden&&!Vault.locked(k);
 function pageForm(k,id,preset,opt){
    if(k==='med'||!Object.hasOwn(JOURNALS,k))return;
    if(Vault.locked(k))return guard(k,()=>pageForm(k,id,preset,opt));
    const prior=id?find(k,id):null;
    if(id&&!prior)return toast('找不到原本的紀錄，請重新開啟。');
    const x=prior||preset||{},localFiles=CareFiles.supports.has(k)&&opt.attach!==false?CareFiles.init(k,x):null;
    const code=id||uid('j');
    const dialog=form((prior?'編輯':'新增')+(opt.n||JOURNALS[k][0]),o=>h`
        ${opt.body(x,o)}
        ${localFiles?CareFiles.field(k):''}
        ${opt.afterFields?.(x,o)||''}`,
      async(v,f,o)=>{
        if(!active(o,k)||prior&&prior!==find(k,id))throw Error('資料已變更，請重新開啟。');
        const draft=await opt.read(v,f,x,o);
        if(!active(o,k)||!draft)return;
        const {files,...old}=x;
        const data={...old,...draft,kind:k,id:code};
        if(!localFiles&&files)data.files=files;
        if(!data.tag||!T.date(data.d)||typeof data.t!=='string')throw Error('請先確認紀錄內容。');
        if(localFiles){
          if(!await CareFiles.save(o,code,data))return
        }else if(!await Vault.save(code,data))return;
        if(!active(o,k))return;
        Sheet.closeAll(true);opt.afterSave?.(data,prior);UI.render();savedMark()
      },{
       icon:'check',protected:true,button:opt.button||'確認儲存',
       extra:o=>h`${prior?btn('careDel:'+id,'刪除','s','trash'):''}${opt.extra?.(x,o)||''}`,
       after:(f,o)=>{f.autocomplete='off';f.spellcheck=false;o.localFiles=localFiles;
         if(localFiles){localFiles.extra=opt.fileExtra;CareFiles.refresh()}opt.after?.(f,o,x)},
       onClose:o=>{CareFiles.close(localFiles);opt.close?.(o)}
      });
    return dialog
 }
 const options=(k,previous='',extra=[])=>K.uniq([...JOURNALS[k][2].split(' '),...extra,previous].filter(Boolean));
 const choices=(field,title,values,checked=[],multi=true)=>h`<fieldset class="ccChoose"><legend>${title}</legend>
    ${values.map(a=>{const [k,n]=Array.isArray(a)?a:[a,a];return h`<label><input type="${multi?'checkbox':'radio'}" name="${field}" value="${k}"${attr('checked',multi?checked.includes(k):checked===k)}><span>${n}</span></label>`})}</fieldset>`;
 const ticks=(f,n)=>new FormData(f).getAll(n).filter(Boolean);
 const tidy=(s,n=250)=>H.values(s,n);
 const cal=(k='skin')=>row(btn('careCal:'+k,'紀錄日曆','s sm','cal'),btn('statKind:'+k,'歷史報告','s sm','list'));
 const toDate=(d)=>new Date(d+'T12:00:00');
 function month(inMonth,entries,onDay,onMonth,focus='',dayTitle='點選日期',decorate=null){
   let base=T.date(inMonth)?inMonth.slice(0,7)+'-01':today().slice(0,7)+'-01';
   const m=toDate(base),shift=(m.getDay()+6)%7;
   const last=new Date(m.getFullYear(),m.getMonth()+1,0).getDate();
   const pointer=focus&&focus.slice(0,7)===base.slice(0,7)?focus:today().slice(0,7)===base.slice(0,7)?today():base;
   return h`<section class="hmCalendar ccMonth" data-days="${onDay}">
      <div class="hmMonth">${icoBtn(onMonth+':-1','left','前一個月')}<button class="ccSeek" data-a="ccSeek" data-day="${pointer}" aria-label="跳至日期，${base.slice(0,7)}">${m.getFullYear()} 年 ${m.getMonth()+1} 月${ic('down')}</button>${icoBtn(onMonth+':1','right','下一個月')}<button class="ccToday" data-a="${onMonth}:0">今天</button></div>
      <div class="hmGrid7">${[...'一二三四五六日'].map(n=>h`<i>${n}</i>`)}${Array.from({length:shift},()=>h`<i></i>`)}
       ${Array.from({length:last},(_,i)=>{
         const d=T.shift(base,i),v=entries.get(d),n=Array.isArray(v)?v.length:Number(v)||0;
         const extra=decorate?.(d,v);
         return h`<button tabindex="${pointer===d?0:-1}" ${d===today()?new Raw('aria-current="date"'):''} aria-label="${dayTitle} · ${d} · ${n} 筆${extra?.label?' · '+extra.label:''}" data-a="${onDay}:${d}" aria-pressed="${d===focus}" class="${n?'withRows':''}${d===today()?' isNow':''}${extra?.css?' '+extra.css:''}">${i+1}${n?h`<small>${n}</small>`:''}</button>`
       })}</div></section>`
 }
 // One tab stop per calendar. All calendar actions remain owned by their source tool.
 const showDate=(target,d)=>{
   if(!target||!T.date(d))return;
   const [name,...args]=target.split(':');
   if(!['egDay','hfDay','skDay','tdDay','dcDay','envDay','hyDay','obDay','hmDay'].includes(name))return;
   ACTS[name](...args,d);
   const el=$('.ccMonth button[data-a="'+target+':'+d+'"]');
   if(el)el.focus({preventScroll:true})
 };
 ACTS.ccSeek=el=>{
    const target=el.closest('.ccMonth')?.dataset.days,visit=UI.visit;
    if(!target)return;
    form('跳至日期',input('when','選擇日期',el.dataset.day,'date',{req:true,min:'1000-01-01',max:'2999-12-31'}),v=>{
      if(UI.visit!==visit||!T.date(v.when))throw Error('請重新確認日期');
      Sheet.close();showDate(target,v.when)
    },{button:'查看當天',icon:'cal'})
 };
 document.addEventListener('keydown',e=>{
    const b=e.target.closest?.('.ccMonth .hmGrid7 button[data-a]');
    if(!b||e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||Sheet.top())return;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    const k=e.key,day=b.dataset.a.split(':').pop();
    if(!T.date(day))return;
    let d;
    if(Object.hasOwn(delta,k))d=T.shift(day,delta[k]);
    else if(k==='Home'||k==='End')d=T.shift(day,(k==='End'?6:0)-(toDate(day).getDay()+6)%7);
    else if(k==='PageUp'||k==='PageDown'){
       const base=shiftMonth(day,k==='PageUp'?-1:1);
       const m=toDate(base),last=new Date(m.getFullYear(),m.getMonth()+1,0).getDate();
       d=T.shift(base,Math.min(Number(day.slice(8)),last)-1)
    }else return;
    e.preventDefault();
    if(d!==day)showDate(b.closest('.ccMonth').dataset.days,d)
 });
 function keepSelected(selector){
    const after=UI.after;
    UI.after=()=>{
       after?.();
       for(const el of $$(selector)){
          const b=el.querySelector('[aria-pressed=true],[aria-current=page]');
          if(!b||el.scrollWidth<=el.clientWidth)continue;
          const outer=el.getBoundingClientRect(),r=b.getBoundingClientRect();
          if(r.left<outer.left||r.right>outer.right)el.scrollLeft+=r.left-outer.left-(outer.width-r.width)/2
       }
    };
    // This hook aligns a scroller, without changing markup or wiring events.
    if(!after)UI.after.alignOnly=true
 }
 const shiftMonth=(d,n)=>{
   if(!+n)return today();
   const now=toDate(d);now.setDate(1);now.setMonth(now.getMonth()+Math.sign(+n));
   const next=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-01';
   return T.date(next)?next:d
 };
 const byDay=a=>{
    const m=new Map();for(const x of a){if(!m.has(x.d))m.set(x.d,[]);m.get(x.d).push(x)}return m
 };
 return {keepSelected,handles,edit,register,links,shortcuts,guard,find,gate,summary,dt,checkWhen,free,active,pageForm,options,choices,ticks,tidy,cal,month,shiftMonth,byDay}
})();
