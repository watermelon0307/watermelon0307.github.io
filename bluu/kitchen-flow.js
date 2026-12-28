
'use strict';
/* One path from recipes to a plan, a shopping draft and the explicit
   end of cooking. The virtual theater never calls finish(). */
const BluuKitchen=window.BluuKitchen=(()=>{
 const A=BluuApps,B=BluuKit,T=BluuTravel;
 const {form,quiet,check,empty,group,input}=B;
 // The pantry identity is intentionally stricter than the legacy mapping
 // from ingredients to shared illustrations. Never deduct by artwork.
 const name=n=>String(n||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
 const food=ingredientKey;
 const unit=u=>{
   const k=name(u);
   if(['g','克','公克'].includes(k))return ['g',1];
   if(['kg','公斤','千克'].includes(k))return ['g',1000];
   if(['ml','毫升','cc'].includes(k))return ['mL',1];
   if(['l','公升','升'].includes(k))return ['mL',1000];
   return [k,1]
 };
 const precise=q=>Math.round(q*1e6)/1e6;
 const round=q=>Math.round(q*1000)/1000;
 const code=(foodId,measure)=>JSON.stringify([foodId,measure]);
 const known=x=>x?.q>0&&!!x.u&&x.u!=='適量'&&Number.isFinite(+x.q);
 const stamp=(w,day=today())=>[w,day,DB.useDemo,DB.pref('people',0),...['shop','fridge','plan','mine'].map(k=>DB.version(k)),JSON.stringify(DB.pref('allergy',[]))].join('/');
 const week=w=>T.date(w)?w:monday();
 let cached=null;
 const source=(k,id)=>DB.isDemo(k,id)?undefined:DB.get(k,id);
 const serves=r=>Math.min(12,Math.max(1,+K.sv[r.id]||+DB.pref('people',0)||+r.sv||2));
 const scaled=(r,count)=>needs(r).map(g=>({...g,q:(+g.q||0)*count/(r.sv||2)}));
 function named(p,s){
    const o=p?.['portion_'+s];if(!o||o.name!==p[s]||!(o.count>0&&o.count<=12))return null;
    const r=getRecipe(o.recipe);return r?.n===o.name?{r,count:+o.count}:null
 }
 function names(w,day){
    const items=[],unknown=[],ready=[];
    for(let i=0;i<7;i++){
       const d=addDay(w,i);if(d<day)continue;
       const p=source('plan',d);
       for(const [s] of SLOT){
          if(!p?.[s])continue;
          for(const raw of String(p[s]).split(/[、,，]/)){
             const t=raw.trim();if(!t)continue;
             const meta=named(p,s),r=meta?.r||planRecipe(t);
             if(r&&!avoid(r).length){
               ready.push(r);
               items.push(...scaled(r,meta?.count||+DB.pref('people',0)||r.sv||2))
             }else if(!r&&/^(牛奶|豆漿|水果|優格|香蕉|吐司|麵包|紅茶|綠茶|果汁)$/.test(t)){
               items.push({n:t,q:0,u:''})
             }else if(!unknown.includes(t))unknown.push(t)
          }
       }
    }
    return {items,unknown,ready}
 }
 function missing(start,single){
    const w=week(start),day=today(),key=stamp(w,day);
    if(!single&&cached?.key===key)return cached;
    const {items,unknown,ready}=single
      ?{items:scaled(single,serves(single)),unknown:[],ready:[single]}
      :names(w,day);
    const need=new Map(),wanted=new Set(),stock=new Map(),seen=new Set(),unquantified=new Set();
    for(const x of items){
       const foodId=food(x.n),[measure,scale]=unit(x.u),id=code(foodId,measure);
       const a=need.get(id)||{n:x.n,q:0,u:x.u||'',notes:false,foodId,scale};
       if(known(x))a.q+=x.q*scale;else a.notes=true;
       need.set(id,a);
       wanted.add(foodId)
    }
    // No plan needs no stock scan. Reuse the fridge's exact identity
    // buckets. Keep rows without units so they still require confirmation.
    const count=(x,foodId)=>{
       seen.add(foodId);
       if(!known(x)){unquantified.add(foodId);return}
       const [measure,scale]=unit(x.u),id=code(foodId,measure);
       stock.set(id,(stock.get(id)||0)+x.q*scale)
    };
    if(wanted.size){
       const {all}=fridgeIndex();
       for(const foodId of wanted)for(const x of all.get(foodId)||[]){
          if(DB.isDemo('fridge',x.id)||+x.q<=0||x.exp&&x.exp<day)continue;
          count(x,foodId)
       }
       for(const x of DB.all('shop')){
          if(x.done||DB.isDemo('shop',x.id))continue;
          const foodId=food(x.n);
          if(wanted.has(foodId))count(x,foodId)
       }
    }
    const list=[],sea=[],checkUnits=[];
    for(const [id,x] of need){
       const n=x.foodId;
       if(seen.has(n)&&(!stock.has(id)||unquantified.has(n)||!known(x)||x.notes)){
         if(!checkUnits.includes(x.n))checkUnits.push(x.n);
         continue
       }
       const q=precise(x.q-(stock.get(id)||0));
       if(q<=0&&x.q>0)continue;
       const r={n:x.n,u:x.u,q:Math.max(0,Math.ceil(precise(q/x.scale)*1000)/1000)};
       (foodOf(x.n).c==='調味'?sea:list).push(r)
    }
    const result={key,w,list,sea,checkUnits,unknown,ready};
    if(!single)cached=result;
    return result
 }
 function offer(w,r,single=false){
   const count=single&&serves(r),draft=missing(w,single?r:null),items=[...draft.list,...draft.sea];
   const head=r&&!single?'已加入餐單':'核對採買';
   const how=()=>h`
      ${r?h`<div class="kStatus">${rImg(r)}<span><b>${r.n}</b><small>${r.min} 分鐘</small></span>${btn('cook:'+r.id,'開始料理','sm','play')}</div>`:''}
      <h3>${single?count+' 人份':mdOf(draft.w)+' – '+mdOf(addDay(draft.w,6))} · 採買草稿</h3>
      ${quiet('已扣除庫存與待買數量','pantryBag')}
      ${!items.length?quiet(draft.ready.length?'目前沒有可比對的缺項':'請先加入可比對的餐點'):''}
      ${items.map((x,i)=>h`${i===draft.list.length?h`<h3>調味料</h3>`:''}
        ${check('add'+i,x.n+(x.q?' · '+nq(x.q,x.u):''),i<draft.list.length)}`)}
      ${draft.checkUnits.length?h`<h3>請核對單位與用量</h3><p class="note">${draft.checkUnits.join('、')}</p>`:''}
      ${draft.unknown.length?h`<h3>請自行核對食材與過敏原</h3><p class="note">${draft.unknown.join('、')}</p>`:''}
      ${B.row(btn('go:kitchen:shop','採買清單','s sm','pantryBag'),btn('go:kitchen:plan','查看餐單','s sm','cal'))}`;
   if(!items.length)return Sheet.open({title:head,body:how,protected:true,foot:()=>btn('close','知道了','wide')});
   form(head,how,v=>{
       if(draft.key!==stamp(draft.w)||DB.outdated()||single&&(count!==serves(r)||avoid(r).length))throw Error('庫存或餐單有變，請重新整理');
       const chosen=items.filter((x,i)=>v['add'+i]);
       if(!chosen.length)throw Error('請先勾選需要的食材');
       // Match each selection to the first open line in the exact purchase
       // unit. A converted value can be compared but must not be added as-is.
       const pending=new Map(chosen.map(item=>[food(item.n),new Map()]));
       for(const x of DB.all('shop')){
          if(x.done||DB.isDemo('shop',x.id))continue;
          const lines=pending.get(food(x.n));
          if(lines&&!lines.has(x.u))lines.set(x.u,x)
       }
       const changes=chosen.map((item,i)=>{
          const prev=pending.get(food(item.n))?.get(item.u);
          const id=prev?.id||uid('s');
          return ['shop/'+id,prev?{...prev,q:round((+prev.q||0)+item.q)}:{...item,id,p:0,done:0,o:Date.now()+i}]
       });
       if(!DB.commit(changes,{title:single?'從食譜加入採買':'從餐單加入採買',toast:'已加入 '+changes.length+' 樣'}))throw Error('請確認儲存空間');
       Sheet.close();UI.render()
   },{button:'加入勾選項目',protected:true})
 }
 ACTS.r2s=id=>{
   const r=getRecipe(id);
   if(!r||avoid(r).length)return toast('請先核對過敏原');
   offer(monday(),r,true)
 };
 ACTS.kPlanned=(d,s,id)=>{
   const x=named(source('plan',d),s);
   if(x&&x.r.id===id)K.sv[id]=x.count;
   ACTS.recipe(id)
 };
 ACTS.kMissing=w=>offer(week(w));
 ACTS.p2shop=()=>offer(monday());
 ACTS.p2shop2=()=>offer(Pn.w);
 const boughtTotal=rows=>rows.reduce((sum,x)=>sum+Math.round((+x.p||0)*100),0)/100;
 ACTS.bsInclude=()=>{
   const rows=Sheet.top()?.purchaseBatches;
   if(!rows)return;
   const selected=rows.filter((x,i)=>$('[name="include'+i+'"]')?.checked);
   const amount=boughtTotal(selected),cash=$('#bsAmount');
   if(cash)cash.textContent=BluuBasket.cash(amount);
   const box=$('[name="led"]');if(box){box.disabled=!amount;box.checked=false}
   rows.forEach((x,i)=>{
     const el=$('[name="include'+i+'"]');
     for(const tag of ['q','z','d'])$('[name="'+tag+i+'"]').disabled=!el.checked
   })
 };
 ACTS.sh2f=()=>{
   const rows=DB.all('shop').filter(x=>x.done&&!DB.isDemo('shop',x.id));
   if(!rows.length)return toast('請先勾選實際採買的食材');
   const total=boughtTotal(rows);
   const stock=DB.version('fridge'),list=DB.version('shop'),date=today();
   const dlg=form('採買入庫',()=>h`
     ${quiet('取消勾選會保留在採買清單')}
     ${rows.map((x,i)=>h`<section class="scanItem bsReceive">
         <div>${check('include'+i,x.n,true,'1','bsInclude')}<small>${x.p?BluuBasket.cash(x.p):''}</small></div>
         ${group(B.num('q'+i,'數量 · '+(x.u||'份'),x.q||1,{min:.000001,req:true}),B.select('z'+i,'存放位置',ZONE,foodOf(x.n).z))}
         ${input('d'+i,'標示效期','','date')}
        </section>`)}
     ${total?h`<div class="bsAccount">${check('led','記入伙食帳本',false)}<b id="bsAmount">${BluuBasket.cash(total)}</b></div>`:''}`,v=>{
     if(list!==DB.version('shop')||stock!==DB.version('fridge')||date!==today()||DB.outdated())throw Error('採買或庫存已變更，請重新核對');
     const selected=rows.filter((x,i)=>v['include'+i]);
     if(!selected.length)throw Error('請先勾選要入庫的食材');
     const subtotal=boughtTotal(selected);
     const batch=[],changes=new Map();
     const inventory=DB.all('fridge').filter(f=>!DB.isDemo('fridge',f.id));
     for(let i=0;i<rows.length;i++){
       if(!v['include'+i])continue;
       const x=rows[i],u=x.u||'份',n=x.n,q=precise(B.amount(v['q'+i],1e9,.000001)),exp=v['d'+i]||'';
       if(exp&&!T.date(exp))throw Error('請核對標示效期');
       const z=v['z'+i];if(!ZONE.includes(z))throw Error('請核對存放位置');
       // Never merge with an opened, weighed, dated or separately labelled lot.
       const prev=!exp&&inventory.find(f=>f.n===n&&f.u===u&&f.z===z&&!f.open&&!f.exp&&!f.batch&&!f.weight&&!f.brand&&!f.note&&!f.price&&!x.p);
       const id=prev?.id||uid('f');
       const f=prev?{...prev,q:precise((+prev.q||0)+q),buy:date}:{id,batch:id,n,q,u,z,buy:date,exp,price:+x.p||null,currency:'TWD'};
       if(prev)inventory[inventory.indexOf(prev)]=f;else inventory.push(f);
       changes.set('fridge/'+id,f);
       const fid=uid('w');
       batch.push(['flow/'+fid,{id:fid,n,q,u,k:'買',d:date,at:Date.now()+i,batch:f.batch,price:+x.p||null,currency:'TWD'}],['shop/'+x.id,null])
     }
     if(v.led&&subtotal){
       const id=uid('l');batch.push(['ledger/'+id,{id,d:date,c:'食材',a:subtotal,n:'採買',who:''}])
     }
     if(!DB.commit([...changes,...batch],{title:'採買入庫',toast:'已入庫 '+selected.length+' 樣'}))throw Error('儲存失敗，請確認剩餘空間');
     Fz.clear();Fz.reveal(changes.values().next().value.id);
     Sheet.closeAll(true);UI.go('kitchen','fridge');
     if(window.Stage)Stage.react('fridge','食材放好啦！')
   },{protected:true,button:'確認入庫'});
   dlg.purchaseBatches=rows
 };
 function saveMeal(d,k,n,r,portions){
    if(!T.date(d)||!SLOT.some(a=>a[0]===k))return;
    const p=source('plan',d),meta=r?{recipe:r.id,name:n,count:portions||serves(r)}:null;
    if(p?.[k]===n&&(!r||named(p,k)?.count===meta.count&&named(p,k).r.id===r.id)){Sheet.close();if(r)offer(monday(d),r);return}
    const apply=()=>{
       if(p!==source('plan',d)||DB.outdated())return toast('餐單已改變，請重新核對');
       if(r&&avoid(r).length)return toast('請重新確認飲食需求');
       const next={...p,id:d,[k]:n};
       if(meta)next['portion_'+k]=meta;else delete next['portion_'+k];
       const ok=DB.commit([['plan/'+d,next]],{title:n?'安排餐點':'移除餐點',toast:n?'已更新餐單':'已移除餐點'});
       if(!ok)return toast('請確認儲存空間');
       if(r&&meta)K.sv[r.id]=meta.count;
       Sheet.close();UI.render();
       if(r)offer(monday(d),r)
    };
    if(p?.[k]&&r)ask2('替換這一餐？',p[k]+' → '+n+' · '+meta.count+' 人份','確認替換',apply);else apply()
 }
 // Keep the selection in this sheet. Nothing is written until a meal
 // is selected. Existing portions survive an abandoned replacement.
 ACTS.r2p=id=>{
   const r=getRecipe(id),start=today();if(!r||avoid(r).length)return toast('請先確認料理與過敏原');
   const dates=Array.from({length:7},(_,i)=>addDay(start,i));
   const m={id,start,day:start,count:serves(r),dates,changed:DB.version('plan'),recipe:DB.version('mine')};
   Sheet.open({title:'加入餐單',protected:true,addMeal:m,body:()=>{
     const p=source('plan',m.day)||{};
     return h`<div class="vwPlateSheet">
       <div class="vwServing">${rImg(r)}<b>${r.n}</b>
        <div>${icoBtn('vwServe:-1','minus','減少一人份')}<strong aria-live="polite">${m.count} 人份</strong>${icoBtn('vwServe:1','plus','增加一人份')}</div>
       </div>
       <nav class="mpDates" aria-label="加入日期">${dates.map((d,i)=>h`<button aria-label="${d}" data-a="vwPlateDay:${d}" aria-pressed="${m.day===d}"><span>${i?wdOf(d):'今'}</span><b>${+d.slice(-2)}</b></button>`)}</nav>
       <h3 aria-live="polite">${mdOf(m.day)} · 週${wdOf(m.day)}</h3>
       <section class="day">${SLOT.map(([s,n])=>h`<button class="slot" data-a="p2:${id}:${m.day}:${s}"><i>${n}</i>
         <b class="${p[s]?'':'none'}">${p[s]||'加入這一餐'}</b>${ic(p[s]?'right':'plus')}</button>`)}</section>
     </div>`
   }})
 };
 ACTS.vwPlateDay=d=>{
   const m=Sheet.top()?.addMeal;if(!m?.dates.includes(d))return;
   m.day=d;Sheet.refresh()
 };
 ACTS.vwServe=n=>{
   const m=Sheet.top()?.addMeal;if(!m)return;
   m.count=clamp(m.count+(n==='1'?1:-1),1,12);Sheet.refresh()
 };
 ACTS.p2=(id,d,k)=>{
   const o=Sheet.top(),pick=o?.addMeal,r=getRecipe(id);
   if(!r||avoid(r).length)return toast('請重新核對食譜');
   if(pick&&(!pick.dates.includes(d)||pick.day!==d||pick.id!==id||pick.start!==today()||pick.changed!==DB.version('plan')||pick.recipe!==DB.version('mine')))return toast('內容已變更，請重開餐單');
   saveMeal(d,k,r.n,r,pick?.count)
 };
 ACTS.pssave=(v,d,s)=>saveMeal(d,s,v.t.trim().replace(/[,，]/g,'、'));
 ACTS.psclr=(d,s)=>saveMeal(d,s,'');
 function swap(d1,s1,d2,s2){
   if(!T.date(d1)||!T.date(d2)||![s1,s2].every(s=>SLOT.some(a=>a[0]===s))||d1===d2&&s1===s2)return false;
   const a=source('plan',d1),b=source('plan',d2);
   const left={...a,id:d1},right=d1===d2?left:{...b,id:d2};
   for(const [dest,to,from,k] of [[left,s1,b,s2],[right,s2,a,s1]]){
      dest[to]=from?.[k]||'';
      if(named(from,k))dest['portion_'+to]=from['portion_'+k];else delete dest['portion_'+to]
   }
   const changes=[['plan/'+d1,left]];if(d1!==d2)changes.push(['plan/'+d2,right]);
   if(!DB.commit(changes,{title:'對調餐點'})){toast('未能儲存餐單');return false}
   return true
 }
 function notice(w){
    const x=missing(w),n=x.list.length+x.sea.length;
    return n||x.unknown.length||x.checkUnits.length?h`<button class="kNeed" data-a="kMissing:${x.w}">${ic('pantryBag')}${n?'採買草稿 · '+n+' 樣':'核對食材與單位'}${ic('right')}</button>`:''
 }
 function available(n){
   return fridgeIndex().available.get(food(n))||[]
 }
 function usage(){
   const uses=new Map(),manual=new Set();
   for(const x of needs(Cook.r)){
      const all=inFridge(x.n),f=available(x.n).filter(y=>known(y)&&unit(y.u)[0]===unit(x.u)[0]).sort((a,b)=>(a.exp||'z').localeCompare(b.exp||'z'));
      if(!all.length)continue;
      if(!known(x)||!f.length){manual.add(x.n);continue}
      let amount=x.q*Cook.sv/(Cook.r.sv||2)*unit(x.u)[1];
      for(const y of f){
         if(amount<=0)break;
         const u=uses.get(y.id)||{f:y,left:+y.q,used:0},base=unit(y.u)[1];
         const next=precise(Math.max(0,u.left-amount/base));
         amount=precise(amount-(u.left-next)*base);
         u.left=next;u.used=precise(y.q-u.left);if(u.used>0)uses.set(y.id,u)
      }
      if(amount>0)manual.add(x.n)
   }
   return {uses:[...uses.values()],manual:[...manual]}
 }
 const defaultMeal=()=>{const hr=new Date().getHours();return hr<10?'b':hr<14?'l':hr<17?'t':'d'};
 function review(){
    const {uses,manual}=usage();Cook.review={uses,version:DB.version('fridge'),d:today()};
    const k=Cook.meal||defaultMeal();Cook.meal=k;
    return h`<h1>完成料理</h1><p class="lead">${Cook.r.n} · 核對本次紀錄</p>
      <div class="kPhoto" id="kph">${Cook.ph?pimg(Cook.ph):''}</div>
      <div class="card" style="margin:14px 0;padding:4px 16px">
        <label class="sw"><span>料理照片<small>可選拍攝或相簿照片</small></span><span class="ico f">${ic('camera')}</span><input class="sr" type="file" accept="image/*" data-c="kpho"></label>
        ${sw('kopt:d',Cook.od!==false,'收進美食手帳')}
        ${sw('kopt:t',Cook.ot===true,'記到今日餐桌')}
        ${Cook.ot===true?B.select('meal','用餐時段',TBL,k,'kSlot',source('table',today())?.[k]?'保留原有餐點並追加':''):''}
      </div>
      ${uses.length?h`<h3>更新食材用量</h3>${quiet('只扣除你勾選的用量')}
        <div class="card" style="padding:4px 14px">
        ${uses.map(u=>h`<button class="ck" role="checkbox" aria-checked="${Cook.un[u.f.id]?'false':'true'}" data-a="kun:${u.f.id}" style="min-height:56px"><i>${ic('check')}</i><span class="grow">${u.f.n}${u.f.exp?h`<small> · ${mdOf(u.f.exp)}</small>`:''}</span><span class="num note">${nq(u.f.q,u.f.u)} → ${u.left?nq(u.left,u.f.u):'用完'}</span></button>`)}
        </div>`:''}
      ${manual.length?h`<h3>用量待核對</h3><p class="note">${manual.join('、')}</p>${quiet('未扣除單位不符或不足的部分')}`:''}
      <p class="note" style="margin-top:12px">${Cook.r.keep}</p>
      <div class="btns">${btn('kgo:-1','上一步','s')}${btn('kdone','確認並儲存','','check')}</div>`
 }
 ACTS.kSlot=k=>{if(TBL.some(([a])=>a===k)){Cook.meal=k;Cook.draw()}};
 function finish(){
    if(!Cook.on||Cook.i<Cook.r.steps.length||Cook.saving||!Cook.review)return;
    if(Cook.photos?.job)return toast('正在讀取照片');
    if(Cook.review.version!==DB.version('fridge')||Cook.review.d!==today()){
       Cook.un={};Cook.draw();return toast('情況有變，請再次核對')
    }
    const {r,ph,review}=Cook,d=today(),t=nowHM(),id=uid('c'),updates=[];
    for(const {f,used,left} of review.uses){
       if(Cook.un[f.id])continue;
       const wid=uid('w');
       updates.push(['flow/'+wid,{id:wid,d,k:'用',n:f.n,q:used,u:f.u,at:Date.now()}]);
       updates.push(['fridge/'+f.id,left>0?{...f,...PantryStock.adjust(f,left)}:null])
    }
    updates.push(['cooked/'+id,{id,d,t,r:r.id==='tmp'?'':r.id,n:r.n,ph:ph||''}]);
    if(Cook.od!==false){
       const di=uid('d');
       updates.push(['diary/'+di,{id:di,d,time:t,title:r.n,meal:'親手做',img:r.im||'d_'+r.id,ph:ph||'',note:'',sourceCook:id}])
    }
    if(Cook.ot===true){
       const k=Cook.meal,p=source('table',d)||{};
       updates.push(['table/'+d,{...p,id:d,[k]:[p[k],r.n].filter(Boolean).join('、'),['p'+k]:p['p'+k]||ph||'',['source_'+k]:id,['time_'+k]:t}])
    }
    Cook.saving=true;
    if(!DB.commit(updates,{title:'儲存料理與食材用量'})){Cook.saving=false;return toast('沒有儲存，請確認剩餘空間')}
    BluuResume.clear('cook',r.id);Cook.close(true);
    toast('已儲存料理',['查看紀錄',()=>UI.go('health','timeline')]);Stage.eat(dishProp(r))
 }


 // Cloud replies are untrusted. Keep the result as a temporary recipe,
 // limit each field, discard URLs/actions and re-evaluate saved allergens.
 function chef(edit=''){
    const current=edit?Ch.r:null;
    const partial=current?{n:current.n,cu:current.cu,min:current.min,sv:K.sv.tmp||current.sv,tools:current.tools,ing:current.ing,steps:current.steps}:null;
    const foods=edit==='用快到期的食材'?fridgeIndex().near.map(f=>f.n).join('、'):Ch.have;
    const prompt=[current?'修改食譜 '+JSON.stringify(partial)+'\n需求 '+edit:'設計一道料理\n人數 '+Ch.ppl+' 人\n風格 '+Ch.cu+'\n口味 '+Ch.need,
          Ch.min?'可用時間 '+Ch.min+' 分鐘':'',foods?'可用食材 '+foods:'',Ch.tools.length?'廚具 '+Ch.tools.join('、'):'',
          DB.pref('allergy',[]).length?'避開 '+DB.pref('allergy',[]).join('、'):''].filter(Boolean).join('\n');
    BluuHelp.consent({title:current?'調整食譜':'AI 小廚師',limit:5500,budget:2100,prompt,task:' 請只產生可以逐項核對的無酒精家常料理草稿。請遵守時間、人數、設備與過敏限制。'+RECIPE_FMT,
        after:text=>{
           let result;
           try{result=JSON.parse(text.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,'').trim())}catch{throw Error('empty')}
           if(!result?.n||!Array.isArray(result.steps)||!result.steps.length||result.steps.length>14||!Array.isArray(result.ing)||!result.ing.length||result.ing.length>30||result.ing.some(i=>!i?.n||isNaN(i.q)||+i.q<0||+i.q>99999)||/https?:|白酒|紅酒|啤酒|米酒|清酒|料酒|黃酒|葡萄酒|威士忌|伏特加|蘭姆酒|波本酒/i.test(text))throw Error('empty');
           const r=normRecipe(result);
           if(!r.n.trim()||!r.ing.length||!r.steps.length||r.steps.some(s=>!s.t.trim()))throw Error('empty');
           if(avoid(r).length)throw Error('allergy');
           return ()=>{
               Sheet.closeAll();Ch.err='';Ch.r=r;Ch.r.sv0=r.sv;K.sv.tmp=r.sv;
               BluuActions.note(current?'AI 調整食譜':'AI 食譜草稿');
               UI.render();ACTS.chopen();
               if(current)toast('已更新草稿',['還原',()=>{Ch.r=current;Sheet.closeAll();ACTS.chopen()}])
           }
        }
    })
 }
 ACTS.kPreview=()=>{
    const list=recoRecipe({fridge:true,calm:true,n:8}).filter(x=>!avoid(x).length);
    Sheet.open({title:'用冰箱找食譜',protected:true,body:()=>h`
       ${quiet(fridgeIndex().fresh.length?'依現有食材與偏好排序':'也可以先挑一道喜歡的料理')}
       ${B.row(btn('go:kitchen:fridge','查看庫存','s sm','stack'),btn('go:kitchen:chef','AI 小廚師','sm','spark'))}
       ${list.length?list.map(r=>h`<div class="kStatus">${rImg(r)}
         <button data-a="recipe:${r.id}"><b>${r.n}</b><small>現有 ${haveN(r)} / ${needs(r).length} 樣 · ${r.min} 分</small></button>
         ${icoBtn('r2p:'+r.id,'cal','加入餐單')}</div>`):empty('pot','沒有符合的食譜','可核對料理條件')}
       ${quiet('過敏原與保存狀況請再核對')}`,foot:()=>btn('kMissing','確認餐單與採買','wide','pantryBag')})
 };
 const brew=(id,title,im,ingredients,steps,note)=>{
   R(id,title,'飲品',5,1,'d_pudding','飲品 點心','不用開火',ingredients,steps,'現做現喝，乳品請保持冷藏',note,1);
   RCP.at(-1).im=im
 };
 brew('berrycup','莓果鮮奶','f_'+fkey('草莓'),'草莓 4顆；牛奶 180ml','w:草莓洗淨，去掉葉子｜m:用叉子把果肉壓成小塊｜s:拌入冷藏鮮奶｜l:倒進乾淨的杯子','請使用經殺菌的鮮奶');
 brew('citruswater','檸檬小黃瓜水','f_'+fkey('檸檬'),'檸檬 0.5顆；小黃瓜 0.25根；飲用水 240ml','w:把檸檬和小黃瓜洗淨｜c:切下幾片薄片，挑掉籽｜l:倒入飲用水，輕拌就好','喜歡清新香氣可加薄荷');
 brew('bananaoat','香蕉燕麥飲','f_'+fkey('香蕉'),'香蕉 1根；燕麥奶 180ml','w:洗淨香蕉外皮｜c:剝皮後取出果肉｜m:在杯中壓成泥｜s:分次加燕麥奶，攪拌均勻','先確認飲品包裝與標示');
 function bake(id,title,im,minutes,ingredients,steps,note){
   R(id,title,'烘焙',minutes,1,'d_cake','烘焙 點心','烤箱',ingredients,steps,'冷卻後密封冷藏',note,2);
   RCP.at(-1).im=im
 }
 bake('cinnamonpear','肉桂烤梨','f_'+fkey('水梨'),32,'水梨 1顆；肉桂粉 0.25小匙；水 2大匙','t:烤箱預熱至 180°C｜w:洗淨水梨｜c:去芯切瓣，放進耐熱烤皿｜s:撒肉桂粉，加水｜i:烤約 20 分至果肉柔軟@20｜l:用隔熱手套取出，放涼','請依切片厚度調整時間');
 bake('oatbites','香蕉燕麥小餅','d_pancakes',30,'香蕉 1根；即食燕麥 60g；肉桂粉 0.25小匙','t:預熱烤箱至 175°C｜w:香蕉洗淨後剝皮｜m:香蕉壓泥，加入燕麥與肉桂粉｜l:分成六份，壓薄放上烘焙紙｜i:烤約 18 分至定型@18｜l:用隔熱手套取出，放涼','選用可直接食用的燕麥片');
 ACTS.kWorkshop=k=>{
   const drink=k==='drink',list=allRecipes().filter(r=>!avoid(r).length&&(drink?r.cu==='飲品'||r.topics?.includes('飲品'):r.cu==='烘焙'||r.topics?.includes('烘焙')||['mugcake','pancakes','strawcake'].includes(r.id)));
   Sheet.open({title:drink?'飲品工坊':'烘焙工坊',body:()=>h`
      ${list.length?h`<div class="foodGrid">${list.map(r=>h`<button data-a="recipe:${r.id}">${rImg(r)}<b>${r.n}</b><small>${r.tools[0]} · ${r.min} 分鐘</small></button>`)}</div>`:empty('pot','沒有符合的食譜','請再核對料理條件')}
      ${jump('ctClock','timer','料理計時') }${jump('go:kitchen:counter','pot','自由料理','只做虛擬演出')}`})
 };
 const doors=[
    ['drink','飲品工坊','drop','kWorkshop:drink','飲品與調製步驟'],
    ['bake','烘焙工坊','star','kWorkshop:bake','糕點與烘焙步驟'],
    ['cookTimer','料理計時','timer','ctClock','獨立的料理計時器'],
    ['imports','匯入食譜','paper','go:kitchen:import','圖片與文字'],
    ['classes','料理教室','play','go:kitchen:class','分步料理與計時'],
    ['chef','AI 小廚師','spark','go:kitchen:chef','依食材與需求建立草稿'],
    ['ktools','我的廚具','tune','utensils','設定可用廚具']
 ];
 for(const [id,n,icon,act,note] of doors)if(!A.data.has(id))A.add(id,n,icon,act,3,note);
 ACTS.kArea=()=>Sheet.open({title:'廚房工具',body:()=>h`${doors.map(([,n,i,a])=>jump(a,i,n))}
     ${jump('diet','tune','飲食需求與過敏原')}
     <h3>料理主題</h3><div class="chips">${TOPIC.map(t=>chip('topic:'+t[0],t[1],false))}</div>`});
 const workshops=()=>h`<div class="kWork">
    <button class="ctPromo jump" data-a="ctDish:${/^\d{3}$/.test(BluuCooking.selected)?BluuCooking.selected:'003'}"><i>${ic('play')}</i><span>料理劇場</span>${ic('right')}</button>
    ${jump('go:kitchen:counter','pot','自由料理')}
    ${jump('kWorkshop:drink','drop','飲品工坊')}${jump('kWorkshop:bake','star','烘焙工坊')}</div>`;
 return {missing,usage,review,finish,offer,notice,chef,workshops,swap}
})();
