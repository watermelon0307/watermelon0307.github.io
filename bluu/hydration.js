'use strict';
// Cup designs are preferences. History keeps the original capacity even
// after removing the cup. Previews never log a drink.
window.BluuDrinks=(()=>{
 const C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,M=BluuCupShape,key='water';
 const {values,text,fmt}=H,{input,group,select,quiet,form,num}=K;
 const colors=Object.keys(M.paints),shapes=Object.keys(M.models),kinds=Object.keys(M.drinks);
 const sample=()=>({id:'personal',name:'我的水杯',size:Math.max(1,Math.min(+DB.pref('vessel',250)||250,9999)),style:'mug',
      color:colors.includes(DB.pref('vesselColor'))?DB.pref('vesselColor'):colors[0],drink:'白開水'});
 const valid=x=>x&&typeof x.name==='string'&&x.name.trim()&&typeof x.id==='string'&&/^[a-z0-9_-]{1,90}$/i.test(x.id)&&Number.isInteger(x.size)&&x.size>0&&x.size<=9999&&
     shapes.includes(x.style)&&colors.includes(x.color)&&kinds.includes(x.drink);
 const all=()=>{
    const a=DB.pref('cupStyles',[]),b=Array.isArray(a)?a.filter(valid):[];
    return b.length?b:[sample()]
 };
 const current=()=>all().find(x=>x.id===DB.pref('cupActive'))||all()[0];
 const get=id=>all().find(x=>x.id===id);
 const init=()=>({v:'day',d:today(),month:today(),drink:'',span:'week',n:20});
 let state=init();
 const leave=()=>{state=init()};
 const selectDate=d=>{state.d=state.month=d;state.drink='';state.n=20};
 // The default view and 3D cup only need today's bucket. Preserve entry
 // order for two drinks logged in the same minute, including unlocked rows.
 const byTime=(x,y)=>Health.newest(x,y)||(y.entered||0)-(x.entered||0);
 const history=()=>Health.records(key).filter(x=>T.date(x.d)).sort(byTime);
 const todayEntries=()=>Health.records(key,today()).sort(byTime);
 const groupBy=(a,k)=>{
    const m=new Map();
    for(const x of a){const name=k(x);if(!m.has(name))m.set(name,[]);m.get(name).push(x)}
    return m
 };
 const amount=x=>Number.isInteger(+x.value)&&+x.value>0?+x.value:0;
 const total=a=>a.reduce((n,x)=>n+amount(x),0);
 const saveCups=(list,c)=>{
    const pair=(id,v)=>['pref/'+id,{id,v}];
    if(!list.length||!list.every(valid)||!valid(c)||!list.some(x=>x.id===c.id))throw Error('請確認杯型、名稱、容量與飲品。');
    if(DB.outdated())throw Error('另一個頁面已修改設定，請重新整理。');
    if(!Vault.commit([pair('cupStyles',list),pair('cupActive',c.id),pair('vessel',c.size),pair('vesselColor',c.color)]))throw Error('本機空間不足，沒有變更杯子。')
 };
 const reload=msg=>{Sheet.closeAll(true);UI.render();if(msg)toast(msg)};
 ACTS.hyUse=id=>{
    const c=get(id);if(!c)return;
    try{saveCups(all(),c);reload('使用'+c.name)}catch(e){toast(e.message)}
 };
 const displayed=()=>{
    const c=current(),x=Vault.locked(key)?null:todayEntries()[0];
    return [c,x?amount(x)/c.size:0,x?.tag||c.drink]
 };
 const mount=()=>{
    const c=$('#modal .hyPreview canvas');
    if(!c)return;
    const f=c.closest('form');if(!f)return;
    const v=Object.fromEntries(new FormData(f)),pct=Number(v.fill||50)/100;
    c.cupPreview=[{style:v.style,color:v.color},pct,v.drink];
    const label=$('.hyShow',f);
    if(label)label.textContent='外觀預覽 · '+Math.round(pct*100)+'%';
    HealthScene.mount(c)
 };
 const restore=()=>requestAnimationFrame(()=>{
     if(UI.tab!=='health'||UI.sub!==key||Sheet.st.length)return;
     const c=$('#page [data-model=cup]');
     if(c&&c!==HealthScene.canvas)HealthScene.mount(c)
 });
 ACTS.hyPaint=mount;
 ACTS.hyEdit=id=>{
    const x=typeof id==='string'?get(id):null;
    if(typeof id==='string'&&!x)return;
    const preset=x||{...sample(),name:'',id:uid('v')},before=DB.get('pref','cupStyles');
    form(x?'編輯杯子':'新增杯子',()=>h`<div class="hyPreview"><div class="modelBox">${CareViews.canvas('cup','水杯外觀')}</div>
        <small class="hyShow">外觀預覽</small></div>
        ${group(select('style','杯型',shapes.map(n=>[n,M.models[n].n]),preset.style,'hyPaint'),
          select('color','配色',colors,preset.color,'hyPaint'))}
        ${group(input('name','杯名',preset.name,'text',{req:true,maxlength:24,ph:'例如 書桌上的杯子'}),
              num('size','容量（mL）',preset.size,{step:1,min:1,max:9999,req:true}))}
        ${group(select('drink','常用飲品',kinds,preset.drink,'hyPaint'),
              select('fill','預覽液面',[0,25,50,75,100].map(n=>[n,n+'%']),50,'hyPaint'))}
        ${quiet('只調整預設值。杯名未加密，請用簡稱')}`,
       (v,f,o)=>{
          if(!C.active(o,key)||before!==DB.get('pref','cupStyles'))throw Error('杯子已變更，請重新開啟。');
          const c={id:preset.id,name:values(v.name,24),size:Number(v.size),style:v.style,color:v.color,drink:v.drink};
          if(all().some(q=>q.id!==c.id&&q.name===c.name))throw Error('杯名已使用，換一個名字吧。');
          saveCups(x?all().map(q=>q.id===x.id?c:q):[...all(),c],c);reload('已套用水杯')
       },{protected:true,button:'儲存並使用',after:mount,onClose:restore})
 };
 ACTS.hyRemove=id=>{
    const c=get(id),before=DB.get('pref','cupStyles');if(!c||all().length<2)return;
    ask2('移除「'+c.name+'」？','會保留過去的飲品紀錄與原杯容量。','移除',()=>{
       if(before!==DB.get('pref','cupStyles'))return toast('杯子已變更，請重新開啟');
       const kept=all().filter(x=>x.id!==id);
       try{saveCups(kept,kept.find(x=>x.id===current().id)||kept[0]);reload('已移除這個杯型')}catch(e){toast(e.message)}
    })
 };
 ACTS.editVessel=()=>C.guard(key,()=>{
    Sheet.open({title:'我的水杯',protected:true,body:()=>h`<div class="hyShelf">
       ${all().map(x=>h`<div><button data-a="hyUse:${x.id}" aria-pressed="${x.id===current().id}">
         <span style="background:${M.paints[x.color]}">${ic(x.id===current().id?'check':'drop')}</span>
         <div><b>${x.name} · ${x.size} mL</b><small>${text(M.models[x.style].n,x.color,x.drink)}</small></div></button>
         ${icoBtn('hyEdit:'+x.id,'edit','修改杯型')}${all().length>1?icoBtn('hyRemove:'+x.id,'trash','移除杯型'):''}</div>`)}
       </div>${quiet('點杯子換飲品，旋轉看刻度')}`,
       foot:()=>btn('hyEdit','新增一個杯子','wide','plus'),onClose:restore})
 });

 function fields(x){
    const c=current(),old=x.cupSize;
    const drink=x.tag||c.drink,a=x.value||c.size;
    const source=x.id?'saved':Object.hasOwn(x,'cupId')?(x.cupId&&get(x.cupId)?.size===x.cupSize?x.cupId:'none'):c.id;
    const available=all().map(q=>[q.id,q.name+' · '+q.size+' mL']);
    if(x.id)available.unshift(['saved',old?'原紀錄 · '+x.cupName+' '+old+' mL':'保留原紀錄']);
    return h`
      ${group(select('tag','飲品',K.uniq([...kinds,drink]),drink),num('value','實際容量（mL）',a,{min:1,step:1,max:Math.max(99999,Number(a)||0),req:true}))}
      ${select('sourceCup','使用的杯子',[...available,['none','不指定杯子']],source,'hySet')}
      <div class="hySizes">${[25,50,75,100].map(q=>h`<button type="button" data-a="hyFill:${q}">${q}%</button>`)}</div>
      ${input('beverage','飲品名稱（選填）',x.beverage,'text',{maxlength:70,ph:'例如 蜂蜜檸檬'})}
      ${C.dt(x)}
      ${C.free(x,'私人備註',1800,2)}
      ${x.device?quiet('原匯入來源 · '+x.device):''}
      ${quiet('比例只換算草稿，請核對實際飲用量')}
    `
 }
 // Build a fresh draft. Never copy private remarks, files, the prior
 // timestamp or the ID and provenance of an imported measurement.
 ACTS.hyRepeat=(id,d)=>{
    if(!T.date(d)||d>today()||Vault.locked(key)||BluuView.withheld())return;
    const x=C.find(key,id);
    if(!x||x.d!==d||!amount(x))return toast('紀錄已變更，請重新選擇');
    ACTS.log2(key,'',{d,tag:x.tag,value:x.value,beverage:x.beverage||'',cupId:x.cupId||'',cupSize:x.cupSize||0})
 };
 const original=x=>x.cupSize?{size:x.cupSize,name:x.cupName,id:x.cupId}:null;
 const selectedCup=(f,x)=>{
    const id=f.elements.sourceCup.value;
    return id==='saved'?original(x):get(id)
 };
 const updateForm=(o,f,x,replace=false)=>{
    const c=selectedCup(f,x);
    o.drinkForm=f;o.cupSize=c?.size||0;o.priorDrink=x;
    for(const b of $$('.hySizes button',f)){
       const pct=Number(b.dataset.a.split(':')[1]);
       b.disabled=!c;
       b.innerHTML=val(h`<b>${pct}%</b>${c?h`<small>${Math.max(1,Math.round(c.size*pct/100))} mL</small>`:''}`)
    }
    if(c&&replace){
       f.elements.value.value=f.elements.sourceCup.value==='saved'?x.value:c.size;
       f.elements.tag.value=c.drink||x.tag||'白開水'
    }
 };
 ACTS.hyFill=n=>{
    const o=Sheet.top();if(!o?.cupSize||!o.drinkForm||o.busy)return;
    o.drinkForm.elements.value.value=Math.max(1,Math.round(o.cupSize*Number(n)/100))
 };
 ACTS.hySet=(_,el)=>{
    const o=Sheet.top();if(o?.drinkForm===el.form)updateForm(o,el.form,o.priorDrink,true)
 };
 const extra=x=>text(x.beverage,x.cupSize?x.cupName+' '+x.cupSize+' mL':'',x.device,x.modified?'匯入後手動調整':'');
 const read=(v,f,x)=>{
    const d=C.checkWhen(v);
    if(!Number.isSafeInteger(+v.value)||+v.value<1||+v.value>Math.max(99999,Number(x.value)||0))throw Error('請核對實際容量。');
    const c=selectedCup(f,x);
    if(c&&Sheet.top()?.cupSize!==c.size)throw Error('杯子容量已變更，請重新確認');
    if(!c&&v.sourceCup!=='none'&&v.sourceCup!=='saved')throw Error('杯子設定已變更，請重新開啟。');
    const data={...d,tag:v.tag,value:String(+v.value),beverage:values(v.beverage,70),note:values(v.note,1800),
      cupName:c?.name||'',cupSize:c?.size||0,cupId:c?.id||'',entered:x.entered||Date.now(),unit:'mL'};
    if(x.device&&['d','t','value','tag'].some(k=>String(data[k])!==String(x[k])))data.modified=true;
    return data
 };
 C.register(key,{handles:()=>true,edit:(id,preset)=>C.pageForm(key,id,preset?.nodeType?{}:preset,
    {body:fields,after:(f,o,x)=>updateForm(o,f,x),read,afterSave:x=>{selectDate(x.d);state.v=x.d===today()?'day':'month'}})});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
 window.addEventListener('pagehide',leave);
 return {key,all,current,init,leave,history,todayEntries,displayed,valid,extra,selectDate,get state(){return state},total,amount,groupBy}
})();
