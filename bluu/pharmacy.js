'use strict';
// 藥品資料、庫存盤點、提醒與實際服用為四件獨立的事。
const Pharmacy={
 list:()=>DB.all('drug').sort((a,b)=>(a.exp||'9999').localeCompare(b.exp||'9999')||a.name.localeCompare(b.name,'zh-Hant')),
 notices(item){
   const days=lefts(item.exp),notes=[];
   if(days!==null&&days<=item.notice)notes.push(days<0?'已過標示效期':days===0?'今天到期':'距標示效期 '+days+' 天');
   if(item.stock!==''&&item.low!==''&&+item.stock<=+item.low)notes.push('庫存到達提醒值');
   return notes
 },
 alerts(){return this.list().filter(x=>this.notices(x).length)},
 alertRow(){
   const n=this.alerts().length;
   return n&&!Health.hidden('med')?jump('go:health:pharmacy','pill',n+' 項庫存或效期提醒','開啟藥品庫核對'):''
 },
 groups(){
   const groups=new Map();
   for(const r of Health.due().filter(r=>r.kind==='med')){
     if(!groups.has(r.time))groups.set(r.time,[]);
     groups.get(r.time).push(r)
   }
   return [...groups].map(([time,items])=>h`<div class="doseGroup">
     ${items.length>1?h`<div class="rowHead"><b>${time}</b>${btn('medBatch:'+time.replace(':',''),'同時段核對','s sm')}</div>`:''}
     ${items.map(r=>jump('doneReminder:'+r.id,'pill',(items.length===1?r.time+' · ':'')+r.name,'打開確認'))}
   </div>`)
 },
 header(){
   const list=this.list(),count=this.alerts().length;
   return h`<div class="pharmActions">
     ${jump('go:health:pharmacy','pill','我的藥品庫',list.length?(count?count+' 項需核對':list.length+' 筆登記'):'管理庫存與效期')}
     ${jump('statKind:med','paper','用藥報告','選擇日期匯出')}
   </div>`
 },
 validate(v){
   return typeof v?.name==='string'&&v.name.trim()&&typeof v.unit==='string'&&typeof v.exp==='string'&&(!v.exp||/^\d{4}-\d\d-\d\d$/.test(v.exp))&&[v.stock,v.low,v.notice].every(n=>n===''||Number.isFinite(Number(n))&&+n>=0)
 },
 set(id,state){
   const old=DB.get('drug',id),entries=[['drug/'+id,{...state,id}]];
   if(state.stock!==''&&(state.stock!==old?.stock||state.unit!==old?.unit)){
     const key=uid('count');
     entries.push(['inventory/'+key,{id:key,drug:id,d:today(),t:nowHM(),stock:state.stock,unit:state.unit}])
   }
   if(!Vault.commit(entries))return toast('無法儲存，請檢查可用空間');
   Sheet.closeAll();UI.render();savedMark()
 }
};
PAGES['health-pharmacy']=()=>{
 const list=Pharmacy.list(),alerts=Pharmacy.alerts();
 return h`${back('go:health:med','用藥')}${title2('MEDICINE','我的藥品庫',icoBtn('medItem','plus','新增藥品'))}
 <section class="shelfIntro"><div>${ic('pill')}<b>${list.length} 項登記</b></div>
 <p>${alerts.length?alerts.length+' 項庫存或效期需要核對':list.length?'依照藥袋資訊核對現有存量。':'保留藥袋名稱、標示效期和實際存量。'}</p></section>
 ${window.BluuHealthIndex?.shelf?.()||''}
 ${list.map(r=>{
    const notes=Pharmacy.notices(r),linked=DB.all('remind').filter(x=>x.drug===r.id).length;
    return h`<article class="drugRow">
    <button data-a="medItem:${r.id}" class="drugLabel"><b>${r.name}</b>${ic('edit')}</button>
    <p>${r.stock!==''?'現有 '+r.stock+' '+r.unit:'未填庫存'}${r.exp?'　效期 '+r.exp:''}</p>
    ${r.permit||r.form||r.pkg?h`<p class="note">${[r.permit,r.form,r.pkg].filter(Boolean).join(' · ')}</p>`:''}
    ${r.open?h`<p class="note">已開封　${r.open}</p>`:''}
    ${r.place?h`<p class="note">${r.place}</p>`:''}
    ${notes.length?h`<strong>${notes.join(' · ')}</strong>`:''}
    <div class="chips">${chip('medCount:'+r.id,'盤點庫存') }${chip('remindNew:med::'+r.id,'新增提醒')}
    ${linked?chip('medSchedules:'+r.id,linked+' 個安排'):''}</div>
    </article>`
 })}
 <div class="btns">${btn('medItem','登記藥品','wide','plus')}</div>
 <p class="note prompt">庫存以你盤點的數量為準，服藥紀錄不會改動庫存。藥品依藥袋或醫囑使用，有疑問請向醫師或藥師確認。</p>
 ${jump('reminders','bell','生活提醒與排程')}`
};
ACTS.medSchedules=id=>{
 const r=DB.get('drug',id);if(!r)return;
 Sheet.open({title:r.name,body:()=>h`${DB.all('remind').filter(x=>x.drug===id).map(x=>jump('remindNew:med:'+x.id,'edit',x.time+' · '+x.name,x.date||(x.week?.length?'每週'+x.week.map(i=>WD[i]).join('、'):'每天')))}`,foot:()=>btn('remindNew:med::'+id,'新增提醒','wide','plus')})
};
ACTS.medItem=(id,initial={})=>{
 if(typeof id!=='string')id='';
 const item=DB.get('drug',id)||(!id&&initial?.constructor===Object?initial:{}),linked=!!id&&DB.all('remind').some(r=>r.drug===id);
 if(id&&!item.id)return toast('這筆藥品已移除。');
 let draft,sc=0;
 Sheet.open({protected:true,capture(){draft=$('#drugForm');sc=$('#modal .body')?.scrollTop||0},
    after(){if(draft){$('#drugForm')?.replaceWith(draft);draft=null;const el=$('#modal .body');if(el)el.scrollTop=sc}},
    title:id?'核對藥品':'登記藥品',body:()=>h`<form id="drugForm" data-s="medPut:${id}">
  ${field2('name','藥袋上的完整名稱',item.name||'','text','required maxlength="80"'+(linked?' readonly':''))}
  ${linked?h`<p class="note">此名稱已有排程，如需換藥請另外登記。</p>`:''}
  <div class="g2">${field2('stock','盤點數量',item.stock??'','number','min="0" step="any"') }
  <label class="fld"><span>計數單位</span><select class="in" name="unit">${opts(['顆','包','片','瓶','袋','盒','支','罐','mL','其他'],item.unit||'顆')}</select></label></div>
  ${field2('low','低庫存提醒值（選填）',item.low??'','number','min="0" step="any"')}
  <div class="g2">${field2('exp','標示效期',item.exp||'','date')}
  <label class="fld"><span>效期提醒</span><select name="notice" class="in">${[0,3,7,14,30,60].map(n=>h`<option value="${n}" ${n===Number(item.notice??7)?new Raw('selected'):''}>${n?'提前 '+n+' 天':'當天'}</option>`)}</select></label></div>
  ${window.BluuHealthIndex?.drugFields?.(item,linked)||''}
  ${field2('place','保存位置',item.place||'','text','maxlength="96"')}
  ${field2('barcode','包裝條碼（選填）',item.barcode||'','text','maxlength="80" autocomplete="off"')}
  ${window.BluuHealthIndex?h`<button type="button" class="chip barcodeLabel" data-a="hfScanDrug">${ic('scan')}掃描條碼</button>`:window.BarcodeDetector?h`<label class="chip barcodeLabel">${ic('photo')} 讀取條碼照片<input type="file" accept="image/*" capture="environment" class="sr" data-c="readCode:drugForm"></label><p class="note">本機只讀取號碼，請自行核對包裝。</p>`:''}
  <label class="fld"><span>藥袋說明或醫囑備註</span><textarea class="in" name="note" maxlength="2000">${item.note||''}</textarea></label>
  <p class="note">請核對包裝。藥品庫和提醒以明文儲存在本機。</p></form>`,foot:()=>h`${id?btn('medRemove:'+id,'刪除','s'):''}${btn('sub:drugForm','確認儲存','','check')}`})
};
ACTS.readCode=async(files,target)=>{
 const f=document.getElementById(target);if(!files?.[0]||!f)return;
 let bm;
 try{
   bm=await createImageBitmap(files[0]);
   const codes=await new BarcodeDetector().detect(bm);
   const found=codes.map(x=>x.rawValue).find(x=>/^\d{6,24}$/.test(x));
   if(!f.isConnected)return;
   if(!found)return toast('沒有找到商品條碼，請手動輸入');
   f.elements.barcode.value=found;toast('已讀到號碼，請與包裝核對')
 }catch{toast('無法辨識條碼，請手動輸入')}
 finally{bm?.close()}
};
ACTS.medPut=(v,id)=>{
 v.name=v.name.trim();
 if(id&&!DB.get('drug',id))return toast('這筆藥品已移除，未儲存。');
 if(v.open&&(!BluuTravel.date(v.open)||v.open>today()))return toast('請核對實際開封日期。');
 if(!Pharmacy.validate(v))return toast('請核對藥品名稱、數量與效期');
 if(id&&DB.all('remind').some(r=>r.drug===id)&&['name','permit','form','pkg'].some(k=>{const before=DB.get('drug',id)?.[k];return before&&v[k]!==before}))return toast('此名稱已有排程，請另行登記');
 Pharmacy.set(id||uid('drug'),v)
};
ACTS.medRemove=id=>{
 const plans=DB.all('remind').filter(r=>r.drug===id);
 if(plans.length){ACTS.medSchedules(id);toast('尚有連結的提醒，請先移除這些安排');return}
 ask2('移除藥品和盤點紀錄？','過去的服藥紀錄會保留。','移除',()=>{
  if(DB.all('remind').some(r=>r.drug===id))return toast('請先核對目前的安排');
  const events=DB.all('inventory').filter(r=>r.drug===id).map(r=>['inventory/'+r.id,null]);
  if(!Vault.commit([['drug/'+id,null],...events]))return toast('無法移除，請檢查可用空間');
  Sheet.closeAll();UI.render()
 })
};
ACTS.medCount=id=>{
 const r=DB.get('drug',id);if(!r)return;
 Sheet.open({title:r.name,body:()=>h`<form id="stockForm" data-s="medRestock:${id}">
 ${field2('stock','目前實際存量（'+r.unit+'）',r.stock,'number','required min="0" step="any"')}
 <p class="note">只更新庫存，不會建立服藥紀錄。</p></form>
 ${head2('盤點紀錄')}${DB.all('inventory').filter(x=>x.drug===id).sort((a,b)=>DB.m['inventory/'+b.id].t-DB.m['inventory/'+a.id].t).map(x=>h`<div class="rowHead"><span>${x.d}　${x.t}</span><b>${x.stock} ${x.unit}</b></div>`)}`,foot:()=>btn('sub:stockForm','更新庫存','wide')})
};
ACTS.medRestock=(v,id)=>{
 const r=DB.get('drug',id);if(!r||!v.stock.trim()||!Number.isFinite(+v.stock)||+v.stock<0)return;
 Pharmacy.set(id,{...r,stock:v.stock})
};
ACTS.medBatch=slot=>{
 const time=slot.slice(0,2)+':'+slot.slice(2),d=today();
 const rows=Health.due(d).filter(r=>r.time===time&&r.kind==='med');
 if(!rows.length)return toast('沒有待核對的安排');
 const selected=new Set(),ctx={rows,d,time};
 Sheet.open({title:time+' · 一起核對',batch:ctx,body:()=>h`<form id="batchForm" data-s="medBatchReview">
 <p>僅勾選今天已經實際服用的項目。</p>
 ${rows.map(r=>h`<label class="pickDose"><input type="checkbox" name="${r.id}" ${selected.has(r.id)?new Raw('checked'):''}><span>${r.name}</span></label>`)}
 ${field2('actual','實際服用時間',ctx.actual||nowHM(),'time','required')}
 <p class="note">同一時間服用的項目才一起登記。未勾選的提醒會保留。</p>
 </form>`,capture:()=>{
  const form=$('#batchForm');if(!form)return;
  ctx.actual=form.elements.actual.value;selected.clear();for(const r of rows)if(form.elements.namedItem(r.id)?.checked)selected.add(r.id)
 },foot:()=>btn('sub:batchForm','下一步，核對名稱','wide')})
};
ACTS.medBatchReview=v=>{
 const ctx=Sheet.top()?.batch;if(!ctx)return;
 const {d,rows,time}=ctx,items=rows.filter(r=>v[r.id]==='on');
 if(!items.length)return toast('請勾選已實際服用的項目');
 if(d!==today()||v.actual>nowHM())return toast('請確認日期與實際服用時間');
 ask2('確認已實際服用這 '+items.length+' 項？',d+' '+v.actual+'　'+items.map(r=>r.name).join('、'),'我已服用',()=>{
   if(Sheet.top()?.batch!==ctx)return;
   const due=Health.due(d);
   if(d!==today()||v.actual>nowHM()||!items.every(r=>due.some(c=>c.id===r.id&&c.name===r.name&&c.time===time&&c.kind==='med')))return toast('提醒狀態有變，請關閉後重新核對');
   const changes=items.map((r,i)=>{
     const id=uid('j')+i;
     return ['care/'+id,{id,kind:'med',tag:'已服用',value:r.name,d,t:v.actual,ref:r.id,minutes:0,note:''}]
   });
   if(!Vault.commit(changes))return toast('無法儲存，沒有建立任何紀錄');
   Sheet.closeAll();UI.render();savedMark()
 },'返回核對')
};
