'use strict';
(()=>{
 const D=window.BluuDaily,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI;
 const {input,group,select,area,num,row,tag,check,form,empty,quiet,attr}=K;
 const {text,values,checkDate,fmt}=H;
 const {tabs,entry,details,attempt,line}=U;
 const {data,items,sections,pg,plans,find,due,record,available,products,edited,clock,art,route,state,done,header,card,history,open,tools,when}=D;
 const times=['晨間','白天','夜晚','睡前','其他'];
 const part=t=>+String(t||nowHM()).slice(0,2)<11?'晨間':+String(t||nowHM()).slice(0,2)<17?'白天':'夜晚';
 const eye=['雙眼','左眼','右眼','未指定'];
 const oral=['全口','牙齦','舌頭','上排','下排','左側','右側','其他'];
 const reasons=['一般','乾澀','刺痛','搔癢','出油','緊繃','舒適','其他'];
 const follow=['change','towel','newTowel','sheet','blanket','pillow','lens','glasses','care','dental','braces','clinic','vision','test','oph'];
 const allProducts=(p,x={})=>{
    const a=H.all('stock'),first=new Set(products(p).map(x=>x.id));
    const list=a.filter(y=>!y.closed||y.id===x.stock).sort((a,b)=>Number(first.has(b.id))-Number(first.has(a.id)));
    const pairs=list.map(y=>[y.id,text(y.n,y.brand,y.cat,y.open)]);
    return [['','不連結用品'],...(!x.stock||pairs.some(v=>v[0]===x.stock)?[]:[[x.stock,(x.product||'原用品')+' · 已移出']]),...pairs]
 };
 const labels={product:'用品',dailySlot:'時段',where:'位置',cause:'情境',place:'名稱或地點',span:'時長',feel:'感受',surface:'牙面',lensType:'標示週期',lensOpen:'啟用',lensExp:'標示效期',next:'下次確認',careText:'清潔步驟'};
 function fields(x,k,tool,tagOptions){
    const ref=x.stock&&H.get('stock',x.stock),f=tool?.id;
    const show=tool?.n||x.tag||tagOptions[0];
    const ids=Array.isArray(x.teeth)?x.teeth:[];
    const presets=tool&&x.dailyTool===f;
    const dailySlot=x.dailySlot||(presets?part(x.t):'');
    const opt=allProducts(tool?.page,x);
    const lens=f==='lens',hasTeeth=k==='oral';
    const initValue=x.value??(presets&&tool&&f!=='custom'?show:'');
    return h`<section class="dcDraft">
       ${presets?h`<div class="dcDraftIcon">${art(tool)}<span><small>${tools[tool.page]}</small><b>${x.planName||tool.n}</b></span></div><input name="tag" type="hidden" value="${show}">`:
        select('tag','項目',tagOptions,show)}
       ${C.dt(x)}
       ${group(select('dailySlot','時段',['',...times],dailySlot),input('span','持續時間',x.span,'text',{ph:'例如　15 分鐘'}))}
       ${input('value',f==='custom'?'習慣名稱':'想記下的事',initValue,'text',{ph:show,maxlength:240})}
       ${hasTeeth?details('牙位與口腔區域',h`
          ${D.dental.pickFields(ids)}
          ${group(select('where','口腔區域',K.uniq(['未指定',...oral,x.where]),x.where||'未指定'),
             select('surface','牙齒表面',['未指定','外側','內側','咬合面','牙縫','牙齦附近'],x.surface))}
          ${quiet('若不確定位置，可以留空或用備註說明。')}
       `,!!(ids.length||x.where||['sore','braces','clinic'].includes(f))):
       k==='eyes'?group(select('where','位置',K.uniq([...eye,x.where]),x.where||'未指定'),input('cause','使用情境',x.cause,'text',{ph:'讀書、戶外或螢幕'})):
         input('cause','情境或房間',x.cause,'text',{ph:'可留空'})}
       ${['hair','body','scalp','bath','dry','tired','lens'].includes(f)||x.feel?
           C.choices('feel','當下的感受',reasons,Array.isArray(x.feel)?x.feel:[]):''}
       ${lens?h`<h3>原廠標示</h3>
          ${input('lensType','包裝週期或型號',x.lensType,'text',{note:'請照包裝填寫。布嚕不推算可以配戴的時長。'})}
          ${group(input('lensOpen','啟用日',x.lensOpen??ref?.open,'date',{max:today()}),input('lensExp','包裝標示效期',x.lensExp??ref?.exp,'date'))}`:''}
       ${k==='oral'||x.place?input('place','院所或其他用品',x.place):''}
       ${f==='care'||tool?.page==='linen'?input('careText','清潔方式',x.careText):''}
       ${opt.length>1?select('stock','生活用品櫃',opt,x.stock,'','會保存這次使用的品名，不會改變庫存。'):''}
       ${ref?h`<p class="dcTip">${text(ref.brand,ref.n,ref.next?'替換日 '+ref.next:'',ref.exp?'標示效期 '+ref.exp:'')}</p>`:''}
       ${follow.includes(f)||x.next?input('next','下次確認日期（選填）',x.next,'date',{note:'只會顯示在照護日曆。提醒需另外建立。'}):''}
       ${C.free(x)}
     </section>`
 }
 const dailyUpdate=r=>{
    const ret={};
    for(const [key]of Object.entries(labels)){
      if(['feel','product'].includes(key))continue;
      if(Object.hasOwn(r,key))ret[key]=['next','lensOpen','lensExp'].includes(key)?checkDate(r[key]):values(r[key]==='未指定'?'':r[key],180)
    }
    if(ret.lensOpen&&ret.lensOpen>today())throw Error('請確認啟用日期。');
    if(ret.next&&ret.next<r.d)throw Error('下次確認日期不能早於這筆紀錄。');
    return ret
 };
 function edit(k,id='',preset={}){
   const prev=id?C.find(k,id):null;if(id&&!prev)return;
   const x=prev||preset||{};
   const known=edited({...x,kind:k});
   const lab=C.options(k,x.tag,items.filter(y=>y.k===k).map(y=>y.n));
   const tool=known?.k===k?known:null;
   C.pageForm(k,id,x,{
      n:tool?.n||JOURNALS[k][0],
      body:()=>fields(x,k,tool,lab),
      read(v,f){
         if(!lab.includes(v.tag))throw Error('請選擇日誌項目。');
         const p=items.find(z=>z.k===k&&z.n===v.tag);
         const time=C.checkWhen(v),teeth=C.ticks(f,'dcTooth').filter(id=>!!D.dental.lookup(id));
         let stock=v.stock||'',product=stock===x.stock?x.product||'':'';
         if(stock&&!product){
             const item=H.get('stock',stock);
             if(!item)throw Error('找不到連結的用品。請確認這次要記錄的項目。');
             product=text(item.brand,item.n)
         }
         if(!stock&&x.stock&&!f.elements.stock){stock=x.stock;product=x.product}
         const value=values(v.value,240);
         if(p?.id==='custom'&&!value)throw Error('請填上習慣名稱。');
         if(x.planId&&!prev){
            const orig=find(x.planId);
            if(!orig||orig.tool!==p?.id||orig.archived)throw Error('清單已變更，請重新開啟。');
            if(Health.records(k,time.d).some(r=>r.planId===x.planId))throw Error('這項清單當天已有紀錄，請從日曆編輯。')
         }
         if(prev?.planId&&Health.records(k,time.d).some(r=>r.planId===x.planId&&r.id!==id))throw Error('這項清單當天已有紀錄。');
         const feel=C.ticks(f,'feel').filter(v=>reasons.includes(v));
         return {...time,tag:v.tag,note:values(v.note,3000),value:value||v.tag,stock,product,teeth,feel,dailyTool:p?.id||'',...dailyUpdate(v)}
      },
      afterSave:r=>{
        state.month=r.d;state.day=r.d;state.reveal=16;
      }
   })
 }
 ACTS.dcRecord=(id,link='')=>{
   const t=data[id];if(!t)return;
   C.guard(t.k,()=>{
      const x={dailyTool:t.id,tag:t.n};
      if(typeof link==='string'&&H.get('stock',link))x.stock=link;
      if(t.k==='oral'&&state.selected&&D.dental.lookup(state.selected)&&['sore','clinic','braces'].includes(t.id))x.teeth=[state.selected];
      edit(t.k,'',x)
   })
 };
 ACTS.dcFollow=(k,id)=>C.guard(k,()=>{
    const r=C.find(k,id);
    if(!r?.next||r.next<today())return toast('請先核對下次確認日期。');
    ACTS.remindNew(k);
    const f=$('#remForm');if(f){f.elements.date.value=r.next;f.elements.name.value='查看日常照護';f.elements.time.value='09:00'}
 });
 const extra=x=>text(Array.isArray(x.teeth)&&x.teeth.length?'牙位 '+x.teeth.join('、'):'',
    ...Object.entries(labels).map(([k,n])=>x[k]&&(!Array.isArray(x[k])||x[k].length)?n+' '+(Array.isArray(x[k])?x[k].join('、'):x[k]):''));
 for(const k of D.kinds)C.register(k,{handles:()=>true,edit:(id,preset)=>edit(k,id,preset)});
 Object.assign(D,{extra,allProducts,edit,part})
})();
