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
     privacy?jump('pass:set:'+k,'safePin','設定'+JOURNALS[k][0]+'密碼','開啟後一起保護這區的文字紀錄及附件'):'';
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
   return h`<section class="hmCalendar ccMonth">
      <div class="hmMonth">${icoBtn(onMonth+':-1','left','前一個月')}<button data-a="${onMonth}:0">${m.getFullYear()} 年 ${m.getMonth()+1} 月</button>${icoBtn(onMonth+':1','right','下一個月')}</div>
      <div class="hmGrid7">${[...'一二三四五六日'].map(n=>h`<i>${n}</i>`)}${Array.from({length:shift},()=>h`<i></i>`)}
       ${Array.from({length:last},(_,i)=>{
         const d=T.shift(base,i),v=entries.get(d),n=Array.isArray(v)?v.length:Number(v)||0;
         const extra=decorate?.(d,v);
         return h`<button aria-label="${dayTitle} · ${d} · ${n} 筆${extra?.label?' · '+extra.label:''}" data-a="${onDay}:${d}" aria-pressed="${d===focus}" class="${n?'withRows':''}${d===today()?' isNow':''}${extra?.css?' '+extra.css:''}">${i+1}${n?h`<small>${n}</small>`:''}</button>`
       })}</div></section>`
 }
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
    }
 }
 const shiftMonth=(d,n)=>{
   if(!+n)return today();
   const now=toDate(d);now.setDate(1);now.setMonth(now.getMonth()+Math.sign(+n));
   return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-01'
 };
 const byDay=a=>{
    const m=new Map();for(const x of a){if(!m.has(x.d))m.set(x.d,[]);m.get(x.d).push(x)}return m
 };
 return {keepSelected,handles,edit,register,links,shortcuts,guard,find,gate,summary,dt,checkWhen,free,active,pageForm,options,choices,ticks,tidy,cal,month,shiftMonth,byDay}
})();
