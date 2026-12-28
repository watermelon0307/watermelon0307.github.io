'use strict';
/* Share a few meal names as a file. Only a reviewed slot in the existing
   planner changes. A family file cannot include a recipe program, a record,
   a URL, stock, expense, allergy, identity or a remote operation. */
const BluuTable=window.BluuTable=(()=>{
 const D=BluuDay,K=BluuKit,T=BluuTravel;
 const {enabled,words,text,assert}=D,{quiet,check,form,group,input,select,row}=K;
 const schema='bluu-menu-1',limit=256;
 const labels=new Map(SLOT.map(([s,n])=>[s,n]));
 const slot=(d,k)=>d+'/'+k,taskKey=(d,k)=>'fm_'+d+'_'+k;
 const on=()=>enabled('table')&&!BluuSpace.privateView();
 const ok=(d,k)=>T.date(d)&&labels.has(k);
 const cur=d=>!DB.isDemo('plan',d)&&DB.get('plan',d)||null;
 const day=x=>words([mdOf(x.d),labels.get(x.k)]);
 const eatable=n=>!!n&&n.length<=limit&&planChoice(n);
 const cleanTitle=n=>typeof n==='string'?n.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim():'';
 const exact=n=>allRecipes().find(r=>r.n===n&&!avoid(r).length);
 function portion(p,k){
    const a=p?.['portion_'+k];
    return a&&a.name===p[k]&&Number.isInteger(a.count)&&a.count>=1&&a.count<=12&&getRecipe(a.recipe)?.n===p[k]?a.count:0
 }
 function weekly(start){
    if(!on()||!T.date(start))return [];
    const rows=[];
    for(let i=0;i<7;i++){
       const d=T.shift(start,i),p=cur(d);
       for(const [k] of SLOT){
          const n=cleanTitle(p?.[k]);if(n)rows.push({d,k,n,count:portion(p,k)})
       }
    }
    return rows
 }
 function duties(){
    const list=new Map();
    if(!on()||!enabled('chores'))return list;
    for(const x of D.index().groups.get('chores')||[]){
       if(x.source&&x.repeat==='once'&&x.source.startsWith('fm_'+x.d+'_'))list.set(x.source,x)
    }
    return list
 }
 function decode(raw){
    const invalid='請選擇布嚕餐單檔';
    let data;
    try{data=JSON.parse(String(raw).replace(/^\uFEFF/,''))}catch{throw Error(invalid)}
    const {kind,week,meals}=data||{};
    assert(kind===schema&&T.date(week)&&monday(week)===week&&T.date(T.shift(week,6))&&
      Array.isArray(meals)&&meals.length&&meals.length<=35,invalid);
    const seen=new Set(),slots=[...labels.keys()];
    return meals.map(item=>{
       const {d,k,count=0}=item||{},s=slot(d,k),n=cleanTitle(item?.n);
       assert(ok(d,k)&&monday(d)===week&&!seen.has(s)&&n&&n.length<=limit&&
          Number.isInteger(count)&&count>=0&&count<=12,invalid);
       seen.add(s);
       return {d,k,n,count}
    }).sort((a,b)=>a.d.localeCompare(b.d)||slots.indexOf(a.k)-slots.indexOf(b.k))
 }
 function serialize(rows){
    const payload={kind:schema,week:monday(rows[0].d),meals:rows.map(({d,k,n,count})=>({d,k,n,count:count||0}))};
    const result=JSON.stringify(payload,null,2);
    decode(result);return result
 }
 const info=(v,x)=>{
    const old=v.before.get(x.d),name=old?.[x.k]||'',r=x.count?exact(x.n):null;
    const count=r?x.count:0,same=name===x.n&&(!count||count===portion(old,x.k));
    const blocked=!eatable(x.n);
    return {name,r,same,blocked,count,change:!!name&&!same}
 };
 const review=()=>Sheet.top()?.ftMode?Sheet.top():null;
 const steady=o=>o&&on()&&!DB.outdated()&&DB.version('plan')===o.version&&
    DB.version('mine')===o.mine&&JSON.stringify(DB.pref('allergy',[]))===o.avoid;
 const notice='餐單或偏好有變更，請再開啟';
 const caption=v=>v.ftMode==='in'?'相同餐次自動略過':'只含日期、餐次、菜名與份數';
 function show(v){
    if(!steady(v))return quiet(notice);
    const adding=v.ftMode==='in';
    let last='';
    return h`<div class="dyDetails ftMeals">
       <div class="dySummary">${img('hf_family')}<div><b>${v.week} 起</b><small>${caption(v)}</small></div></div>
       ${adding?quiet('請核對內容、份數及過敏原'):quiet('選好後下載，再自行傳給家人')}
       <div class="icalItems">${v.rows.map((x,i)=>{
          const z=info(v,x),selected=v.pick.has(i),section=last!==x.d;last=x.d;
          const skip=adding&&(z.blocked||z.same)||!adding&&x.n.length>limit;
          const flag=adding?(z.blocked?'核對過敏原':z.same?'已安排':z.change?'會取代原餐次':''):'';
          const summary=words([labels.get(x.k),x.count?adding&&!z.r?'僅帶入餐名':x.count+' 人份':'']);
          return h`${section?h`<h4>${mdOf(x.d)}　週${wdOf(x.d)}</h4>`:''}
           <div class="${skip?'icalOld':''}">
             <button class="icalTick" data-a="ftPick:${i}" aria-label="選取${day(x)}" aria-pressed="${selected}"${K.attr('disabled',skip)}>
               <span class="outMark">${ic('check')}</span>
             </button>
             <button class="icalEntry" data-a="ftEdit:${i}">
               <span><small>${summary}</small><b>${x.n}</b>${flag?h`<em>${flag}</em>`:skip?h`<em>請縮短餐名</em>`:''}
                 ${adding&&z.change?h`<small>原餐單　${z.name}${portion(v.before.get(x.d),x.k)?' · '+portion(v.before.get(x.d),x.k)+' 人份':''}</small>`:''}</span>
               ${ic('edit')}
             </button></div>`
       })}</div></div>`
 }
 function render(v){
    if(review()!==v)return;
    const top=$('#modal .body')?.scrollTop||0;Sheet.refresh();if($('#modal .body'))$('#modal .body').scrollTop=top
 }
 function prepare(rows,mode){
    if(!on())return;
    assert(rows?.length,'這週還沒有餐單');
    const v={ftMode:mode,rows,week:monday(rows[0].d),before:new Map(),protected:true,pick:new Set(),
       version:DB.version('plan'),mine:DB.version('mine'),avoid:JSON.stringify(DB.pref('allergy',[])),
       title:mode==='in'?'核對家庭餐單':'挑選餐次',
       body:()=>show(v),foot:()=>h`${btn('close','返回','s fit')}
           ${steady(v)?btn('ftApply',(mode==='in'?'套用 ':'下載 ')+v.pick.size+' 餐','wide',mode==='in'?'check':'download'):''}`};
    rows.forEach((x,i)=>{
       if(!v.before.has(x.d))v.before.set(x.d,cur(x.d));
       if(mode==='in'&&!v.before.get(x.d)?.[x.k]&&eatable(x.n))v.pick.add(i)
    });
    Sheet.open(v)
 }
 ACTS.ftPick=i=>{
    const v=review();if(!steady(v))return toast(notice);
    const x=v.rows[i];if(!x||x.n.length>limit)return;
    if(v.ftMode==='in'){const a=info(v,x);if(a.same||a.blocked)return}
    if(v.pick.has(+i))v.pick.delete(+i);else v.pick.add(+i);
    render(v)
 };
 ACTS.ftEdit=i=>{
    const v=review();if(!steady(v))return toast(notice);
    const x=v.rows[i];if(!x)return;
    form(day(x),()=>h`${input('n','餐點',x.n,'text',{maxlength:limit,req:true})}
       ${select('count','份數',[['0','只帶入名稱'],...Array.from({length:12},(_,i)=>[String(i+1),(i+1)+' 人份'])],String(x.count))}
       ${quiet('只有同名食譜能帶入份數')}
       ${quiet('只改這次的草稿')}`,f=>{
          assert(steady(v),notice);
          const n=cleanTitle(f.n);assert(n&&n.length<=limit,'請檢查餐名');
          const count=+f.count;assert(!count||exact(n),'找不到同名食譜，請只帶入名稱');
          if(v.ftMode==='in')assert(eatable(n),'請核對過敏原後換一道餐點');
          v.rows[i]={...x,n,count};
          if(v.ftMode==='in'&&info(v,v.rows[i]).same)v.pick.delete(+i);
          else v.pick.add(+i);
          Sheet.close();render(v)
       },{button:'更新草稿',protected:true})
 };
 ACTS.ftApply=()=>{
    const v=review();if(!steady(v))return toast(notice);
    const rows=v.rows.filter((x,i)=>v.pick.has(i));
    if(!rows.length)return toast('請先選擇餐次');
    if(v.ftMode!=='in'){
       const raw=serialize(rows);
       return ask2('下載 '+rows.length+' 餐？','檔案未加密，請妥善保管','下載',()=>{
          if(!steady(v))return toast(notice);
          saveLocal('Bluu-menu-'+v.week+'.json',raw,'application/json');Sheet.close()
       })
    }
    const changes=new Map();let conflicts=0;
    for(const x of rows){
       const a=info(v,x);if(a.blocked||a.same)return toast(notice);
       if(a.change)conflicts++;
       const p=changes.get(x.d)||{...v.before.get(x.d),id:x.d};
       if(a.count)p['portion_'+x.k]={name:x.n,recipe:a.r.id,count:a.count};
       else if(p[x.k]!==x.n)delete p['portion_'+x.k];
       p[x.k]=x.n;changes.set(x.d,p)
    }
    ask2('加入 '+rows.length+' 餐？',conflicts?'將取代 '+conflicts+' 個原有餐次':'保留原有餐次與庫存','確認套用',()=>{
       if(!steady(v)||review()!==v)return toast(notice);
       const edits=[...changes].map(([d,p])=>['plan/'+d,p]);
       if(!DB.commit(edits,{title:'套用家庭餐單',toast:'已更新餐單'}))return toast('未能儲存餐單');
       Pn.w=v.week;Pn.day=rows[0].d;Pn.view='day';
       Sheet.closeAll(true);
       if(UI.tab==='kitchen'&&UI.sub==='plan')UI.render();else UI.go('kitchen','plan')
    })
 };
 ACTS.ftImport=()=>{
    if(!on())return;
    form('開啟餐單檔',()=>h`<label class="fld"><span>Bluu 餐單 · JSON</span>
      <input class="in" type="file" name="menu" accept=".json,application/json" required></label>
      ${quiet('只讀取餐次與餐點，不含備註')}`,async(v,f,o)=>{
        const file=f.elements.menu.files[0];assert(file&&file.size<=120000,'請選擇 120 KB 內的餐單');
        const rows=decode(await file.text());
        if(o.closed||Sheet.top()!==o||!on())return;
        Sheet.close();prepare(rows,'in')
      },{protected:true,button:'預覽餐單'})
 };
 ACTS.ftExport=()=>{
    const start=Sheet.top()?.tableWeek;if(!start||!on())return;
    const entries=weekly(start);if(!entries.length)return toast('這週還沒有餐單');
    prepare(entries,'out')
 };
 ACTS.ftDuty=(d,k)=>{
    if(!on()||!enabled('chores')||!ok(d,k)||!cur(d)?.[k])return;
    const key=taskKey(d,k),x=duties().get(key);
    if(x)return D.view(x.id);
    const time=SLOT.find(s=>s[0]===k)?.[2]||'';
    D.edit('chores','',{n:labels.get(k)+'備餐',source:key,d,time,place:'廚房',steps:['確認餐點','準備餐具','餐後整理']},
       {show:true,notice:'分工存在這台裝置'})
 };
 const board=()=>on()?btn('ftOpen','家庭餐桌','s sm','pals'):'';
 ACTS.ftOpen=d=>{
    if(!on())return toast('請先開啟餐單和生活摘要');
    const start=monday(T.date(d)?d:UI.tab==='kitchen'&&UI.sub==='plan'&&T.date(Pn.w)?Pn.w:today());
    Sheet.open({title:'家庭餐桌',tableWeek:start,protected:true,body:()=>{
       if(!on())return quiet('生活摘要已隱藏');
       const list=weekly(start),tasks=duties();
       return h`<div class="dyDetails">
         <div class="dySummary">${img('hf_family')}<div><b>${mdOf(start)} – ${mdOf(T.shift(start,6))}</b>
          <small>${list.length?list.length+' 餐 · 可交換餐單檔':'先安排餐點或匯入餐單'}</small></div></div>
         ${row(list.length?btn('ftExport','挑選下載','s sm','download'):'',btn('ftImport','匯入餐單','s sm','paper'))}
         ${list.length&&enabled('chores')?h`<h3>備餐分工</h3>
          <div class="dyStack">${list.map(x=>{
            const task=tasks.get(taskKey(x.d,x.k));
            return jump('ftDuty:'+x.d+':'+x.k,task?'check':'plus',day(x)+' · '+x.n,
                task?words([task.who||'自己',task.time,D.done(task,x.d)?'已完成':'查看家務']):'安排分工')
          })}</div>`:''}
         ${enabled('shop')&&list.length?jump('kMissing:'+start,'pantryBag','對照庫存與採買'):''}
         ${UI.tab!=='kitchen'||UI.sub!=='plan'?jump('go:kitchen:plan','cal','安排餐單'):''}
       </div>`
    },foot:()=>btn('close','完成','wide','check')})
 };
 return {weekly,decode,serialize,board,duties}
})();
