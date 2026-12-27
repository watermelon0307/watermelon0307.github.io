'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 const mapAreas=['額頭','眼周','鼻部','左臉頰','右臉頰','下巴'];
 const positions=[[50,29],[32,46],[50,54],[75,63],[25,63],[50,76]];
 const areas=[...mapAreas,'嘴唇','頸部','頭皮','手部','身體','其他'];
 const feels=['舒適','乾燥','緊繃','出油','刺痛','發癢','灼熱','脫屑','泛紅','冒痘','其他'];
 const angles=['正面','左側','右側','局部','頭皮','其他'];
 const tags=['日常觀察','感受問卷','痘痘紀錄','敏感紀錄','產品使用','皮膚科'];
 const more=(x,k)=>Array.isArray(x?.[k])?x[k]:[];
 const touches=(x,k,n)=>k in x?more(x,k):values(x[n]).split('、').map(s=>s.trim()).filter(Boolean);
 const normalize=(x,k,n,defs)=>touches(x,k,n).filter(s=>!defs.includes(s)).join('、');
 const flip=(v,names)=>K.uniq([...v,values(names,140)]).join('、');
 const selections=x=>more(x,'uses').filter(t=>T.validId(t?.id)&&t.n);
 const face=(on=[])=>h`<div class="skZones">
   <aside class="skPortrait" aria-label="臉部位置示意，左右依本人方向">
    <svg viewBox="0 0 160 176" aria-hidden="true"><path fill="#a0bbd6" d="M23 140Q22 114 13 90T15 47Q19 11 63 7T137 29Q156 48 143 96T140 139Q80 168 23 140"/>
      <path fill="#ffe6cf" d="M24 61Q24 24 80 24T136 61V96Q134 131 80 146Q26 131 24 96Z"/>
      <path fill="#799bbb" d="M16 69Q9 4 80 7T144 69Q123 55 119 35Q51 28 44 40Q37 60 16 69"/>
      <g stroke="#836957" stroke-width="3" fill="none" stroke-linecap="round"><path d="M39 69q10-5 22-3M121 69q-10-5-22-3M39 81q10 7 22 0M121 81q-10 7-22 0"/><path d="M74 95q6 5 12 0M67 113q13 9 26 0"/></g>
      <path d="M19 166q18-28 45-28l16 12 16-12q27 0 45 28Z" fill="#c2daee"/>
    </svg>
    ${positions.map(([a,b],i)=>h`<button class="skPin" type="button" data-a="skFace:${i}" style="left:${a}%;top:${b}%" aria-pressed="${on.includes(mapAreas[i])}" aria-label="圖上選取${mapAreas[i]}">${i+1}</button>`)}
   </aside>
   ${C.choices('areas','部位 · 左右按本人方向',areas.map((n,i)=>[n,(i<6?(i+1)+' ':'')+n]),on)}
 </div>`;
 ACTS.skFace=i=>{
    const el=$$('#modal input[name="areas"]')[+i];if(el)el.click()
 };
 function questionnaire(x){
   return details('感受問卷',h`
     ${select('usual','自己覺得平時的膚質',[['','先不填'],'偏乾','偏油','混合','容易敏感','沒有特別感覺','不確定'],x.usual)}
     ${select('after','清潔後的感受',[['','先不填'],'舒服','緊繃','有些乾','有些油','不舒服','不確定'],x.after)}
     ${select('day','白天的感受',[['','先不填'],'和平常差不多','局部出油','全臉出油','偏乾','說不上來'],x.day)}
     ${input('change','近期有什麼改變？',x.change,'text',{ph:'例如　換了用品、冷氣房或新的環境',maxlength:240})}
     ${quiet('這份問卷只保留自述，方便回顧。持續或明顯不適時可把紀錄帶給皮膚科醫師。')}
   `,x.tag==='感受問卷'||!!(x.usual||x.after||x.day||x.change))
 }
 function productPicker(x){
    const prior=selections(x),ids=new Set(prior.map(u=>u.id));
    const options=[...prior,...products().filter(p=>!ids.has(p.id)).map(B.plans.used)];
    const extra=x.otherProduct??(prior.length?'':x.product);
    return details('產品與照護步驟',h`
       ${options.map(p=>check('uses',text(p.n,p.brand,p.spec,get(p.id)?.closed?'空瓶':get(p.id)?'':'原產品已移除'),ids.has(p.id),p.id))}
       ${input('otherProduct','其他產品或成分',extra,'text',{maxlength:520})}
       ${input('date2','產品標示效期',x.date2,'date')}
       ${more(x,'steps').length?C.choices('steps','當次做過的步驟',x.steps.map(y=>[y.id,y.n]),x.steps.map(y=>y.id)):''}
       ${quiet('儲存的是當時使用的名稱。這裡不會扣除數量或建立購買紀錄。')}
    `,!!(ids.size||extra||x.date2||x.plan||x.tag==='產品使用'))
 }
 const fileExtra=(file,i)=>file.type.startsWith('image/')?
    select('angle'+i,'第 '+(i+1)+' 張附件的角度',[['','跟這筆紀錄相同'],...angles],file.angle||'','skAngle:'+i):'';
 ACTS.skAngle=(v,i)=>{
    const row=Sheet.top()?.localFiles?.queue?.[+i];
    if(row&&(!v||angles.includes(v)))row.file={...row.file,angle:v}
 };
 function edit(id,preset){
    return C.pageForm('skin',id,preset,{n:'肌膚觀察',body:(x,o)=>h`
       ${C.dt(x)}
       ${select('tag','紀錄類型',C.options('skin',x.tag,tags),x.tag||tags[0],'skDiaryKind')}
       ${input('value','今天的觀察',x.value,'text',{maxlength:200,ph:'用自己的話描述感受'})}
       ${face(touches(x,'regions','where'))}
       ${input('extraWhere','補充位置',x.extraWhere??normalize(x,'regions','where',areas))}
       ${C.choices('feel','現在的感受',feels,touches(x,'feel','sensations'))}
       ${input('otherFeel','其他感受',x.otherFeel??normalize(x,'feel','sensations',feels))}
       ${group(input('lasting','持續多久',x.lasting),select('angle','拍攝角度',[['','未指定'],...K.uniq([...angles,x.angle])],x.angle||''))}
       <div id="skQuestion">${questionnaire(x)}</div>
       <div id="skUsed">${productPicker(x)}</div>
       ${C.free(x,'補充、觀察或想問醫師的事')}
       ${quiet('可以只寫文字。若加入局部相片，請避免帶入旁人或證件。光線與角度都可能改變影像。','photo')}`,
       fileExtra,
       after:f=>{
         const checks=$$('input[name="areas"]',f),pins=$$('.skPin',f);
         if(f.dataset.listening)return;
         f.dataset.listening='1';checks.forEach((e,i)=>e.addEventListener('change',()=>pins[i]?.setAttribute('aria-pressed',e.checked?'true':'false')))
       },
       read(v,f,x,o){
         const when=C.checkWhen(v),regions=C.ticks(f,'areas'),feel=C.ticks(f,'feel');
         const old=selections(x),uses=C.ticks(f,'uses').map(id=>old.find(t=>t.id===id)||(get(id)?B.plans.used(get(id)):null)).filter(Boolean);
         const steps=more(x,'steps').filter(y=>C.ticks(f,'steps').includes(y.id));
         const extraWhere=values(v.extraWhere),otherFeel=values(v.otherFeel),otherProduct=values(v.otherProduct,520);
         const data={...when,tag:v.tag,value:values(v.value),where:flip(regions,extraWhere),regions,extraWhere,feel,otherFeel,sensations:flip(feel,otherFeel),angle:v.angle,
            lasting:values(v.lasting),usual:v.usual,after:v.after,day:v.day,change:values(v.change,240),note:values(v.note,3000),
            product:[...uses.map(u=>u.n),otherProduct].filter(Boolean).join('、'),otherProduct,uses,steps,date2:checkDate(v.date2)};
         if(![data.value,data.where,data.product,data.sensations,data.usual,data.after,data.day,data.change,data.note,steps.length,o.localFiles?.queue.length].some(Boolean))throw Error('請至少記下一項感受、部位、產品或相片。');
         return data
       },
       afterSave:d=>{state.date=d.d}
    })
 }
 C.register('skin',{handles:()=>true,edit});
 ACTS.skDiaryKind=v=>{
    const id=v==='感受問卷'?'#skQuestion':v==='產品使用'?'#skUsed':'';
    if(id)$(id+' details').open=true
 };
 ACTS.skAdd=arg=>guard(()=>{
    const p=typeof arg==='string'?get(arg):null;
    const d=arg==='date'&&T.date(state.date)&&state.date<=today()?state.date:today();
    const preset={d,tag:p?'產品使用':tags.includes(arg)?arg:tags[0]};
    if(p)preset.uses=[B.plans.used(p)];
    edit('',preset)
 });
 ACTS.skDay=d=>{if(T.date(d)){state.date=d;UI.render()}};
 ACTS.skMonth=n=>{const d=C.shiftMonth(state.date,n);if(T.date(d)){state.date=d;UI.render()}};
 ACTS.skMode=k=>{if(['日曆','時間軸','使用歷史'].includes(k)){state.mode=k;state.take=30;UI.render()}};
 ACTS.skMoreLogs=()=>{state.take=(state.take||30)+30;UI.render()};
 const lock=()=>h`<section class="skLocked">${img('hm_folder')}<h2>肌膚日誌已上鎖</h2><p>解鎖後才能查看觀察、相片與使用紀錄。</p>${C.gate('skin')}</section>`;
 function byProduct(rows){
   const index=new Map();
   for(const r of rows)for(const x of selections(r)){
      if(!index.has(x.id))index.set(x.id,{...x,latest:r.d,rows:[]});
      index.get(x.id).rows.push(r)
   }
   return [...index.values()]
 }
 function usesView(rows){
   const list=byProduct(rows);
   return list.length?h`${list.map(x=>details(text(x.n,x.rows.length+' 筆',x.latest),h`
     ${get(x.id)?B.display(get(x.id)):quiet('原產品已移除。這裡保留記錄當時的名稱。')}
     ${Health.list(x.rows)}`))}`:quiet('記錄使用時選取梳妝台上的產品，就能在這裡看到歷史。')
 }
 view.diary=()=>{
    if(Vault.locked('skin'))return lock();
    const list=allRows(),day=C.byDay(list),n=state.take||30,d=state.date;
    const diary=day.get(d)||[];
    return h`${U.tabs([['日曆','日曆','cal'],['時間軸','時間軸','time'],['使用歷史','使用歷史','cosmetic']],state.mode,'skMode')}
        <div class="skColumns">
          <div>${state.mode==='日曆'?C.month(d,day,'skDay','skMonth',d):''}
             ${row(btn('skAdd:感受問卷','感受問卷','s sm','list'),btn('skAdd:敏感紀錄','敏感紀錄','s sm','petal'),btn('skAdd:痘痘紀錄','痘痘紀錄','s sm','edit'))}
             ${jump(route('compare'),'photo','私人相冊','依角度並排查看')}
             ${jump(route('report'),'pulse','階段回顧','整理產品與感受時間軸')}
             ${C.gate('skin')}
          </div>
          <div>${state.mode==='日曆'?h`
              ${head2(d,d<=today()?'skAdd:date':'','新增觀察')}
              ${diary.length?Health.list(diary):quiet('這天沒有肌膚紀錄。','cal')}`:
             state.mode==='使用歷史'?usesView(list):h`
              ${head2('最近的觀察')}${Health.list(list.slice(0,n))}
              ${list.length>n?btn('skMoreLogs','更早的紀錄','g sm','down'):''}`}
          </div>
        </div>`
 };
 const range=()=>state.from&&state.to?[state.from,state.to]:[T.shift(today(),-29),today()];
 const within=(a,b)=>allRows().filter(x=>x.d>=a&&x.d<=b);
 const count=(rows,k,n)=>{
    const m=new Map();
    for(const x of rows)for(const s of new Set(touches(x,k,n))){if(s)m.set(s,(m.get(s)||0)+1)}
    return [...m].sort((a,b)=>b[1]-a[1])
 };
 const analysis=(rows,a,b)=>({when:a+' — '+b,days:C.byDay(rows).size,rows,feel:count(rows,'feel','sensations'),where:count(rows,'regions','where'),items:byProduct(rows)});
 const tally=(pairs,n)=>pairs.length?h`<dl class="skStats">${pairs.slice(0,10).map(([title,total])=>h`<div><dt>${title}</dt><dd>${K.progress(total,n,title)}<small>${total} 筆</small></dd></div>`)}</dl>`:quiet('還沒有這類標記。');
 ACTS.skRange=n=>{
    if(+n===0)return form('回顧範圍',()=>group(input('a','開始',range()[0],'date',{req:true,max:today()}),input('b','結束',range()[1],'date',{req:true,max:today()})),v=>{
       if(!T.date(v.a)||!T.date(v.b)||v.b>today()||v.a>v.b)throw Error('請確認日期範圍。');
       state.from=v.a;state.to=v.b;state.span='0';done()
     },{protected:true});
    if(![7,30,90,365].includes(+n))return;
    state.from=T.shift(today(),1-n);state.to=today();state.span=n;UI.render()
 };
 function report(info,options){
    const show=a=>a.map(([s,n])=>text(s,n+' 筆')).join('\n');
    const doc={title:'肌膚照護摘要',series:'BLUU　 /　SKIN',sub:info.when+'\n個人自述與用品紀錄，供看診討論。',sections:[]};
    doc.sections.push({title:'紀錄概況',rows:[{title:info.days+' 天，共 '+info.rows.length+' 筆',text:options.feel?'自述感受\n'+show(info.feel)+'\n觀察部位\n'+show(info.where):''}]});
    if(options.items)doc.sections.push({title:'選用的產品',rows:info.items.map(x=>({title:text(x.n,x.brand,x.spec),text:x.rows.map(r=>text(r.d,r.t,r.tag)).join('\n')}))});
    if(options.feel||options.memo)doc.sections.push({title:'觀察時間軸',rows:info.rows.map(r=>{
       const facts=options.feel?[r.where,r.sensations,r.lasting,r.usual,r.after,r.day,r.change]:[];
       return {stamp:text(r.d,r.t),title:r.tag,text:[...facts,options.items?r.product:'',options.memo?r.value:'',options.memo?r.note:''].filter(Boolean).join('\n')}
    })});
    if(options.questions)doc.sections.push({title:'想問醫師的問題',rows:[{text:options.questions}]});
    return doc
 }
 ACTS.skReport=()=>guard(()=>{
   const [a,b]=range(),info=analysis(within(a,b),a,b);
   if(!info.rows.length)return;
   form('整理看診摘要',()=>h`${quiet(info.when,'cal')}
      ${check('feel','感受、部位與問卷',true)}
      ${check('items','選用的產品與日期',true)}
      ${check('memo','觀察原文與私人備註')}
      ${area('questions','想問醫師的問題')}
      ${select('filetype','輸出方式',[['pdf','預覽、列印或另存 PDF'],['txt','純文字'],['html','離線網頁']],'pdf')}
      ${quiet('照片、錄音與附件不會加入。輸出檔將離開日誌密碼保護，請先核對範圍。','safePin')}
   `,(v,f,o)=>{
      if(!C.active(o,'skin'))return;
      return BluuPages.preview(report(info,v),v.filetype,'BLUU-Skin-'+a+'_'+b,o,{protected:true})
   },{protected:true,button:'製作摘要',icon:'paper'})
 });
 view.report=()=>{
    if(Vault.locked('skin'))return lock();
    const [a,b]=range(),rows=within(a,b),info=analysis(rows,a,b);
    return h`${U.tabs([['7','7 天'],['30','30 天'],['90','90 天'],['365','一年'],['0','自訂']],state.span||'30','skRange')}
       <div class="skReportTop"><div><small>${info.when}</small><h2>${info.days} 天 · ${rows.length} 筆觀察</h2></div>
       ${rows.length?btn('skReport','看診摘要','sm','paper'):''}</div>
       ${!rows.length?empty('book','這段期間沒有紀錄','可以換一個範圍，或補登自己的感受。','skAdd','新增觀察'):h`
        <div class="skColumns"><div>
          ${head2('感受標記')}${tally(info.feel,rows.length)}
          ${head2('觀察部位')}${tally(info.where,rows.length)}
          ${quiet('同一筆可以有多個標記。長條代表有該標記的筆數，無法判斷程度或產品和感受之間的因果關係。')}
        </div><div>${head2('產品紀錄',route('shelf'),'梳妝台')}
            ${usesView(rows)}${head2('最近觀察',route('diary'),'日誌')}${Health.list(rows.slice(0,5))}
        </div></div>`}`
 };
 Object.assign(B,{lock,angles,edit,byProduct,analysis,report})
})();
